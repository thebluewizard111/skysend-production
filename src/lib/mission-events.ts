import {
  missionActionLabels,
  missionStatusDescriptions,
  missionStatusLabels,
} from "@/constants/mission";
import type {
  Mission,
  MissionAction,
  MissionActor,
  MissionEvent,
  MissionEventId,
  MissionId,
  MissionStatus,
} from "@/types/mission";

export type MissionEventInput = {
  missionId: MissionId;
  status: MissionStatus;
  title: string;
  description: string;
  actor?: MissionActor;
  timestamp?: string;
  id?: MissionEventId;
};

export type StatusChangeEventInput = {
  missionId: MissionId;
  status: MissionStatus;
  timestamp?: string;
  actor?: MissionActor;
};

export type ActionEventInput = {
  missionId: MissionId;
  status: MissionStatus;
  action: MissionAction;
  timestamp?: string;
  actor?: MissionActor;
};

export type SystemEventInput = {
  missionId: MissionId;
  status: MissionStatus;
  title: string;
  description: string;
  timestamp?: string;
};

const statusEventCopy: Partial<
  Record<MissionStatus, Pick<MissionEvent, "title" | "description" | "actor">>
> = {
  mission_created: {
    title: "Order placed",
    description: "SkySend is preparing the drone for dispatch.",
    actor: "system",
  },
  preflight_checks: {
    title: "Drone assigned",
    description: "Battery, route and locker checks are ready.",
    actor: "system",
  },
  drone_dispatched: {
    title: "Drone leaving SkySend Pitești Hub",
    description: "The drone is heading to the pickup meeting point.",
    actor: "operator",
  },
  en_route_to_pickup: {
    title: "Drone heading to pickup",
    description: "The drone is flying toward the sender.",
    actor: "system",
  },
  arrived_at_pickup: {
    title: "Drone arrived at pickup",
    description: "The drone is above the pickup point.",
    actor: "system",
  },
  pickup_safety_check: {
    title: "Pickup area checked",
    description: "The area is clear for lowering the locker.",
    actor: "system",
  },
  locker_descending_pickup: {
    title: "Locker lowered",
    description: "The drone lowered the locker for sender parcel loading.",
    actor: "system",
  },
  locker_ascending_pickup: {
    title: "Locker secured",
    description: "The locker returned to its flight position.",
    actor: "system",
  },
  payload_verification: {
    title: "Parcel checked",
    description: "SkySend confirmed the parcel is safe for flight.",
    actor: "system",
  },
  parcel_secured: {
    title: "Parcel secured",
    description: "The drone is ready to fly to the recipient.",
    actor: "system",
  },
  en_route_to_dropoff: {
    title: "Drone heading to recipient",
    description: "The drone is flying toward the drop-off meeting point.",
    actor: "system",
  },
  arrived_at_dropoff: {
    title: "Drone arrived at drop-off",
    description: "The drone is above the drop-off point.",
    actor: "system",
  },
  dropoff_safety_check: {
    title: "Drop-off area checked",
    description: "The area is clear for lowering the locker.",
    actor: "system",
  },
  locker_descending_dropoff: {
    title: "Locker lowered",
    description: "The drone lowered the locker for recipient collection.",
    actor: "system",
  },
  locker_ascending_dropoff: {
    title: "Locker secured",
    description: "The locker returned to the drone.",
    actor: "system",
  },
  delivery_completed: {
    title: "Delivery completed",
    description: "The parcel was collected by the recipient.",
    actor: "system",
  },
  proof_generated: {
    title: "Delivery record saved",
    description: "Delivery details were saved to the order.",
    actor: "system",
  },
  mission_closed: {
    title: "Delivery closed",
    description: "The delivery is complete.",
    actor: "system",
  },
  mission_failed: {
    title: "Delivery paused",
    description: "This delivery cannot continue right now.",
    actor: "operator",
  },
  fallback_required: {
    title: "Support needed",
    description: "SkySend support will handle the next step.",
    actor: "operator",
  },
};

const actionEventCopy: Record<
  MissionAction,
  Pick<MissionEvent, "title" | "description" | "actor">
> = {
  confirm_sender_position: {
    title: "Sender confirmed drone position",
    description: "The sender confirmed they can see the drone at pickup.",
    actor: "sender",
  },
  verify_pickup_pin: {
    title: "Pickup PIN used on locker",
    description: "The locker was opened from the drone keypad.",
    actor: "sender",
  },
  confirm_parcel_loaded: {
    title: "Parcel loaded",
    description:
      "The sender confirmed the parcel was placed inside the drone locker.",
    actor: "sender",
  },
  confirm_recipient_position: {
    title: "Recipient confirmed drone position",
    description: "The recipient confirmed they can see the drone at drop-off.",
    actor: "recipient",
  },
  verify_recipient_pin: {
    title: "Recipient PIN used on locker",
    description: "The locker was opened from the drone keypad.",
    actor: "recipient",
  },
  confirm_parcel_collected: {
    title: "Parcel collected",
    description:
      "The recipient confirmed the parcel was collected from the drone locker.",
    actor: "recipient",
  },
  trigger_fallback: {
    title: "Support requested",
    description: "SkySend support was requested for this delivery.",
    actor: "operator",
  },
};

function createMissionEventId(
  missionId: MissionId,
  timestamp: string,
): MissionEventId {
  const entropy =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  const safeTimestamp = Date.parse(timestamp).toString(36);

  return `event_${missionId}_${safeTimestamp}_${entropy}`;
}

function getCurrentTimestamp() {
  return new Date().toISOString();
}

export function createMissionEvent({
  missionId,
  status,
  title,
  description,
  actor = "system",
  timestamp = getCurrentTimestamp(),
  id,
}: MissionEventInput): MissionEvent {
  return {
    id: id ?? createMissionEventId(missionId, timestamp),
    missionId,
    timestamp,
    status,
    title,
    description,
    actor,
  };
}

export function createStatusChangeEvent({
  missionId,
  status,
  timestamp,
  actor,
}: StatusChangeEventInput): MissionEvent {
  const copy = statusEventCopy[status] ?? {
    title: missionStatusLabels[status],
    description: missionStatusDescriptions[status],
    actor: "system" as const,
  };

  return createMissionEvent({
    missionId,
    status,
    timestamp,
    title: copy.title,
    description: copy.description,
    actor: actor ?? copy.actor,
  });
}

export function createActionEvent({
  missionId,
  status,
  action,
  timestamp,
  actor,
}: ActionEventInput): MissionEvent {
  const copy = actionEventCopy[action];

  return createMissionEvent({
    missionId,
    status,
    timestamp,
    title: copy.title ?? missionActionLabels[action],
    description: copy.description,
    actor: actor ?? copy.actor,
  });
}

export function createSystemEvent({
  missionId,
  status,
  title,
  description,
  timestamp,
}: SystemEventInput): MissionEvent {
  return createMissionEvent({
    missionId,
    status,
    title,
    description,
    timestamp,
    actor: "system",
  });
}

export function appendMissionEvent(
  mission: Mission,
  event: MissionEvent,
): Mission {
  return {
    ...mission,
    events: [...mission.events, event],
  };
}
