import Image from "next/image";
import { cn } from "@/lib/utils";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="flex size-12 items-center justify-center overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[var(--elevation-card)]"
      >
        <Image
          src="/icons/apple-touch-icon.png"
          alt=""
          width={96}
          height={96}
          priority
          className="size-full object-cover"
        />
      </span>

      <span className={cn("grid gap-0.5", compact && "gap-0")}>
        <span className="font-heading text-base font-semibold tracking-tight">
          SkySend
        </span>
        {!compact ? (
          <span className="text-sm text-muted-foreground">
            Premium urban drone logistics
          </span>
        ) : null}
      </span>
    </div>
  );
}
