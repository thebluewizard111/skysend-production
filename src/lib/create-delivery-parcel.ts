import { droneClassLabels } from "@/constants/domain";
import {
  parcelFragileLevelLabels,
  parcelSizeDimensions,
  parcelPackagingLabels,
  parcelPackagingOptions,
  parcelSizeLabels,
  parcelSizeOptions,
} from "@/constants/parcel-assistant";
import { droneFleet } from "@/constants/drone-fleet";
import { getLocalParcelAssistantResult } from "@/lib/parcel-assistant";
import { getRecommendedDrone } from "@/lib/drone-recommendation";
import type { DroneClass } from "@/types/domain";
import type { ParcelDimensions } from "@/types/drone";
import type {
  ParcelAssistantInput,
  ParcelAssistantResult,
  ParcelCategory,
  ParcelFragileLevel,
  ParcelPackagingType,
  ParcelSizeOption,
} from "@/types/parcel-assistant";
import type { Option } from "@/types/ui";

export type CreateDeliveryParcelDraft = {
  category: ParcelCategory;
  packaging: ParcelPackagingType;
  approximateSize: ParcelSizeOption;
  contentDescription: string;
  weightKg: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  fragilityLevel: ParcelFragileLevel;
  recommendedDroneClass: DroneClass;
  valueSource: "manual" | "assistant";
  assistantResult?: ParcelAssistantResult | null;
};

export type ParcelValidation = {
  isValid: boolean;
  weightMessage: string;
  dimensionsMessage: string | null;
};

export const parcelCategoryLabels: Record<ParcelCategory, string> = {
  documents: "Documents",
  retail: "Retail Parcel",
  food: "Food Delivery",
  medical: "Medical",
  electronics: "Electronics",
  special: "Special Handling",
};

export const parcelCategoryDescriptions: Record<ParcelCategory, string> = {
  documents: "Paperwork, contracts, IDs or light administrative handoffs.",
  retail: "Everyday store orders, product packs or compact customer parcels.",
  food: "Prepared meals, grocery kits or temperature-aware handoffs.",
  medical: "Pharmacy refills, lab packs or controlled sensitive items.",
  electronics: "Device accessories, peripherals or compact tech parcels.",
  special: "Atypical loads that need extra context before dispatch.",
};

export const parcelCategoryOptions: Option<ParcelCategory>[] = [
  { label: parcelCategoryLabels.documents, value: "documents" },
  { label: parcelCategoryLabels.retail, value: "retail" },
  { label: parcelCategoryLabels.food, value: "food" },
  { label: parcelCategoryLabels.medical, value: "medical" },
  { label: parcelCategoryLabels.electronics, value: "electronics" },
  { label: parcelCategoryLabels.special, value: "special" },
];

export const defaultCreateDeliveryParcelDraft: CreateDeliveryParcelDraft = {
  category: "retail",
  packaging: "boxed",
  approximateSize: "small",
  contentDescription: "",
  weightKg: null,
  lengthCm: null,
  widthCm: null,
  heightCm: null,
  fragilityLevel: "low",
  recommendedDroneClass: "medium_standard",
  valueSource: "manual",
};

export function toParcelAssistantInput(
  draft: CreateDeliveryParcelDraft,
): ParcelAssistantInput {
  return {
    contents: draft.contentDescription,
    category: draft.category,
    packaging: draft.packaging,
    approximateSize: draft.approximateSize,
    fragilityLevel: draft.fragilityLevel,
  };
}

export function fromParcelAssistantInput(
  input: ParcelAssistantInput,
  assistantResult?: ParcelAssistantResult | null,
  currentDraft?: CreateDeliveryParcelDraft,
): CreateDeliveryParcelDraft {
  const defaultDimensions = parcelSizeDimensions[input.approximateSize];
  const assistantDimensions =
    assistantResult?.suggestedDimensionsCm ?? defaultDimensions;
  const assistantWeight =
    assistantResult?.estimatedWeightKg ??
    parseWeightRangeMidpoint(assistantResult?.estimatedWeightRange ?? "");

  return {
    ...(currentDraft ?? defaultCreateDeliveryParcelDraft),
    category: input.category ?? currentDraft?.category ?? defaultCreateDeliveryParcelDraft.category,
    packaging: input.packaging,
    approximateSize: input.approximateSize,
    contentDescription: input.contents,
    weightKg: assistantWeight,
    lengthCm: assistantDimensions.lengthCm,
    widthCm: assistantDimensions.widthCm,
    heightCm: assistantDimensions.heightCm,
    fragilityLevel:
      assistantResult?.fragileLevel ??
      input.fragilityLevel ??
      currentDraft?.fragilityLevel ??
      "moderate",
    recommendedDroneClass:
      assistantResult?.suggestedDroneClass ??
      currentDraft?.recommendedDroneClass ??
      "medium_standard",
    valueSource: "assistant",
    assistantResult: assistantResult ?? null,
  };
}

export function getCreateDeliveryParcelGuidance(
  draft: CreateDeliveryParcelDraft,
): ParcelAssistantResult {
  const recommendedDroneClass = getRecommendedDroneClassForParcel(draft);
  const estimatedWeightRange = draft.weightKg
    ? `${draft.weightKg.toFixed(1)} kg`
    : (draft.assistantResult?.estimatedWeightRange ??
      getLocalParcelAssistantResult(toParcelAssistantInput(draft)).estimatedWeightRange);

  return {
    estimatedWeightRange,
    estimatedWeightKg: draft.weightKg,
    suggestedDimensionsCm: getParcelDimensions(draft),
    fragileLevel: draft.fragilityLevel,
    suggestedDroneClass: recommendedDroneClass,
    confidenceNote:
      draft.valueSource === "assistant"
        ? "Updated by assistant. Manual edits remain available before review."
        : "Edited manually. These parcel values are used for drone fit and pricing.",
  };
}

export function getParcelGuidanceTone(
  fragileLevel: ParcelAssistantResult["fragileLevel"],
) {
  if (fragileLevel === "high") {
    return "warning" as const;
  }

  if (fragileLevel === "moderate") {
    return "info" as const;
  }

  return "success" as const;
}

export function getParcelGuidanceSummaryLines(
  draft: CreateDeliveryParcelDraft,
  result: ParcelAssistantResult,
) {
  return [
    `Category: ${parcelCategoryLabels[draft.category]}`,
    `Packaging: ${parcelPackagingLabels[draft.packaging]}`,
    `Size: ${parcelSizeLabels[draft.approximateSize]}`,
    `Estimated weight: ${result.estimatedWeightRange}`,
    `Fragile level: ${parcelFragileLevelLabels[result.fragileLevel]}`,
    `Suggested drone: ${droneClassLabels[result.suggestedDroneClass]}`,
  ];
}

export function parseWeightRangeMidpoint(range: string) {
  const values = range
    .replace(",", ".")
    .match(/\d+(?:\.\d+)?/g)
    ?.map(Number)
    .filter((value) => Number.isFinite(value));

  if (!values?.length) {
    return null;
  }

  if (values.length === 1) {
    return Number(values[0].toFixed(1));
  }

  return Number(((values[0] + values[1]) / 2).toFixed(1));
}

export function getFleetMaxPayloadKg() {
  return Math.max(...droneFleet.map((drone) => drone.maxPayloadKg));
}

export function getParcelDimensions(
  draft: CreateDeliveryParcelDraft,
): ParcelDimensions {
  return {
    lengthCm: draft.lengthCm ?? parcelSizeDimensions[draft.approximateSize].lengthCm,
    widthCm: draft.widthCm ?? parcelSizeDimensions[draft.approximateSize].widthCm,
    heightCm: draft.heightCm ?? parcelSizeDimensions[draft.approximateSize].heightCm,
  };
}

export function getRecommendedDroneClassForParcel(
  draft: CreateDeliveryParcelDraft,
) {
  if (!draft.weightKg || draft.weightKg <= 0) {
    return draft.recommendedDroneClass;
  }

  return (
    getRecommendedDrone({
      payloadKg: draft.weightKg,
      parcelDimensionsCm: getParcelDimensions(draft),
      deliveryDistanceKm: 12,
      urgency: draft.fragilityLevel === "high" ? "priority" : "standard",
      requiresFragileHandling: draft.fragilityLevel === "high",
    })?.id ??
    draft.recommendedDroneClass ??
    "heavy_cargo"
  );
}

export function validateCreateDeliveryParcel(
  draft: CreateDeliveryParcelDraft,
): ParcelValidation {
  const maxPayloadKg = getFleetMaxPayloadKg();
  const weightMessage =
    !draft.weightKg || Number.isNaN(draft.weightKg)
      ? "Add parcel weight before continuing."
      : draft.weightKg <= 0
        ? "Weight must be greater than 0 kg."
        : draft.weightKg > maxPayloadKg
          ? `Weight exceeds the current fleet limit of ${maxPayloadKg} kg.`
          : "Weight is ready for drone fit.";
  const dimensionValues = [draft.lengthCm, draft.widthCm, draft.heightCm];
  const hasAnyDimension = dimensionValues.some((value) => value !== null);
  const hasInvalidDimension = dimensionValues.some(
    (value) => value !== null && (!Number.isFinite(value) || value <= 0),
  );
  const dimensionsMessage = hasInvalidDimension
    ? "Dimensions must be positive when provided."
    : hasAnyDimension
      ? "Dimensions will refine drone fit."
      : null;

  return {
    isValid:
      Boolean(draft.weightKg) &&
      Number.isFinite(draft.weightKg) &&
      draft.weightKg !== null &&
      draft.weightKg > 0 &&
      draft.weightKg <= maxPayloadKg &&
      !hasInvalidDimension,
    weightMessage,
    dimensionsMessage,
  };
}

export {
  droneClassLabels,
  parcelFragileLevelLabels,
  parcelPackagingLabels,
  parcelPackagingOptions,
  parcelSizeLabels,
  parcelSizeOptions,
};
