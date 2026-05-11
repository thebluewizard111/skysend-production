import type {
  LockerState,
  MissionAction,
  MissionStatus,
} from "@/types/mission";

export const missionStatusLabels: Record<MissionStatus, string> = {
  mission_created: "Order placed",
  preflight_checks: "Preparing drone",
  drone_dispatched: "Drone leaving hub",
  en_route_to_pickup: "Drone heading to pickup",
  arrived_at_pickup: "Drone is above the pickup point",
  awaiting_sender_position_confirmation: "Waiting for sender",
  awaiting_pickup_pin: "Use the PIN on the locker keypad",
  pickup_safety_check: "Checking pickup area",
  locker_descending_pickup: "Locker lowering",
  awaiting_parcel_load: "Parcel ready to load",
  locker_ascending_pickup: "Locker securing",
  payload_verification: "Checking parcel",
  parcel_secured: "Parcel secured",
  en_route_to_dropoff: "Flying to recipient",
  arrived_at_dropoff: "Arriving at drop-off",
  awaiting_recipient_position_confirmation: "Waiting for recipient",
  awaiting_recipient_pin: "Use the PIN on the locker keypad",
  dropoff_safety_check: "Checking drop-off area",
  locker_descending_dropoff: "Locker lowering",
  awaiting_parcel_collection: "Ready for collection",
  locker_ascending_dropoff: "Locker securing",
  delivery_completed: "Delivered",
  proof_generated: "Delivered",
  mission_closed: "Delivered",
  mission_failed: "Delivery paused",
  fallback_required: "Support needed",
};

export const missionStatusDescriptions: Record<MissionStatus, string> = {
  mission_created:
    "Your order is confirmed. Dispatch will start shortly.",
  preflight_checks:
    "SkySend is assigning the drone, checking battery and preparing the locker.",
  drone_dispatched:
    "The drone is leaving SkySend Pitești Hub.",
  en_route_to_pickup:
    "The drone is flying toward the pickup meeting point.",
  arrived_at_pickup:
    "The drone is hovering above the pickup point.",
  awaiting_sender_position_confirmation:
    "Confirm only when you can see the drone above the pickup point.",
  awaiting_pickup_pin:
    "Use this PIN on the drone locker keypad to open it.",
  pickup_safety_check:
    "SkySend is checking the area before lowering the locker.",
  locker_descending_pickup:
    "The locker is lowering for parcel loading.",
  awaiting_parcel_load:
    "Place the parcel inside the locker, then confirm it is loaded.",
  locker_ascending_pickup:
    "The locker is securing the parcel for flight.",
  payload_verification:
    "SkySend is checking that the parcel is safe to fly.",
  parcel_secured:
    "The parcel is secured inside the locker.",
  en_route_to_dropoff:
    "The drone is flying toward the recipient.",
  arrived_at_dropoff:
    "The drone is arriving at the drop-off meeting point.",
  awaiting_recipient_position_confirmation:
    "Confirm only when you can see the drone above the drop-off point.",
  awaiting_recipient_pin:
    "Use this PIN on the drone locker keypad to open it.",
  dropoff_safety_check:
    "SkySend is checking the area before lowering the locker.",
  locker_descending_dropoff:
    "The locker is lowering for collection.",
  awaiting_parcel_collection:
    "Collect the parcel from the locker, then confirm collection.",
  locker_ascending_dropoff:
    "The locker is returning to the drone.",
  delivery_completed:
    "The parcel was collected successfully.",
  proof_generated:
    "Delivery details are saved and ready for order records.",
  mission_closed:
    "The delivery is complete.",
  mission_failed:
    "This delivery cannot continue right now.",
  fallback_required:
    "SkySend support will handle the next step.",
};

export const lockerStateLabels: Record<LockerState, string> = {
  attached: "Attached",
  preparing_descent: "Preparing to lower",
  descending: "Lowering",
  ready_for_load: "Ready for parcel",
  loaded: "Parcel loaded",
  ascending: "Securing",
  secured: "Secured",
  ready_for_unload: "Ready to open",
  emptied: "Parcel collected",
  locked: "Locked",
};

export const missionActionLabels: Record<MissionAction, string> = {
  confirm_sender_position: "Confirm you can see the drone",
  verify_pickup_pin: "PIN used on locker",
  confirm_parcel_loaded: "Parcel loaded",
  confirm_recipient_position: "Confirm you can see the drone",
  verify_recipient_pin: "PIN used on locker",
  confirm_parcel_collected: "Parcel collected",
  trigger_fallback: "Contact support",
};

export type MissionDurationRange = {
  minSeconds: number;
  maxSeconds: number;
};

export type MissionDurationSeconds = number | MissionDurationRange;

export const defaultMissionDurations = {
  preflightChecks: 4,
  warehouseToPickup: {
    minSeconds: 20,
    maxSeconds: 35,
  },
  pickupSafetyCheck: 4,
  lockerDescent: 5,
  lockerAscent: 5,
  pickupToDropoff: {
    minSeconds: 25,
    maxSeconds: 40,
  },
  dropoffSafetyCheck: 4,
} satisfies Record<string, MissionDurationSeconds>;
