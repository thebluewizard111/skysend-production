import "server-only";
import { NextResponse } from "next/server";
import { estimateParcelForDispatch } from "@/lib/ai";
import type {
  ParcelEstimatorErrorResponse,
  ParcelEstimatorRequest,
  ParcelEstimatorResponse,
} from "@/types/parcel-estimator";
import type {
  ParcelCategory,
  ParcelFragileLevel,
  ParcelPackagingType,
  ParcelSizeOption,
} from "@/types/parcel-assistant";

const estimatorTimeoutMs = 9000;

const allowedPackagingTypes = new Set<ParcelPackagingType>([
  "soft_pouch",
  "boxed",
  "insulated",
  "fragile_protective",
  "heavy_duty",
]);

const allowedSizeOptions = new Set<ParcelSizeOption>([
  "extra_small",
  "small",
  "medium",
  "large",
]);

const allowedCategories = new Set<ParcelCategory>([
  "documents",
  "retail",
  "food",
  "medical",
  "electronics",
  "special",
]);

const allowedFragileLevels = new Set<ParcelFragileLevel>([
  "low",
  "moderate",
  "high",
]);

function parseParcelEstimateRequest(value: unknown): ParcelEstimatorRequest | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;

  if (
    typeof record.contentDescription !== "string" ||
    !allowedCategories.has(record.category as ParcelCategory) ||
    !allowedPackagingTypes.has(record.packaging as ParcelPackagingType) ||
    !allowedSizeOptions.has(record.approximateSize as ParcelSizeOption)
  ) {
    return null;
  }

  return {
    contentDescription: record.contentDescription.trim(),
    category: record.category as ParcelCategory,
    packaging: record.packaging as ParcelPackagingType,
    approximateSize: record.approximateSize as ParcelSizeOption,
    currentFragileLevel: allowedFragileLevels.has(
      record.currentFragileLevel as ParcelFragileLevel,
    )
      ? (record.currentFragileLevel as ParcelFragileLevel)
      : null,
  };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error("Parcel estimator timed out."));
    }, timeoutMs);

    promise
      .then(resolve)
      .catch(reject)
      .finally(() => clearTimeout(timeout));
  });
}

export async function postParcelEstimate(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json<ParcelEstimatorErrorResponse>(
      { error: "Invalid JSON body.", code: "invalid_request" },
      { status: 400 },
    );
  }

  const input = parseParcelEstimateRequest(body);

  if (!input) {
    return NextResponse.json<ParcelEstimatorErrorResponse>(
      {
        error:
          "Parcel estimate requires contentDescription, category, packaging and approximateSize.",
        code: "invalid_request",
      },
      { status: 400 },
    );
  }

  try {
    const estimate = await withTimeout(
      estimateParcelForDispatch(input),
      estimatorTimeoutMs,
    );

    return NextResponse.json<ParcelEstimatorResponse>(estimate);
  } catch {
    return NextResponse.json<ParcelEstimatorErrorResponse>(
      {
        error: "Estimator unavailable right now. Add package weight manually.",
        code: "estimator_unavailable",
      },
      { status: 503 },
    );
  }
}
