import type { CreateDeliveryAddressField } from "@/lib/create-delivery-addresses";
import { buildInferredHandoffPoints } from "@/lib/handoff-points";
import type {
  CandidatePoint,
  CandidatePointEligibilityState,
  CandidatePointRecommendationState,
  CandidatePointType,
} from "@/types/candidate-points";
import type {
  HandoffPointRequest,
  HandoffPointResponse,
} from "@/types/handoff-points";
import type { GeocodedAddress } from "@/types/service-area";

export const candidatePointTypeLabels: Record<CandidatePointType, string> = {
  curbside: "Curbside",
  entrance: "Entrance",
  parking: "Parking",
  public_point: "Public access",
  building_side: "Building side",
  street_side: "Street side",
  storefront: "Storefront",
  access: "Access point",
};

export const candidatePointEligibilityLabels: Record<
  CandidatePointEligibilityState,
  string
> = {
  eligible: "Eligible",
  review: "Review",
  outside: "Outside area",
};

export const candidatePointRecommendationLabels: Record<
  CandidatePointRecommendationState,
  string
> = {
  recommended: "Recommended",
  alternative: "Alternative",
  unavailable: "Unavailable",
};

export async function fetchHandoffCandidatePoints(
  request: HandoffPointRequest,
  options: { signal?: AbortSignal } = {},
) {
  const response = await fetch("/api/handoff-points", {
    method: "POST",
    signal: options.signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    throw new Error(`Handoff point request failed with status ${response.status}`);
  }

  const payload = (await response.json()) as HandoffPointResponse;

  return payload.points;
}

export function generateCandidatePointsForAddress(
  field: CreateDeliveryAddressField,
  address: GeocodedAddress,
  isAddressEligible: boolean,
): CandidatePoint[] {
  return buildInferredHandoffPoints({
    field,
    address,
    isAddressEligible,
  });
}

export function getDefaultSelectedCandidatePoint(
  points: readonly CandidatePoint[],
): CandidatePoint | null {
  return (
    points.find((point) => point.recommendationState === "recommended") ??
    points.find((point) => point.eligibilityState === "eligible") ??
    points.find((point) => point.eligibilityState === "review") ??
    null
  );
}

export function hasSelectableCandidatePoints(points: readonly CandidatePoint[]) {
  return points.some((point) => point.eligibilityState !== "outside");
}
