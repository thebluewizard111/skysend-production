import type { CreateDeliveryReviewUrgency } from "@/types/create-delivery";
import type { DroneClass } from "@/types/domain";
import type { CurrencyCode, MoneyAmount } from "@/types/entities";
import type { ParcelFragileLevel } from "@/types/parcel-assistant";
import type { GeoPoint } from "@/types/service-area";

export type PricingBreakdownType =
  | "base_fee"
  | "distance_fee"
  | "drone_model_adjustment"
  | "dispatch_timing_adjustment"
  | "scheduled_adjustment"
  | "weight_surcharge"
  | "fragile_handling_surcharge"
  | "route_complexity_adjustment";

export type PricingBreakdownItem = {
  type: PricingBreakdownType;
  label: string;
  amount: MoneyAmount;
};

export type PricingDimensionsInput = {
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
};

export type SkySendPricingInput = {
  pickupCoordinates?: GeoPoint | null;
  dropoffCoordinates?: GeoPoint | null;
  distanceKm: number;
  selectedDroneId: DroneClass;
  dispatchTiming: CreateDeliveryReviewUrgency;
  scheduledAt?: string | null;
  weightKg?: number | null;
  dimensionsCm?: PricingDimensionsInput | null;
  fragilityLevel?: ParcelFragileLevel | null;
  routeComplexity?: "standard" | "review" | "complex" | null;
};

export type SkySendPricingResult = {
  version: "skysend-pricing-v1";
  currency: CurrencyCode;
  input: SkySendPricingInput;
  distanceKm: number;
  baseFee: MoneyAmount;
  distanceFee: MoneyAmount;
  droneModelAdjustment: MoneyAmount;
  dispatchTimingAdjustment: MoneyAmount;
  scheduledAdjustment: MoneyAmount;
  weightSurcharge: MoneyAmount;
  fragileHandlingSurcharge: MoneyAmount;
  routeComplexityAdjustment: MoneyAmount;
  subtotal: MoneyAmount;
  total: MoneyAmount;
  breakdown: PricingBreakdownItem[];
};

export type CreateDeliveryPricingSnapshot = SkySendPricingResult;
