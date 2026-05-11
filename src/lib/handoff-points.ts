import {
  getDistanceKm,
  getServiceAreaUnavailableMessage,
  isPointInServiceArea,
} from "@/lib/service-area";
import type { CandidatePoint } from "@/types/candidate-points";
import type {
  GeoapifyAutocompleteResult,
} from "@/types/geoapify";
import type {
  HandoffLocationType,
  HandoffPoint,
  HandoffPointConfidence,
  HandoffPointRequest,
  HandoffPointResponse,
  HandoffPointSource,
  HandoffProviderPoint,
} from "@/types/handoff-points";
import type { GeocodedAddress, GeoPoint } from "@/types/service-area";

const METERS_PER_DEGREE_LATITUDE = 111_320;
const GEOAPIFY_PLACES_URL = "https://api.geoapify.com/v2/places";
const GEOAPIFY_PLACE_DETAILS_URL = "https://api.geoapify.com/v2/place-details";
const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const HANDOFF_RADIUS_METERS = 130;
const MAX_HANDOFF_POINTS = 5;

type GeoapifyFeature = {
  type?: string;
  geometry?: {
    type?: string;
    coordinates?: unknown;
  };
  properties?: GeoapifyAutocompleteResult & {
    name?: string;
    address_line1?: string;
    address_line2?: string;
  };
};

type GeoapifyFeatureCollection = {
  features?: GeoapifyFeature[];
};

type OverpassElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: {
    lat?: number;
    lon?: number;
  };
  tags?: Record<string, string>;
};

type OverpassResponse = {
  elements?: OverpassElement[];
};

const fieldTypeBonuses: Record<
  HandoffPointRequest["field"],
  Record<CandidatePoint["type"], number>
> = {
  pickup: {
    entrance: 12,
    curbside: 9,
    parking: 7,
    public_point: 6,
    building_side: 8,
    street_side: 10,
    storefront: 11,
    access: 9,
  },
  dropoff: {
    entrance: 11,
    curbside: 7,
    parking: 5,
    public_point: 8,
    building_side: 10,
    street_side: 9,
    storefront: 8,
    access: 9,
  },
};

const sourceScore: Record<HandoffPointSource, number> = {
  geoapify_details: 18,
  osm_overpass: 16,
  geoapify_places: 14,
  inferred: 6,
};

const confidenceScore: Record<HandoffPointConfidence, number> = {
  high: 16,
  medium: 9,
  low: 3,
};

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

function normalizeText(value?: string | null) {
  return value
    ?.normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim() ?? "";
}

function hashString(value: string) {
  return [...value].reduce((hash, char) => {
    return (hash * 31 + char.charCodeAt(0)) >>> 0;
  }, 17);
}

function offsetPoint(point: GeoPoint, bearingDegrees: number, distanceMeters: number) {
  const bearing = toRadians(bearingDegrees);
  const northMeters = Math.cos(bearing) * distanceMeters;
  const eastMeters = Math.sin(bearing) * distanceMeters;
  const latitudeDelta = northMeters / METERS_PER_DEGREE_LATITUDE;
  const longitudeDelta =
    eastMeters /
    (METERS_PER_DEGREE_LATITUDE * Math.cos(toRadians(point.latitude)));

  return {
    latitude: point.latitude + latitudeDelta,
    longitude: point.longitude + longitudeDelta,
  };
}

function getPointFromFeature(feature: GeoapifyFeature): GeoPoint | null {
  const properties = feature.properties;

  if (
    typeof properties?.lat === "number" &&
    typeof properties.lon === "number"
  ) {
    return {
      latitude: properties.lat,
      longitude: properties.lon,
    };
  }

  const coordinates = feature.geometry?.coordinates;

  if (
    Array.isArray(coordinates) &&
    typeof coordinates[0] === "number" &&
    typeof coordinates[1] === "number"
  ) {
    return {
      latitude: coordinates[1],
      longitude: coordinates[0],
    };
  }

  return null;
}

function getPointFromOverpassElement(element: OverpassElement): GeoPoint | null {
  const latitude = element.lat ?? element.center?.lat;
  const longitude = element.lon ?? element.center?.lon;

  if (typeof latitude !== "number" || typeof longitude !== "number") {
    return null;
  }

  return { latitude, longitude };
}

function categoriesContain(categories: readonly string[] | undefined, pattern: string) {
  return categories?.some((category) => category.includes(pattern)) ?? false;
}

function detectLocationType(input: {
  address: GeocodedAddress;
  categories?: readonly string[];
  resultType?: string;
  nearbyCategories?: readonly string[];
}): HandoffLocationType {
  const combinedText = normalizeText(
    [
      input.address.formattedAddress,
      input.address.city,
      input.address.county,
      input.resultType,
      ...(input.categories ?? []),
      ...(input.nearbyCategories ?? []),
    ].join(" "),
  );

  if (
    combinedText.includes("shopping_mall") ||
    combinedText.includes("mall") ||
    combinedText.includes("shopping center") ||
    combinedText.includes("centru comercial")
  ) {
    return "shopping_center";
  }

  if (
    combinedText.includes("school") ||
    combinedText.includes("scoala") ||
    combinedText.includes("liceu") ||
    combinedText.includes("university")
  ) {
    return "school";
  }

  if (
    combinedText.includes("office") ||
    combinedText.includes("company") ||
    combinedText.includes("business") ||
    combinedText.includes("birou")
  ) {
    return "office";
  }

  if (
    combinedText.includes("commercial") ||
    combinedText.includes("shop") ||
    combinedText.includes("store") ||
    combinedText.includes("supermarket") ||
    combinedText.includes("pharmacy")
  ) {
    return "store";
  }

  if (
    combinedText.includes("apartment") ||
    combinedText.includes("residential") ||
    combinedText.includes("bloc") ||
    combinedText.includes("strada") ||
    combinedText.includes("bulevard")
  ) {
    return "residential";
  }

  if (
    combinedText.includes("park") ||
    combinedText.includes("public") ||
    combinedText.includes("station") ||
    combinedText.includes("transport")
  ) {
    return "public_area";
  }

  return "unknown";
}

function labelForProviderPoint(
  point: Pick<HandoffProviderPoint, "type" | "source" | "categories">,
  locationType: HandoffLocationType,
) {
  if (point.type === "parking") {
    return "Parking access point";
  }

  if (point.type === "street_side" || point.type === "curbside") {
    return "Street-side handoff";
  }

  if (point.type === "storefront") {
    return "Storefront handoff";
  }

  if (point.type === "access") {
    return "Secondary access point";
  }

  if (point.type === "building_side") {
    return "Building-side handoff";
  }

  if (locationType === "shopping_center" || categoriesContain(point.categories, "commercial")) {
    return "Entrance-side handoff";
  }

  if (point.source === "geoapify_details") {
    return "Recommended handoff point";
  }

  return "Public access handoff";
}

function getEligibility(
  isAddressEligible: boolean,
  point: GeoPoint,
): HandoffPoint["eligibility"] {
  if (!isAddressEligible) {
    return {
      state: "outside",
      message: getServiceAreaUnavailableMessage(),
    };
  }

  const eligibility = isPointInServiceArea(point);

  if (!eligibility.isCovered) {
    return {
      state: "outside",
      message: getServiceAreaUnavailableMessage(),
    };
  }

  return {
    state: eligibility.distanceKm >= 5.5 ? "review" : "eligible",
    message: eligibility.message,
  };
}

function getProximityBonus(distanceFromOriginMeters: number) {
  if (distanceFromOriginMeters <= 18) {
    return 18;
  }

  if (distanceFromOriginMeters <= 35) {
    return 13;
  }

  if (distanceFromOriginMeters <= 75) {
    return 8;
  }

  return 4;
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function toHandoffPoint(
  providerPoint: HandoffProviderPoint,
  index: number,
  request: HandoffPointRequest,
  locationType: HandoffLocationType,
): HandoffPoint {
  const distanceFromOriginMeters = Math.round(
    getDistanceKm(request.address.location, providerPoint.point) * 1000,
  );
  const eligibility = getEligibility(
    request.isAddressEligible,
    providerPoint.point,
  );
  const eligibilityBonus =
    eligibility.state === "outside" ? -65 : eligibility.state === "review" ? 6 : 18;
  const smartScore = clampScore(
    providerPoint.baseScore +
      sourceScore[providerPoint.source] +
      confidenceScore[providerPoint.confidence] +
      fieldTypeBonuses[request.field][providerPoint.type] +
      getProximityBonus(distanceFromOriginMeters) +
      eligibilityBonus,
  );
  const fieldPrefix = request.field === "pickup" ? "pickup" : "dropoff";

  return {
    id: `${fieldPrefix}-${providerPoint.source}-${providerPoint.type}-${index + 1}`,
    label: providerPoint.label || labelForProviderPoint(providerPoint, locationType),
    point: providerPoint.point,
    type: providerPoint.type,
    description:
      eligibility.state === "outside"
        ? eligibility.message
        : providerPoint.reason,
    reason: providerPoint.reason,
    source: providerPoint.source,
    confidence: providerPoint.confidence,
    eligibility,
    eligibilityState: eligibility.state,
    suitabilityScore: clampScore(providerPoint.baseScore + sourceScore[providerPoint.source]),
    smartScore,
    distanceFromOriginMeters,
    recommendationState: eligibility.state === "outside" ? "unavailable" : "alternative",
    locationType,
  };
}

function dedupeProviderPoints(points: HandoffProviderPoint[]) {
  const accepted: HandoffProviderPoint[] = [];

  for (const point of points) {
    const duplicatesExistingPoint = accepted.some((currentPoint) => {
      return getDistanceKm(currentPoint.point, point.point) * 1000 < 12;
    });
    const duplicatesTypeFromSameSource = accepted.some((currentPoint) => {
      return currentPoint.type === point.type && currentPoint.source === point.source;
    });

    if (!duplicatesExistingPoint && !duplicatesTypeFromSameSource) {
      accepted.push(point);
    }
  }

  return accepted;
}

function markRecommendations(points: HandoffPoint[]) {
  const selectablePoints = [...points]
    .filter((point) => point.eligibilityState !== "outside")
    .sort((left, right) => right.smartScore - left.smartScore);
  const recommendedPointId = selectablePoints[0]?.id ?? null;
  const alternativePointIds = new Set(
    selectablePoints.slice(1, 4).map((point) => point.id),
  );

  return points.map((point) => {
    if (point.id === recommendedPointId) {
      return {
        ...point,
        recommendationState: "recommended",
        label:
          point.source === "inferred" && point.confidence !== "high"
            ? point.label
            : point.label,
      } satisfies HandoffPoint;
    }

    if (alternativePointIds.has(point.id)) {
      return {
        ...point,
        recommendationState: "alternative",
      } satisfies HandoffPoint;
    }

    return {
      ...point,
      recommendationState:
        point.eligibilityState === "outside" ? "unavailable" : "alternative",
    } satisfies HandoffPoint;
  });
}

function buildFallbackBlueprints(
  request: HandoffPointRequest,
  locationType: HandoffLocationType,
): HandoffProviderPoint[] {
  const seed = hashString(
    `${request.field}:${request.address.formattedAddress}:${locationType}`,
  );
  const baseBearing = seed % 360;
  const blueprintMap: Record<
    HandoffLocationType,
    Array<{
      label: string;
      type: CandidatePoint["type"];
      reason: string;
      distanceMeters: number;
      bearingOffset: number;
      score: number;
    }>
  > = {
    shopping_center: [
      {
        label: "Entrance-side handoff",
        type: "entrance",
        reason: "Close to the selected complex with public access expected nearby.",
        distanceMeters: 26,
        bearingOffset: 18,
        score: 70,
      },
      {
        label: "Parking access point",
        type: "parking",
        reason: "Open access area inferred near the selected commercial location.",
        distanceMeters: 45,
        bearingOffset: 112,
        score: 66,
      },
      {
        label: "Street-side handoff",
        type: "street_side",
        reason: "Street-facing option inferred for faster approach and visibility.",
        distanceMeters: 34,
        bearingOffset: 236,
        score: 64,
      },
    ],
    residential: [
      {
        label: "Building-side handoff",
        type: "building_side",
        reason: "Close to the selected residential building with short walking distance.",
        distanceMeters: 20,
        bearingOffset: 38,
        score: 68,
      },
      {
        label: "Street-side handoff",
        type: "street_side",
        reason: "Street access inferred near the selected address.",
        distanceMeters: 33,
        bearingOffset: 148,
        score: 65,
      },
      {
        label: "Residential parking access",
        type: "parking",
        reason: "Parking-side option inferred for a clearer locker descent area.",
        distanceMeters: 44,
        bearingOffset: 282,
        score: 61,
      },
    ],
    store: [
      {
        label: "Storefront handoff",
        type: "storefront",
        reason: "Store-facing access inferred from the selected commercial address.",
        distanceMeters: 18,
        bearingOffset: 24,
        score: 70,
      },
      {
        label: "Street-side handoff",
        type: "street_side",
        reason: "Nearby road access inferred for a visible handoff point.",
        distanceMeters: 32,
        bearingOffset: 160,
        score: 65,
      },
      {
        label: "Parking access point",
        type: "parking",
        reason: "Parking-side option inferred where a commercial parcel handoff may be clearer.",
        distanceMeters: 43,
        bearingOffset: 274,
        score: 62,
      },
    ],
    school: [
      {
        label: "Public access handoff",
        type: "public_point",
        reason: "Public access inferred near the selected campus or school address.",
        distanceMeters: 28,
        bearingOffset: 42,
        score: 66,
      },
      {
        label: "Street-side handoff",
        type: "street_side",
        reason: "Road-facing point inferred for a more visible approach.",
        distanceMeters: 38,
        bearingOffset: 170,
        score: 63,
      },
      {
        label: "Secondary access point",
        type: "access",
        reason: "Secondary access inferred near the selected location.",
        distanceMeters: 48,
        bearingOffset: 292,
        score: 60,
      },
    ],
    office: [
      {
        label: "Building-side handoff",
        type: "building_side",
        reason: "Close to the selected office address and suitable for reception handoff.",
        distanceMeters: 22,
        bearingOffset: 20,
        score: 68,
      },
      {
        label: "Street-side handoff",
        type: "street_side",
        reason: "Road access inferred near the selected office location.",
        distanceMeters: 35,
        bearingOffset: 164,
        score: 64,
      },
      {
        label: "Secondary access point",
        type: "access",
        reason: "Alternate access inferred if the primary side is busy.",
        distanceMeters: 42,
        bearingOffset: 286,
        score: 61,
      },
    ],
    public_area: [
      {
        label: "Public access handoff",
        type: "public_point",
        reason: "Open public access inferred close to the selected point.",
        distanceMeters: 24,
        bearingOffset: 30,
        score: 68,
      },
      {
        label: "Street-side handoff",
        type: "street_side",
        reason: "Nearby road access inferred for a predictable approach.",
        distanceMeters: 36,
        bearingOffset: 154,
        score: 64,
      },
      {
        label: "Secondary access point",
        type: "access",
        reason: "Alternate public access inferred from the selected area.",
        distanceMeters: 44,
        bearingOffset: 278,
        score: 60,
      },
    ],
    unknown: [
      {
        label: "Recommended handoff point",
        type: "access",
        reason: "Closest contextual handoff option inferred from the selected coordinates.",
        distanceMeters: 22,
        bearingOffset: 34,
        score: 64,
      },
      {
        label: "Street-side handoff",
        type: "street_side",
        reason: "Street-facing option inferred near the selected address.",
        distanceMeters: 36,
        bearingOffset: 166,
        score: 61,
      },
      {
        label: "Building-side handoff",
        type: "building_side",
        reason: "Building-side option inferred when no detailed access data is available.",
        distanceMeters: 44,
        bearingOffset: 290,
        score: 58,
      },
    ],
  };

  return blueprintMap[locationType].map((blueprint) => ({
    label: blueprint.label,
    type: blueprint.type,
    point: offsetPoint(
      request.address.location,
      baseBearing + blueprint.bearingOffset,
      blueprint.distanceMeters,
    ),
    source: "inferred",
    confidence: locationType === "unknown" ? "low" : "medium",
    reason: blueprint.reason,
    baseScore: blueprint.score,
  }));
}

export function buildInferredHandoffPoints(
  request: HandoffPointRequest,
): HandoffPoint[] {
  const locationType = detectLocationType({
    address: request.address,
    categories: request.suggestion?.categories,
    resultType: request.suggestion?.resultType,
  });
  const providerPoints = buildFallbackBlueprints(request, locationType);

  return markRecommendations(
    providerPoints
      .map((point, index) => toHandoffPoint(point, index, request, locationType))
      .slice(0, MAX_HANDOFF_POINTS),
  );
}

function providerPointFromGeoapifyFeature(
  feature: GeoapifyFeature,
  source: HandoffPointSource,
): HandoffProviderPoint | null {
  const point = getPointFromFeature(feature);
  const properties = feature.properties;
  const categories = properties?.categories ?? [];

  if (!point || !properties) {
    return null;
  }

  const name = properties.name ?? properties.address_line1 ?? properties.formatted;
  const type: CandidatePoint["type"] = categoriesContain(categories, "parking")
    ? "parking"
    : categoriesContain(categories, "public_transport")
      ? "street_side"
      : categoriesContain(categories, "commercial")
        ? "storefront"
        : source === "geoapify_details"
          ? "building_side"
          : "access";
  const reason = categoriesContain(categories, "parking")
    ? "Parking detected nearby."
    : categoriesContain(categories, "public_transport")
      ? "Nearby public access and road movement detected."
      : categoriesContain(categories, "commercial")
        ? "Commercial access detected near the selected point."
        : source === "geoapify_details"
          ? "Place details detected nearby building or surrounding context."
          : "Nearby mapped access point detected.";

  return {
    label: labelForProviderPoint({ type, source, categories }, "unknown"),
    type,
    point,
    source,
    confidence: source === "geoapify_details" ? "high" : "medium",
    reason: name ? `${reason} ${name}` : reason,
    baseScore: source === "geoapify_details" ? 76 : 70,
    categories,
  };
}

function providerPointFromOverpassElement(
  element: OverpassElement,
): HandoffProviderPoint | null {
  const point = getPointFromOverpassElement(element);
  const tags = element.tags ?? {};

  if (!point) {
    return null;
  }

  if (tags.entrance) {
    return {
      label: "Entrance-side handoff",
      type: "entrance",
      point,
      source: "osm_overpass",
      confidence: "high",
      reason: "Mapped building entrance detected nearby.",
      baseScore: 78,
    };
  }

  if (tags.amenity === "parking" || tags.amenity === "parking_entrance") {
    return {
      label: "Parking access point",
      type: "parking",
      point,
      source: "osm_overpass",
      confidence: "high",
      reason: "Mapped parking or parking entrance detected nearby.",
      baseScore: 76,
    };
  }

  if (tags.highway) {
    return {
      label: "Street-side handoff",
      type: "street_side",
      point,
      source: "osm_overpass",
      confidence: "medium",
      reason: "Nearby road access detected.",
      baseScore: 70,
    };
  }

  if (tags.footway || tags.highway === "pedestrian" || tags.highway === "path") {
    return {
      label: "Public access handoff",
      type: "public_point",
      point,
      source: "osm_overpass",
      confidence: "medium",
      reason: "Pedestrian access detected near the selected point.",
      baseScore: 68,
    };
  }

  return null;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {},
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 2200);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...options.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchGeoapifyPlacesHandoffPoints(
  request: HandoffPointRequest,
  apiKey: string,
) {
  const url = new URL(GEOAPIFY_PLACES_URL);
  const { latitude, longitude } = request.address.location;

  url.searchParams.set(
    "categories",
    [
      "parking",
      "commercial",
      "commercial.shopping_mall",
      "commercial.supermarket",
      "commercial.health_and_beauty.pharmacy",
      "public_transport",
      "service",
    ].join(","),
  );
  url.searchParams.set("filter", `circle:${longitude},${latitude},${HANDOFF_RADIUS_METERS}`);
  url.searchParams.set("bias", `proximity:${longitude},${latitude}`);
  url.searchParams.set("limit", "18");
  url.searchParams.set("lang", "ro");
  url.searchParams.set("apiKey", apiKey);

  const data = await fetchJsonWithTimeout<GeoapifyFeatureCollection>(url.toString());

  return (data.features ?? [])
    .map((feature) => providerPointFromGeoapifyFeature(feature, "geoapify_places"))
    .filter((point): point is HandoffProviderPoint => Boolean(point));
}

export async function fetchGeoapifyDetailsHandoffPoints(
  request: HandoffPointRequest,
  apiKey: string,
) {
  const placeId = request.suggestion?.placeId ?? request.suggestion?.id;
  const { latitude, longitude } = request.address.location;
  const url = new URL(GEOAPIFY_PLACE_DETAILS_URL);

  if (placeId) {
    url.searchParams.set("id", placeId);
  } else {
    url.searchParams.set("lat", String(latitude));
    url.searchParams.set("lon", String(longitude));
  }

  url.searchParams.set("features", "details,building,radius_100");
  url.searchParams.set("lang", "ro");
  url.searchParams.set("apiKey", apiKey);

  const data = await fetchJsonWithTimeout<GeoapifyFeatureCollection>(url.toString());

  return (data.features ?? [])
    .map((feature) => providerPointFromGeoapifyFeature(feature, "geoapify_details"))
    .filter((point): point is HandoffProviderPoint => Boolean(point));
}

export async function fetchOverpassHandoffPoints(request: HandoffPointRequest) {
  const { latitude, longitude } = request.address.location;
  const query = `
    [out:json][timeout:3];
    (
      node["entrance"](around:${HANDOFF_RADIUS_METERS},${latitude},${longitude});
      node["amenity"~"^(parking|parking_entrance)$"](around:${HANDOFF_RADIUS_METERS},${latitude},${longitude});
      way["amenity"~"^(parking|parking_entrance)$"](around:${HANDOFF_RADIUS_METERS},${latitude},${longitude});
      way["highway"~"^(residential|service|primary|secondary|tertiary|pedestrian|footway|path)$"](around:${HANDOFF_RADIUS_METERS},${latitude},${longitude});
      node["highway"~"^(bus_stop|crossing)$"](around:${HANDOFF_RADIUS_METERS},${latitude},${longitude});
    );
    out center 20;
  `;

  const data = await fetchJsonWithTimeout<OverpassResponse>(OVERPASS_URL, {
    method: "POST",
    timeoutMs: 2600,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
    },
    body: new URLSearchParams({ data: query }).toString(),
  });

  return (data.elements ?? [])
    .map(providerPointFromOverpassElement)
    .filter((point): point is HandoffProviderPoint => Boolean(point));
}

export function buildHandoffPointResponse(
  request: HandoffPointRequest,
  providerPoints: HandoffProviderPoint[],
): HandoffPointResponse {
  const inferredLocationType = detectLocationType({
    address: request.address,
    categories: request.suggestion?.categories,
    resultType: request.suggestion?.resultType,
    nearbyCategories: providerPoints.flatMap((point) => point.categories ?? []),
  });
  const fallbackPoints = buildFallbackBlueprints(request, inferredLocationType);
  const mergedProviderPoints = dedupeProviderPoints([
    ...providerPoints,
    ...fallbackPoints,
  ]);
  const points = markRecommendations(
    mergedProviderPoints
      .map((point, index) => toHandoffPoint(point, index, request, inferredLocationType))
      .sort((left, right) => right.smartScore - left.smartScore)
      .slice(0, MAX_HANDOFF_POINTS),
  );
  const sourcesUsed = Array.from(
    new Set(points.map((point) => point.source ?? "inferred")),
  ) as HandoffPointSource[];

  return {
    points,
    locationType: inferredLocationType,
    sourcesUsed,
  };
}
