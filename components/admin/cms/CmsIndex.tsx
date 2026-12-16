import Link from "next/link";
import { FileText, SearchX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  CMS_LIST_LIMIT,
  cmsPublicHref,
  countByStatus,
  filterCmsItems,
  type CmsNoun,
} from "@/lib/admin/cms";
import { formatDate, toWitaDate } from "@/lib/format/date";
import { CONTENT_STATUS_LABELS } from "@/lib/format/labels";
import { cn, listHref } from "@/lib/utils";
import type { ContentStatus } from "@/types/cms";
import { CmsRowActions } from "./CmsRowActions";
import { bindStatusAction, type StatusMutation } from "./CmsStatusAction";
import { ContentStatusBadge } from "./ContentStatusBadge";
import { ListSearch, StatusTabs } from "./ListFilters";

export interface CmsRow {
  id: string;
  title: string;
  slug: string;
  status: ContentStatus;
  updated_at: string;
  /** Urutan tampil (program); tanpa nilai, kolom urutan tidak dirender. */
  order?: number;
  /** Kategori (berita); `undefined` berarti modul tanpa kolom kategori, `null` berarti belum diisi. */
  category?: string | null;
  /** Penulis (berita), tampil di samping slug. */
  author?: string | null;
}

interface CmsIndexProps {
  noun: CmsNoun;
  basePath: string;
  rows: CmsRow[];
  status?: ContentStatus;
  search?: string;
  publish: StatusMutation;
  archive: StatusMutation;
}

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Daftar modul CMS dalam kartu bergaya DashboardWidget: tab status, pencarian
 * (Enter untuk mencari), baris entri yang bisa diklik untuk Edit dengan menu aksi, dan state kosong.
 */
export function CmsIndex({
  noun,
  basePath,
  rows,
  status,
  search,
  publish,
  archive,
}: CmsIndexProps) {
  if (!rows.length)
    return (
      <EmptyState
        icon={FileText}
        title={`Belum ada ${noun}`}
        message={`${capitalize(noun)} yang dibuat muncul di sini dan tersimpan sebagai Draf.`}
        action={
          <Button href={`${basePath}/new`} size="sm">
            {`Tambah ${noun}`}
          </Button>
        }
        className="bg-admin-panel"
      />
    );

  const searched = filterCmsItems(rows, { search });
  const counts = countByStatus(searched);
  const visible = filterCmsItems(searched, { status });
  const showOrder = rows.some((row) => row.order !== undefined);
  const showCategory = rows.some((row) => row.category !== undefined);
  const returnTo = listHref(basePath, { status, search });
  const columns = showOrder
    ? "md:grid-cols-[4.5rem_minmax(0,1fr)_8rem_8rem_2.25rem]"
    : showCategory
      ? "md:grid-cols-[minmax(0,1fr)_9rem_8rem_8rem_2.25rem]"
      : "md:grid-cols-[minmax(0,1fr)_8rem_8rem_2.25rem]";
  const titleId = `${noun}-list-title`;

  return (
    <section
      aria-labelledby={titleId}
      // Tanpa overflow-hidden agar menu aksi di baris terakhir tidak terpotong kartu.
      className="rounded-xl border border-admin-line/80 bg-admin-panel shadow-xs"
    >
      <div className="flex flex-col gap-3 px-4 pt-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 id={titleId} className="text-sm font-semibold tracking-tight text-admin-ink sm:text-base">
            {`Daftar ${noun}`}
          </h2>
          <p className="mt-0.5 text-xs text-admin-ink-subtle">{`${rows.length} ${noun}`}</p>
        </div>
        <ListSearch
          id={`${noun}-search`}
          basePath={basePath}
          label="Cari judul atau slug"
          status={status}
          search={search}
        />
      </div>

      <StatusTabs
        basePath={basePath}
        labels={CONTENT_STATUS_LABELS}
        status={status}
        search={search}
        counts={counts}
      />

      {rows.length >= CMS_LIST_LIMIT ? (
        <p className="border-b border-admin-line bg-admin-sunken px-4 py-3 text-sm text-admin-ink-soft sm:px-5 dark:bg-admin-raised/40">
          {`Daftar ini hanya memuat ${CMS_LIST_LIMIT} ${noun}. Pencarian dan jumlah per status hanya mencakup ${noun} yang dimuat.`}
        </p>
      ) : null}

      {visible.length ? (
        <>
          <div
            aria-hidden="true"
            className={cn(
              "hidden gap-4 border-b border-admin-line-soft bg-admin-sunken px-5 py-2.5 text-xs font-semibold tracking-wider text-admin-ink-subtle uppercase md:grid dark:bg-admin-raised/40",
              columns,
            )}
          >
            {showOrder ? <span>Urutan</span> : null}
            <span>Judul</span>
            {showCategory ? <span>Kategori</span> : null}
            <span>Status</span>
            <span>Diperbarui</span>
            <span className="sr-only">Aksi</span>
          </div>
          <ul className="divide-y divide-admin-line-soft">
            {visible.map((row) => (
              <li
                key={row.id}
                className={cn(
                  "relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-4 py-3 hover:bg-admin-sunken md:gap-x-4 md:px-5 dark:hover:bg-admin-raised/40",
                  columns,
                )}
              >
                {row.order !== undefined ? (
                  <span className="col-span-2 text-sm font-semibold text-admin-ink-soft md:col-span-1">
                    <span className="md:hidden">{`Urutan ${row.order}`}</span>
                    <span className="hidden md:inline">
                      <span className="sr-only">Urutan </span>
                      {`#${row.order}`}
                    </span>
                  </span>
                ) : null}
                <div className="min-w-0">
                  {/* after:inset-0 membuat seluruh baris bisa diklik untuk Edit; menu aksi berada di atasnya. */}
                  <Link
                    href={`${basePath}/${row.id}`}
                    className="font-semibold text-admin-ink after:absolute after:inset-0 hover:text-admin-brand-ink focus-visible:outline-2 focus-visible:outline-admin-focus md:text-sm"
                  >
                    {row.title}
                  </Link>
                  <p className="truncate text-xs text-admin-ink-subtle">
                    <span className="font-mono">/{row.slug}</span>
                    {row.author ? ` · ${row.author}` : null}
                  </p>
                </div>
                <CmsRowActions
                  title={row.title}
                  status={row.status}
                  noun={noun}
                  editHref={`${basePath}/${row.id}`}
                  publicHref={cmsPublicHref(noun, row.slug, row.status)}
                  {...bindStatusAction({ ...row, noun, publish, archive, returnTo })}
                />
                {/* Mobile: badge dan tanggal satu baris di bawah judul; desktop: kolom sendiri. */}
                <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 md:contents">
                  {row.category !== undefined ? (
                    <p className="truncate text-xs font-medium text-admin-ink-soft md:text-sm">
                      <span className="sr-only">Kategori </span>
                      {row.category ?? <span className="text-admin-ink-subtle">Tanpa kategori</span>}
                    </p>
                  ) : null}
                  <div>
                    <ContentStatusBadge status={row.status} />
                  </div>
                  <p className="text-xs text-admin-ink-muted md:text-sm">
                    <span className="md:sr-only">Diperbarui </span>
                    {formatDate(toWitaDate(row.updated_at))}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <p className="border-t border-admin-line-soft px-4 py-3 text-xs text-admin-ink-subtle sm:px-5">{`Menampilkan ${visible.length} dari ${rows.length} ${noun}`}</p>
        </>
      ) : (
        <EmptyState
          icon={SearchX}
          title="Tidak ada yang cocok"
          message={`Tidak ada ${noun} yang cocok dengan filter ini.`}
          action={
            <Button href={basePath} variant="outline" size="sm">
              Hapus filter
            </Button>
          }
          className="m-4 border-0"
        />
      )}
    </section>
  );
}
