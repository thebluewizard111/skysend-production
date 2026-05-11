import "server-only";
import { droneClassLabels } from "@/constants/domain";
import {
  parcelPackagingLabels,
  parcelSizeLabels,
  parcelSizeWeightRanges,
} from "@/constants/parcel-assistant";
import type { DroneClass } from "@/types/domain";
import type {
  ParcelEstimatorConfidence,
  ParcelEstimatorRequest,
} from "@/types/parcel-estimator";

const OPENROUTER_CHAT_COMPLETIONS_URL =
  "https://openrouter.ai/api/v1/chat/completions";

export type OpenRouterParcelEstimate = {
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

type OpenRouterChatCompletionResponse = {
  choices?: Array<{
    finish_reason?: string;
    message?: {
      content?: string | null;
      reasoning?: string | null;
    };
  }>;
};

type OpenRouterResponseFormat =
  | {
      type: "json_schema";
      json_schema: {
        name: string;
        strict: boolean;
        schema: typeof parcelEstimateSchema;
      };
    }
  | {
      type: "json_object";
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

const parcelEstimateSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    detectedItems: {
      type: "array",
      items: { type: "string" },
    },
    materials: {
      type: "array",
      items: { type: "string" },
    },
    packagingAssumption: {
      type: "string",
    },
    estimatedWeightMin: {
      type: "number",
    },
    estimatedWeightMax: {
      type: "number",
    },
    suggestedDimensionsCm: {
      type: ["object", "null"],
      additionalProperties: false,
      properties: {
        lengthCm: { type: "number" },
        widthCm: { type: "number" },
        heightCm: { type: "number" },
      },
      required: ["lengthCm", "widthCm", "heightCm"],
    },
    confidence: {
      type: "string",
      enum: ["low", "medium", "high"],
    },
    fragileLevel: {
      type: "string",
      enum: ["low", "medium", "high"],
    },
    recommendedDroneClass: {
      type: "string",
      enum: droneClassIds,
    },
    explanation: {
      type: "string",
    },
  },
  required: [
    "detectedItems",
    "materials",
    "packagingAssumption",
    "estimatedWeightMin",
    "estimatedWeightMax",
    "suggestedDimensionsCm",
    "confidence",
    "fragileLevel",
    "recommendedDroneClass",
    "explanation",
  ],
} as const;

function getOpenRouterApiKey() {
  return process.env.OPENROUTER_API_KEY?.trim() ?? null;
}

function getOpenRouterModel() {
  return process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
}

function getOpenRouterModelCandidates() {
  const configuredModel = getOpenRouterModel();
  const fallbackModels = [
    "nvidia/nemotron-3-super-120b-a12b:free",
    "qwen/qwen3-next-80b-a3b-instruct:free",
    "meta-llama/llama-3.3-70b-instruct:free",
    "z-ai/glm-4.5-air:free",
    "nvidia/nemotron-3-nano-30b-a3b:free",
  ];

  return Array.from(new Set([configuredModel, ...fallbackModels]));
}

function getOpenRouterSiteUrl() {
  return process.env.OPENROUTER_SITE_URL?.trim() || "http://localhost:3000";
}

function getOpenRouterAppName() {
  return process.env.OPENROUTER_APP_NAME?.trim() || "SkySend";
}

function buildPromptInput(input: ParcelEstimatorRequest) {
  return {
    contentDescription: input.contentDescription,
    parcelCategory: input.category,
    packagingType: input.packaging,
    packagingLabel: parcelPackagingLabels[input.packaging],
    approximateSize: input.approximateSize,
    approximateSizeLabel: parcelSizeLabels[input.approximateSize],
    selectedFragility: input.currentFragileLevel ?? null,
    localWeightBaseline: parcelSizeWeightRanges[input.approximateSize],
    allowedDroneClasses: droneClassIds.map((id) => ({
      id,
      label: droneClassLabels[id],
    })),
      outputContract: {
      confidence: "low | medium | high",
      fragileLevel: "low | medium | high",
      recommendedDroneClass: droneClassIds,
      weightUnit: "kilograms",
      dimensionsUnit: "centimeters",
    },
  };
}

function extractJson(text: string) {
  const trimmedText = text.trim();

  if (trimmedText.startsWith("{") && trimmedText.endsWith("}")) {
    return trimmedText;
  }

  const fencedJson = trimmedText.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);

  if (fencedJson?.[1]) {
    return fencedJson[1].trim();
  }

  const firstBrace = trimmedText.indexOf("{");
  const lastBrace = trimmedText.lastIndexOf("}");

  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmedText.slice(firstBrace, lastBrace + 1);
  }

  return trimmedText;
}

export async function estimateParcelWithOpenRouter(
  input: ParcelEstimatorRequest,
): Promise<unknown> {
  const apiKey = getOpenRouterApiKey();

  if (!apiKey) {
    throw new Error("[openrouter] Missing server-only OPENROUTER_API_KEY.");
  }

  const strictResponseFormat = {
    type: "json_schema",
    json_schema: {
      name: "skysend_parcel_estimate",
      strict: true,
      schema: parcelEstimateSchema,
    },
  } satisfies OpenRouterResponseFormat;
  const jsonObjectResponseFormat = {
    type: "json_object",
  } satisfies OpenRouterResponseFormat;

  let lastError: Error | null = null;

  for (const model of getOpenRouterModelCandidates()) {
    for (const responseFormat of [strictResponseFormat, jsonObjectResponseFormat]) {
      try {
        const response = await createOpenRouterRequest(
          input,
          responseFormat,
          apiKey,
          model,
        );

        if (response.status === 400 && responseFormat.type === "json_schema") {
          continue;
        }

        if (!response.ok) {
          lastError = new Error(
            `[openrouter] ${model} failed with status ${response.status}.`,
          );
          continue;
        }

        const payload = (await response.json()) as OpenRouterChatCompletionResponse;
        const message = payload.choices?.[0]?.message;
        const content = message?.content ?? message?.reasoning;

        if (!content) {
          lastError = new Error(`[openrouter] ${model} returned empty content.`);
          continue;
        }

        return JSON.parse(extractJson(content));
      } catch (error) {
        lastError =
          error instanceof Error
            ? error
            : new Error("[openrouter] Parcel estimate request failed.");
      }
    }
  }

  throw lastError ?? new Error("[openrouter] Parcel estimate request failed.");
}

function createOpenRouterRequest(
  input: ParcelEstimatorRequest,
  responseFormat: OpenRouterResponseFormat,
  apiKey: string,
  model: string,
) {
  return fetch(OPENROUTER_CHAT_COMPLETIONS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": getOpenRouterSiteUrl(),
      "X-OpenRouter-Title": getOpenRouterAppName(),
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 1200,
      response_format: responseFormat,
      reasoning: {
        exclude: true,
        max_tokens: 0,
      },
      messages: [
        {
          role: "system",
          content:
            "You estimate parcel characteristics for urban drone delivery intake. Return strictly valid JSON matching the provided schema. Use kilograms. Do not claim exact weight. Keep explanations concise and operational.",
        },
        {
          role: "user",
          content: JSON.stringify(buildPromptInput(input)),
        },
      ],
    }),
  });
}
