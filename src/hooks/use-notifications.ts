"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  markAllNotificationsAsRead,
  markNotificationAsRead,
  readNotifications,
  subscribeNotifications,
} from "@/lib/notifications";

export function useNotifications() {
  const notifications = useSyncExternalStore(
    subscribeNotifications,
    readNotifications,
    readNotifications,
  );
  const unreadCount = useMemo(
    () => notifications.filter((notification) => !notification.read).length,
    [notifications],
  );

  return {
    notifications,
    unreadCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
  };
}
