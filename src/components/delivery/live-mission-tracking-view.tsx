"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import {
  ArrowLeft,
  CreditCard,
  FileCheck2,
  Package2,
  Route,
  XCircle,
} from "lucide-react";
import { LiveMissionMap } from "@/components/mission/live-mission-map";
import { LockerSimulation } from "@/components/mission/locker-simulation";
import { MissionActionPanel } from "@/components/mission/mission-action-panel";
import { MissionControlBar } from "@/components/mission/mission-control-bar";
import { MissionEventLog } from "@/components/mission/mission-event-log";
import { MissionTimeline } from "@/components/mission/mission-timeline";
import { MissionBrief } from "@/components/mission/mission-brief";
import { PayloadVerification } from "@/components/mission/payload-verification";
import {
  isProofOfDeliveryReady,
  ProofOfDelivery,
} from "@/components/mission/proof-of-delivery";
import { RecipientTrackingLinkCard } from "@/components/recipient/recipient-tracking-link-card";
import { RepeatDeliveryButton } from "@/components/delivery/repeat-delivery-button";
import { SafetyChecklist } from "@/components/mission/safety-checklist";
import { AppButton } from "@/components/shared/app-button";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { useMissionRuntime } from "@/hooks/use-mission-runtime";
import { updateCreatedDeliveryOrderFulfillment } from "@/lib/create-delivery-submit";
import {
  notifyDeliveryCompleted,
  notifyMissionStatus,
  notifyOrderCancelled,
} from "@/lib/notification-events";
import type {
  CreatedDeliveryOrder,
  CreatedDeliveryPaymentStatus,
} from "@/types/create-delivery";
import type { MissionStatus } from "@/types/mission";

type LiveMissionTrackingViewProps = {
  order: CreatedDeliveryOrder;
  statusLabel: string;
  urgencyLabel: string;
  priceLabel: string;
  etaLabel: string;
  paymentLabel: string;
  parcelSummary: string;
  droneSummary: string;
  outcomeSummary?: string | null;
  startOnMount?: boolean;
  paymentStatus?: CreatedDeliveryPaymentStatus;
  checkoutHref?: string;
};

const paymentStatusLabels: Record<CreatedDeliveryPaymentStatus, string> = {
  unpaid: "Unpaid",
  processing: "Processing",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
};

function formatCurrency(amountMinor: number, currency: string) {
  return new Intl.NumberFormat("ro-RO", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

function getPaymentTone(status: CreatedDeliveryPaymentStatus) {
  switch (status) {
    case "paid":
      return "success" as const;
    case "failed":
    case "refunded":
      return "destructive" as const;
    case "processing":
      return "info" as const;
    default:
      return "warning" as const;
  }
}

function getPaymentGateCopy(status: CreatedDeliveryPaymentStatus) {
  switch (status) {
    case "processing":
      return {
        title: "Payment is processing",
        description:
          "SkySend is waiting for card payment confirmation before dispatch.",
        action: "Complete payment",
      };
    case "failed":
      return {
        title: "Payment failed",
        description:
          "Dispatch has not started. Retry payment to unlock dispatch.",
        action: "Retry payment",
      };
    case "refunded":
      return {
        title: "Payment refunded",
        description:
          "Dispatch is blocked because the payment has been refunded.",
        action: "Review payment",
      };
    default:
      return {
        title: "Payment required before dispatch",
        description:
          "Complete card payment before SkySend starts the live delivery.",
        action: "Complete payment",
      };
  }
}

export function LiveMissionTrackingView({
  order,
  statusLabel,
  urgencyLabel,
  priceLabel,
  etaLabel,
  paymentLabel,
  parcelSummary,
  droneSummary,
  outcomeSummary,
  startOnMount = true,
  paymentStatus = "paid",
  checkoutHref,
}: LiveMissionTrackingViewProps) {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const [shouldShowMissionBrief, setShouldShowMissionBrief] = useState(
    () => searchParams.get("brief") === "1",
  );
  const [isOrderCancelled, setIsOrderCancelled] = useState(
    () => order.fulfillmentStatus === "canceled",
  );
  const [dispatchCountdown, setDispatchCountdown] = useState(() =>
    paymentStatus === "paid" &&
    startOnMount &&
    order.fulfillmentStatus !== "active_mission" &&
    order.fulfillmentStatus !== "completed_mission" &&
    order.fulfillmentStatus !== "failed_mission" &&
    order.fulfillmentStatus !== "fallback_required" &&
    order.fulfillmentStatus !== "canceled"
      ? 5
      : 0,
  );
  const notifiedMissionStatusesRef = useRef(new Set<MissionStatus>());
  const hasNotifiedDeliveryCompletedRef = useRef(false);
  const {
    currentMission,
    currentStatus,
    isMissionRunning,
    createMissionFromOrder,
    startMission,
    resetMission,
  } = useMissionRuntime();
  const recipientMissionId =
    currentMission?.sourceOrderId === order.id ? currentMission.id : null;
  const isPaymentPaid = paymentStatus === "paid";
  const isCancelWindowOpen =
    isPaymentPaid &&
    startOnMount &&
    !isOrderCancelled &&
    dispatchCountdown > 0 &&
    !isMissionRunning &&
    currentStatus !== "drone_dispatched";
  const effectiveCheckoutHref = checkoutHref ?? `/client/checkout/${order.id}`;
  const pricingSnapshot = order.payload.pricingSnapshot;
  const shouldShowProof =
    currentMission?.sourceOrderId === order.id &&
    isProofOfDeliveryReady(currentStatus);

  const handleCancelOrder = () => {
    setIsOrderCancelled(true);
    setDispatchCountdown(0);
    resetMission();
    updateCreatedDeliveryOrderFulfillment({
      orderId: order.id,
      fulfillmentStatus: "canceled",
      missionId: currentMission?.id ?? order.missionId ?? null,
      missionStatus: "mission_failed",
    });
    notifyOrderCancelled(order, {
      userId: user?.id ?? null,
      email: user?.primaryEmailAddress?.emailAddress ?? null,
    });
  };

  useEffect(() => {
    if (!isPaymentPaid || isOrderCancelled) {
      return;
    }

    if (currentMission?.sourceOrderId === order.id) {
      if (
        startOnMount &&
        !shouldShowMissionBrief &&
        dispatchCountdown <= 0 &&
        !isMissionRunning &&
        currentStatus !== "mission_closed"
      ) {
        startMission();
      }

      return;
    }

    createMissionFromOrder(order);
  }, [
    createMissionFromOrder,
    currentMission?.sourceOrderId,
    currentStatus,
    dispatchCountdown,
    isPaymentPaid,
    isMissionRunning,
    isOrderCancelled,
    order,
    shouldShowMissionBrief,
    startMission,
    startOnMount,
  ]);

  useEffect(() => {
    if (!currentStatus || currentMission?.sourceOrderId !== order.id) {
      return;
    }

    if (notifiedMissionStatusesRef.current.has(currentStatus)) {
      return;
    }

    if (
      currentStatus === "preflight_checks" ||
      currentStatus === "arrived_at_pickup" ||
      currentStatus === "awaiting_pickup_pin" ||
      currentStatus === "awaiting_recipient_pin"
    ) {
      notifyMissionStatus({
        order,
        status: currentStatus,
        droneLabel: droneSummary,
        context: {
          userId: user?.id ?? null,
          email: user?.primaryEmailAddress?.emailAddress ?? null,
        },
      });
      notifiedMissionStatusesRef.current.add(currentStatus);
    }
  }, [
    currentMission?.sourceOrderId,
    currentStatus,
    droneSummary,
    order,
    user?.id,
    user?.primaryEmailAddress?.emailAddress,
  ]);

  useEffect(() => {
    if (
      hasNotifiedDeliveryCompletedRef.current ||
      currentMission?.sourceOrderId !== order.id ||
      !isProofOfDeliveryReady(currentStatus)
    ) {
      return;
    }

    notifyDeliveryCompleted(order, {
      userId: user?.id ?? null,
      email: user?.primaryEmailAddress?.emailAddress ?? null,
    });
    hasNotifiedDeliveryCompletedRef.current = true;
  }, [
    currentMission?.sourceOrderId,
    currentStatus,
    order,
    user?.id,
    user?.primaryEmailAddress?.emailAddress,
  ]);

  useEffect(() => {
    if (
      !isPaymentPaid ||
      !startOnMount ||
      !shouldShowMissionBrief ||
      isOrderCancelled
    ) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setShouldShowMissionBrief(false);
    }, 3200);

    return () => window.clearTimeout(timeout);
  }, [isOrderCancelled, isPaymentPaid, shouldShowMissionBrief, startOnMount]);

  useEffect(() => {
    if (!isCancelWindowOpen) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setDispatchCountdown((value) => Math.max(0, value - 1));
    }, 1000);

    return () => window.clearTimeout(timeout);
  }, [dispatchCountdown, isCancelWindowOpen]);

  useEffect(() => {
    if (
      !isPaymentPaid ||
      isOrderCancelled ||
      dispatchCountdown > 0 ||
      !currentMission ||
      currentMission.sourceOrderId !== order.id
    ) {
      return;
    }

    if (isProofOfDeliveryReady(currentStatus)) {
      updateCreatedDeliveryOrderFulfillment({
        orderId: order.id,
        fulfillmentStatus: "completed_mission",
        missionId: currentMission.id,
        missionStatus: currentStatus,
        completedAt:
          currentMission.closedAt ??
          currentMission.completedAt ??
          currentMission.updatedAt,
      });
      return;
    }

    if (currentStatus === "mission_failed") {
      updateCreatedDeliveryOrderFulfillment({
        orderId: order.id,
        fulfillmentStatus: "failed_mission",
        missionId: currentMission.id,
        missionStatus: currentStatus,
      });
      return;
    }

    if (currentStatus === "fallback_required") {
      updateCreatedDeliveryOrderFulfillment({
        orderId: order.id,
        fulfillmentStatus: "fallback_required",
        missionId: currentMission.id,
        missionStatus: currentStatus,
      });
      return;
    }

    updateCreatedDeliveryOrderFulfillment({
      orderId: order.id,
      fulfillmentStatus: "active_mission",
      missionId: currentMission.id,
      missionStatus: currentStatus,
    });
  }, [
    currentMission,
    currentStatus,
    dispatchCountdown,
    isOrderCancelled,
    isPaymentPaid,
    order.id,
  ]);

  if (!isPaymentPaid) {
    const paymentCopy = getPaymentGateCopy(paymentStatus);

    return (
      <section className="app-container flex flex-col gap-6">
        <PageHeader
        eyebrow="Order Tracking"
          title={order.id}
          description="Mission dispatch is locked until payment is confirmed."
          actions={[
            {
              label: "Back to Orders",
              href: "/client/orders",
              variant: "ghost",
              icon: <ArrowLeft className="size-4" />,
            },
          ]}
        />

        <SectionCard
          eyebrow="Payment"
          title={paymentCopy.title}
          description={paymentCopy.description}
        >
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-5">
              <div>
                <p className="font-medium text-foreground">Payment status</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {paymentLabel}. Dispatch opens automatically after payment
                  confirmation.
                </p>
              </div>
              <StatusBadge
                label={paymentStatusLabels[paymentStatus]}
                tone={getPaymentTone(paymentStatus)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-background p-5">
                <div className="flex items-center gap-3">
                  <Package2 className="size-4 text-foreground" />
                  <p className="font-medium text-foreground">Parcel</p>
                </div>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">
                  {parcelSummary}
                </p>
              </div>
              <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-background p-5">
                <div className="flex items-center gap-3">
                  <Route className="size-4 text-foreground" />
                  <p className="font-medium text-foreground">Route</p>
                </div>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">
                  {order.payload.pickupAddress.formattedAddress}
                  <br />
                  {order.payload.dropoffAddress.formattedAddress}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <AppButton asChild size="lg" className="w-full sm:w-fit">
                <Link href={effectiveCheckoutHref}>
                  <CreditCard className="size-4" />
                  {paymentCopy.action}
                </Link>
              </AppButton>
              <RepeatDeliveryButton
                order={order}
                size="lg"
                className="w-full sm:w-fit"
              />
              <AppButton asChild variant="outline" size="lg" className="w-full sm:w-fit">
                <Link href="/client/orders">Back to orders</Link>
              </AppButton>
            </div>
          </div>
        </SectionCard>
      </section>
    );
  }

  if (isOrderCancelled) {
    return (
      <section className="app-container flex flex-col gap-6">
        <PageHeader
          eyebrow="Order Tracking"
          title={order.id}
          description="Dispatch did not start for this order."
          actions={[
            {
              label: "Back to Orders",
              href: "/client/orders",
              variant: "ghost",
              icon: <ArrowLeft className="size-4" />,
            },
          ]}
        />

        <SectionCard
          eyebrow="Order"
          title="Order cancelled"
          description="The order was stopped before drone dispatch."
        >
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-5">
              <div>
                <p className="font-medium text-foreground">Dispatch not started</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Payment remains attached to the order record. No drone was
                  launched from the hub.
                </p>
              </div>
              <StatusBadge label="Cancelled" tone="warning" />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <AppButton asChild size="lg" className="w-full sm:w-fit">
                <Link href="/client/create-delivery">Create delivery</Link>
              </AppButton>
              <RepeatDeliveryButton
                order={order}
                size="lg"
                className="w-full sm:w-fit"
              />
              <AppButton
                asChild
                variant="outline"
                size="lg"
                className="w-full sm:w-fit"
              >
                <Link href="/client/orders">Back to orders</Link>
              </AppButton>
            </div>
          </div>
        </SectionCard>
      </section>
    );
  }

  if (isCancelWindowOpen) {
    return (
      <section className="app-container flex flex-col gap-6">
        <PageHeader
          eyebrow="Order Tracking"
          title={order.id}
          description="Your order is confirmed. Dispatch starts shortly."
          actions={[
            {
              label: "Back to Orders",
              href: "/client/orders",
              variant: "ghost",
              icon: <ArrowLeft className="size-4" />,
            },
          ]}
        />

        <SectionCard
          eyebrow="Order placed"
          title={`Dispatch starts in ${dispatchCountdown} seconds`}
          description="You can cancel before the drone leaves the hub."
        >
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              <StatusBadge label="Payment secured" tone="success" />
              <StatusBadge label="Dispatch not started" tone="neutral" />
              <StatusBadge label="Pitești operations" tone="neutral" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-background p-5">
                <p className="font-medium text-foreground">Pickup</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {order.payload.selectedPickupPoint.label}
                </p>
              </div>
              <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-background p-5">
                <p className="font-medium text-foreground">Drop-off</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {order.payload.selectedDropoffPoint.label}
                </p>
              </div>
            </div>
            <AppButton
              type="button"
              variant="outline"
              size="lg"
              onClick={handleCancelOrder}
              className="w-full sm:w-fit"
            >
              <XCircle className="size-4" />
              Cancel order
            </AppButton>
          </div>
        </SectionCard>
      </section>
    );
  }

  if (shouldShowMissionBrief && currentMission?.sourceOrderId === order.id) {
    return <MissionBrief mission={currentMission} etaLabel={etaLabel} />;
  }

  return (
    <section className="app-container flex flex-col gap-6 pb-12">
      <PageHeader
          eyebrow="Live Delivery"
        title={order.id}
        description="Follow the SkySend delivery from the Pitești hub through pickup, flight, drop-off and final proof."
        actions={[
          {
            label: "Back to Orders",
            href: "/client/orders",
            variant: "ghost",
            icon: <ArrowLeft className="size-4" />,
          },
        ]}
      />

      <MissionControlBar
        orderId={order.id}
        pickupLabel={order.payload.selectedPickupPoint.label}
        dropoffLabel={order.payload.selectedDropoffPoint.label}
        statusLabel={statusLabel}
        urgencyLabel={urgencyLabel}
        etaLabel={etaLabel}
        priceLabel={priceLabel}
        droneClassLabel={droneSummary}
      />

      <div className="flex flex-wrap items-center gap-2 rounded-[var(--ui-radius-card)] border border-border/80 bg-card/70 p-3 shadow-[var(--elevation-soft)]">
        <StatusBadge
          label={`Payment ${paymentStatusLabels[paymentStatus]}`}
          tone={getPaymentTone(paymentStatus)}
        />
        <StatusBadge label="Dispatch active" tone="success" />
        <StatusBadge label="Pitești operations" tone="neutral" />
        <RepeatDeliveryButton order={order} />
      </div>

      {shouldShowProof && currentMission ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <ProofOfDelivery
            mission={currentMission}
            orderId={order.id}
            paymentStatus={paymentStatus}
            paymentLabel={paymentLabel}
            finalPriceLabel={priceLabel}
          />
          <MissionEventLog />
        </div>
      ) : (
        <>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(22rem,0.55fr)] xl:items-start">
            <LiveMissionMap
              className="min-h-[34rem] xl:min-h-[44rem]"
              mapClassName="min-h-[30rem] md:min-h-[38rem] xl:min-h-[42rem]"
              fallbackPickup={{
                label: order.payload.selectedPickupPoint.label,
                point: order.payload.selectedPickupPoint.location,
              }}
              fallbackDropoff={{
                label: order.payload.selectedDropoffPoint.label,
                point: order.payload.selectedDropoffPoint.location,
              }}
            />

            <aside className="grid gap-4 xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto xl:pr-1">
              <MissionActionPanel />
              <LockerSimulation />
              <SafetyChecklist />
              <PayloadVerification
                orderId={order.id}
                parcel={order.payload.parcel}
                droneClass={order.payload.recommendedDroneClass}
              />
            </aside>
          </div>

          <div className="hidden gap-5 xl:grid xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
            <MissionTimeline />
            <MissionEventLog />
          </div>

          <details className="rounded-[var(--ui-radius-card)] border border-border bg-card p-5 shadow-[var(--elevation-card)] xl:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium text-foreground">
              Mission trace
              <StatusBadge label="Timeline and event log" tone="neutral" />
            </summary>
            <div className="mt-5 grid gap-5">
              <MissionTimeline />
              <MissionEventLog />
            </div>
          </details>
        </>
      )}

      <details className="rounded-[var(--ui-radius-card)] border border-border/80 bg-card/80 p-5 shadow-[var(--elevation-card)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium text-foreground">
          Delivery context
          <StatusBadge label="Order details" tone="neutral" />
        </summary>
        <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <SectionCard
          eyebrow="Summary"
          title="Delivery summary"
          description="Compact order context remains available while the delivery is active."
          size="sm"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-5">
              <div className="flex items-center gap-3">
                <Package2 className="size-4 text-foreground" />
                <p className="font-medium text-foreground">Parcel</p>
              </div>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                {parcelSummary}
              </p>
            </div>
            <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-5">
              <div className="flex items-center gap-3">
                <Route className="size-4 text-foreground" />
                <p className="font-medium text-foreground">Route</p>
              </div>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                {order.payload.pickupAddress.formattedAddress}
                <br />
                {order.payload.dropoffAddress.formattedAddress}
              </p>
            </div>
            <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-5">
              <p className="font-medium text-foreground">Drone</p>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                {droneSummary}
              </p>
            </div>
            <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-5">
              <p className="font-medium text-foreground">Payment</p>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                {paymentLabel}
              </p>
            </div>
            <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-5">
              <p className="font-medium text-foreground">Pricing</p>
              <div className="mt-3 grid gap-2">
                {pricingSnapshot.breakdown.slice(0, 4).map((item) => (
                  <div
                    key={item.type}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="text-muted-foreground">{item.label}</span>
                    <span className="font-medium text-foreground">
                      {formatCurrency(item.amount.amountMinor, item.amount.currency)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-3 border-t border-border/80 pt-2 text-sm">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-medium text-foreground">{priceLabel}</span>
                </div>
              </div>
            </div>
          </div>

          <RecipientTrackingLinkCard
            missionId={recipientMissionId}
            token={order.recipientTrackingToken}
            compact
          />
        </SectionCard>

        <SectionCard
          eyebrow="Proof"
          title="Proof of delivery"
          description="Final proof combines locker state, delivery updates and telemetry."
          size="sm"
        >
          <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-5">
            <div className="flex items-center gap-3">
              <FileCheck2 className="size-4 text-foreground" />
              <p className="font-medium text-foreground">
                {currentStatus === "mission_closed" ? "Proof ready" : "Proof pending"}
              </p>
            </div>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              {outcomeSummary ??
                "Proof will be available after recipient collection and mission closeout."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <StatusBadge label="PIN records" tone="neutral" />
              <StatusBadge label="Locker state" tone="neutral" />
              <StatusBadge label="Telemetry" tone="neutral" />
              <StatusBadge label="Event log" tone="neutral" />
            </div>
          </div>
        </SectionCard>
        </div>
      </details>
    </section>
  );
}
