"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  CircleAlert,
  LoaderCircle,
  MapPinned,
  MoveRight,
  Package2,
  Zap,
} from "lucide-react";
import { CreateDeliveryAddressSection } from "@/components/delivery/create-delivery-address-section";
import { CreateDeliveryParcelSection } from "@/components/delivery/create-delivery-parcel-section";
import { LazyMapContainer } from "@/components/maps/lazy-map-container";
import { LazyParcelAssistantPanel } from "@/components/parcel-assistant/lazy-parcel-assistant-panel";
import { AppButton } from "@/components/shared/app-button";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  candidatePointRecommendationLabels,
  fetchHandoffCandidatePoints,
  generateCandidatePointsForAddress,
  getDefaultSelectedCandidatePoint,
} from "@/lib/candidate-points";
import {
  createDeliveryAddressDraftFromGeocodedAddress,
  createDeliveryAddressDraftFromSuggestion,
  defaultCreateDeliveryAddressDrafts,
  getCreateDeliveryCoverageSummary,
  validateCreateDeliveryAddress,
  type CreateDeliveryAddressField,
} from "@/lib/create-delivery-addresses";
import {
  defaultCreateDeliveryParcelDraft,
  fromParcelAssistantInput,
  getCreateDeliveryParcelGuidance,
  getParcelDimensions,
  validateCreateDeliveryParcel,
  parcelCategoryLabels,
  parcelPackagingLabels,
  parcelSizeLabels,
  toParcelAssistantInput,
  type CreateDeliveryParcelDraft,
} from "@/lib/create-delivery-parcel";
import { activeHub } from "@/constants/hub";
import { droneFleet } from "@/constants/drone-fleet";
import { fetchGeoapifyReverseGeocodedSuggestion } from "@/lib/geoapify";
import { evaluateDroneOptions } from "@/lib/drone-recommendation";
import { calculateDistanceKm } from "@/lib/mission-route";
import { calculateSkySendPricing } from "@/lib/pricing";
import {
  getMarkerDrivenViewport,
  getServiceAreaMapOverlay,
} from "@/lib/map";
import { submitCreateDeliveryMock } from "@/lib/create-delivery-submit";
import {
  notifyOrderPlaced,
  notifyTrackingAvailable,
} from "@/lib/notification-events";
import { readAndClearRepeatDeliveryPrefill } from "@/lib/repeat-delivery";
import {
  readRecentPlaces,
  readSavedPlaces,
  subscribeSavedPlaces,
} from "@/lib/saved-places";
import { cn } from "@/lib/utils";
import type { CandidatePoint } from "@/types/candidate-points";
import type {
  CreateDeliveryPayload,
} from "@/types/create-delivery";
import type { GeoapifyAddressSuggestion } from "@/types/geoapify";
import type {
  MapLineDefinition,
  MapMarkerDefinition,
  MapSelectionMode,
} from "@/types/map";
import type { DroneClass } from "@/types/domain";
import type { DroneConfig } from "@/types/drone";
import type { ParcelAssistantInput } from "@/types/parcel-assistant";
import type { ParcelAssistantResult } from "@/types/parcel-assistant";
import type { SavedPlace } from "@/types/saved-places";
import type { GeoPoint } from "@/types/service-area";
import {
  toCreateDeliveryAddressPayload,
  toCreateDeliverySelectedPointPayload,
} from "@/types/create-delivery";

const flowSteps = [
  {
    id: "route",
    label: "Route",
    description: "Pickup, drop-off and coverage",
  },
  {
    id: "parcel",
    label: "Parcel",
    description: "Package profile and estimator",
  },
  {
    id: "options",
    label: "Drone & Options",
    description: "Drone fit, ETA and pricing",
  },
  {
    id: "review",
    label: "Review & Payment",
    description: "Confirm and pay",
  },
] as const;

const urgencyOptions = [
  {
    value: "standard",
    label: "Standard",
    note: "Balanced same-hour dispatch inside the active city zone.",
  },
  {
    value: "priority",
    label: "Priority",
    note: "Move earlier in the dispatch queue with tighter timing.",
  },
  {
    value: "scheduled",
    label: "Scheduled",
    note: "Reserve a scheduled delivery window for a known route.",
  },
] as const;

const droneCategoryLabels = {
  light: "Light delivery",
  medium: "Medium delivery",
  heavy: "Heavy cargo",
} as const;

const scheduledWindowDays = 7;

const serviceAreaOverlay = getServiceAreaMapOverlay();
const serviceAreaOverlays = [serviceAreaOverlay] as const;

type MapSelectionFeedback = {
  tone: "info" | "success" | "warning" | "destructive";
  title: string;
  description: string;
};

type CandidatePointCollection = Record<
  CreateDeliveryAddressField,
  CandidatePoint[]
>;

type SelectedCandidatePointCollection = Record<
  CreateDeliveryAddressField,
  CandidatePoint | null
>;

type HandoffPlanningState = Record<CreateDeliveryAddressField, boolean>;

function toMapLineFeatureCollection(
  points: readonly GeoPoint[],
): GeoJSON.FeatureCollection<GeoJSON.LineString, GeoJSON.GeoJsonProperties> {
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates: points.map((point) => [
            point.longitude,
            point.latitude,
          ]),
        },
      },
    ],
  };
}

type CreateDeliveryFlowStep = "route" | "parcel" | "options" | "review";

type ReviewDeliverySnapshot = {
  pickupAddress: string;
  pickupPoint: CandidatePoint | null;
  dropoffAddress: string;
  dropoffPoint: CandidatePoint | null;
  parcelSummary: string;
  parcelContent: string;
  estimatedWeightRange: string;
  urgencyLabel: string;
  urgencyNote: string;
  scheduledLabel: string | null;
  recommendedDroneClass: string;
  droneConfidenceNote: string;
  estimatedPriceLabel: string;
  fallbackNote: string;
  estimatedWindowLabel: string;
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("ro-RO", {
    style: "currency",
    currency: "RON",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatCurrencyMinor(value: number) {
  return formatCurrency(value / 100);
}

function formatLockerSize(value: DroneConfig["lockerSize"]) {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getShortBestFor(drone: DroneConfig) {
  return drone.bestFor[0] ?? drone.shortDescription;
}

const reviewMeetingPointTypeLabels: Record<CandidatePoint["type"], string> = {
  curbside: "Street-side meeting point",
  entrance: "Entrance-side meeting point",
  parking: "Parking-side meeting point",
  public_point: "Public access point",
  building_side: "Building-side meeting point",
  street_side: "Street-side meeting point",
  storefront: "Storefront meeting point",
  access: "Pedestrian access point",
};

function DroneModelImage({
  drone,
  priority = false,
  className,
}: {
  drone: DroneConfig;
  priority?: boolean;
  className?: string;
}) {
  const [hasImageError, setHasImageError] = useState(false);

  // SkySend UI rule: image containers own their own aspect ratio, while text stays
  // in normal document flow so variable content can never overlap or be clipped.
  return (
    <div
      className={cn(
        "relative isolate aspect-[4/3] rounded-[calc(var(--radius)+0.75rem)] border border-border/80 bg-[linear-gradient(135deg,rgba(32,231,213,0.12),rgba(11,17,23,0.94)_48%,rgba(16,24,33,0.98))]",
        className,
      )}
    >
      {!hasImageError ? (
        <Image
          src={drone.imageSrc}
          alt={`${drone.name} drone`}
          fill
          priority={priority}
          sizes="(min-width: 1280px) 42vw, (min-width: 768px) 50vw, 100vw"
          className="object-contain p-6"
          onError={() => setHasImageError(true)}
        />
      ) : (
        <div className="flex h-full items-center justify-center px-6 text-center">
          <div className="grid justify-items-center gap-3">
            <Package2 className="size-7 text-primary" />
            <p className="text-sm font-medium text-foreground">
              {drone.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {droneCategoryLabels[drone.category]}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

type DroneMetric = {
  label: string;
  value: string;
};

function DroneMetricGrid({ metrics }: { metrics: readonly DroneMetric[] }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-3 border-t border-border/70 pt-4 text-sm">
      {metrics.map((metric) => (
        <div
          key={`${metric.label}-${metric.value}`}
          className="min-w-0 rounded-2xl border border-border/60 bg-background/55 px-3 py-2.5"
        >
          <dt className="text-xs text-muted-foreground">{metric.label}</dt>
          <dd className="mt-1 truncate font-medium text-foreground">
            {metric.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function DroneCompactMetricRow({
  metrics,
}: {
  metrics: readonly DroneMetric[];
}) {
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border/70 pt-3 text-sm">
      {metrics.map((metric) => (
        <div key={`${metric.label}-${metric.value}`} className="min-w-[5.5rem]">
          <dt className="text-xs text-muted-foreground">{metric.label}</dt>
          <dd className="mt-0.5 whitespace-nowrap font-medium text-foreground">
            {metric.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function padDatePart(value: number) {
  return String(value).padStart(2, "0");
}

function toDateInputValue(value: Date) {
  return `${value.getFullYear()}-${padDatePart(value.getMonth() + 1)}-${padDatePart(value.getDate())}`;
}

function toTimeInputValue(value: Date) {
  return `${padDatePart(value.getHours())}:${padDatePart(value.getMinutes())}`;
}

function getScheduledBounds() {
  const min = new Date();
  min.setMinutes(min.getMinutes() + 20);
  min.setSeconds(0, 0);

  const max = new Date(min);
  max.setDate(max.getDate() + scheduledWindowDays);
  max.setHours(23, 59, 0, 0);

  return {
    min,
    max,
    minDate: toDateInputValue(min),
    maxDate: toDateInputValue(max),
  };
}

function parseScheduledLocalDate(dateValue: string, timeValue: string) {
  if (!dateValue || !timeValue) {
    return null;
  }

  const parsed = new Date(`${dateValue}T${timeValue}:00`);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatScheduledDateTime(value: string | null) {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("ro-RO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
}

function validateScheduledDispatch({
  urgency,
  date,
  time,
  min,
  max,
}: {
  urgency: (typeof urgencyOptions)[number]["value"];
  date: string;
  time: string;
  min: Date;
  max: Date;
}) {
  if (urgency !== "scheduled") {
    return {
      isValid: true,
      scheduledAt: null,
      message: "Dispatch starts as soon as route and payment are ready.",
    };
  }

  const scheduledDate = parseScheduledLocalDate(date, time);

  if (!scheduledDate) {
    return {
      isValid: false,
      scheduledAt: null,
      message: "Choose a delivery date and time before review.",
    };
  }

  if (scheduledDate < min) {
    return {
      isValid: false,
      scheduledAt: null,
      message: "Scheduled delivery must be at least 20 minutes from now.",
    };
  }

  if (scheduledDate > max) {
    return {
      isValid: false,
      scheduledAt: null,
      message: `Scheduled delivery must be within the next ${scheduledWindowDays} days.`,
    };
  }

  return {
    isValid: true,
    scheduledAt: scheduledDate.toISOString(),
    message: `Scheduled for ${formatScheduledDateTime(scheduledDate.toISOString())}.`,
  };
}

function formatPointCoordinates(candidatePoint: CandidatePoint | null) {
  if (!candidatePoint) {
    return "No meeting point selected";
  }

  return `${candidatePoint.point.latitude.toFixed(5)}, ${candidatePoint.point.longitude.toFixed(5)}`;
}

function getFallbackNote(
  pickupPoint: CandidatePoint | null,
  dropoffPoint: CandidatePoint | null,
) {
  if (!pickupPoint || !dropoffPoint) {
    return "Default fallback is operator review before dispatch if a compliant meeting point is missing.";
  }

  if (
    pickupPoint.recommendationState === "recommended" &&
    dropoffPoint.recommendationState === "recommended"
  ) {
    return "Default fallback: keep the recommended meeting points, then ask operations to reroute to the next eligible point if weather or access changes.";
  }

  return "Fallback preference: respect the manually selected meeting points first, then use the best eligible point before cancellation.";
}

function getEstimatedWindowMinutes(
  urgency: (typeof urgencyOptions)[number]["value"],
  coverageState: "ready" | "inside" | "review" | "outside",
) {
  const baseMinutes =
    urgency === "priority" ? 18 : urgency === "scheduled" ? 34 : 24;

  if (coverageState === "review") {
    return {
      min: baseMinutes + 4,
      max: baseMinutes + 10,
    };
  }

  return {
    min: baseMinutes,
    max: baseMinutes + 6,
  };
}

function getMarkerToneForAddress(
  state: "empty" | "ready" | "inside" | "review" | "outside",
  defaultTone: "primary" | "success",
) {
  if (state === "outside") {
    return "destructive" as const;
  }

  if (state === "review") {
    return "warning" as const;
  }

  return defaultTone;
}

function getMarkerToneForCandidatePoint(
  candidatePoint: CandidatePoint,
  defaultTone: "primary" | "success",
) {
  if (candidatePoint.eligibilityState === "outside") {
    return "destructive" as const;
  }

  if (candidatePoint.eligibilityState === "review") {
    return "warning" as const;
  }

  return defaultTone;
}

function getMarkerVariantForCandidatePoint(candidatePoint: CandidatePoint) {
  return candidatePoint.recommendationState === "recommended"
    ? ("recommended" as const)
    : ("candidate" as const);
}

function isCandidatePointEligibleForContinue(candidatePoint: CandidatePoint | null) {
  return Boolean(
    candidatePoint && candidatePoint.eligibilityState !== "outside",
  );
}

function getCandidateSelectionTone(candidatePoint: CandidatePoint | null) {
  if (!candidatePoint) {
    return "info" as const;
  }

  if (candidatePoint.eligibilityState === "outside") {
    return "destructive" as const;
  }

  if (candidatePoint.recommendationState === "recommended") {
    return "success" as const;
  }

  return "warning" as const;
}

function buildCandidatePointState(
  drafts: Record<CreateDeliveryAddressField, typeof defaultCreateDeliveryAddressDrafts.pickup>,
): {
  points: CandidatePointCollection;
  selected: SelectedCandidatePointCollection;
} {
  const pickupValidation = validateCreateDeliveryAddress(drafts.pickup);
  const dropoffValidation = validateCreateDeliveryAddress(drafts.dropoff);
  const pickupPoints = pickupValidation.geocodedAddress
    ? generateCandidatePointsForAddress(
        "pickup",
        pickupValidation.geocodedAddress,
        pickupValidation.isEligible,
      )
    : [];
  const dropoffPoints = dropoffValidation.geocodedAddress
    ? generateCandidatePointsForAddress(
        "dropoff",
        dropoffValidation.geocodedAddress,
        dropoffValidation.isEligible,
      )
    : [];

  return {
    points: {
      pickup: pickupPoints,
      dropoff: dropoffPoints,
    },
    selected: {
      pickup: getDefaultSelectedCandidatePoint(pickupPoints),
      dropoff: getDefaultSelectedCandidatePoint(dropoffPoints),
    },
  };
}

function candidatePointFromSavedPlace(place: SavedPlace): CandidatePoint {
  if (place.preferredMeetingPoint) {
    return {
      id: place.preferredMeetingPoint.id,
      label: place.preferredMeetingPoint.label,
      point: place.preferredMeetingPoint.coordinates,
      type: place.preferredMeetingPoint.type,
      description: place.preferredMeetingPoint.description,
      reason: "Preferred meeting point saved with this place.",
      source: "inferred",
      confidence: "medium",
      suitabilityScore: 86,
      eligibilityState: "eligible",
      smartScore: 86,
      distanceFromOriginMeters: 0,
      recommendationState: "recommended",
    };
  }

  return {
    id: `saved-${place.id}`,
    label: "Recommended meeting point",
    point: place.coordinates,
    type: "access",
    description: "Saved place location",
    reason: "Saved place selected for this delivery.",
    source: "inferred",
    confidence: "medium",
    suitabilityScore: 82,
    eligibilityState: "eligible",
    smartScore: 82,
    distanceFromOriginMeters: 0,
    recommendationState: "recommended",
  };
}

function mergeCandidatePoints(
  primary: CandidatePoint | null,
  generatedPoints: CandidatePoint[],
) {
  if (!primary) {
    return generatedPoints;
  }

  return [
    primary,
    ...generatedPoints.filter((point) => point.id !== primary.id),
  ];
}

function getSupportedDispatchTiming(
  value: CreateDeliveryPayload["urgency"] | null | undefined,
): (typeof urgencyOptions)[number]["value"] {
  return value === "standard" || value === "priority" || value === "scheduled"
    ? value
    : "priority";
}

export function CreateDeliveryShell() {
  const router = useRouter();
  const { user } = useUser();
  const repeatPrefill = useMemo(() => readAndClearRepeatDeliveryPrefill(), []);
  const initialRouteAddresses = useMemo(
    () =>
      repeatPrefill?.routeAddresses ?? {
        pickup: { ...defaultCreateDeliveryAddressDrafts.pickup },
        dropoff: { ...defaultCreateDeliveryAddressDrafts.dropoff },
      },
    [repeatPrefill],
  );
  const initialCandidatePointState = useMemo(() => {
    const generatedState = buildCandidatePointState(initialRouteAddresses);
    const pickupPrefill = repeatPrefill?.selectedCandidatePoints.pickup ?? null;
    const dropoffPrefill = repeatPrefill?.selectedCandidatePoints.dropoff ?? null;

    return {
      points: {
        pickup: mergeCandidatePoints(pickupPrefill, generatedState.points.pickup),
        dropoff: mergeCandidatePoints(dropoffPrefill, generatedState.points.dropoff),
      },
      selected: {
        pickup: pickupPrefill ?? generatedState.selected.pickup,
        dropoff: dropoffPrefill ?? generatedState.selected.dropoff,
      },
    };
  }, [initialRouteAddresses, repeatPrefill]);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [mapSelectionMode, setMapSelectionMode] =
    useState<Exclude<MapSelectionMode, "preview"> | null>(null);
  const [pendingMapPoint, setPendingMapPoint] = useState<GeoPoint | null>(null);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [mapSelectionFeedback, setMapSelectionFeedback] =
    useState<MapSelectionFeedback | null>(null);
  const [urgency, setUrgency] = useState<(typeof urgencyOptions)[number]["value"]>(
    getSupportedDispatchTiming(repeatPrefill?.urgency),
  );
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [selectedDroneClass, setSelectedDroneClass] =
    useState<DroneClass>(repeatPrefill?.selectedDroneClass ?? "medium_standard");
  const [routeAddresses, setRouteAddresses] = useState(() => initialRouteAddresses);
  const [candidatePoints, setCandidatePoints] = useState<CandidatePointCollection>(
    () => initialCandidatePointState.points,
  );
  const [isPlanningHandoffPoints, setIsPlanningHandoffPoints] =
    useState<HandoffPlanningState>({
      pickup: false,
      dropoff: false,
    });
  const [selectedCandidatePoints, setSelectedCandidatePoints] =
    useState<SelectedCandidatePointCollection>(
      () => initialCandidatePointState.selected,
    );
  const [parcelDraft, setParcelDraft] = useState<CreateDeliveryParcelDraft>(() => ({
    ...(repeatPrefill?.parcel ?? defaultCreateDeliveryParcelDraft),
  }));
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>([]);
  const [recentPlaces, setRecentPlaces] = useState<SavedPlace[]>([]);
  const [flowStep, setFlowStep] = useState<CreateDeliveryFlowStep>("route");
  const [reviewGateMessage, setReviewGateMessage] = useState<string | null>(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const refreshPlaces = () => {
      setSavedPlaces(readSavedPlaces());
      setRecentPlaces(readRecentPlaces());
    };

    refreshPlaces();

    return subscribeSavedPlaces(refreshPlaces);
  }, []);

  const selectedUrgency = urgencyOptions.find((option) => option.value === urgency);
  const scheduledBounds = useMemo(() => getScheduledBounds(), []);
  const scheduledValidation = useMemo(() => {
    return validateScheduledDispatch({
      urgency,
      date: scheduledDate,
      time: scheduledTime,
      min: scheduledBounds.min,
      max: scheduledBounds.max,
    });
  }, [scheduledBounds.max, scheduledBounds.min, scheduledDate, scheduledTime, urgency]);
  const scheduledAt = scheduledValidation.scheduledAt;
  const pickupValidation = useMemo(() => {
    return validateCreateDeliveryAddress(routeAddresses.pickup);
  }, [routeAddresses.pickup]);
  const dropoffValidation = useMemo(() => {
    return validateCreateDeliveryAddress(routeAddresses.dropoff);
  }, [routeAddresses.dropoff]);
  const coverageSummary = useMemo(() => {
    return getCreateDeliveryCoverageSummary(pickupValidation, dropoffValidation);
  }, [dropoffValidation, pickupValidation]);
  const parcelGuidance = useMemo(() => {
    return getCreateDeliveryParcelGuidance(parcelDraft);
  }, [parcelDraft]);
  const parcelValidation = useMemo(() => {
    return validateCreateDeliveryParcel(parcelDraft);
  }, [parcelDraft]);
  const routeDistanceKm = useMemo(() => {
    if (!selectedCandidatePoints.pickup || !selectedCandidatePoints.dropoff) {
      return 8;
    }

    return (
      calculateDistanceKm(
        activeHub.address.location,
        selectedCandidatePoints.pickup.point,
      ) +
      calculateDistanceKm(
        selectedCandidatePoints.pickup.point,
        selectedCandidatePoints.dropoff.point,
      )
    );
  }, [selectedCandidatePoints.dropoff, selectedCandidatePoints.pickup]);
  const estimatedWindow = useMemo(() => {
    return getEstimatedWindowMinutes(urgency, coverageSummary.state);
  }, [coverageSummary.state, urgency]);
  const droneOptions = useMemo(() => {
    return evaluateDroneOptions({
      payloadKg: parcelDraft.weightKg ?? 0,
      parcelDimensionsCm: getParcelDimensions(parcelDraft),
      deliveryDistanceKm: routeDistanceKm,
      urgency: urgency === "scheduled" ? "standard" : urgency,
      requiresFragileHandling: parcelDraft.fragilityLevel === "high",
    });
  }, [parcelDraft, routeDistanceKm, urgency]);
  const recommendedDroneOption = useMemo(() => {
    return droneOptions.find((option) => option.isRecommended) ?? null;
  }, [droneOptions]);
  const selectedDroneOption = useMemo(() => {
    return (
      droneOptions.find((option) => option.drone.id === selectedDroneClass) ??
      null
    );
  }, [droneOptions, selectedDroneClass]);
  const activeDroneClass =
    selectedDroneOption?.isCompatible
      ? selectedDroneClass
      : recommendedDroneOption?.drone.id ?? selectedDroneClass;
  const activeDroneOption =
    droneOptions.find((option) => option.drone.id === activeDroneClass) ??
    selectedDroneOption ??
    recommendedDroneOption;
  const selectedDrone =
    activeDroneOption?.drone ??
    droneFleet.find((drone) => drone.id === "medium_standard") ??
    droneFleet[0];
  const selectedDroneReady = Boolean(activeDroneOption?.isCompatible);
  const pricingSnapshot = useMemo(() => {
    return calculateSkySendPricing({
      pickupCoordinates: selectedCandidatePoints.pickup?.point ?? null,
      dropoffCoordinates: selectedCandidatePoints.dropoff?.point ?? null,
      distanceKm: routeDistanceKm,
      selectedDroneId: selectedDrone.id,
      dispatchTiming: urgency,
      scheduledAt,
      weightKg: parcelDraft.weightKg,
      dimensionsCm: {
        lengthCm: parcelDraft.lengthCm,
        widthCm: parcelDraft.widthCm,
        heightCm: parcelDraft.heightCm,
      },
      fragilityLevel: parcelDraft.fragilityLevel,
      routeComplexity: coverageSummary.state === "review" ? "review" : "standard",
    });
  }, [
    coverageSummary.state,
    parcelDraft.fragilityLevel,
    parcelDraft.heightCm,
    parcelDraft.lengthCm,
    parcelDraft.weightKg,
    parcelDraft.widthCm,
    routeDistanceKm,
    scheduledAt,
    selectedCandidatePoints.dropoff?.point,
    selectedCandidatePoints.pickup?.point,
    selectedDrone,
    urgency,
  ]);
  const dronePricingById = useMemo(() => {
    return Object.fromEntries(
      droneOptions.map((option) => {
        const result = calculateSkySendPricing({
          pickupCoordinates: selectedCandidatePoints.pickup?.point ?? null,
          dropoffCoordinates: selectedCandidatePoints.dropoff?.point ?? null,
          distanceKm: routeDistanceKm,
          selectedDroneId: option.drone.id,
          dispatchTiming: urgency,
          scheduledAt,
          weightKg: parcelDraft.weightKg,
          dimensionsCm: {
            lengthCm: parcelDraft.lengthCm,
            widthCm: parcelDraft.widthCm,
            heightCm: parcelDraft.heightCm,
          },
          fragilityLevel: parcelDraft.fragilityLevel,
          routeComplexity: coverageSummary.state === "review" ? "review" : "standard",
        });

        return [option.drone.id, result.total.amountMinor] as const;
      }),
    ) as Partial<Record<DroneClass, number>>;
  }, [
    coverageSummary.state,
    droneOptions,
    parcelDraft.fragilityLevel,
    parcelDraft.heightCm,
    parcelDraft.lengthCm,
    parcelDraft.weightKg,
    parcelDraft.widthCm,
    routeDistanceKm,
    scheduledAt,
    selectedCandidatePoints.dropoff?.point,
    selectedCandidatePoints.pickup?.point,
    urgency,
  ]);
  const compatibleDroneOptions = useMemo(
    () => droneOptions.filter((option) => option.isCompatible),
    [droneOptions],
  );
  const unavailableDroneOptions = useMemo(
    () => droneOptions.filter((option) => !option.isCompatible),
    [droneOptions],
  );
  const estimatedPrice = pricingSnapshot.total.amountMinor / 100;
  const parcelReady =
    Boolean(parcelDraft.category) &&
    Boolean(parcelDraft.packaging) &&
    Boolean(parcelDraft.approximateSize) &&
    parcelValidation.isValid;
  const urgencyReady = Boolean(selectedUrgency);
  const scheduleReady = scheduledValidation.isValid;
  const optionsReady = urgencyReady && selectedDroneReady && scheduleReady;
  const routeReady = useMemo(() => {
    return (
      pickupValidation.isEligible &&
      dropoffValidation.isEligible &&
      isCandidatePointEligibleForContinue(selectedCandidatePoints.pickup) &&
      isCandidatePointEligibleForContinue(selectedCandidatePoints.dropoff) &&
      routeAddresses.pickup.address.trim().length >= 8 &&
      routeAddresses.dropoff.address.trim().length >= 8
    );
  }, [
    dropoffValidation.isEligible,
    pickupValidation.isEligible,
    routeAddresses.dropoff.address,
    routeAddresses.pickup.address,
    selectedCandidatePoints.dropoff,
    selectedCandidatePoints.pickup,
  ]);
  const canContinue = useMemo(() => {
    return routeReady && parcelReady && optionsReady;
  }, [optionsReady, parcelReady, routeReady]);

  const pickupSummary = pickupValidation.geocodedAddress?.formattedAddress
    ? pickupValidation.geocodedAddress.formattedAddress
    : routeAddresses.pickup.address.trim() || "Pickup address pending";
  const dropoffSummary = dropoffValidation.geocodedAddress?.formattedAddress
    ? dropoffValidation.geocodedAddress.formattedAddress
    : routeAddresses.dropoff.address.trim() || "Drop-off address pending";
  const reviewSnapshot = useMemo<ReviewDeliverySnapshot>(() => {
    return {
      pickupAddress: pickupSummary,
      pickupPoint: selectedCandidatePoints.pickup,
      dropoffAddress: dropoffSummary,
      dropoffPoint: selectedCandidatePoints.dropoff,
      parcelSummary: `${parcelCategoryLabels[parcelDraft.category]} / ${parcelSizeLabels[
        parcelDraft.approximateSize
      ].toLocaleLowerCase("en-US")} / ${parcelPackagingLabels[
        parcelDraft.packaging
      ].toLocaleLowerCase("en-US")}`,
      parcelContent: parcelDraft.contentDescription.trim() || "No content note provided.",
      estimatedWeightRange: parcelDraft.weightKg
        ? `${parcelDraft.weightKg.toFixed(1)} kg`
        : parcelGuidance.estimatedWeightRange,
      urgencyLabel:
        urgency === "scheduled"
          ? "Scheduled dispatch"
          : `${selectedUrgency?.label ?? "Dispatch"} dispatch`,
      urgencyNote:
        urgency === "scheduled"
          ? scheduledValidation.message
          : selectedUrgency?.note ?? "Choose dispatch timing before confirmation.",
      scheduledLabel: formatScheduledDateTime(scheduledAt),
      recommendedDroneClass: selectedDrone.name,
      droneConfidenceNote: selectedDrone.shortDescription,
      estimatedPriceLabel: formatCurrency(estimatedPrice),
      fallbackNote: getFallbackNote(
        selectedCandidatePoints.pickup,
        selectedCandidatePoints.dropoff,
      ),
      estimatedWindowLabel: `${estimatedWindow.min} to ${estimatedWindow.max} min`,
    };
  }, [
    dropoffSummary,
    estimatedPrice,
    estimatedWindow.max,
    estimatedWindow.min,
    parcelDraft.approximateSize,
    parcelDraft.category,
    parcelDraft.contentDescription,
    parcelDraft.weightKg,
    parcelDraft.packaging,
    parcelGuidance.estimatedWeightRange,
    pickupSummary,
    selectedCandidatePoints.dropoff,
    selectedCandidatePoints.pickup,
    selectedDrone.name,
    selectedDrone.shortDescription,
    selectedUrgency?.label,
    selectedUrgency?.note,
    scheduledAt,
    scheduledValidation.message,
    urgency,
  ]);

  const loadMapAssistedHandoffPoints = useCallback(async (
    field: CreateDeliveryAddressField,
    nextValidation: ReturnType<typeof validateCreateDeliveryAddress>,
    suggestion?: GeoapifyAddressSuggestion | null,
  ) => {
    if (!nextValidation.geocodedAddress) {
      return;
    }

    setIsPlanningHandoffPoints((currentValue) => ({
      ...currentValue,
      [field]: true,
    }));

    try {
      const nextCandidatePoints = await fetchHandoffCandidatePoints({
        field,
        address: nextValidation.geocodedAddress,
        isAddressEligible: nextValidation.isEligible,
        suggestion,
      });

      setCandidatePoints((currentValue) => ({
        ...currentValue,
        [field]: nextCandidatePoints,
      }));
      setSelectedCandidatePoints((currentValue) => {
        const currentSelectedPoint = currentValue[field];
        const retainedSelection = currentSelectedPoint
          ? nextCandidatePoints.find(
              (candidatePoint) => candidatePoint.id === currentSelectedPoint.id,
            ) ?? null
          : null;

        return {
          ...currentValue,
          [field]:
            retainedSelection ?? getDefaultSelectedCandidatePoint(nextCandidatePoints),
        };
      });
    } catch {
      setMapSelectionFeedback({
        tone: "warning",
        title: "Meeting point data limited",
        description:
          "The route remains usable with contextual meeting points. You can continue or choose another nearby point.",
      });
    } finally {
      setIsPlanningHandoffPoints((currentValue) => ({
        ...currentValue,
        [field]: false,
      }));
    }
  }, []);

  const syncResolvedAddress = useCallback((
    field: CreateDeliveryAddressField,
    nextDraft: (typeof routeAddresses)[CreateDeliveryAddressField],
    feedback: MapSelectionFeedback,
    suggestion?: GeoapifyAddressSuggestion | null,
  ) => {
    const nextValidation = validateCreateDeliveryAddress(nextDraft);
    const nextCandidatePoints = nextValidation.geocodedAddress
      ? generateCandidatePointsForAddress(
          field,
          nextValidation.geocodedAddress,
          nextValidation.isEligible,
        )
      : [];

    setRouteAddresses((currentValue) => ({
      ...currentValue,
      [field]: nextDraft,
    }));
    setCandidatePoints((currentValue) => ({
      ...currentValue,
      [field]: nextCandidatePoints,
    }));
    setSelectedCandidatePoints((currentValue) => ({
      ...currentValue,
      [field]: getDefaultSelectedCandidatePoint(nextCandidatePoints),
    }));
    setPendingMapPoint(null);
    setMapSelectionFeedback(feedback);
    void loadMapAssistedHandoffPoints(field, nextValidation, suggestion);
  }, [loadMapAssistedHandoffPoints]);

  const handleAddressChange = useCallback((field: CreateDeliveryAddressField, value: string) => {
    setRouteAddresses((currentValue) => ({
      ...currentValue,
      [field]: {
        ...currentValue[field],
        address: value,
        selectedAddress: null,
      },
    }));
    setCandidatePoints((currentValue) => ({
      ...currentValue,
      [field]: [],
    }));
    setSelectedCandidatePoints((currentValue) => ({
      ...currentValue,
      [field]: null,
    }));
  }, []);

  const handleAddressSelect = useCallback((
    field: CreateDeliveryAddressField,
    suggestion: GeoapifyAddressSuggestion,
  ) => {
    const nextDraft = createDeliveryAddressDraftFromSuggestion(
      routeAddresses[field],
      suggestion,
    );

    syncResolvedAddress(
      field,
      nextDraft,
      {
        tone: "success",
        title:
          field === "pickup" ? "Pickup updated from search" : "Drop-off updated from search",
        description:
          "The selected address is now synced with the route map and coverage validation.",
      },
      suggestion,
    );
  }, [routeAddresses, syncResolvedAddress]);

  const handleSavedPlaceSelect = useCallback((
    field: CreateDeliveryAddressField,
    place: SavedPlace,
  ) => {
    const nextDraft = {
      address: place.address,
      notes: place.notes,
      selectedAddress: {
        formattedAddress: place.address,
        location: place.coordinates,
        city: "Pitesti",
        county: "Arges",
        country: "Romania",
      },
    };
    const nextValidation = validateCreateDeliveryAddress(nextDraft);
    const savedCandidatePoint = candidatePointFromSavedPlace(place);
    const generatedCandidatePoints = nextValidation.geocodedAddress
      ? generateCandidatePointsForAddress(
          field,
          nextValidation.geocodedAddress,
          nextValidation.isEligible,
        )
      : [];
    const nextCandidatePoints = mergeCandidatePoints(
      savedCandidatePoint,
      generatedCandidatePoints,
    );

    setRouteAddresses((currentValue) => ({
      ...currentValue,
      [field]: nextDraft,
    }));
    setCandidatePoints((currentValue) => ({
      ...currentValue,
      [field]: nextCandidatePoints,
    }));
    setSelectedCandidatePoints((currentValue) => ({
      ...currentValue,
      [field]: savedCandidatePoint,
    }));
    setMapSelectionFeedback({
      tone: "success",
      title:
        field === "pickup"
          ? "Pickup filled from saved place"
          : "Drop-off filled from saved place",
      description: "Address, notes and meeting point are ready for this route.",
    });
  }, []);

  const handleNotesChange = useCallback((field: CreateDeliveryAddressField, value: string) => {
    setRouteAddresses((currentValue) => ({
      ...currentValue,
      [field]: {
        ...currentValue[field],
        notes: value,
      },
    }));
  }, []);

  const handleCandidatePointSelect = useCallback((
    field: CreateDeliveryAddressField,
    candidatePointId: string,
  ) => {
    setSelectedCandidatePoints((currentValue) => ({
      ...currentValue,
      [field]:
        candidatePoints[field].find(
          (candidatePoint) => candidatePoint.id === candidatePointId,
        ) ?? null,
    }));
  }, [candidatePoints]);

  const handleParcelChange = useCallback(<K extends keyof CreateDeliveryParcelDraft>(
    field: K,
    value: CreateDeliveryParcelDraft[K],
  ) => {
    setParcelDraft((currentValue) => ({
      ...currentValue,
      [field]: value,
      assistantResult: null,
      valueSource: "manual",
    }));
  }, []);

  const handleOpenAssistant = useCallback(() => {
    setAssistantOpen(true);
  }, []);

  const handleCloseAssistant = useCallback(() => {
    setAssistantOpen(false);
  }, []);

  const handlePickupMapSelectionMode = useCallback(() => {
    setPendingMapPoint(null);
    setMapSelectionMode((currentValue) =>
      currentValue === "pickup" ? null : "pickup",
    );
    setMapSelectionFeedback({
      tone: "info",
      title: "Select pickup point on the map",
      description: "Click the map where the sender will meet the drone.",
    });
  }, []);

  const handleDropoffMapSelectionMode = useCallback(() => {
    setPendingMapPoint(null);
    setMapSelectionMode((currentValue) =>
      currentValue === "dropoff" ? null : "dropoff",
    );
    setMapSelectionFeedback({
      tone: "info",
      title: "Select drop-off point on the map",
      description: "Click the map where the recipient will meet the drone.",
    });
  }, []);

  const handleAddressMapSelect = useCallback((field: CreateDeliveryAddressField) => {
    if (field === "pickup") {
      handlePickupMapSelectionMode();
      return;
    }

    handleDropoffMapSelectionMode();
  }, [handleDropoffMapSelectionMode, handlePickupMapSelectionMode]);

  const handleCloseMapSelection = useCallback(() => {
    setMapSelectionMode(null);
    setPendingMapPoint(null);
    setMapSelectionFeedback(null);
  }, []);

  const handleMapPointSelection = useCallback(async (point: GeoPoint) => {
    if (!mapSelectionMode || isReverseGeocoding) {
      return;
    }

    setPendingMapPoint(point);
    setIsReverseGeocoding(true);
    setMapSelectionFeedback({
      tone: "info",
      title:
        mapSelectionMode === "pickup"
          ? "Preparing pickup point"
          : "Preparing drop-off point",
      description: "SkySend is resolving the selected point into an address.",
    });

    try {
      const suggestion = await fetchGeoapifyReverseGeocodedSuggestion(point);

      if (!suggestion) {
        setMapSelectionFeedback({
          tone: "warning",
          title: "Address not precise enough",
          description:
            "We could not build a reliable address from that map point. Try a nearby street-facing point or use autocomplete.",
        });
        return;
      }

      const activeField = mapSelectionMode;
      const nextDraft = createDeliveryAddressDraftFromGeocodedAddress(
        routeAddresses[activeField],
        suggestion.geocodedAddress,
      );

      syncResolvedAddress(activeField, nextDraft, {
        tone: "success",
        title:
          activeField === "pickup"
            ? "Pickup selected on map"
            : "Drop-off selected on map",
        description:
          "The selected point is ready with nearby meeting points and coverage validation.",
      }, suggestion);
      setMapSelectionMode(null);
      setPendingMapPoint(null);
    } catch {
      setMapSelectionFeedback({
        tone: "destructive",
        title: "Map selection unavailable for a moment",
        description:
          "Reverse geocoding could not complete right now. Try again or use the address search field above.",
      });
    } finally {
      setIsReverseGeocoding(false);
    }
  }, [
    isReverseGeocoding,
    mapSelectionMode,
    routeAddresses,
    syncResolvedAddress,
  ]);

  const handleMapPointPreview = useCallback((point: GeoPoint) => {
    if (!mapSelectionMode || isReverseGeocoding) {
      return;
    }

    setPendingMapPoint(point);
    setMapSelectionFeedback({
      tone: "success",
      title:
        mapSelectionMode === "pickup"
          ? "Pickup point selected"
          : "Drop-off point selected",
      description:
        mapSelectionMode === "pickup"
          ? "Use this pickup point to resolve the address and nearby meeting points."
          : "Use this drop-off point to resolve the address and nearby meeting points.",
    });
  }, [isReverseGeocoding, mapSelectionMode]);

  const handleConfirmMapSelection = useCallback(() => {
    if (!pendingMapPoint) {
      return;
    }

    void handleMapPointSelection(pendingMapPoint);
  }, [handleMapPointSelection, pendingMapPoint]);

  function handleReviewDelivery() {
    if (!canContinue) {
      setFlowStep(!routeReady ? "route" : !parcelReady ? "parcel" : "options");
      setReviewGateMessage(
        "Review opens after the route, parcel and dispatch options are complete.",
      );
      return;
    }

    setReviewGateMessage(null);
    setFlowStep("review");
  }

  function handleEditDetails() {
    setSubmitError(null);
    setFlowStep("options");
  }

  function handleStepBack() {
    setReviewGateMessage(null);

    if (flowStep === "parcel") {
      setFlowStep("route");
      return;
    }

    if (flowStep === "options") {
      setFlowStep("parcel");
      return;
    }

    if (flowStep === "review") {
      setFlowStep("options");
    }
  }

  function handleStepContinue() {
    setReviewGateMessage(null);

    if (flowStep === "route") {
      if (!routeReady) {
        setReviewGateMessage(
          "Confirm pickup, drop-off and selected meeting points before moving to parcel details.",
        );
        return;
      }

      setFlowStep("parcel");
      return;
    }

    if (flowStep === "parcel") {
      if (!parcelReady) {
        setReviewGateMessage(
          "Complete the parcel profile before moving to drone and dispatch options.",
        );
        return;
      }

      setFlowStep("options");
      return;
    }

    if (flowStep === "options") {
      handleReviewDelivery();
    }
  }

  function buildCreateDeliveryPayload(): CreateDeliveryPayload | null {
    const pickupAddressPayload = toCreateDeliveryAddressPayload(
      routeAddresses.pickup,
    );
    const dropoffAddressPayload = toCreateDeliveryAddressPayload(
      routeAddresses.dropoff,
    );
    const selectedPickupPointPayload = toCreateDeliverySelectedPointPayload(
      selectedCandidatePoints.pickup,
    );
    const selectedDropoffPointPayload = toCreateDeliverySelectedPointPayload(
      selectedCandidatePoints.dropoff,
    );

    if (
      !pickupAddressPayload ||
      !dropoffAddressPayload ||
      !selectedPickupPointPayload ||
      !selectedDropoffPointPayload
    ) {
      return null;
    }

    return {
      userId: user?.id ?? null,
      pickupAddress: pickupAddressPayload,
      dropoffAddress: dropoffAddressPayload,
      selectedPickupPoint: selectedPickupPointPayload,
      selectedDropoffPoint: selectedDropoffPointPayload,
      parcel: {
        ...parcelDraft,
        estimatedWeightRange: parcelDraft.weightKg
          ? `${parcelDraft.weightKg.toFixed(1)} kg`
          : parcelGuidance.estimatedWeightRange,
        recommendedDroneClass: selectedDrone.id,
      },
      urgency,
      scheduledAt,
      recommendedDroneClass: selectedDrone.id,
      estimatedPrice: {
        amountMinor: pricingSnapshot.total.amountMinor,
        currency: "RON",
      },
      pricingSnapshot,
      estimatedEcoMetrics: {
        estimatedCo2SavedGrams: 0,
        estimatedRoadDistanceSavedKm: 0,
        estimatedEnergyUseKwh: 0,
      },
      estimatedEta: {
        minMinutes: estimatedWindow.min,
        maxMinutes: estimatedWindow.max,
      },
      coverageStatus: coverageSummary.state,
      coverageSummary,
      createdAt: new Date().toISOString(),
    };
  }

  async function handleConfirmDelivery() {
    if (!canContinue || isSubmittingOrder) {
      setSubmitError(
        "The delivery cannot be confirmed until the review data is complete.",
      );
      return;
    }

    const payload = buildCreateDeliveryPayload();

    if (!payload) {
      setSubmitError(
        "Some route details are missing. Go back and refresh the selected addresses or meeting points.",
      );
      return;
    }

    setIsSubmittingOrder(true);
    setSubmitError(null);

    try {
      const createdOrder = await submitCreateDeliveryMock(payload);
      const notificationContext = {
        userId: user?.id ?? null,
        email: user?.primaryEmailAddress?.emailAddress ?? null,
      };

      notifyOrderPlaced(createdOrder, notificationContext);
      notifyTrackingAvailable(createdOrder, notificationContext);

      router.push(`/client/checkout/${createdOrder.id}`);
    } catch {
      setSubmitError(
        "SkySend could not prepare the order right now. No payment was started.",
      );
    } finally {
      setIsSubmittingOrder(false);
    }
  }

  const mapMarkers = useMemo<readonly MapMarkerDefinition[]>(
    () => {
      const nextMarkers: MapMarkerDefinition[] = [
        {
          id: "skysend-hub",
          point: activeHub.address.location,
          label: "SkySend Pitesti Hub",
          description: "Drone dispatch and locker preparation hub",
          tone: "primary",
        },
      ];

      if (pickupValidation.geocodedAddress) {
        nextMarkers.push({
          id: "pickup",
          point: pickupValidation.geocodedAddress.location,
          label: "Pickup point",
          description: routeAddresses.pickup.address.trim() || "Pickup point",
          tone: getMarkerToneForAddress(pickupValidation.state, "primary"),
          emphasized: true,
        });
      }

      candidatePoints.pickup.forEach((candidatePoint) => {
        nextMarkers.push({
          id: candidatePoint.id,
          point: candidatePoint.point,
          label:
            candidatePoint.recommendationState === "recommended"
              ? "Recommended pickup meeting point"
              : "Pickup meeting point",
          description: candidatePoint.description,
          tone: getMarkerToneForCandidatePoint(candidatePoint, "primary"),
          emphasized: selectedCandidatePoints.pickup?.id === candidatePoint.id,
          variant: getMarkerVariantForCandidatePoint(candidatePoint),
        });
      });

      if (dropoffValidation.geocodedAddress) {
        nextMarkers.push({
          id: "dropoff",
          point: dropoffValidation.geocodedAddress.location,
          label: "Drop-off point",
          description: routeAddresses.dropoff.address.trim() || "Drop-off point",
          tone: getMarkerToneForAddress(dropoffValidation.state, "success"),
          emphasized: true,
        });
      }

      candidatePoints.dropoff.forEach((candidatePoint) => {
        nextMarkers.push({
          id: candidatePoint.id,
          point: candidatePoint.point,
          label:
            candidatePoint.recommendationState === "recommended"
              ? "Recommended drop-off meeting point"
              : "Drop-off meeting point",
          description: candidatePoint.description,
          tone: getMarkerToneForCandidatePoint(candidatePoint, "success"),
          emphasized: selectedCandidatePoints.dropoff?.id === candidatePoint.id,
          variant: getMarkerVariantForCandidatePoint(candidatePoint),
        });
      });

      return nextMarkers;
    },
    [
      candidatePoints.dropoff,
      candidatePoints.pickup,
      dropoffValidation.geocodedAddress,
      dropoffValidation.state,
      pickupValidation.geocodedAddress,
      pickupValidation.state,
      routeAddresses.dropoff.address,
      routeAddresses.pickup.address,
      selectedCandidatePoints.dropoff,
      selectedCandidatePoints.pickup,
    ],
  );
  const mapViewport = useMemo(() => {
    if (pendingMapPoint) {
      return {
        center: pendingMapPoint,
        zoom: 15,
      };
    }

    return getMarkerDrivenViewport(mapMarkers);
  }, [mapMarkers, pendingMapPoint]);
  const routeMapLines = useMemo<readonly MapLineDefinition[]>(() => {
    const pickupPoint =
      selectedCandidatePoints.pickup?.point ??
      pickupValidation.geocodedAddress?.location;
    const dropoffPoint =
      selectedCandidatePoints.dropoff?.point ??
      dropoffValidation.geocodedAddress?.location;
    const nextLines: MapLineDefinition[] = [];

    if (pickupPoint) {
      nextLines.push({
        id: "hub-to-pickup-route",
        data: toMapLineFeatureCollection([
          activeHub.address.location,
          pickupPoint,
        ]),
        lineColor: "#8EA3B3",
        lineOpacity: 0.34,
        lineWidth: 2,
        lineDasharray: [1.5, 1.7],
      });
    }

    if (pickupPoint && dropoffPoint) {
      nextLines.push({
        id: "pickup-to-dropoff-route",
        data: toMapLineFeatureCollection([pickupPoint, dropoffPoint]),
        lineColor: "#20E7D5",
        lineOpacity: 0.68,
        lineWidth: 3,
      });
    }

    return nextLines;
  }, [
    dropoffValidation.geocodedAddress?.location,
    pickupValidation.geocodedAddress?.location,
    selectedCandidatePoints.dropoff?.point,
    selectedCandidatePoints.pickup?.point,
  ]);
  const selectedRoutePointCount =
    Number(Boolean(pickupValidation.geocodedAddress)) +
    Number(Boolean(dropoffValidation.geocodedAddress));
  const mapOverlayContent = useMemo(
    () => (
      <div className="flex flex-wrap justify-end gap-2">
        <StatusBadge
            label={
              coverageSummary.state === "outside"
                ? "Outside coverage"
                : coverageSummary.state === "review"
                  ? "Coverage review"
                  : "Pite\u0219ti service area"
            }
            tone={coverageSummary.tone}
            className="border-border/70 bg-background/80 px-3 py-1.5 text-[0.7rem] shadow-[var(--elevation-soft)] backdrop-blur"
          />
        <StatusBadge
            label={
              isReverseGeocoding
                ? "Resolving address"
                : selectedRoutePointCount === 2
                  ? "Route ready"
                  : selectedRoutePointCount === 1
                    ? "Add second point"
                    : "Choose route"
            }
            tone="info"
            className="border-border/70 bg-background/80 px-3 py-1.5 text-[0.7rem] shadow-[var(--elevation-soft)] backdrop-blur"
          />
      </div>
    ),
    [
      coverageSummary.state,
      coverageSummary.tone,
      isReverseGeocoding,
      selectedRoutePointCount,
    ],
  );
  const assistantPanelKey = useMemo(
    () =>
      [
        parcelDraft.category,
        parcelDraft.packaging,
        parcelDraft.approximateSize,
        parcelDraft.contentDescription,
      ].join("|"),
    [
      parcelDraft.approximateSize,
      parcelDraft.category,
      parcelDraft.contentDescription,
      parcelDraft.packaging,
    ],
  );
  const assistantInitialInput = useMemo(
    () => toParcelAssistantInput(parcelDraft),
    [parcelDraft],
  );
  const handleApplyAssistant = useCallback((
    input: ParcelAssistantInput,
    result: ParcelAssistantResult,
  ) => {
    setParcelDraft((currentValue) =>
      fromParcelAssistantInput(input, result, currentValue),
    );
    setSelectedDroneClass(result.suggestedDroneClass);
  }, []);

  const visibleStepId = flowStep;
  const visibleStepIndex = flowSteps.findIndex((step) => step.id === visibleStepId);
  const stepper = (
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      {flowSteps.map((step, index) => {
        const isCurrent = step.id === visibleStepId;
        const isCompleted = index < visibleStepIndex;

        return (
          <div
            key={step.id}
            className={cn(
              "rounded-[calc(var(--radius)+0.25rem)] border p-3 transition-colors",
              isCurrent
                ? "border-primary/45 bg-primary/10 ring-4 ring-ring"
                : isCompleted
                  ? "border-primary/25 bg-secondary/65"
                  : "border-border/80 bg-secondary/35",
            )}
          >
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-xl border text-xs font-semibold",
                  isCurrent || isCompleted
                    ? "border-primary/40 bg-primary text-primary-foreground"
                    : "border-border/80 bg-card text-muted-foreground",
                )}
              >
                {index + 1}
              </span>
              <p className="text-sm font-medium text-foreground">{step.label}</p>
            </div>
            <p className="mt-2 hidden text-xs leading-5 text-muted-foreground xl:block">
              {step.description}
            </p>
          </div>
        );
      })}
    </div>
  );
  const compactRouteStepper = (
    <div className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-border/70 bg-background/82 p-1 shadow-[var(--elevation-soft)] backdrop-blur-md">
      {flowSteps.map((step, index) => {
        const isCurrent = step.id === visibleStepId;
        const isCompleted = index < visibleStepIndex;

        return (
          <div
            key={step.id}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium transition-colors",
              isCurrent
                ? "bg-primary text-primary-foreground"
                : isCompleted
                  ? "bg-primary/10 text-foreground"
                  : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-5 items-center justify-center rounded-full border text-[0.68rem]",
                isCurrent
                  ? "border-primary-foreground/35"
                  : isCompleted
                    ? "border-primary/35 text-primary"
                    : "border-border/80",
              )}
            >
              {index + 1}
            </span>
            <span>{step.label}</span>
          </div>
        );
      })}
    </div>
  );

  const routeActions = (
    <div className="flex flex-col-reverse gap-3 border-t border-border/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
      <AppButton asChild variant="outline" size="lg" className="w-full sm:w-fit">
        <Link href="/client">Back</Link>
      </AppButton>
      <AppButton
        type="button"
        size="lg"
        className="w-full sm:w-fit"
        disabled={!routeReady}
        onClick={handleStepContinue}
      >
        Continue
        <ArrowRight className="size-4" />
      </AppButton>
    </div>
  );

  const parcelActions = (
    <div className="sticky bottom-0 z-20 flex flex-col-reverse gap-3 border-t border-border/80 bg-background/95 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:rounded-[calc(var(--radius)+0.5rem)] sm:border sm:bg-secondary/30 sm:px-5">
      <AppButton
        type="button"
        variant="outline"
        size="lg"
        className="w-full sm:w-fit"
        onClick={handleStepBack}
      >
        Back
      </AppButton>
      <AppButton
        type="button"
        size="lg"
        className="w-full sm:w-fit"
        disabled={!parcelReady}
        onClick={handleStepContinue}
      >
        Continue
        <ArrowRight className="size-4" />
      </AppButton>
    </div>
  );

  const optionsActions = (
    <div className="sticky bottom-0 z-20 flex flex-col-reverse gap-3 border-t border-border/80 bg-background/95 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:rounded-[calc(var(--radius)+0.5rem)] sm:border sm:bg-secondary/30 sm:px-5">
      <AppButton
        type="button"
        variant="outline"
        size="lg"
        className="w-full sm:w-fit"
        onClick={handleStepBack}
      >
        Back
      </AppButton>
      <AppButton
        type="button"
        size="lg"
        className="w-full sm:w-fit"
        disabled={!canContinue}
        onClick={handleStepContinue}
      >
        Review delivery
        <ArrowRight className="size-4" />
      </AppButton>
    </div>
  );

  if (flowStep === "review" && canContinue) {
    return (
      <section className="app-container flex flex-col gap-6">
        <PageHeader
          eyebrow="Review & Payment"
          title="Review & payment"
          description="Check the route, parcel, drone, timing and price before opening secure payment."
        />

        {stepper}

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
          <div className="grid gap-6">
            <Card className="rounded-[calc(var(--radius)+0.75rem)]">
              <CardContent className="grid gap-5 p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="grid gap-2">
                    <p className="type-caption">Route</p>
                    <h2 className="font-heading text-2xl leading-tight tracking-tight text-foreground">
                      Pickup to drop-off
                    </h2>
                  </div>
                  <StatusBadge label={coverageSummary.title} tone={coverageSummary.tone} />
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {[
                    {
                      label: "Pickup",
                      address: reviewSnapshot.pickupAddress,
                      point: reviewSnapshot.pickupPoint,
                      icon: MapPinned,
                    },
                    {
                      label: "Drop-off",
                      address: reviewSnapshot.dropoffAddress,
                      point: reviewSnapshot.dropoffPoint,
                      icon: MoveRight,
                    },
                  ].map((item) => {
                    const Icon = item.icon;

                    return (
                      <div
                        key={item.label}
                        className="rounded-[calc(var(--radius)+0.5rem)] border border-border/80 bg-secondary/45 p-4"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <Icon className="size-4 text-foreground" />
                            <p className="font-medium text-foreground">{item.label}</p>
                          </div>
                          <StatusBadge
                            label={
                              item.point
                                ? candidatePointRecommendationLabels[
                                    item.point.recommendationState
                                  ]
                                : "Missing"
                            }
                            tone={getCandidateSelectionTone(item.point)}
                          />
                        </div>
                        <div className="mt-4 grid gap-3 text-sm leading-6">
                          <div>
                            <p className="text-muted-foreground">Address</p>
                            <p className="font-medium text-foreground">{item.address}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Meeting point</p>
                            <p className="font-medium text-foreground">
                              {item.point
                                ? item.point.recommendationState === "recommended"
                                  ? "Recommended meeting point"
                                  : reviewMeetingPointTypeLabels[item.point.type]
                                : "No point selected"}
                            </p>
                            <p className="mt-1 text-muted-foreground">
                              {item.point
                                ? `${reviewMeetingPointTypeLabels[item.point.type]} / ${item.point.description}`
                                : "Select a meeting point before confirming."}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <StatusBadge
                              label={formatPointCoordinates(item.point)}
                              tone="info"
                            />
                            {item.point ? (
                              <StatusBadge
                                label={`${item.point.distanceFromOriginMeters} m from address`}
                                tone="neutral"
                              />
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
              <Card className="rounded-[calc(var(--radius)+0.75rem)]">
                <CardContent className="grid gap-5 p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Package2 className="size-4 text-foreground" />
                      <p className="font-medium text-foreground">Parcel</p>
                    </div>
                    <StatusBadge label="Ready" tone="success" />
                  </div>
                  <div className="grid gap-3 text-sm leading-6">
                    <div>
                      <p className="text-muted-foreground">Details</p>
                      <p className="font-medium text-foreground">
                        {reviewSnapshot.parcelSummary}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Contents</p>
                      <p className="text-foreground">{reviewSnapshot.parcelContent}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Estimated weight range</p>
                      <p className="font-medium text-foreground">
                        {reviewSnapshot.estimatedWeightRange}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-[calc(var(--radius)+0.75rem)]">
                <CardContent className="grid gap-5 p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Zap className="size-4 text-foreground" />
                      <p className="font-medium text-foreground">Dispatch</p>
                    </div>
                    <StatusBadge label={reviewSnapshot.urgencyLabel} tone="success" />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-sm text-muted-foreground">Urgency</p>
                      <p className="mt-1 font-medium text-foreground">
                        {reviewSnapshot.urgencyLabel}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">
                        {reviewSnapshot.urgencyNote}
                      </p>
                    </div>
                    {reviewSnapshot.scheduledLabel ? (
                      <div>
                        <p className="text-sm text-muted-foreground">Scheduled for</p>
                        <p className="mt-1 font-medium text-foreground">
                          {reviewSnapshot.scheduledLabel}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-muted-foreground">
                          Payment keeps this delivery reserved for the selected delivery window.
                        </p>
                      </div>
                    ) : null}
                    <div>
                      <p className="text-sm text-muted-foreground">Drone model</p>
                      <p className="mt-1 font-medium text-foreground">
                        {reviewSnapshot.recommendedDroneClass}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">
                        {reviewSnapshot.droneConfidenceNote}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="rounded-[calc(var(--radius)+0.75rem)]">
              <CardContent className="grid gap-5 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CircleAlert className="size-4 text-foreground" />
                    <p className="font-medium text-foreground">Fallback preference</p>
                  </div>
                  <StatusBadge label="Default rule" tone="info" />
                </div>
                <p className="text-sm leading-7 text-muted-foreground">
                  {reviewSnapshot.fallbackNote}
                </p>
              </CardContent>
            </Card>
          </div>

          <aside className="grid gap-4 xl:sticky xl:top-8">
            <Card className="rounded-[calc(var(--radius)+0.75rem)]">
              <CardContent className="grid gap-5 p-5">
                <div className="grid gap-1">
                  <p className="type-caption">Payment</p>
                  <p className="font-heading text-4xl leading-none tracking-tight text-foreground">
                    {reviewSnapshot.estimatedPriceLabel}
                  </p>
                  <p className="text-sm leading-6 text-muted-foreground">
                    This is the same total used for secure checkout.
                  </p>
                </div>

                <div className="grid gap-3">
                  <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-4">
                    <div className="flex items-center gap-3">
                      <Clock3 className="size-4 text-foreground" />
                      <p className="font-medium text-foreground">Window</p>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {reviewSnapshot.estimatedWindowLabel}
                    </p>
                  </div>
                </div>

                <div className="grid gap-2 rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-4">
                  <p className="font-medium text-foreground">Pricing breakdown</p>
                  {[
                    ...pricingSnapshot.breakdown.map((item) => [
                      item.label,
                      item.amount.amountMinor,
                    ] as const),
                    ["Total", pricingSnapshot.total.amountMinor] as const,
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-4 text-sm"
                    >
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium text-foreground">
                        {formatCurrency(Number(value) / 100)}
                      </span>
                    </div>
                  ))}
                </div>

                {submitError ? (
                  <div className="rounded-[calc(var(--radius)+0.375rem)] border border-destructive/25 bg-destructive/5 p-4">
                    <div className="flex items-start gap-3">
                      <CircleAlert className="mt-0.5 size-4 text-destructive" />
                      <div className="grid gap-1">
                        <p className="font-medium text-foreground">
                          Submit needs attention
                        </p>
                        <p className="text-sm leading-6 text-muted-foreground">
                          {submitError}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="grid gap-3">
                  <AppButton
                    type="button"
                    size="lg"
                    disabled={isSubmittingOrder}
                    onClick={handleConfirmDelivery}
                  >
                    {isSubmittingOrder ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : null}
                    {isSubmittingOrder ? "Preparing order" : "Confirm and pay"}
                    {!isSubmittingOrder ? <ArrowRight className="size-4" /> : null}
                  </AppButton>
                  <AppButton
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={isSubmittingOrder}
                    onClick={handleEditDetails}
                  >
                    <ArrowLeft className="size-4" />
                    Back
                  </AppButton>
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>
      </section>
    );
  }

  return (
    <>
      <section
        className={
          flowStep === "route"
            ? "-mx-4 -mb-4 -mt-6 sm:-mx-6 lg:-mx-8 lg:-mb-6"
            : "app-container flex flex-col gap-6"
        }
      >
        {flowStep !== "route" ? (
          <PageHeader
            eyebrow="Create delivery"
            title="Start a new order inside the active Pitesti service flow."
            description="Set the route, parcel and timing before checkout and live mission dispatch."
          />
        ) : null}

        {flowStep !== "route" ? stepper : null}

        {flowStep !== "route" && reviewGateMessage ? (
          <div className="rounded-[calc(var(--radius)+0.5rem)] border border-border/80 bg-secondary/45 p-4">
            <div className="flex items-start gap-3">
              <CircleAlert className="mt-0.5 size-4 text-foreground" />
              <div className="grid gap-1">
                <p className="font-medium text-foreground">Review is not ready yet</p>
                <p className="text-sm leading-6 text-muted-foreground">
                  {reviewGateMessage}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {flowStep !== "route" && repeatPrefill ? (
          <div className="rounded-[calc(var(--radius)+0.5rem)] border border-primary/30 bg-primary/10 p-4">
            <div className="flex items-start gap-3">
              <Clock3 className="mt-0.5 size-4 text-foreground" />
              <div className="grid gap-1">
                <p className="font-medium text-foreground">Repeat delivery</p>
                <p className="text-sm leading-6 text-muted-foreground">
                  Use previous route and parcel details. Updated price will be
                  calculated before payment.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <div className={flowStep === "route" ? "grid" : "grid gap-6"}>
          <div className={flowStep === "route" ? "grid" : "grid gap-6"}>
            {flowStep === "route" ? (
              <div className="relative isolate min-h-[calc(100dvh-7.5rem)] overflow-hidden border-y border-border/70 bg-card shadow-[var(--elevation-panel)] sm:min-h-[calc(100dvh-8rem)] lg:min-h-[calc(100dvh-8.5rem)]">
                <LazyMapContainer
                  className="map-surface--premium absolute inset-0 h-full min-h-full rounded-none border-0 shadow-none"
                  ariaLabel="Create delivery route map"
                  center={mapViewport.center}
                  zoom={mapViewport.zoom}
                  interactive
                  showNavigation={false}
                  selectionMode={mapSelectionMode ?? "preview"}
                  markers={mapMarkers}
                  lines={routeMapLines}
                  selectedPoint={pendingMapPoint}
                  onPointSelect={mapSelectionMode ? handleMapPointPreview : undefined}
                  overlays={serviceAreaOverlays}
                />

                <div className="pointer-events-none absolute left-3 right-3 top-3 z-20 flex justify-start sm:left-4 sm:right-auto">
                  <div className="pointer-events-auto max-w-full">
                    {compactRouteStepper}
                  </div>
                </div>

                <div className="pointer-events-none absolute right-4 top-4 z-20 hidden justify-end lg:flex">
                  <div className="pointer-events-auto">{mapOverlayContent}</div>
                </div>

                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 max-h-[82%] overflow-y-auto p-3 sm:p-4 lg:inset-y-20 lg:left-5 lg:right-auto lg:bottom-5 lg:max-h-[calc(100%-6.25rem)] lg:w-[28rem] lg:p-0 xl:w-[29.5rem]">
                  <div className="pointer-events-auto rounded-t-[1.5rem] border border-border/80 bg-background/88 p-4 shadow-[var(--elevation-panel)] backdrop-blur-md sm:rounded-[1.5rem] sm:p-4 lg:bg-background/82">
                    <div className="mb-4 grid gap-2">
                      <div>
                        <h2 className="font-heading text-2xl tracking-tight text-foreground">
                          Start a drone delivery
                        </h2>
                        <p className="mt-1 text-sm leading-6 text-muted-foreground">
                          Search or pin both points inside the active city area.
                        </p>
                      </div>
                    </div>

                    {mapSelectionMode && mapSelectionFeedback ? (
                      <div className="mb-4 rounded-[calc(var(--radius)+0.375rem)] border border-primary/25 bg-primary/10 px-4 py-3">
                        <div className="flex items-start gap-3">
                          {isReverseGeocoding ? (
                            <LoaderCircle className="mt-0.5 size-4 animate-spin text-foreground" />
                          ) : (
                            <MapPinned className="mt-0.5 size-4 text-foreground" />
                          )}
                          <div className="grid gap-1">
                            <p className="font-medium text-foreground">
                              {mapSelectionFeedback.title}
                            </p>
                            <p className="text-sm leading-6 text-muted-foreground">
                              {mapSelectionFeedback.description}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <AppButton
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full sm:w-fit"
                            onClick={handleCloseMapSelection}
                          >
                            Cancel
                          </AppButton>
                          <AppButton
                            type="button"
                            size="sm"
                            className="w-full sm:w-fit"
                            disabled={!pendingMapPoint || isReverseGeocoding}
                            onClick={handleConfirmMapSelection}
                          >
                            {mapSelectionMode === "pickup"
                              ? "Use this pickup point"
                              : "Use this drop-off point"}
                          </AppButton>
                        </div>
                      </div>
                    ) : null}

                    <CreateDeliveryAddressSection
                      pickup={routeAddresses.pickup}
                      dropoff={routeAddresses.dropoff}
                      pickupValidation={pickupValidation}
                      dropoffValidation={dropoffValidation}
                      coverageSummary={coverageSummary}
                      pickupCandidatePoints={candidatePoints.pickup}
                      dropoffCandidatePoints={candidatePoints.dropoff}
                      isPlanningPickupHandoffPoints={isPlanningHandoffPoints.pickup}
                      isPlanningDropoffHandoffPoints={isPlanningHandoffPoints.dropoff}
                      selectedPickupCandidatePointId={selectedCandidatePoints.pickup?.id ?? null}
                      selectedDropoffCandidatePointId={
                        selectedCandidatePoints.dropoff?.id ?? null
                      }
                      activeMapSelectionMode={mapSelectionMode}
                      savedPlaces={savedPlaces}
                      recentPlaces={recentPlaces}
                      onAddressChange={handleAddressChange}
                      onAddressSelect={handleAddressSelect}
                      onSavedPlaceSelect={handleSavedPlaceSelect}
                      onNotesChange={handleNotesChange}
                      onCandidatePointSelect={handleCandidatePointSelect}
                      onMapSelect={handleAddressMapSelect}
                    />

                    <div className="mt-4">{routeActions}</div>
                  </div>
                </div>
              </div>
            ) : null}

            {flowStep === "parcel" ? (
              <>
                <SectionCard
                  eyebrow="Parcel"
                  title="Parcel details"
                  description="Enter parcel details manually or use the assistant to prefill weight, handling and drone fit."
                >
                  <CreateDeliveryParcelSection
                    parcel={parcelDraft}
                    guidance={parcelGuidance}
                    onChange={handleParcelChange}
                    onOpenAssistant={handleOpenAssistant}
                  />
                </SectionCard>
                {parcelActions}
              </>
            ) : null}

            {flowStep === "options" ? (
              <div className="grid gap-5">
                <SectionCard
                  eyebrow="Dispatch"
                  title="When should the drone leave?"
                  description="Choose the timing first. Price and review readiness update from this selection."
                >
                  <div className="grid gap-3 md:grid-cols-3">
                    {urgencyOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setUrgency(option.value)}
                        className={cn(
                          "rounded-[calc(var(--radius)+0.5rem)] border px-4 py-3 text-left transition-[border-color,background-color,box-shadow]",
                          urgency === option.value
                            ? "border-primary/55 bg-primary/10 shadow-[var(--elevation-card)] ring-4 ring-ring"
                            : "border-border/80 bg-secondary/35 hover:border-primary/30 hover:bg-secondary/55",
                        )}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="font-medium text-foreground">{option.label}</p>
                          {urgency === option.value ? (
                            <StatusBadge label="Selected" tone="info" />
                          ) : null}
                        </div>
                        <p className="mt-2 text-sm leading-6 text-muted-foreground">
                          {option.note}
                        </p>
                      </button>
                    ))}
                  </div>

                  {urgency === "scheduled" ? (
                    <div className="mt-4 grid gap-4 rounded-[calc(var(--radius)+0.5rem)] border border-border/80 bg-background p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                      <label className="grid gap-2">
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                          Delivery date
                        </span>
                        <input
                          type="date"
                          min={scheduledBounds.minDate}
                          max={scheduledBounds.maxDate}
                          value={scheduledDate}
                          onChange={(event) => setScheduledDate(event.target.value)}
                          className="h-12 rounded-2xl border border-input bg-card px-4 text-sm outline-none transition-[border-color,box-shadow] focus-visible:border-primary/15 focus-visible:ring-4 focus-visible:ring-ring"
                        />
                      </label>

                      <label className="grid gap-2">
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                          Delivery time
                        </span>
                        <input
                          type="time"
                          value={scheduledTime}
                          onChange={(event) => setScheduledTime(event.target.value)}
                          className="h-12 rounded-2xl border border-input bg-card px-4 text-sm outline-none transition-[border-color,box-shadow] focus-visible:border-primary/15 focus-visible:ring-4 focus-visible:ring-ring"
                        />
                      </label>

                      <div className="grid gap-2 md:col-span-2">
                        <div className="flex flex-wrap gap-2">
                          {[1, 2, 3].map((offset) => {
                            const slot = new Date(scheduledBounds.min);
                            slot.setDate(slot.getDate() + offset);
                            slot.setHours(offset === 1 ? 10 : offset === 2 ? 14 : 18, 0, 0, 0);

                            return (
                              <AppButton
                                key={offset}
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => {
                                  setScheduledDate(toDateInputValue(slot));
                                  setScheduledTime(toTimeInputValue(slot));
                                }}
                              >
                                {new Intl.DateTimeFormat("ro-RO", {
                                  weekday: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                }).format(slot)}
                              </AppButton>
                            );
                          })}
                        </div>
                        <p className="text-sm leading-6 text-muted-foreground">
                          {scheduledValidation.message}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </SectionCard>

                {activeDroneOption ? (
                  <div className="rounded-[calc(var(--radius)+0.875rem)] border border-border/80 bg-card p-4 shadow-[var(--elevation-card)] sm:p-5">
                    <div className="grid gap-6 xl:grid-cols-[minmax(20rem,0.42fr)_minmax(0,1fr)] xl:items-center">
                      <DroneModelImage
                        drone={activeDroneOption.drone}
                        priority
                        className="w-full"
                      />

                      <div className="grid min-w-0 gap-6">
                        <div className="grid gap-3">
                          <StatusBadge
                            label={
                              activeDroneOption.isRecommended
                                ? "Recommended"
                                : "Selected"
                            }
                            tone="info"
                            className="w-fit"
                          />

                          <p className="text-sm text-muted-foreground">
                            {droneCategoryLabels[activeDroneOption.drone.category]}
                          </p>
                          <h3 className="font-heading text-3xl tracking-tight text-foreground sm:text-4xl">
                            {activeDroneOption.drone.name}
                          </h3>
                          <p className="max-w-2xl text-sm leading-7 text-muted-foreground">
                            {activeDroneOption.drone.shortDescription}
                          </p>
                        </div>

                        <div className="grid gap-5">
                          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                            <div>
                              <p className="text-sm text-muted-foreground">
                                Estimated price
                              </p>
                              <p className="mt-1 font-heading text-3xl tracking-tight text-foreground">
                                {formatCurrencyMinor(
                                  dronePricingById[activeDroneOption.drone.id] ??
                                    pricingSnapshot.total.amountMinor,
                                )}
                              </p>
                            </div>
                            {!activeDroneOption.isRecommended && recommendedDroneOption ? (
                              <div className="grid gap-2 sm:justify-items-end">
                                <p className="text-xs leading-5 text-muted-foreground">
                                  Recommended alternative: {recommendedDroneOption.drone.name}
                                </p>
                                <AppButton
                                  type="button"
                                  variant="outline"
                                  onClick={() =>
                                    setSelectedDroneClass(recommendedDroneOption.drone.id)
                                  }
                                >
                                  Select recommended
                                </AppButton>
                              </div>
                            ) : null}
                          </div>

                          <DroneMetricGrid
                            metrics={[
                              {
                                label: "Payload",
                                value: `${activeDroneOption.drone.maxPayloadKg} kg`,
                              },
                              {
                                label: "Speed",
                                value: `${activeDroneOption.drone.averageSpeedKmh} km/h`,
                              },
                              {
                                label: "Range",
                                value: `${activeDroneOption.drone.rangeKm} km`,
                              },
                              {
                                label: "Locker",
                                value: formatLockerSize(activeDroneOption.drone.lockerSize),
                              },
                            ]}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}

                <SectionCard
                  eyebrow="Compatible Drones"
                  title="Available alternatives"
                  description="Choose another compatible model if speed, payload or price matters more for this order."
                >
                  <div className="grid gap-3">
                    {compatibleDroneOptions.map((option) => {
                      const isSelected = activeDroneClass === option.drone.id;

                      return (
                        <article
                          key={option.drone.id}
                          className={cn(
                            "grid gap-4 rounded-[calc(var(--radius)+0.5rem)] border p-4 transition-[border-color,background-color,box-shadow] lg:grid-cols-[9rem_minmax(0,1fr)_minmax(8rem,auto)] lg:items-center",
                            isSelected
                              ? "border-primary/70 bg-primary/10 shadow-[var(--elevation-card)] ring-4 ring-ring"
                              : "border-border/80 bg-secondary/35 hover:border-primary/35 hover:bg-secondary/55",
                          )}
                        >
                          <DroneModelImage
                            drone={option.drone}
                            className="max-w-[12rem] rounded-[calc(var(--radius)+0.25rem)] lg:max-w-none"
                          />

                          <div className="grid min-w-0 gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-heading text-xl tracking-tight text-foreground">
                                  {option.drone.name}
                                </p>
                                {option.isRecommended ? (
                                  <StatusBadge
                                    label="Recommended"
                                    tone="info"
                                    className="px-2 py-1 text-[0.68rem]"
                                  />
                                ) : null}
                                {isSelected ? (
                                  <StatusBadge
                                    label="Selected"
                                    tone="success"
                                    className="px-2 py-1 text-[0.68rem]"
                                  />
                                ) : null}
                              </div>
                              <p className="mt-1 text-sm text-muted-foreground">
                                {droneCategoryLabels[option.drone.category]}
                              </p>
                            </div>

                            <p className="text-sm leading-6 text-muted-foreground">
                              Best for {getShortBestFor(option.drone).toLowerCase()}.
                            </p>

                            <DroneCompactMetricRow
                              metrics={[
                                {
                                  label: "Payload",
                                  value: `${option.drone.maxPayloadKg} kg`,
                                },
                                {
                                  label: "Speed",
                                  value: `${option.drone.averageSpeedKmh} km/h`,
                                },
                                {
                                  label: "Range",
                                  value: `${option.drone.rangeKm} km`,
                                },
                              ]}
                            />
                          </div>

                          <div className="grid gap-3 lg:justify-items-end">
                            <div className="lg:text-right">
                              <p className="text-xs text-muted-foreground">
                                Estimated price
                              </p>
                              <p className="mt-1 font-heading text-2xl tracking-tight text-foreground">
                                {formatCurrencyMinor(
                                  dronePricingById[option.drone.id] ??
                                    pricingSnapshot.total.amountMinor,
                                )}
                              </p>
                            </div>
                            <AppButton
                              type="button"
                              variant={isSelected ? "default" : "outline"}
                              className="w-full lg:w-fit"
                              onClick={() => setSelectedDroneClass(option.drone.id)}
                            >
                              {isSelected ? "Selected" : "Select drone"}
                            </AppButton>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </SectionCard>

                {unavailableDroneOptions.length ? (
                  <details className="group rounded-[calc(var(--radius)+0.5rem)] border border-border/80 bg-secondary/25 p-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-foreground">
                          Unavailable for this parcel
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {unavailableDroneOptions.length} model
                          {unavailableDroneOptions.length === 1 ? "" : "s"} filtered by
                          payload, locker fit, range or handling.
                        </p>
                      </div>
                      <StatusBadge
                        label={`${unavailableDroneOptions.length} unavailable`}
                        tone="neutral"
                      />
                    </summary>

                    <div className="mt-4 grid gap-2">
                      {unavailableDroneOptions.map((option) => (
                        <div
                          key={option.drone.id}
                          className="flex flex-col gap-2 rounded-2xl border border-border/70 bg-background/75 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <p className="font-medium text-foreground">
                              {option.drone.name}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {droneCategoryLabels[option.drone.category]}
                            </p>
                          </div>
                          <p className="text-sm leading-6 text-muted-foreground sm:max-w-[22rem] sm:text-right">
                            {option.unavailableReasons.join(" / ")}
                          </p>
                        </div>
                      ))}
                    </div>
                  </details>
                ) : null}

                <SectionCard
                  eyebrow="Price"
                  title="Price estimate"
                  description="The total uses the same pricing engine that Review and Checkout use."
                >
                  <div className="flex flex-wrap items-end justify-between gap-4 rounded-[calc(var(--radius)+0.5rem)] border border-border/80 bg-background p-5">
                    <div>
                      <p className="text-sm text-muted-foreground">Estimated total</p>
                      <p className="mt-1 font-heading text-4xl tracking-tight text-foreground">
                        {formatCurrency(estimatedPrice)}
                      </p>
                    </div>
                    <div className="text-sm leading-6 text-muted-foreground">
                      <p>{selectedDrone.name}</p>
                      <p>
                        {selectedUrgency?.label ?? "Dispatch"} - {routeDistanceKm.toFixed(1)} km
                      </p>
                    </div>
                  </div>

                  <details className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/35 px-4 py-3">
                    <summary className="cursor-pointer list-none font-medium text-foreground">
                      View price details
                    </summary>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      {pricingSnapshot.breakdown.map((item) => (
                        <div
                          key={item.type}
                          className="flex items-center justify-between gap-4 rounded-2xl border border-border/70 bg-background/75 px-4 py-3 text-sm"
                        >
                          <span className="text-muted-foreground">{item.label}</span>
                          <span className="font-medium text-foreground">
                            {formatCurrencyMinor(item.amount.amountMinor)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </details>
                </SectionCard>
                {optionsActions}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {assistantOpen ? (
        <LazyParcelAssistantPanel
          key={assistantPanelKey}
          open={assistantOpen}
          onClose={handleCloseAssistant}
          initialInput={assistantInitialInput}
          onApply={handleApplyAssistant}
        />
      ) : null}
    </>
  );
}
