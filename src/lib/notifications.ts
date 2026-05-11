import type {
  SkySendNotification,
  SkySendNotificationInput,
} from "@/types/notifications";

const notificationStorageKey = "skysend:notifications";
const notificationStoreChangedEvent = "skysend:notifications-changed";
const emptyNotifications: SkySendNotification[] = [];

let cachedStorageValue: string | null | undefined;
let cachedNotifications: SkySendNotification[] = emptyNotifications;

function createNotificationId() {
  const entropy =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);

  return `ntf_${Date.now().toString(36)}_${entropy}`;
}

function canUseStorage() {
  return typeof window !== "undefined";
}

function writeNotifications(notifications: SkySendNotification[]) {
  if (!canUseStorage()) {
    return;
  }

  const sortedNotifications = [...notifications].sort(
    (left, right) =>
      Date.parse(right.createdAt) - Date.parse(left.createdAt),
  );
  const nextStorageValue = JSON.stringify(sortedNotifications);

  cachedStorageValue = nextStorageValue;
  cachedNotifications = sortedNotifications;

  window.localStorage.setItem(notificationStorageKey, nextStorageValue);
  window.dispatchEvent(new Event(notificationStoreChangedEvent));
}

export function readNotifications(): SkySendNotification[] {
  if (!canUseStorage()) {
    return emptyNotifications;
  }

  const rawValue = window.localStorage.getItem(notificationStorageKey);

  if (rawValue === cachedStorageValue) {
    return cachedNotifications;
  }

  cachedStorageValue = rawValue;

  if (!rawValue) {
    cachedNotifications = emptyNotifications;
    return cachedNotifications;
  }

  try {
    const notifications = JSON.parse(rawValue) as SkySendNotification[];

    cachedNotifications = Array.isArray(notifications)
      ? [...notifications].sort(
          (left, right) =>
            Date.parse(right.createdAt) - Date.parse(left.createdAt),
        )
      : emptyNotifications;

    return cachedNotifications;
  } catch {
    cachedNotifications = emptyNotifications;
    return cachedNotifications;
  }
}

export function subscribeNotifications(onStoreChange: () => void) {
  if (!canUseStorage()) {
    return () => {};
  }

  window.addEventListener("storage", onStoreChange);
  window.addEventListener(notificationStoreChangedEvent, onStoreChange);

  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(notificationStoreChangedEvent, onStoreChange);
  };
}

export function createInAppNotification(input: SkySendNotificationInput) {
  const notification: SkySendNotification = {
    id: createNotificationId(),
    userId: input.userId ?? null,
    title: input.title,
    message: input.message,
    type: input.type,
    read: false,
    actionUrl: input.actionUrl ?? null,
    createdAt: new Date().toISOString(),
  };

  writeNotifications([notification, ...readNotifications()].slice(0, 60));

  return notification;
}

export function markNotificationAsRead(notificationId: string) {
  writeNotifications(
    readNotifications().map((notification) =>
      notification.id === notificationId
        ? { ...notification, read: true }
        : notification,
    ),
  );
}

export function markAllNotificationsAsRead() {
  writeNotifications(
    readNotifications().map((notification) => ({
      ...notification,
      read: true,
    })),
  );
}

export function getUnreadNotificationCount() {
  return readNotifications().filter((notification) => !notification.read).length;
}
