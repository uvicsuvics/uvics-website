import Link from "next/link";
import { FileText, Pencil, Search, SearchX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import {
  CMS_LIST_LIMIT,
  countByStatus,
  filterCmsItems,
  type CmsNoun,
} from "@/lib/admin/cms";
import { formatDate, toWitaDate } from "@/lib/format/date";
import { CONTENT_STATUS_LABELS } from "@/lib/format/labels";
import { cn, listHref } from "@/lib/utils";
import { CONTENT_STATUSES, type ContentStatus } from "@/types/cms";
import { CmsStatusAction, type StatusMutation } from "./CmsStatusAction";
import { ContentStatusBadge } from "./ContentStatusBadge";

export interface CmsRow {
  id: string;
  title: string;
  slug: string;
  status: ContentStatus;
  updated_at: string;
  /** Urutan tampil (program); tanpa nilai, kolom urutan tidak dirender. */
  order?: number;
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
 * (Enter untuk mencari), baris entri dengan aksi, dan state kosong.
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
  const returnTo = listHref(basePath, { status, search });
  const columns = showOrder
    ? "md:grid-cols-[4.5rem_minmax(0,1fr)_8rem_8rem_15rem]"
    : "md:grid-cols-[minmax(0,1fr)_8rem_8rem_15rem]";
  const titleId = `${noun}-list-title`;

  return (
    <section
      aria-labelledby={titleId}
      className="overflow-hidden rounded-xl border border-admin-line/80 bg-admin-panel shadow-xs"
    >
      <div className="flex flex-col gap-3 px-4 pt-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 id={titleId} className="text-sm font-semibold tracking-tight text-admin-ink sm:text-base">
            {`Daftar ${noun}`}
          </h2>
          <p className="mt-0.5 text-xs text-admin-ink-subtle">{`${rows.length} ${noun}`}</p>
        </div>
        {/* GET tanpa tombol: Enter mengirim form (implicit submission), tetap jalan tanpa JS. */}
        <form role="search" action={basePath} className="relative sm:w-72">
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <label htmlFor={`${noun}-search`} className="sr-only">
            Cari judul atau slug
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-admin-ink-subtle"
          />
          <Input
            id={`${noun}-search`}
            type="search"
            name="search"
            defaultValue={search}
            placeholder="Cari judul atau slug"
            className="h-11 border-admin-line pl-9 text-sm shadow-none sm:h-10"
          />
        </form>
      </div>

      <nav
        aria-label="Filter status"
        className="flex gap-5 overflow-x-auto whitespace-nowrap border-b border-admin-line px-4 sm:px-5"
      >
        {[undefined, ...CONTENT_STATUSES].map((value) => {
          const active = value === status;
          return (
            <Link
              key={value ?? "ALL"}
              href={listHref(basePath, { status: value, search })}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-11 shrink-0 items-center gap-2 border-b-2 border-transparent text-sm font-semibold text-admin-ink-muted hover:text-admin-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-admin-focus",
                active && "border-admin-brand text-admin-brand-ink hover:text-admin-brand-ink",
              )}
            >
              {value ? CONTENT_STATUS_LABELS[value] : "Semua"}
              <span
                className={cn(
                  "min-w-5 rounded-full bg-admin-raised px-1.5 text-center text-xs",
                  active && "bg-admin-brand-soft text-admin-brand-ink",
                )}
              >
                {counts[value ?? "ALL"]}
              </span>
            </Link>
          );
        })}
      </nav>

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
            <span>Status</span>
            <span>Diperbarui</span>
            <span className="text-right">Aksi</span>
          </div>
          <ul className="divide-y divide-admin-line-soft">
            {visible.map((row) => (
              <li
                key={row.id}
                className={cn(
                  "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 px-4 py-3.5 hover:bg-admin-sunken md:items-center md:gap-x-4 md:px-5 md:py-3 dark:hover:bg-admin-raised/40",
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
                  <Link
                    href={`${basePath}/${row.id}`}
                    className="font-semibold text-admin-ink hover:text-admin-brand-ink focus-visible:outline-2 focus-visible:outline-admin-focus md:text-sm"
                  >
                    {row.title}
                  </Link>
                  <p className="truncate font-mono text-xs text-admin-ink-subtle">/{row.slug}</p>
                </div>
                <div>
                  <ContentStatusBadge status={row.status} />
                </div>
                <p className="col-span-2 text-xs text-admin-ink-muted md:col-span-1 md:text-sm">
                  <span className="md:sr-only">Diperbarui </span>
                  {formatDate(toWitaDate(row.updated_at))}
                </p>
                <div className="col-span-2 mt-1.5 flex flex-wrap items-center gap-2 max-md:[&>a]:min-h-10 max-md:[&>a]:flex-1 max-md:[&>button]:min-h-10 max-md:[&>button]:flex-1 md:col-span-1 md:mt-0 md:justify-end">
                  <Button
                    href={`${basePath}/${row.id}`}
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit ${row.title}`}
                    className="gap-1.5 max-md:border max-md:border-admin-line-strong"
                  >
                    <Pencil aria-hidden="true" className="size-3.5" />
                    Edit
                  </Button>
                  <CmsStatusAction
                    id={row.id}
                    title={row.title}
                    status={row.status}
                    noun={noun}
                    publish={publish}
                    archive={archive}
                    returnTo={returnTo}
                  />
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
