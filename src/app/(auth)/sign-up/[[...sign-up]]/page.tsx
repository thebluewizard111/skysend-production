import { SignUp } from "@clerk/nextjs";
import Link from "next/link";
import { AlertTriangle, LockKeyhole, MapPinned } from "lucide-react";
import { AppButton } from "@/components/shared/app-button";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { roleRoutingPaths } from "@/constants/roles";
import { isClerkFrontendConfigured } from "@/lib/clerk-config";
import { clerkAppearance } from "@/lib/clerk-theme";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata(
  "Sign Up",
  "Create a SkySend workspace account with Clerk-powered authentication.",
);

const clerkEnabled = isClerkFrontendConfigured();

export default function SignUpPage() {
  if (!clerkEnabled) {
    return (
      <div className="grid gap-5">
        <div className="space-y-3">
          <Badge variant="outline">Create account</Badge>
          <h1 className="type-h2">Account creation is temporarily unavailable.</h1>
          <p className="type-subtitle">
            New account access cannot be opened right now. Please return
            shortly or contact SkySend support if the issue continues.
          </p>
        </div>

        <EmptyState
          title="Secure registration unavailable"
          description="The authentication service is not ready to accept new accounts at this moment."
          icon={<AlertTriangle className="size-6" />}
          primaryAction={{ label: "Back to SkySend", href: "/" }}
          secondaryAction={{ label: "Contact", href: "/contact" }}
        />
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div className="space-y-4">
        <Badge variant="outline" className="w-fit">
          Create account
        </Badge>
        <div className="space-y-3">
          <h1 className="type-h2">Create your SkySend account</h1>
          <p className="type-subtitle">
            Start sending parcels across the active Pitești service area.
          </p>
        </div>
      </div>

      <Card className="rounded-[var(--ui-radius-panel)] border-border/80 bg-card/95 shadow-[var(--elevation-panel)]">
        <CardContent className="grid gap-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-3 rounded-[calc(var(--radius)+0.375rem)] border border-primary/20 bg-primary/10 px-4 py-3">
            <LockKeyhole className="size-4 text-primary" />
            <p className="text-sm leading-7 text-muted-foreground">
              Clerk handles account security, verification and session
              management for SkySend.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/35 px-4 py-3">
            <MapPinned className="size-4 text-foreground" />
            <p className="text-sm leading-7 text-muted-foreground">
              SkySend is currently available in the active Pitești delivery zone.
            </p>
          </div>

          <div className="flex justify-center">
            <SignUp
              appearance={clerkAppearance}
              path="/sign-up"
              routing="path"
              fallbackRedirectUrl={roleRoutingPaths.authContinue}
              signInUrl="/sign-in"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Already have access? Sign in to your SkySend account.
        </p>
        <AppButton asChild variant="ghost" size="sm">
          <Link href="/sign-in">Sign in</Link>
        </AppButton>
      </div>
    </div>
  );
}
