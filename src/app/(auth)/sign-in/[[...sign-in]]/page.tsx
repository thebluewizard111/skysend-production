import { SignIn } from "@clerk/nextjs";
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
  "Sign In",
  "Secure access to SkySend workspaces for client, admin, and operator teams.",
);

const clerkEnabled = isClerkFrontendConfigured();

type SignInPageProps = {
  params: Promise<{
    "sign-in"?: string[];
  }>;
};

function getAuthCopy(segments: string[]) {
  const isPasswordRecovery = segments.some((segment) =>
    ["forgot-password", "reset-password"].includes(segment),
  );

  if (isPasswordRecovery) {
    return {
      eyebrow: "Password recovery",
      title: "Reset your password",
      subtitle: "Enter your email and we will send you a secure reset link.",
    };
  }

  return {
    eyebrow: "Sign in",
    title: "Welcome back",
    subtitle: "Sign in to manage your drone deliveries.",
  };
}

export default async function SignInPage({ params }: SignInPageProps) {
  const resolvedParams = await params;
  const authCopy = getAuthCopy(resolvedParams["sign-in"] ?? []);

  if (!clerkEnabled) {
    return (
      <div className="grid gap-5">
        <div className="space-y-3">
          <Badge variant="outline">Secure access</Badge>
          <h1 className="type-h2">Sign in is temporarily unavailable.</h1>
          <p className="type-subtitle">
            Account access cannot be opened right now. Please return shortly or
            contact SkySend support if the issue continues.
          </p>
        </div>

        <EmptyState
          title="Secure access unavailable"
          description="The authentication service is not ready to accept sign-ins at this moment."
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
          {authCopy.eyebrow}
        </Badge>
        <div className="space-y-3">
          <h1 className="type-h2">{authCopy.title}</h1>
          <p className="type-subtitle">
            {authCopy.subtitle}
          </p>
        </div>
      </div>

      <Card className="rounded-[var(--ui-radius-panel)] border-border/80 bg-card/95 shadow-[var(--elevation-panel)]">
        <CardContent className="grid gap-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-3 rounded-[calc(var(--radius)+0.375rem)] border border-primary/20 bg-primary/10 px-4 py-3">
            <LockKeyhole className="size-4 text-primary" />
            <p className="text-sm leading-7 text-muted-foreground">
              Clerk secures your account while SkySend keeps the experience
              inside the delivery platform.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-secondary/35 px-4 py-3">
            <MapPinned className="size-4 text-foreground" />
            <p className="text-sm leading-7 text-muted-foreground">
              Service is currently active inside the Pitești coverage area.
            </p>
          </div>

          <div className="flex justify-center">
            <SignIn
              appearance={clerkAppearance}
              path="/sign-in"
              routing="path"
              fallbackRedirectUrl={roleRoutingPaths.authContinue}
              signUpUrl="/sign-up"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          New to SkySend? Create an account to start sending parcels.
        </p>
        <AppButton asChild variant="ghost" size="sm">
          <Link href="/sign-up">Create account</Link>
        </AppButton>
      </div>
    </div>
  );
}
