import { Plus } from "lucide-react";
import { SavedPlacesView } from "@/components/dashboard/saved-places-view";
import { PageHeader } from "@/components/shared/page-header";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata(
  "Saved places",
  "Manage frequent pickup and drop-off points for SkySend deliveries.",
);

export default function SavedPlacesPage() {
  return (
    <section className="grid gap-6">
      <PageHeader
        eyebrow="Saved places"
        title="Frequent delivery points"
        description="Keep trusted pickup and drop-off locations ready for faster order creation inside the active Pitești service area."
        actions={[
          {
            label: "Create delivery",
            href: "/client/create-delivery",
            icon: <Plus className="size-4" />,
          },
        ]}
      />

      <SavedPlacesView />
    </section>
  );
}
