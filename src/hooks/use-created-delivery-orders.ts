"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  readCreatedDeliveryOrders,
  subscribeCreatedDeliveryOrders,
} from "@/lib/create-delivery-submit";
import type { CreatedDeliveryOrder } from "@/types/create-delivery";

function getOrderStorageSnapshot() {
  return JSON.stringify(readCreatedDeliveryOrders());
}

function getServerOrderStorageSnapshot() {
  return "[]";
}

export function useCreatedDeliveryOrders() {
  const snapshot = useSyncExternalStore(
    subscribeCreatedDeliveryOrders,
    getOrderStorageSnapshot,
    getServerOrderStorageSnapshot,
  );

  return useMemo<CreatedDeliveryOrder[]>(() => {
    try {
      return JSON.parse(snapshot) as CreatedDeliveryOrder[];
    } catch {
      return [];
    }
  }, [snapshot]);
}
