"use client";

import Link from "next/link";
import { Bell, MapPin, RadioTower, Warehouse } from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import { AppButton } from "@/components/shared/app-button";
import { StatusBadge } from "@/components/shared/status-badge";
import { activeHub } from "@/constants/hub";
import { droneFleet } from "@/constants/drone-fleet";
import { roleConfigs } from "@/constants/roles";
import { useNotifications } from "@/hooks/use-notifications";
import type { DashboardRole } from "@/types/roles";

export function DashboardTopbar({ role }: { role: DashboardRole }) {
  const config = roleConfigs[role];
  const isClientWorkspace = role === "client";
  const { unreadCount } = useNotifications();

  return (
    <header className="rounded-[calc(var(--radius)+0.75rem)] border border-border/80 bg-card/75 px-4 py-3 shadow-[var(--elevation-card)] sm:px-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            {isClientWorkspace ? "SkySend Pitești" : config.label}
          </p>
          <h1 className="mt-1 truncate font-heading text-xl tracking-tight text-foreground sm:text-2xl">
            {isClientWorkspace ? "Client command center" : config.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isClientWorkspace ? (
            <>
              <StatusBadge label="Pitești" tone="info" />
              <span className="inline-flex min-h-10 items-center gap-2 rounded-[calc(var(--radius)+0.25rem)] border border-border/80 bg-secondary/45 px-3 text-sm text-muted-foreground">
                <Warehouse className="size-4 text-foreground" />
                {activeHub.status === "active" ? "Hub active" : "Hub unavailable"}
              </span>
              <span className="inline-flex min-h-10 items-center gap-2 rounded-[calc(var(--radius)+0.25rem)] border border-border/80 bg-secondary/45 px-3 text-sm text-muted-foreground">
                <RadioTower className="size-4 text-foreground" />
                {droneFleet.length} drone models
              </span>
              <AppButton asChild variant="outline" size="icon-sm" aria-label="Notifications">
                <Link href="/client/notifications" className="relative">
                  <Bell className="size-4" />
                  {unreadCount > 0 ? (
                    <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-primary px-1 text-[0.65rem] font-semibold leading-4 text-primary-foreground">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  ) : null}
                </Link>
              </AppButton>
            </>
          ) : (
            <span className="inline-flex min-h-10 items-center gap-2 rounded-[calc(var(--radius)+0.25rem)] border border-border/80 bg-secondary/45 px-3 text-sm text-muted-foreground">
              <MapPin className="size-4 text-foreground" />
              Operational workspace
            </span>
          )}

          <UserButton
            appearance={{
              elements: {
                avatarBox: "size-10",
              },
            }}
          />
        </div>
      </div>
    </header>
  );
}
