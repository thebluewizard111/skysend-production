import { droneFleetById, legacyDroneClassMap } from "@/constants/drone-fleet";
import type { DeliveryUrgency, DroneClass } from "@/types/domain";
import type { CurrencyCode, MoneyAmount } from "@/types/entities";
import type { ParcelFragileLevel } from "@/types/parcel-assistant";
import type {
  PricingBreakdownItem,
  SkySendPricingInput,
  SkySendPricingResult,
} from "@/types/pricing";

const currency: CurrencyCode = "RON";

// SkySend pricing v1:
// base operational fee + route distance fee, adjusted by selected drone model
// and dispatch timing. Payload and handling surcharges are fixed additive fees.
const baseFeeMinor = 1490;
const distanceFeePer100mMinor = 38;
const moderateFragileSurchargeMinor = 300;
const highFragileSurchargeMinor = 650;
const heavySurchargeMinor = 700;
const extraHeavySurchargeMinor = 1200;
const oversizeSurchargeMinor = 500;
const reviewRouteComplexityMinor = 250;
const complexRouteComplexityMinor = 450;
const heavyThresholdKg = 3;
const extraHeavyThresholdKg = 5;

export type PricingParcelInput = {
  estimatedWeightKg?: number | null;
  requiresFragileHandling?: boolean;
  fragileLevel?: ParcelFragileLevel | null;
};

export type CalculateMissionPricingInput = {
  distanceKm: number;
  urgency: DeliveryUrgency;
  droneClass: DroneClass;
  parcel?: PricingParcelInput | null;
};

export type MissionPricingResult = SkySendPricingResult;

export const urgencyPricingMultipliers: Record<DeliveryUrgency, number> = {
  standard: 1,
  priority: 1.22,
  critical: 1.45,
};

export const dispatchTimingPricingMultipliers: Record<
  SkySendPricingInput["dispatchTiming"],
  number
> = {
  standard: 1,
  priority: 1.22,
  scheduled: 0.96,
  critical: 1.45,
};

export const droneClassPricingMultipliers: Record<DroneClass, number> = {
  light_swift: 0.92,
  light_secure: 1.02,
  medium_standard: 1,
  medium_stabilized: 1.14,
  medium_long_range: 1.12,
  heavy_cargo: 1.26,
  heavy_max: 1.48,
  light_express: 0.92,
  standard_courier: 1,
  fragile_care: 1.14,
  long_range: 1.12,
};

function money(amountMinor: number): MoneyAmount {
  return {
    amountMinor,
    currency,
  };
}

function roundMinor(value: number) {
  return Math.round(value);
}

function roundDistance(value: number) {
  return Math.round(Math.max(0, value) * 100) / 100;
}

function normalizeDroneClass(droneClass: DroneClass) {
  return droneClass in droneFleetById
    ? droneClass
    : legacyDroneClassMap[droneClass as keyof typeof legacyDroneClassMap];
}

function getDroneModel(droneClass: DroneClass) {
  return droneFleetById[normalizeDroneClass(droneClass)] ?? droneFleetById.medium_standard;
}

function getWeightSurchargeMinor(weightKg?: number | null) {
  if (!weightKg || weightKg <= heavyThresholdKg) {
    return 0;
  }

  return weightKg > extraHeavyThresholdKg
    ? extraHeavySurchargeMinor
    : heavySurchargeMinor;
}

function getFragileSurchargeMinor(
  fragileLevel?: ParcelFragileLevel | null,
  requiresFragileHandling?: boolean,
) {
  if (requiresFragileHandling || fragileLevel === "high") {
    return highFragileSurchargeMinor;
  }

  if (fragileLevel === "moderate") {
    return moderateFragileSurchargeMinor;
  }

  return 0;
}

function getOversizeSurchargeMinor(dimensions?: SkySendPricingInput["dimensionsCm"]) {
  if (!dimensions?.lengthCm || !dimensions.widthCm || !dimensions.heightCm) {
    return 0;
  }

  return dimensions.lengthCm > 35 ||
    dimensions.widthCm > 28 ||
    dimensions.heightCm > 18
    ? oversizeSurchargeMinor
    : 0;
}

function getRouteComplexityMinor(routeComplexity: SkySendPricingInput["routeComplexity"]) {
  if (routeComplexity === "complex") {
    return complexRouteComplexityMinor;
  }

  if (routeComplexity === "review") {
    return reviewRouteComplexityMinor;
  }

  return 0;
}

function addBreakdownItem(
  breakdown: PricingBreakdownItem[],
  type: PricingBreakdownItem["type"],
  label: string,
  amountMinor: number,
  options?: { includeWhenZero?: boolean },
) {
  if (amountMinor === 0 && !options?.includeWhenZero) {
    return;
  }

  breakdown.push({
    type,
    label,
    amount: money(amountMinor),
  });
}

export function calculateSkySendPricing(
  input: SkySendPricingInput,
): SkySendPricingResult {
  const distanceKm = roundDistance(input.distanceKm);
  const drone = getDroneModel(input.selectedDroneId);
  const distanceFeeMinor = roundMinor(distanceKm * 10 * distanceFeePer100mMinor);
  const rawRouteSubtotalMinor = baseFeeMinor + distanceFeeMinor;
  const droneAdjustedSubtotalMinor = roundMinor(
    baseFeeMinor * drone.baseMultiplier +
      distanceFeeMinor * drone.perKmMultiplier,
  );
  const droneModelAdjustmentMinor =
    droneAdjustedSubtotalMinor - rawRouteSubtotalMinor;
  const dispatchMultiplier = dispatchTimingPricingMultipliers[input.dispatchTiming];
  const dispatchTimingAdjustmentMinor = roundMinor(
    droneAdjustedSubtotalMinor * (dispatchMultiplier - 1),
  );
  const scheduledAdjustmentMinor =
    input.dispatchTiming === "scheduled" && input.scheduledAt
      ? dispatchTimingAdjustmentMinor
      : 0;
  const normalizedDispatchTimingAdjustmentMinor =
    input.dispatchTiming === "scheduled" ? 0 : dispatchTimingAdjustmentMinor;
  const weightSurchargeMinor = getWeightSurchargeMinor(input.weightKg);
  const fragileHandlingSurchargeMinor = getFragileSurchargeMinor(
    input.fragilityLevel,
    input.fragilityLevel === "high",
  );
  const routeComplexityAdjustmentMinor =
    getRouteComplexityMinor(input.routeComplexity) +
    getOversizeSurchargeMinor(input.dimensionsCm);
  const subtotalMinor =
    droneAdjustedSubtotalMinor +
    normalizedDispatchTimingAdjustmentMinor +
    scheduledAdjustmentMinor;
  const totalMinor = Math.max(
    100,
    roundMinor(
      subtotalMinor +
        weightSurchargeMinor +
        fragileHandlingSurchargeMinor +
        routeComplexityAdjustmentMinor,
    ),
  );
  const breakdown: PricingBreakdownItem[] = [];

  addBreakdownItem(breakdown, "base_fee", "Base fee", baseFeeMinor, {
    includeWhenZero: true,
  });
  addBreakdownItem(
    breakdown,
    "distance_fee",
    "Distance fee",
    distanceFeeMinor,
    { includeWhenZero: true },
  );
  addBreakdownItem(
    breakdown,
    "drone_model_adjustment",
    "Drone model adjustment",
    droneModelAdjustmentMinor,
  );
  addBreakdownItem(
    breakdown,
    "dispatch_timing_adjustment",
    "Dispatch timing adjustment",
    normalizedDispatchTimingAdjustmentMinor,
  );
  addBreakdownItem(
    breakdown,
    "scheduled_adjustment",
    "Scheduled delivery adjustment",
    scheduledAdjustmentMinor,
  );
  addBreakdownItem(
    breakdown,
    "weight_surcharge",
    "Weight surcharge",
    weightSurchargeMinor,
  );
  addBreakdownItem(
    breakdown,
    "fragile_handling_surcharge",
    "Fragile handling",
    fragileHandlingSurchargeMinor,
  );
  addBreakdownItem(
    breakdown,
    "route_complexity_adjustment",
    "Route and locker fit",
    routeComplexityAdjustmentMinor,
  );

  return {
    version: "skysend-pricing-v1",
    currency,
    input,
    distanceKm,
    baseFee: money(baseFeeMinor),
    distanceFee: money(distanceFeeMinor),
    droneModelAdjustment: money(droneModelAdjustmentMinor),
    dispatchTimingAdjustment: money(normalizedDispatchTimingAdjustmentMinor),
    scheduledAdjustment: money(scheduledAdjustmentMinor),
    weightSurcharge: money(weightSurchargeMinor),
    fragileHandlingSurcharge: money(fragileHandlingSurchargeMinor),
    routeComplexityAdjustment: money(routeComplexityAdjustmentMinor),
    subtotal: money(subtotalMinor),
    total: money(totalMinor),
    breakdown,
  };
}

export function isValidPricingSnapshot(
  value: unknown,
): value is SkySendPricingResult {
  if (!value || typeof value !== "object") {
    return false;
  }

  const record = value as Partial<SkySendPricingResult>;

  return (
    record.version === "skysend-pricing-v1" &&
    record.currency === currency &&
    Boolean(record.total) &&
    typeof record.total?.amountMinor === "number" &&
    record.total.amountMinor >= 100 &&
    Array.isArray(record.breakdown)
  );
}

export function calculateMissionPricing({
  distanceKm,
  urgency,
  droneClass,
  parcel,
}: CalculateMissionPricingInput): MissionPricingResult {
  return calculateSkySendPricing({
    distanceKm,
    selectedDroneId: droneClass,
    dispatchTiming: urgency,
    weightKg: parcel?.estimatedWeightKg ?? null,
    fragilityLevel:
      parcel?.requiresFragileHandling || parcel?.fragileLevel === "high"
        ? "high"
        : parcel?.fragileLevel ?? null,
    routeComplexity: "standard",
  });
}
