import type {
  CreatedDeliveryFulfillmentStatus,
  CreatedDeliveryOrder,
  CreatedDeliveryPaymentStatus,
  CreateDeliveryPayload,
  CreateDeliverySubmitStatus,
} from "@/types/create-delivery";
import {
  doesRecipientTokenMatchOrder,
  ensureRecipientTrackingToken,
} from "@/lib/recipient-tracking";
import { storeRecentPlacesFromOrder } from "@/lib/saved-places";

const createdOrderStoragePrefix = "skysend:create-delivery:order:";
const recipientTrackingStoragePrefix = "skysend:recipient-tracking:token:";
const orderStorageChangedEvent = "skysend:created-orders-changed";

function createLocalOrderId(createdAt: string) {
  const timestamp = Math.abs(Date.parse(createdAt) % 90000) + 10000;
  const entropy =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/\D/g, "").slice(0, 3)
      : Math.floor(Math.random() * 900 + 100).toString();

  return `SKY-PT-${timestamp}-${entropy.padEnd(3, "0")}`;
}

function getInitialOrderStatus(
  payload: CreateDeliveryPayload,
): CreateDeliverySubmitStatus {
  return payload.coverageStatus === "review" ? "pending_review" : "scheduled";
}

function getStorageTargets() {
  if (typeof window === "undefined") {
    return [];
  }

  return [window.sessionStorage, window.localStorage];
}

function writeCreatedDeliveryOrder(order: CreatedDeliveryOrder) {
  if (typeof window === "undefined") {
    return;
  }

  const orderWithToken = ensureRecipientTrackingToken(order);
  const serializedOrder = JSON.stringify(orderWithToken);

  getStorageTargets().forEach((storage) => {
    storage.setItem(`${createdOrderStoragePrefix}${orderWithToken.id}`, serializedOrder);
  });

  if (orderWithToken.recipientTrackingToken) {
    window.localStorage.setItem(
      `${recipientTrackingStoragePrefix}${orderWithToken.recipientTrackingToken}`,
      orderWithToken.id,
    );
  }

  window.dispatchEvent(new Event(orderStorageChangedEvent));
}

function readCreatedDeliveryOrdersFromStorage(
  storage: Storage,
  target: Map<string, CreatedDeliveryOrder>,
) {
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);

    if (!key?.startsWith(createdOrderStoragePrefix)) {
      continue;
    }

    const rawValue = storage.getItem(key);

    if (!rawValue) {
      continue;
    }

    try {
      const order = ensureRecipientTrackingToken(
        JSON.parse(rawValue) as CreatedDeliveryOrder,
      );
      target.set(order.id, order);
    } catch {
      continue;
    }
  }
}

export function subscribeCreatedDeliveryOrders(onStoreChange: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }

  window.addEventListener("storage", onStoreChange);
  window.addEventListener(orderStorageChangedEvent, onStoreChange);

  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(orderStorageChangedEvent, onStoreChange);
  };
}

export async function submitCreateDeliveryMock(
  payload: CreateDeliveryPayload,
): Promise<CreatedDeliveryOrder> {
  await new Promise((resolve) => window.setTimeout(resolve, 450));

  const id = createLocalOrderId(payload.createdAt);
  const createdOrder = ensureRecipientTrackingToken({
    id,
    status: getInitialOrderStatus(payload),
    paymentStatus: "unpaid",
    fulfillmentStatus: "order_created",
    missionId: null,
    missionStatus: null,
    stripePaymentIntentId: null,
    paidAt: null,
    completedAt: null,
    href: `/client/orders/${id}`,
    payload,
  });

  writeCreatedDeliveryOrder(createdOrder);
  storeRecentPlacesFromOrder(createdOrder);

  return createdOrder;
}

export function readCreatedDeliveryOrders(): CreatedDeliveryOrder[] {
  if (typeof window === "undefined") {
    return [];
  }

  const ordersById = new Map<string, CreatedDeliveryOrder>();
  readCreatedDeliveryOrdersFromStorage(window.localStorage, ordersById);
  readCreatedDeliveryOrdersFromStorage(window.sessionStorage, ordersById);

  return [...ordersById.values()].sort(
    (left, right) =>
      Date.parse(right.payload.createdAt) - Date.parse(left.payload.createdAt),
  );
}

export function readCreatedDeliveryOrder(
  orderId: string,
): CreatedDeliveryOrder | null {
  if (typeof window === "undefined") {
    return null;
  }

  const storageKey = `${createdOrderStoragePrefix}${orderId}`;
  const rawValue =
    window.sessionStorage.getItem(storageKey) ??
    window.localStorage.getItem(storageKey);

  if (!rawValue) {
    return null;
  }

  try {
    return ensureRecipientTrackingToken(
      JSON.parse(rawValue) as CreatedDeliveryOrder,
    );
  } catch {
    return null;
  }
}

export function readCreatedDeliveryOrderByRecipientTrackingToken(
  token: string,
): CreatedDeliveryOrder | null {
  if (typeof window === "undefined") {
    return null;
  }

  const decodedToken = decodeURIComponent(token);
  const indexedOrderId = window.localStorage.getItem(
    `${recipientTrackingStoragePrefix}${decodedToken}`,
  );
  const indexedOrder = indexedOrderId
    ? readCreatedDeliveryOrder(indexedOrderId)
    : null;

  if (
    indexedOrder &&
    doesRecipientTokenMatchOrder({ token: decodedToken, order: indexedOrder })
  ) {
    return indexedOrder;
  }

  const matchingOrder = readCreatedDeliveryOrders().find((order) =>
    doesRecipientTokenMatchOrder({ token: decodedToken, order }),
  );

  return matchingOrder ?? null;
}

export function updateCreatedDeliveryOrderPayment({
  orderId,
  paymentStatus,
  stripePaymentIntentId,
}: {
  orderId: string;
  paymentStatus: CreatedDeliveryPaymentStatus;
  stripePaymentIntentId?: string | null;
}): CreatedDeliveryOrder | null {
  const order = readCreatedDeliveryOrder(orderId);

  if (!order) {
    return null;
  }

  const updatedOrder: CreatedDeliveryOrder = {
    ...order,
    paymentStatus,
    stripePaymentIntentId:
      stripePaymentIntentId ?? order.stripePaymentIntentId ?? null,
    paidAt:
      paymentStatus === "paid"
        ? new Date().toISOString()
        : order.paidAt ?? null,
  };

  writeCreatedDeliveryOrder(updatedOrder);

  return updatedOrder;
}

export function updateCreatedDeliveryOrderFulfillment({
  orderId,
  fulfillmentStatus,
  missionId,
  missionStatus,
  completedAt,
}: {
  orderId: string;
  fulfillmentStatus: CreatedDeliveryFulfillmentStatus;
  missionId?: string | null;
  missionStatus?: string | null;
  completedAt?: string | null;
}): CreatedDeliveryOrder | null {
  const order = readCreatedDeliveryOrder(orderId);

  if (!order) {
    return null;
  }

  const updatedOrder: CreatedDeliveryOrder = {
    ...order,
    fulfillmentStatus,
    missionId: missionId ?? order.missionId ?? null,
    missionStatus: missionStatus ?? order.missionStatus ?? null,
    completedAt:
      completedAt ??
      (fulfillmentStatus === "completed_mission"
        ? new Date().toISOString()
        : order.completedAt ?? null),
  };

  writeCreatedDeliveryOrder(updatedOrder);

  return updatedOrder;
}
