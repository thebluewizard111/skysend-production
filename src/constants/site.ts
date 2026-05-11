export { roleConfigs } from "@/constants/roles";

export const siteConfig = {
  name: "SkySend",
  shortName: "SkySend",
  description:
    "Premium urban drone logistics platform for same-hour delivery, fleet visibility, and city-scale operations.",
  url: "https://skysend.ro",
  themeColor: "#0f9bd7",
  backgroundColor: "#f4f7fb",
  supportEmail: "ops@skysend.ro",
} as const;

export const platformMetrics = [
  {
    label: "Dispatch Latency",
    value: "< 90 sec",
    hint: "Prepared for automated routing and launch assignment flows.",
  },
  {
    label: "Coverage Mode",
    value: "Pitesti only",
    hint: "Current service area is limited to municipiul Pitesti.",
  },
  {
    label: "Role Surfaces",
    value: "3 dashboards",
    hint: "Client, admin, and operator workspaces share one typed core.",
  },
] as const;

export const platformCapabilities = [
  "Role-based routing is already isolated behind dedicated dashboard entry points.",
  "PWA metadata supports a focused mobile delivery experience.",
  "Design tokens, constants, and types keep the product interface consistent.",
  "Service availability is currently restricted to municipiul Pitesti.",
] as const;
