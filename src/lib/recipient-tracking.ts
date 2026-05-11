import type { CreatedDeliveryOrder } from "@/types/create-delivery";
import type { Mission, MissionStatus } from "@/types/mission";

const recipientTokenPrefix = "rpt_";
const defaultTokenLifetimeDays = 14;

function toBase64Url(bytes: Uint8Array) {
  let binary = "";

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function createExpiry(days = defaultTokenLifetimeDays) {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + days);

  return expiresAt.toISOString();
}

export function generateRecipientTrackingToken() {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);

    return `${recipientTokenPrefix}${toBase64Url(bytes)}`;
  }

  return `${recipientTokenPrefix}${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

export function isRecipientTrackingTokenExpired(
  expiresAt?: string | null,
  now = new Date(),
) {
  if (!expiresAt) {
    return false;
  }

  const expiry = new Date(expiresAt);

  if (Number.isNaN(expiry.getTime())) {
    return true;
  }

  return expiry <= now;
}

export function ensureRecipientTrackingToken(
  order: CreatedDeliveryOrder,
): CreatedDeliveryOrder {
  if (
    order.recipientTrackingToken &&
    !isRecipientTrackingTokenExpired(order.recipientTrackingTokenExpiresAt)
  ) {
    return order;
  }

  return {
    ...order,
    recipientTrackingToken: generateRecipientTrackingToken(),
    recipientTrackingTokenExpiresAt: createExpiry(),
  };
}

export function getRecipientTrackingPath({
  token,
}: {
  token?: string | null;
}) {
  if (!token) {
    return "/track/unavailable";
  }

  return `/track/${encodeURIComponent(token)}`;
}

export function doesRecipientTokenMatchOrder({
  token,
  order,
}: {
  token: string;
  order: CreatedDeliveryOrder;
}) {
  const decodedToken = decodeURIComponent(token);

  return (
    Boolean(order.recipientTrackingToken) &&
    decodedToken === order.recipientTrackingToken &&
    !isRecipientTrackingTokenExpired(order.recipientTrackingTokenExpiresAt)
  );
}

export function doesRecipientTokenMatchMission({
  token,
  mission,
  order,
}: {
  token: string;
  mission: Mission;
  order?: CreatedDeliveryOrder | null;
}) {
  if (order) {
    return (
      mission.sourceOrderId === order.id &&
      doesRecipientTokenMatchOrder({ token, order })
    );
  }

  return false;
}

export function getPublicRecipientStatusLabel(status: MissionStatus | null) {
  switch (status) {
    case "mission_created":
    case "preflight_checks":
    case "drone_dispatched":
      return "Preparing drone";
    case "en_route_to_pickup":
    case "arrived_at_pickup":
    case "awaiting_sender_position_confirmation":
    case "awaiting_pickup_pin":
    case "pickup_safety_check":
    case "locker_descending_pickup":
    case "awaiting_parcel_load":
    case "locker_ascending_pickup":
    case "payload_verification":
      return "Drone heading to pickup";
    case "parcel_secured":
      return "Parcel secured";
    case "en_route_to_dropoff":
      return "Drone heading to you";
    case "arrived_at_dropoff":
    case "dropoff_safety_check":
    case "locker_descending_dropoff":
    case "locker_ascending_dropoff":
      return "Arriving at drop-off";
    case "awaiting_recipient_position_confirmation":
    case "awaiting_recipient_pin":
    case "awaiting_parcel_collection":
      return "Waiting for recipient";
    case "delivery_completed":
    case "proof_generated":
    case "mission_closed":
      return "Delivered";
    case "mission_failed":
    case "fallback_required":
      return "Delivery needs attention";
    default:
      return "Preparing drone";
  }
}
