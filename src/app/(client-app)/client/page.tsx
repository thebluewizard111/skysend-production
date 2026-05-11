import { ClientDashboardView } from "@/components/dashboard/client-dashboard-view";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata(
  "Client command center",
  "Manage SkySend drone deliveries, active orders, payments, saved places and notifications in the Pitești client app.",
);

export default function ClientDashboardPage() {
  return <ClientDashboardView />;
}
