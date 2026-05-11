import Link from "next/link";
import { CreditCard, Settings } from "lucide-react";
import { AppButton } from "@/components/shared/app-button";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata(
  "Settings",
  "Manage SkySend account and delivery preferences.",
);

export default function SettingsPage() {
  return (
    <section className="grid gap-6">
      <PageHeader
        eyebrow="Settings"
        title="Account settings"
        description="Manage account preferences, payment access and delivery defaults for your SkySend workspace."
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard
          eyebrow="Profile"
          title="Account preferences"
          description="Profile controls are available from the account menu in the top bar."
        >
          <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-5">
            <div className="flex items-start gap-3">
              <Settings className="mt-0.5 size-4 text-foreground" />
              <p className="text-sm leading-6 text-muted-foreground">
                Delivery preferences and saved defaults will be managed here as the workspace grows.
              </p>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          eyebrow="Payments"
          title="Payment settings"
          description="Open the payments area to manage cards and view payment history."
        >
          <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/45 p-5">
            <div className="flex items-start gap-3">
              <CreditCard className="mt-0.5 size-4 text-foreground" />
              <p className="text-sm leading-6 text-muted-foreground">
                Payment methods stay separate from delivery setup so checkout remains focused.
              </p>
            </div>
          </div>
          <AppButton asChild variant="outline" className="w-full sm:w-fit">
            <Link href="/client/payment-methods">Open payments</Link>
          </AppButton>
        </SectionCard>
      </div>
    </section>
  );
}
