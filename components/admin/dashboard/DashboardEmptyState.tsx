import React, { type ComponentType, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface DashboardEmptyStateProps {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function DashboardEmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: DashboardEmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center py-4 px-3 text-center",
        className
      )}
    >
      <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full border border-admin-line/70 bg-admin-sunken text-admin-ink-subtle">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <p className="text-xs sm:text-sm font-medium text-admin-ink-soft">{title}</p>
      {description && (
        <p className="mt-0.5 max-w-xs text-xs leading-relaxed text-admin-ink-subtle">
          {description}
        </p>
      )}
      {action && <div className="mt-2.5">{action}</div>}
    </div>
  );
}
