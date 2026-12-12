import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import type { CmsNoun } from "@/lib/admin/cms";
import { cn } from "@/lib/utils";
import type { ContentStatus } from "@/types/cms";
import { CmsBanner } from "./CmsBanner";

interface CmsFormShellProps {
  noun: CmsNoun;
  /** Status entri; tanpa nilai berarti entri baru. */
  status?: ContentStatus;
  pending: boolean;
  banner?: string;
  cancelHref: string;
  /** Aksi status dan info entri, dirender server untuk entri yang sudah ada. */
  statusSlot?: ReactNode;
  /**
   * Form punya perubahan yang belum disimpan: aksi status dikunci (aksi status memakai isi
   * database, bukan isi form) dan bar simpan memberi tanda.
   */
  statusLocked?: boolean;
  children: ReactNode;
}

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

function publicationNote(noun: CmsNoun, status?: ContentStatus) {
  const Noun = capitalize(noun);
  if (!status) return `${Noun} baru disimpan sebagai Draf. Terbitkan setelah isinya siap.`;
  if (status === "DRAFT") return `${Noun} ini masih Draf dan belum tampil di website.`;
  if (status === "ARCHIVED") return `${Noun} ini diarsipkan dan tidak tampil di website.`;
  return `${Noun} ini sudah terbit. Perubahan yang disimpan langsung tampil di website.`;
}

/**
 * Tata letak form CMS: kartu field di kolom utama dengan bar simpan yang menempel di bawah,
 * dan kartu Publikasi di kolom samping (satu kolom di mobile).
 */
export function CmsFormShell({
  noun,
  status,
  pending,
  banner,
  cancelHref,
  statusSlot,
  statusLocked = false,
  children,
}: CmsFormShellProps) {
  return (
    <div className="flex flex-col gap-5">
      {banner ? <CmsBanner tone="error">{banner}</CmsBanner> : null}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {children}
          <div className="sticky bottom-4 z-20 flex flex-col gap-3 rounded-xl border border-admin-line bg-admin-panel/95 px-4 py-3 shadow-lg backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="flex items-center gap-2 text-xs text-admin-ink-muted sm:text-sm">
              <span
                aria-hidden="true"
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  statusLocked ? "bg-admin-warning" : "bg-admin-line-strong",
                )}
              />
              {statusLocked ? "Ada perubahan yang belum disimpan." : "Belum ada perubahan."}
            </p>
            <div className="flex gap-2 max-sm:[&>*]:flex-1">
              <Button href={cancelHref} variant="ghost" size="sm">
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={pending} aria-busy={pending}>
                {pending
                  ? "Menyimpan..."
                  : status
                    ? "Simpan perubahan"
                    : "Simpan sebagai draf"}
              </Button>
            </div>
          </div>
        </div>
        <aside aria-label="Publikasi" className="flex flex-col gap-5 lg:sticky lg:top-20">
          <CmsSection title="Publikasi">
            <p
              className={cn(
                "text-sm",
                status === "PUBLISHED"
                  ? "rounded-lg bg-secondary/20 p-3 text-admin-ink"
                  : "text-admin-ink-muted",
              )}
            >
              {publicationNote(noun, status)}
            </p>
            {statusSlot ? (
              <fieldset
                disabled={statusLocked}
                aria-describedby={statusLocked ? "cms-status-locked" : undefined}
                className="flex min-w-0 flex-col gap-2"
              >
                {statusLocked ? (
                  <p id="cms-status-locked" className="text-xs text-admin-ink-muted">
                    Simpan perubahan dulu sebelum mengubah status.
                  </p>
                ) : null}
                {statusSlot}
              </fieldset>
            ) : null}
          </CmsSection>
        </aside>
      </div>
    </div>
  );
}

/** Kartu satu kelompok field di form CMS, bergaya DashboardWidget. */
export function CmsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-admin-line/80 bg-admin-panel shadow-xs">
      <div className="border-b border-admin-line-soft px-4 py-3.5 sm:px-5">
        <h2 className="text-sm font-semibold tracking-tight text-admin-ink sm:text-base">
          {title}
        </h2>
        {description ? (
          <p className="mt-0.5 text-xs text-admin-ink-subtle">{description}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-5 p-4 sm:p-5">{children}</div>
    </section>
  );
}
