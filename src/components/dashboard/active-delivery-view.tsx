"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Package2, Route } from "lucide-react";
import { AppButton } from "@/components/shared/app-button";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { missionStatusLabels } from "@/constants/mission";
import { useCreatedDeliveryOrders } from "@/hooks/use-created-delivery-orders";
import type { CreatedDeliveryOrder } from "@/types/create-delivery";
import type { MissionStatus } from "@/types/mission";

function isActiveOrder(order: CreatedDeliveryOrder) {
  return (
    order.fulfillmentStatus === "active_mission" ||
    order.paymentStatus === "paid" ||
    order.paymentStatus === "processing"
  ) && order.fulfillmentStatus !== "completed_mission" &&
    order.fulfillmentStatus !== "failed_mission" &&
    order.fulfillmentStatus !== "canceled";
}

function getOrderStatusLabel(order: CreatedDeliveryOrder) {
  if (order.missionStatus && order.missionStatus in missionStatusLabels) {
    return missionStatusLabels[order.missionStatus as MissionStatus];
  }

  if (order.paymentStatus === "paid") {
    return "Order placed";
  }

  if (order.paymentStatus === "processing") {
    return "Payment processing";
  }

  return "Payment required";
}

export function ActiveDeliveryView() {
  const orders = useCreatedDeliveryOrders();

  const activeOrder = useMemo(
    () => orders.find((order) => isActiveOrder(order)) ?? null,
    [orders],
  );

  return (
    <section className="grid gap-6">
      <PageHeader
        eyebrow="Active delivery"
        title="Live delivery access"
        description="Open the current order tracking workspace when a delivery is active."
      />

      <SectionCard
        eyebrow={activeOrder ? "Tracking" : "No active delivery"}
        title={activeOrder ? getOrderStatusLabel(activeOrder) : "No delivery is active"}
        description={
          activeOrder
            ? "Continue to order details for the live map, delivery updates and locker actions."
            : "Create and pay for a delivery to start live tracking."
        }
      >
        {activeOrder ? (
          <div className="grid gap-4">
            <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-foreground">{activeOrder.id}</p>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {activeOrder.payload.selectedPickupPoint.label} to{" "}
                    {activeOrder.payload.selectedDropoffPoint.label}
                  </p>
                </div>
                <StatusBadge label={getOrderStatusLabel(activeOrder)} tone="info" />
              </div>
            </div>
            <AppButton asChild className="w-full sm:w-fit">
              <Link href={activeOrder.href}>
                Track live
                <ArrowRight className="size-4" />
              </Link>
            </AppButton>
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="rounded-[calc(var(--radius)+0.375rem)] border border-dashed border-border/80 bg-secondary/30 p-4">
              <div className="flex items-start gap-3">
                <Package2 className="mt-0.5 size-4 text-foreground" />
                <p className="text-sm leading-6 text-muted-foreground">
                  Active tracking appears here after payment is secured.
                </p>
              </div>
            </div>
            <AppButton asChild className="w-full sm:w-fit">
              <Link href="/client/create-delivery">
                <Route className="size-4" />
                Create delivery
              </Link>
            </AppButton>
          </div>
        )}
      </SectionCard>
    </section>
  );
}
