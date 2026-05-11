"use client";

import Link from "next/link";
import { getDashboardNavigation } from "@/constants/navigation";
import { roleConfigs } from "@/constants/roles";
import { useCurrentRoute } from "@/hooks/use-current-route";
import type { DashboardNavItem } from "@/types/navigation";
import type { DashboardRole } from "@/types/roles";
import { BrandMark } from "@/components/shared/brand-mark";
import { cn } from "@/lib/utils";

function SidebarGroup({
  title,
  items,
  currentRoute,
}: {
  title: string;
  items: readonly DashboardNavItem[];
  currentRoute: string;
}) {
  return (
    <section className="space-y-2" aria-labelledby={`sidebar-group-${title.toLowerCase()}`}>
      <p
        id={`sidebar-group-${title.toLowerCase()}`}
        className="px-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground"
      >
        {title}
      </p>
      <nav className="grid gap-1.5" aria-label={title}>
        {items.map((item) => {
          const Icon = item.icon;
          const itemBasePath = item.href.split("#")[0];
          const isOverviewRoot =
            item.href.endsWith("#overview") &&
            currentRoute === item.href.split("#")[0];
          const isNestedActive =
            itemBasePath !== "/client" &&
            itemBasePath !== "/admin" &&
            itemBasePath !== "/operator" &&
            currentRoute.startsWith(`${itemBasePath}/`);
          const isActive =
            currentRoute === item.href ||
            isOverviewRoot ||
            (itemBasePath === currentRoute && !item.href.includes("#")) ||
            isNestedActive;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "rounded-[calc(var(--radius)+0.25rem)] border px-3 py-2.5 transition-colors",
                isActive
                  ? "border-primary/40 bg-primary/10 text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border/80 hover:bg-secondary/70 hover:text-foreground",
              )}
            >
              <span className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-xl",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-foreground",
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span className="block min-w-0">
                  <span className="block text-sm font-medium">{item.label}</span>
                  <small className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    {item.description}
                  </small>
                </span>
              </span>
            </Link>
          );
        })}
      </nav>
    </section>
  );
}

export function DashboardSidebar({ role }: { role: DashboardRole }) {
  const config = roleConfigs[role];
  const navigation = getDashboardNavigation(role);
  const currentRoute = useCurrentRoute();
  const isClientWorkspace = role === "client";

  return (
    <aside className="hidden border-r border-border/80 bg-sidebar/95 lg:block">
      <div className="sticky top-0 flex min-h-screen flex-col gap-6 px-4 py-6">
        <div className="px-2">
          <BrandMark compact />
        </div>

        <div className="rounded-[calc(var(--radius)+0.375rem)] border border-border/80 bg-card/60 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            {isClientWorkspace ? "Client app" : "Workspace"}
          </p>
          <h2 className="mt-2 font-heading text-lg tracking-tight">
            {isClientWorkspace ? "Delivery command" : config.label}
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {isClientWorkspace
              ? "Orders, payments and live delivery tracking."
              : config.description}
          </p>
        </div>

        <SidebarGroup
          title="Navigation"
          items={navigation.primary}
          currentRoute={currentRoute}
        />

        <SidebarGroup
          title="Account"
          items={navigation.secondary}
          currentRoute={currentRoute}
        />

        {!isClientWorkspace ? (
          <div className="mt-auto space-y-2">
            <p className="px-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Workspaces
            </p>
            <nav className="grid gap-2">
              {navigation.workspaces.map((item) => {
                const Icon = item.icon;
                const isActive = currentRoute.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "rounded-[calc(var(--radius)+0.25rem)] px-3 py-3 transition-colors",
                      isActive
                        ? "bg-card text-foreground shadow-[var(--elevation-card)]"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="size-4" />
                      <span className="text-sm">{item.label}</span>
                    </span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
