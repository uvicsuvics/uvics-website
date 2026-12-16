import type { RegistrationReviewStatus } from "@/lib/backend/registration-review";
import { REGISTRATION_STATUS_LABELS } from "@/lib/format/labels";
import { cn } from "@/lib/utils";

const STYLE: Record<RegistrationReviewStatus, { badge: string; dot: string }> = {
  SUBMITTED: { badge: "bg-admin-brand-soft text-admin-brand-ink", dot: "bg-admin-brand" },
  UNDER_REVIEW: { badge: "bg-secondary/20 text-admin-ink", dot: "bg-admin-warning" },
  ACCEPTED: { badge: "bg-admin-success/10 text-admin-ink", dot: "bg-admin-success" },
  REJECTED: { badge: "bg-admin-danger/10 text-admin-ink", dot: "bg-admin-danger" },
};

/** Badge status pendaftaran; nilai `status` dijamin constraint database (kolom bertipe text). */
export function RegistrationStatusBadge({ status }: { status: string }) {
  const key = status as RegistrationReviewStatus;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
        STYLE[key].badge,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", STYLE[key].dot)} />
      {REGISTRATION_STATUS_LABELS[key]}
    </span>
  );
}
