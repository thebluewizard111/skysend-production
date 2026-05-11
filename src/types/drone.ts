import type { DeliveryUrgency, DroneClass } from "@/types/domain";

export type DroneSuitabilityTag =
  | "dense_urban"
  | "fragile_goods"
  | "high_priority"
  | "heavy_payload"
  | "long_distance"
  | "medical"
  | "same_hour"
  | "weather_resilient";

export type DroneCategory = "light" | "medium" | "heavy";

export type DroneLockerSize = "compact" | "secure_compact" | "standard" | "stabilized" | "large" | "max";

export type ParcelDimensions = {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
};

export type DroneConfig = {
  id: DroneClass;
  name: string;
  imageSrc: string;
  category: DroneCategory;
  shortDescription: string;
  maxPayloadKg: number;
  maxVolumeLiters: number;
  maxDimensionsCm: ParcelDimensions;
  maxParcelDimensionsCm: ParcelDimensions;
  averageSpeedKmh: number;
  rangeKm: number;
  lockerSize: DroneLockerSize;
  baseMultiplier: number;
  perKmMultiplier: number;
  dispatchMultiplier?: number;
  strengths: string[];
  limitations: string[];
  bestFor: string[];
  estimatedRangeKm: number;
  estimatedSpeedKph: number;
  suitabilityTags: DroneSuitabilityTag[];
  recommendedUseCases: string[];
};

export type DroneRecommendationCriteria = {
  payloadKg: number;
  parcelDimensionsCm: ParcelDimensions;
  deliveryDistanceKm: number;
  urgency?: DeliveryUrgency;
  requiresFragileHandling?: boolean;
};

export type DroneOptionEvaluation = {
  drone: DroneConfig;
  isCompatible: boolean;
  isRecommended: boolean;
  score: number;
  unavailableReasons: string[];
};
