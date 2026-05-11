import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, KeyRound, MapPinned, RadioTower, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/shared/brand-mark";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

const authSignals = [
  {
    title: "Real-time delivery control",
    body: "Create a drone delivery, follow the live mission and manage every handoff from one secure account.",
    icon: RadioTower,
  },
  {
    title: "Active Pitești service area",
    body: "SkySend keeps every delivery inside the active city coverage area before a mission is dispatched.",
    icon: MapPinned,
  },
  {
    title: "Secure locker handoff",
    body: "Recipient links, locker PINs and account access remain protected through Clerk-powered authentication.",
    icon: ShieldCheck,
  },
  {
    title: "Reliable account security",
    body: "Sign-in, account creation and password recovery are handled by Clerk while SkySend controls the experience.",
    icon: KeyRound,
  },
] as const;

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(32,231,213,0.10),transparent_34rem),linear-gradient(180deg,#05070A_0%,#071017_100%)]">
      <div className="app-container flex min-h-screen flex-col gap-8 px-5 py-6 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" aria-label="SkySend home">
            <BrandMark compact />
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-2 text-sm text-muted-foreground transition-colors hover:border-primary/45 hover:text-foreground"
          >
            <ChevronLeft className="size-4" />
            Back to SkySend
          </Link>
        </div>

        <main
          id="main-content"
          className="flex flex-1 items-center py-2 md:py-6"
        >
          <div className="grid w-full gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(24rem,31rem)] xl:items-center">
            <section className="hidden gap-7 xl:grid">
              <div className="max-w-2xl space-y-4">
                <Badge variant="outline" className="w-fit">
                  Active in Pitești
                </Badge>
                <div className="space-y-3">
                  <h1 className="type-h1">
                    Drone delivery, managed in real time.
                  </h1>
                  <p className="type-subtitle max-w-xl">
                    Access your SkySend command center for route planning,
                    secure payment, live tracking and locker handoff control.
                  </p>
                </div>
              </div>

              <div className="grid max-w-3xl gap-4 md:grid-cols-2">
                {authSignals.map((item) => {
                  const Icon = item.icon;

                  return (
                    <Card key={item.title} size="sm">
                      <CardContent className="grid gap-4">
                        <span className="flex size-11 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                          <Icon className="size-5" />
                        </span>
                        <div className="space-y-2">
                          <h2 className="font-heading text-lg tracking-tight">
                            {item.title}
                          </h2>
                          <p className="text-sm leading-7 text-muted-foreground">
                            {item.body}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>

            <section className="mx-auto w-full max-w-[31rem] xl:mx-0 xl:justify-self-end">
              {children}
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
