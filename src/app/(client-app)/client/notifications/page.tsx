import { Route } from "lucide-react";
import { NotificationsView } from "@/components/notifications/notifications-view";
import { PageHeader } from "@/components/shared/page-header";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata(
  "Notifications",
  "Review SkySend delivery and account notifications.",
);

export default function NotificationsPage() {
  return (
    <section className="grid gap-6">
      <PageHeader
        eyebrow="Notifications"
        title="Delivery updates"
        description="Order updates, payment confirmations and delivery alerts are collected here."
        actions={[
          {
            label: "Open active delivery",
            href: "/client/active-delivery",
            icon: <Route className="size-4" />,
          },
        ]}
      />

      <NotificationsView />
    </section>
  );
}
