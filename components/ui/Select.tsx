import * as React from "react";
import { cn } from "@/lib/utils";

/** Select native dengan gaya yang sama seperti `Input`. */
export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn(
        "flex h-12 w-full rounded-lg border border-primary-200 bg-white px-3 py-2 text-base text-gray-900 shadow-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-error dark:border-admin-line-strong dark:bg-admin-field dark:text-admin-ink dark:focus-visible:border-admin-brand-ink dark:aria-invalid:border-admin-danger",
        className,
      )}
      {...props}
    />
  );
}
