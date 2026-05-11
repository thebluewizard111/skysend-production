"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  readCreatedDeliveryOrderByRecipientTrackingToken,
  subscribeCreatedDeliveryOrders,
} from "@/lib/create-delivery-submit";
import type { CreatedDeliveryOrder } from "@/types/create-delivery";

function getServerSnapshot() {
  return "null";
}

function createOrderSnapshot(token: string) {
  return () => {
    const order = readCreatedDeliveryOrderByRecipientTrackingToken(token);

    return JSON.stringify(order);
  };
}

export function useRecipientTrackingOrder(token: string) {
  const getSnapshot = useMemo(() => createOrderSnapshot(token), [token]);
  const snapshot = useSyncExternalStore(
    subscribeCreatedDeliveryOrders,
    getSnapshot,
    getServerSnapshot,
  );

  return useMemo<CreatedDeliveryOrder | null>(() => {
    try {
      return JSON.parse(snapshot) as CreatedDeliveryOrder | null;
    } catch {
      return null;
    }
  }, [snapshot]);
}
