import "server-only";
import { getLocalParcelAssistantResult } from "@/lib/parcel-assistant";
import { estimateParcelWithOpenRouter } from "@/lib/ai/openrouter-parcel-estimator";
import type { DroneClass } from "@/types/domain";
import type {
  ParcelAssistantInput,
  ParcelFragileLevel,
} from "@/types/parcel-assistant";
import type {
  ParcelEstimatorConfidence,
  ParcelEstimatorRequest,
  ParcelEstimatorResponse,
} from "@/types/parcel-estimator";

type RawParcelEstimate = {
  detectedItems: string[];
  materials: string[];
  packagingAssumption: string;
  estimatedWeightMin: number;
  estimatedWeightMax: number;
  suggestedDimensionsCm?: {
    lengthCm: number;
    widthCm: number;
    heightCm: number;
  } | null;
  confidence: ParcelEstimatorConfidence;
  fragileLevel: "low" | "medium" | "high";
  recommendedDroneClass: DroneClass;
  explanation: string;
};

const fragileLevelRank: Record<ParcelFragileLevel, number> = {
  low: 0,
  moderate: 1,
  high: 2,
};

const droneClassIds = [
  "light_swift",
  "light_secure",
  "medium_standard",
  "medium_stabilized",
  "medium_long_range",
  "heavy_cargo",
  "heavy_max",
] as const satisfies readonly DroneClass[];

function toParcelAssistantInput(input: ParcelEstimatorRequest): ParcelAssistantInput {
  return {
    contents: input.contentDescription,
    category: input.category,
    packaging: input.packaging,
    approximateSize: input.approximateSize,
  };
}

function parseWeightRange(range: string) {
  const values = range
    .replace(",", ".")
    .match(/\d+(?:\.\d+)?/g)
    ?.map(Number)
    .filter((value) => Number.isFinite(value));

  if (!values?.length) {
    return {
      min: 0.4,
      max: 3,
    };
  }

  const min = values[0];
  const max = values[1] ?? values[0];

  return {
    min: Math.min(min, max),
    max: Math.max(min, max),
  };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isValidAiFragileLevel(value: unknown): value is RawParcelEstimate["fragileLevel"] {
  return value === "low" || value === "medium" || value === "high";
}

function toParcelFragileLevel(value: RawParcelEstimate["fragileLevel"]): ParcelFragileLevel {
  return value === "medium" ? "moderate" : value;
}

function isValidConfidence(value: unknown): value is ParcelEstimatorConfidence {
  return value === "low" || value === "medium" || value === "high";
}

function isValidDroneClass(value: unknown): value is (typeof droneClassIds)[number] {
  return droneClassIds.includes(value as (typeof droneClassIds)[number]);
}

function normalizeNumber(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return null;
  }

  return Number(Math.min(Math.max(value, min), max).toFixed(2));
}

function parseDimensions(value: unknown) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;
  const lengthCm = normalizeNumber(record.lengthCm, 1, 70);
  const widthCm = normalizeNumber(record.widthCm, 1, 55);
  const heightCm = normalizeNumber(record.heightCm, 1, 40);

  if (lengthCm === null || widthCm === null || heightCm === null) {
    return null;
  }

  return { lengthCm, widthCm, heightCm };
}

function parseRawParcelEstimate(value: unknown): RawParcelEstimate | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;
  const estimatedWeightMin = normalizeNumber(record.estimatedWeightMin, 0.1, 8);
  const estimatedWeightMax = normalizeNumber(record.estimatedWeightMax, 0.1, 8);

  if (
    !isStringArray(record.detectedItems) ||
    !isStringArray(record.materials) ||
    typeof record.packagingAssumption !== "string" ||
    estimatedWeightMin === null ||
    estimatedWeightMax === null ||
    !isValidConfidence(record.confidence) ||
    !isValidAiFragileLevel(record.fragileLevel) ||
    !isValidDroneClass(record.recommendedDroneClass) ||
    typeof record.explanation !== "string"
  ) {
    return null;
  }

  return {
    detectedItems: record.detectedItems.map((item) => item.trim()).filter(Boolean).slice(0, 8),
    materials: record.materials.map((item) => item.trim()).filter(Boolean).slice(0, 8),
    packagingAssumption: record.packagingAssumption.trim(),
    estimatedWeightMin: Math.min(estimatedWeightMin, estimatedWeightMax),
    estimatedWeightMax: Math.max(estimatedWeightMin, estimatedWeightMax),
    suggestedDimensionsCm: parseDimensions(record.suggestedDimensionsCm),
    confidence: record.confidence,
    fragileLevel: record.fragileLevel,
    recommendedDroneClass: record.recommendedDroneClass,
    explanation: record.explanation.trim(),
  };
}

function getHigherFragileLevel(
  left: ParcelFragileLevel,
  right: ParcelFragileLevel,
) {
  return fragileLevelRank[left] >= fragileLevelRank[right] ? left : right;
}

function clampWeightToBaseline(
  aiWeight: { min: number; max: number },
  localWeight: { min: number; max: number },
) {
  const floor = Math.max(0.1, localWeight.min * 0.65);
  const ceiling = Math.min(8, localWeight.max * 1.45);
  const min = Math.min(Math.max(aiWeight.min, floor), ceiling);
  const max = Math.min(Math.max(aiWeight.max, min + 0.1, floor), ceiling);

  return {
    min: Number(min.toFixed(1)),
    max: Number(max.toFixed(1)),
  };
}

function buildLocalEstimate(input: ParcelEstimatorRequest): ParcelEstimatorResponse {
  const localEstimate = getLocalParcelAssistantResult(toParcelAssistantInput(input));
  const localWeight = parseWeightRange(localEstimate.estimatedWeightRange);

  return {
    source: "local",
    detectedItems: input.contentDescription
      ? [input.contentDescription]
      : ["parcel contents"],
    estimatedWeightMin: Number(localWeight.min.toFixed(1)),
    estimatedWeightMax: Number(Math.max(localWeight.max, localWeight.min + 0.1).toFixed(1)),
    suggestedDimensionsCm: null,
    confidence: input.contentDescription.trim().length >= 12 ? "medium" : "low",
    fragileLevel: localEstimate.fragileLevel,
    materials: ["standard packaging materials"],
    packagingAssumption: "Package handling is based on the selected packaging and size.",
    recommendedDroneClass: localEstimate.suggestedDroneClass,
    explanation: localEstimate.confidenceNote,
    safetyNote: "Final weight will be confirmed at pickup",
  };
}

function combineWithLocalSafety(
  input: ParcelEstimatorRequest,
  estimate: RawParcelEstimate,
): ParcelEstimatorResponse {
  const localEstimate = buildLocalEstimate(input);
  const clampedWeight = clampWeightToBaseline(
    {
      min: estimate.estimatedWeightMin,
      max: estimate.estimatedWeightMax,
    },
    {
      min: localEstimate.estimatedWeightMin,
      max: localEstimate.estimatedWeightMax,
    },
  );

  return {
    source: "openrouter",
    detectedItems: estimate.detectedItems.length
      ? estimate.detectedItems
      : localEstimate.detectedItems,
    estimatedWeightMin: clampedWeight.min,
    estimatedWeightMax: clampedWeight.max,
    suggestedDimensionsCm: estimate.suggestedDimensionsCm ?? null,
    confidence: estimate.confidence,
    fragileLevel: getHigherFragileLevel(
      toParcelFragileLevel(estimate.fragileLevel),
      localEstimate.fragileLevel,
    ),
    materials: estimate.materials.length ? estimate.materials : localEstimate.materials,
    packagingAssumption:
      estimate.packagingAssumption || localEstimate.packagingAssumption,
    recommendedDroneClass: estimate.recommendedDroneClass,
    explanation: estimate.explanation || localEstimate.explanation,
    safetyNote: "Final weight will be confirmed at pickup",
  };
}

export async function estimateParcelForDispatch(
  input: ParcelEstimatorRequest,
): Promise<ParcelEstimatorResponse> {
  const provider = process.env.AI_PROVIDER?.trim().toLowerCase() || "openrouter";

  if (provider !== "openrouter") {
    throw new Error(`[ai] Unsupported parcel estimator provider: ${provider}.`);
  }

  let rawEstimate: unknown;

  try {
    rawEstimate = await estimateParcelWithOpenRouter(input);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return buildLocalEstimate(input);
    }

    throw error;
  }

  const parsedEstimate = parseRawParcelEstimate(rawEstimate);

  if (!parsedEstimate) {
    return buildLocalEstimate(input);
  }

  return combineWithLocalSafety(input, parsedEstimate);
}
