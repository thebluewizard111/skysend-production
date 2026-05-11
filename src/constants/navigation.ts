import {
  CreditCard,
  Bell,
  LayoutDashboard,
  Package2,
  MapPinned,
  Radar,
  Route,
  Settings,
  ShieldCheck,
  TriangleAlert,
  UserRound,
  Warehouse,
  Wrench,
} from "lucide-react";
import { roleHomePaths } from "@/constants/roles";
import type { RoleNavigation } from "@/types/navigation";
import type { DashboardRole } from "@/types/roles";

const workspaceItems = {
  client: {
    label: "Client Workspace",
    href: roleHomePaths.client,
    description: "Requests, tracking, and service visibility.",
    icon: UserRound,
  },
  admin: {
    label: "Admin Workspace",
    href: roleHomePaths.admin,
    description: "Commercial controls and network oversight.",
    icon: ShieldCheck,
  },
  operator: {
    label: "Operator Workspace",
    href: roleHomePaths.operator,
    description: "Mission flow, pads, and drone readiness.",
    icon: Wrench,
  },
} as const;

export const clientDashboardNavigation = {
  primary: [
    {
      label: "Overview",
      shortLabel: "Home",
      href: "/client#overview",
      description: "Delivery command overview.",
      icon: LayoutDashboard,
    },
    {
      label: "Create delivery",
      shortLabel: "Send",
      href: "/client/create-delivery",
      description: "Start a new drone delivery.",
      icon: Route,
    },
    {
      label: "Active delivery",
      shortLabel: "Track",
      href: "/client/active-delivery",
      description: "Open the current live order.",
      icon: Radar,
    },
    {
      label: "Orders",
      shortLabel: "Orders",
      href: "/client/orders",
      description: "History and order details.",
      icon: Package2,
    },
    {
      label: "Saved places",
      shortLabel: "Places",
      href: "/client/saved-places",
      description: "Pickup and drop-off favorites.",
      icon: MapPinned,
    },
    {
      label: "Payments",
      shortLabel: "Pay",
      href: "/client/payment-methods",
      description: "Cards and payment records.",
      icon: CreditCard,
    },
  ],
  secondary: [
    {
      label: "Notifications",
      shortLabel: "Alerts",
      href: "/client/notifications",
      description: "Delivery and account updates.",
      icon: Bell,
    },
    {
      label: "Settings",
      shortLabel: "Account",
      href: "/client/settings",
      description: "Profile and preferences.",
      icon: Settings,
    },
  ],
  workspaces: [
    workspaceItems.client,
    workspaceItems.admin,
    workspaceItems.operator,
  ],
  mobile: [
    {
      label: "Overview",
      shortLabel: "Home",
      href: "/client#overview",
      description: "Client overview and status.",
      icon: LayoutDashboard,
    },
    {
      label: "Create delivery",
      shortLabel: "Send",
      href: "/client/create-delivery",
      description: "Start a delivery.",
      icon: Route,
    },
    {
      label: "Active delivery",
      shortLabel: "Track",
      href: "/client/active-delivery",
      description: "Live tracking.",
      icon: Radar,
    },
    {
      label: "Orders",
      shortLabel: "Orders",
      href: "/client/orders",
      description: "Order history.",
      icon: Package2,
    },
    {
      label: "Settings",
      shortLabel: "Account",
      href: "/client/settings",
      description: "Account controls.",
      icon: UserRound,
    },
  ],
} as const;

export const adminDashboardNavigation = {
  primary: [
    {
      label: "Overview",
      href: "/admin#overview",
      description: "Platform health, live incidents, and attention queue.",
      icon: LayoutDashboard,
    },
    {
      label: "Orders",
      href: "/admin/orders",
      description: "Active orders and failed delivery context.",
      icon: Package2,
    },
    {
      label: "Fleet",
      href: "/admin/fleet",
      description: "Drone class readiness and operating envelope.",
      icon: Wrench,
    },
  ],
  secondary: [
    {
      label: "Manual Review",
      href: "/admin/manual-review",
      description: "Human decisions for address, safety, parcel, and payment issues.",
      icon: ShieldCheck,
    },
    {
      label: "Coverage",
      href: "/admin#network",
      description: "Pitesti coverage status and service eligibility.",
      icon: Radar,
    },
  ],
  workspaces: [
    workspaceItems.admin,
    workspaceItems.client,
    workspaceItems.operator,
  ],
} as const;

export const operatorDashboardNavigation = {
  primary: [
    {
      label: "Overview",
      href: "/operator#overview",
      description: "Mission pulse, readiness, and live flight density.",
      icon: LayoutDashboard,
    },
    {
      label: "Missions",
      href: "/operator#missions",
      description: "Dispatch queues, route exceptions, and mission load.",
      icon: Route,
    },
    {
      label: "Pads",
      href: "/operator#pads",
      description: "Pad readiness, turnaround quality, and station status.",
      icon: Warehouse,
    },
  ],
  secondary: [
    {
      label: "Alerts",
      href: "/operator#alerts",
      description: "Weather, incident flow, and operator escalations.",
      icon: TriangleAlert,
    },
  ],
  workspaces: [
    workspaceItems.operator,
    workspaceItems.client,
    workspaceItems.admin,
  ],
} as const;

export const dashboardNavigation: RoleNavigation = {
  client: clientDashboardNavigation,
  admin: adminDashboardNavigation,
  operator: operatorDashboardNavigation,
};

export function getDashboardNavigation(role: DashboardRole) {
  return dashboardNavigation[role];
}

export function getDashboardMobileNavigation(role: DashboardRole) {
  return dashboardNavigation[role].mobile ?? [];
}
