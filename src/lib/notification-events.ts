import { createInAppNotification } from "@/lib/notifications";
import { showToast } from "@/lib/toast-store";
import { getRecipientTrackingPath } from "@/lib/recipient-tracking";
import type { CreatedDeliveryOrder } from "@/types/create-delivery";
import type { MissionStatus } from "@/types/mission";

type NotificationContext = {
  userId?: string | null;
  email?: string | null;
};

function getAbsoluteUrl(path: string) {
  if (typeof window !== "undefined") {
    return new URL(path, window.location.origin).toString();
  }

  return path;
}

function sendEmailEvent({
  event,
  email,
  order,
  trackingPath,
}: {
  event:
    | "order_confirmation"
    | "payment_confirmation"
    | "recipient_tracking_link"
    | "delivery_completed"
    | "order_cancelled";
  email?: string | null;
  order: CreatedDeliveryOrder;
  trackingPath?: string | null;
}) {
  if (!email || typeof window === "undefined") {
    return;
  }

  void fetch("/api/notifications/email", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      event,
      to: email,
      orderId: order.id,
      trackingUrl: trackingPath ? getAbsoluteUrl(trackingPath) : null,
    }),
  }).catch(() => undefined);
}

export function notifyOrderPlaced(
  order: CreatedDeliveryOrder,
  context: NotificationContext = {},
) {
  showToast({
    title: "Order confirmed",
    message: "Your drone delivery has been created.",
    tone: "success",
  });
  createInAppNotification({
    userId: context.userId,
    title: "Order confirmed",
    message: "Your drone delivery has been created.",
    type: "order",
    actionUrl: order.href,
  });
  sendEmailEvent({
    event: "order_confirmation",
    email: context.email,
    order,
  });
}

export function notifyTrackingAvailable(
  order: CreatedDeliveryOrder,
  context: NotificationContext = {},
) {
  const trackingPath = getRecipientTrackingPath({
    token: order.recipientTrackingToken,
  });

  showToast({
    title: "Tracking available",
    message: "Live tracking is ready.",
    tone: "info",
  });
  createInAppNotification({
    userId: context.userId,
    title: "Tracking available",
    message: "Live tracking is ready.",
    type: "mission",
    actionUrl: order.href,
  });
  sendEmailEvent({
    event: "recipient_tracking_link",
    email: context.email,
    order,
    trackingPath,
  });
}

export function notifyPaymentConfirmed(
  order: CreatedDeliveryOrder,
  context: NotificationContext = {},
) {
  showToast({
    title: "Payment secured",
    message: "SkySend is preparing dispatch.",
    tone: "success",
  });
  createInAppNotification({
    userId: context.userId,
    title: "Payment secured",
    message: "SkySend is preparing dispatch.",
    type: "payment",
    actionUrl: order.href,
  });
  sendEmailEvent({
    event: "payment_confirmation",
    email: context.email,
    order,
    trackingPath: order.href,
  });
}

export function notifyOrderCancelled(
  order: CreatedDeliveryOrder,
  context: NotificationContext = {},
) {
  showToast({
    title: "Order cancelled",
    message: "The dispatch was stopped before takeoff.",
    tone: "warning",
  });
  createInAppNotification({
    userId: context.userId,
    title: "Order cancelled",
    message: "The dispatch was stopped before takeoff.",
    type: "order",
    actionUrl: order.href,
  });
  sendEmailEvent({
    event: "order_cancelled",
    email: context.email,
    order,
  });
}

export function notifyDeliveryCompleted(
  order: CreatedDeliveryOrder,
  context: NotificationContext = {},
) {
  showToast({
    title: "Delivery completed",
    message: "The parcel was delivered successfully.",
    tone: "success",
  });
  createInAppNotification({
    userId: context.userId,
    title: "Delivery completed",
    message: "The parcel was delivered successfully.",
    type: "mission",
    actionUrl: order.href,
  });
  sendEmailEvent({
    event: "delivery_completed",
    email: context.email,
    order,
  });
}

export function notifyMissionStatus({
  order,
  status,
  droneLabel,
  context = {},
}: {
  order: CreatedDeliveryOrder;
  status: MissionStatus | null;
  droneLabel: string;
  context?: NotificationContext;
}) {
  if (status === "preflight_checks") {
    showToast({
      title: "Drone assigned",
      message: `${droneLabel} is preparing for dispatch.`,
      tone: "info",
    });
    createInAppNotification({
      userId: context.userId,
      title: "Drone assigned",
      message: `${droneLabel} is preparing for dispatch.`,
      type: "mission",
      actionUrl: order.href,
    });
  }

  if (status === "arrived_at_pickup") {
    createInAppNotification({
      userId: context.userId,
      title: "Drone arriving at pickup",
      message: "The drone is near the pickup meeting point.",
      type: "mission",
      actionUrl: order.href,
    });
  }

  if (status === "awaiting_pickup_pin" || status === "awaiting_recipient_pin") {
    createInAppNotification({
      userId: context.userId,
      title: "Locker PIN available",
      message: "Use the PIN on the drone locker keypad.",
      type: "mission",
      actionUrl: order.href,
    });
  }
}
