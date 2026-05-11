import { NextResponse } from "next/server";
import {
  buildHandoffPointResponse,
  fetchGeoapifyDetailsHandoffPoints,
  fetchGeoapifyPlacesHandoffPoints,
  fetchOverpassHandoffPoints,
} from "@/lib/handoff-points";
import type { CreateDeliveryAddressField } from "@/lib/create-delivery-addresses";
import type { HandoffPointRequest } from "@/types/handoff-points";
import type { GeocodedAddress } from "@/types/service-area";

const allowedFields = new Set<CreateDeliveryAddressField>(["pickup", "dropoff"]);

function getGeoapifyServerApiKey() {
  return (
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY?.trim() ||
    process.env.MAP_PROVIDER_SECRET_KEY?.trim() ||
    null
  );
}

function isGeoPoint(value: unknown) {
  if (!value || typeof value !== "object") {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    typeof record.latitude === "number" &&
    typeof record.longitude === "number" &&
    Number.isFinite(record.latitude) &&
    Number.isFinite(record.longitude)
  );
}

function isGeocodedAddress(value: unknown): value is GeocodedAddress {
  if (!value || typeof value !== "object") {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    typeof record.formattedAddress === "string" &&
    isGeoPoint(record.location)
  );
}

function parseHandoffPointRequest(value: unknown): HandoffPointRequest | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;

  if (
    !allowedFields.has(record.field as CreateDeliveryAddressField) ||
    !isGeocodedAddress(record.address) ||
    typeof record.isAddressEligible !== "boolean"
  ) {
    return null;
  }

  return {
    field: record.field as CreateDeliveryAddressField,
    address: record.address,
    isAddressEligible: record.isAddressEligible,
    suggestion:
      record.suggestion && typeof record.suggestion === "object"
        ? (record.suggestion as HandoffPointRequest["suggestion"])
        : null,
  };
}

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid handoff point request." },
      { status: 400 },
    );
  }

  const handoffRequest = parseHandoffPointRequest(body);

  if (!handoffRequest) {
    return NextResponse.json(
      { error: "Handoff point request requires field, address and coverage state." },
      { status: 400 },
    );
  }

  const geoapifyApiKey = getGeoapifyServerApiKey();
  const providerResults = await Promise.allSettled([
    ...(geoapifyApiKey
      ? [
          fetchGeoapifyPlacesHandoffPoints(handoffRequest, geoapifyApiKey),
          fetchGeoapifyDetailsHandoffPoints(handoffRequest, geoapifyApiKey),
        ]
      : []),
    fetchOverpassHandoffPoints(handoffRequest),
  ]);
  const providerPoints = providerResults.flatMap((result) => {
    return result.status === "fulfilled" ? result.value : [];
  });

  return NextResponse.json(
    buildHandoffPointResponse(handoffRequest, providerPoints),
  );
}
