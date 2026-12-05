import { formatDate, toWitaDate } from "@/lib/format/date";
import type { ContentStatus } from "@/types/cms";
import { ContentStatusBadge } from "./ContentStatusBadge";

/** Baris info di bawah judul halaman edit: status, slug, dan tanggal diperbarui. */
export function CmsEntryMeta({
  status,
  slug,
  updatedAt,
}: {
  status: ContentStatus;
  slug: string;
  updatedAt: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <ContentStatusBadge status={status} />
      <span className="font-mono text-xs text-admin-ink-soft">/{slug}</span>
      <span>{`Diperbarui ${formatDate(toWitaDate(updatedAt))}`}</span>
    </div>
  );
}
