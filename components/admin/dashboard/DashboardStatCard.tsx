import React, { type ComponentType } from "react";
import { cn } from "@/lib/utils";

export interface DashboardStatCardProps {
  title: string;
  /** null: sumber data belum ada, tampil "Belum tersedia" alih-alih angka. */
  value: string | number | null;
  /** Pesan aman bila data gagal dimuat; menggantikan nilai dan deskripsi. */
  error?: string;
  description?: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  iconColorVariant?: "primary" | "accent" | "warning";
  className?: string;
}

const ICON_VARIANTS = {
  primary: "bg-admin-brand-soft text-admin-brand-ink border-primary-100/60 dark:border-primary/40",
  accent: "bg-accent/10 text-accent border-accent/20",
  warning: "bg-admin-warning/10 text-admin-warning border-admin-warning/20",
} as const;

export function DashboardStatCard({
  title,
  value,
  error,
  description,
  icon: Icon,
  iconColorVariant = "primary",
  className,
}: DashboardStatCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between rounded-xl border border-admin-line/80 bg-admin-panel p-4 sm:p-5 shadow-xs transition-colors hover:border-admin-line-strong",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs sm:text-sm font-medium text-admin-ink-subtle">{title}</span>
        <div
          className={cn(
            "flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border",
            ICON_VARIANTS[iconColorVariant]
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
      {error ? (
        <div role="alert" className="mt-2.5">
          <p className="text-sm font-semibold text-admin-danger">Gagal dimuat</p>
          <p className="mt-0.5 text-xs text-admin-ink-subtle">{error}</p>
        </div>
      ) : (
        <div className="mt-2.5">
          {value === null ? (
            <p className="text-sm font-semibold text-admin-ink-subtle">Belum tersedia</p>
          ) : (
            <div className="text-2xl sm:text-3xl font-bold tracking-tight text-admin-ink font-sans tabular-nums">
              {value}
            </div>
          )}
          {description && (
            <p className="mt-0.5 text-xs text-admin-ink-subtle">{description}</p>
          )}
        </div>
      )}
    </div>
  );
}
