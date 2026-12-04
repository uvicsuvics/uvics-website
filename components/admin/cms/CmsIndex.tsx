import Link from "next/link";
import { FileText, SearchX } from "lucide-react";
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

/** Daftar modul CMS: tab status, pencarian, baris entri dengan aksi, dan state kosong. */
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
    ? "md:grid-cols-[4.5rem_minmax(0,1fr)_7rem_7rem_auto]"
    : "md:grid-cols-[minmax(0,1fr)_7rem_7rem_auto]";

  return (
    <div className="overflow-hidden rounded-xl border border-admin-line bg-admin-panel">
      <div className="flex flex-col gap-3 border-b border-admin-line p-4 lg:flex-row lg:items-center lg:justify-between">
        <nav
          aria-label="Filter status"
          className="flex flex-wrap gap-1 self-start rounded-lg bg-admin-raised p-1"
        >
          {[undefined, ...CONTENT_STATUSES].map((value) => (
            <Link
              key={value ?? "ALL"}
              href={listHref(basePath, { status: value, search })}
              aria-current={value === status ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-admin-ink-muted hover:text-admin-ink",
                value === status && "bg-admin-panel text-admin-brand-ink shadow-sm dark:bg-admin-brand dark:text-white",
              )}
            >
              {value ? CONTENT_STATUS_LABELS[value] : "Semua"}
              <span className={cn("text-admin-ink-muted", value === status && "dark:text-primary-50")}>{counts[value ?? "ALL"]}</span>
            </Link>
          ))}
        </nav>
        <form role="search" action={basePath} className="flex gap-2 lg:w-80">
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <label htmlFor={`${noun}-search`} className="sr-only">
            Cari judul atau slug
          </label>
          <Input
            id={`${noun}-search`}
            type="search"
            name="search"
            defaultValue={search}
            placeholder="Cari judul atau slug"
            className="h-10 text-sm"
          />
          <Button type="submit" variant="outline" size="sm">
            Cari
          </Button>
        </form>
      </div>

      {rows.length >= CMS_LIST_LIMIT ? (
        <p className="border-b border-admin-line bg-admin-sunken dark:bg-admin-raised/40 px-4 py-3 text-sm text-admin-ink-soft">
          {`Daftar ini hanya memuat ${CMS_LIST_LIMIT} ${noun}. Pencarian dan jumlah per status hanya mencakup ${noun} yang dimuat.`}
        </p>
      ) : null}

      {visible.length ? (
        <>
          <div
            aria-hidden="true"
            className={cn(
              "hidden gap-4 bg-admin-sunken dark:bg-admin-raised/40 px-4 py-2.5 text-xs font-semibold text-admin-ink-muted md:grid",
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
                  "grid gap-x-4 gap-y-2 px-4 py-4 md:items-center",
                  columns,
                )}
              >
                {row.order !== undefined ? (
                  <span className="text-sm font-semibold text-admin-ink-soft">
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
                    className="font-semibold text-admin-ink hover:text-admin-brand-ink focus-visible:outline-2 focus-visible:outline-admin-focus"
                  >
                    {row.title}
                  </Link>
                  <p className="truncate text-xs text-admin-ink-muted">/{row.slug}</p>
                </div>
                <div>
                  <ContentStatusBadge status={row.status} />
                </div>
                <p className="text-sm text-admin-ink-muted">
                  <span className="md:sr-only">Diperbarui </span>
                  {formatDate(toWitaDate(row.updated_at))}
                </p>
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  <Button
                    href={`${basePath}/${row.id}`}
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit ${row.title}`}
                  >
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
          <p className="border-t border-admin-line-soft px-4 py-3 text-xs text-admin-ink-muted">{`${visible.length} ${noun}`}</p>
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
    </div>
  );
}
