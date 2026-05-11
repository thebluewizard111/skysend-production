import type { DroneClass } from "@/types/domain";
import type { ParcelDimensions } from "@/types/drone";
import type {
  ParcelFragileLevel,
  ParcelCategory,
  ParcelPackagingType,
  ParcelSizeOption,
} from "@/types/parcel-assistant";

export type ParcelEstimatorRequest = {
  contentDescription: string;
  category: ParcelCategory;
  packaging: ParcelPackagingType;
  approximateSize: ParcelSizeOption;
  currentFragileLevel?: ParcelFragileLevel | null;
};

export type ParcelEstimatorSource = "openrouter" | "local";
export type ParcelEstimatorConfidence = "low" | "medium" | "high";

export type ParcelEstimatorResponse = {
  source: ParcelEstimatorSource;
  detectedItems: string[];
  estimatedWeightMin: number;
  estimatedWeightMax: number;
  suggestedDimensionsCm?: ParcelDimensions | null;
  confidence: ParcelEstimatorConfidence;
  fragileLevel: ParcelFragileLevel;
  materials: string[];
  packagingAssumption: string;
  recommendedDroneClass: DroneClass;
  explanation: string;
  safetyNote: "Final weight will be confirmed at pickup";
};

export type ParcelEstimatorErrorResponse = {
  error: string;
  code?: "invalid_request" | "estimator_unavailable";
};
