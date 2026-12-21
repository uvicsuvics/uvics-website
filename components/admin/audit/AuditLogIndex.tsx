import Link from "next/link";
import { Inbox, SearchX } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import type { AuditLogFilter, listAuditLogs } from "@/lib/backend/audit-logs";
import type { OperationResult } from "@/lib/backend/errors";
import { formatDateTime } from "@/lib/format/date";
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS, toOptions } from "@/lib/format/labels";
import { cn, listHref } from "@/lib/utils";

const BASE_PATH = "/admin/audit-logs";
const COLUMNS = "md:grid-cols-[1.2fr_1fr_1.3fr_1fr_1fr]";
const CONTROL =
  "h-10 min-w-0 border-admin-line bg-admin-field text-sm text-admin-ink shadow-none focus-visible:border-admin-focus focus-visible:ring-admin-focus/30";
const SELECTS = [
  { name: "action", label: "Aksi", all: "Semua aksi", labels: AUDIT_ACTION_LABELS },
  {
    name: "entity_type",
    label: "Jenis entitas",
    all: "Semua entitas",
    labels: AUDIT_ENTITY_LABELS,
  },
] as const;
const DATES = [
  { name: "from", label: "Dari tanggal" },
  { name: "to", label: "Sampai tanggal" },
] as const;
const HEADINGS = ["Waktu", "Admin", "Aksi", "Entitas", "Field berubah"];
const TEXT = {
  title: "Daftar log audit",
  apply: "Terapkan",
  clear: "Hapus filter",
  unknownAdmin: "Admin tidak dikenal",
  empty: "Belum ada aktivitas",
  emptyMessage: "Aktivitas admin yang tercatat muncul di sini.",
  noMatch: "Tidak ada yang cocok",
  noMatchMessage: "Tidak ada log audit yang cocok dengan filter ini.",
  unavailable: "Halaman ini tidak tersedia",
  unavailableMessage: "Nomor halaman melebihi jumlah log yang cocok.",
  firstPage: "Ke halaman pertama",
  error: "Log audit belum bisa dimuat",
  navigation: "Navigasi halaman log audit",
  count: (total: number) => `${total} entri`,
  range: (first: number, last: number, total: number) =>
    `Menampilkan ${first} sampai ${last} dari ${total} entri`,
};

interface AuditLogIndexProps {
  result: OperationResult<Awaited<ReturnType<typeof listAuditLogs>>>;
  filter: AuditLogFilter;
  page: number;
}

/** Daftar audit baca-saja dengan filter GET yang tetap tersedia saat pemuatan gagal. */
export function AuditLogIndex({ result, filter, page }: AuditLogIndexProps) {
  const active = Object.values(filter).some(Boolean);
  return (
    <section
      aria-labelledby="audit-list-title"
      className="rounded-xl border border-admin-line/80 bg-admin-panel shadow-xs"
    >
      <div className="px-4 pt-4 sm:px-5">
        <h2
          id="audit-list-title"
          className="text-sm font-semibold tracking-tight text-admin-ink sm:text-base"
        >
          {TEXT.title}
        </h2>
        {result.ok ? (
          <p className="mt-0.5 text-xs text-admin-ink-subtle">
            {TEXT.count(result.data.pagination.total_items)}
          </p>
        ) : null}
      </div>
      <form
        method="get"
        action={BASE_PATH}
        className="grid items-end gap-3 border-b border-admin-line px-4 py-4 text-sm font-medium text-admin-ink-soft sm:grid-cols-2 sm:px-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_10rem_10rem_auto]"
      >
        {SELECTS.map(({ name, label, all, labels }) => {
          const value = filter[name];
          return (
            <div key={name} className="grid min-w-0 gap-1.5">
              <label htmlFor={`audit-${name}`}>{label}</label>
              <Select
                id={`audit-${name}`}
                name={name}
                defaultValue={value ?? ""}
                className={CONTROL}
              >
                <option value="">{all}</option>
                {value && !Object.hasOwn(labels, value) ? (
                  <option value={value}>{value}</option>
                ) : null}
                {toOptions(labels).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
          );
        })}
        {DATES.map(({ name, label }) => (
          <div key={name} className="grid min-w-0 gap-1.5">
            <label htmlFor={`audit-${name}`}>{label}</label>
            <Input
              id={`audit-${name}`}
              type="date"
              name={name}
              defaultValue={filter[name]}
              className={CONTROL}
            />
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="outline" size="sm">
            {TEXT.apply}
          </Button>
          {active ? (
            <Link
              href={BASE_PATH}
              className="text-admin-brand-ink hover:underline focus-visible:outline-2 focus-visible:outline-admin-focus"
            >
              {TEXT.clear}
            </Link>
          ) : null}
        </div>
      </form>
      <AuditLogRows result={result} filter={filter} page={page} active={active} />
    </section>
  );
}

function AuditLogRows({ result, filter, page, active }: AuditLogIndexProps & { active: boolean }) {
  if (!result.ok && (page <= 1 || result.error.code !== "NOT_FOUND")) {
    return <ErrorState title={TEXT.error} message={result.error.message} className="m-4" />;
  }

  if (!result.ok || !result.data.items.length) {
    if (result.ok && !active) {
      return (
        <EmptyState
          icon={Inbox}
          title={TEXT.empty}
          message={TEXT.emptyMessage}
          className="m-4 border-0"
        />
      );
    }

    return (
      <EmptyState
        icon={SearchX}
        title={result.ok ? TEXT.noMatch : TEXT.unavailable}
        message={result.ok ? TEXT.noMatchMessage : TEXT.unavailableMessage}
        action={
          <Button
            href={result.ok ? BASE_PATH : listHref(BASE_PATH, filter)}
            variant="outline"
            size="sm"
          >
            {result.ok ? TEXT.clear : TEXT.firstPage}
          </Button>
        }
        className="m-4 border-0"
      />
    );
  }

  const { items, pagination } = result.data;
  const first = (pagination.page - 1) * pagination.page_size + 1;
  const { action, entity_type, from, to } = filter;
  return (
    <>
      <div
        aria-hidden="true"
        className={cn(
          "hidden gap-4 border-b border-admin-line-soft bg-admin-sunken px-5 py-2.5 text-xs font-semibold tracking-wider text-admin-ink-subtle uppercase md:grid dark:bg-admin-raised/40",
          COLUMNS,
        )}
      >
        {HEADINGS.map((heading) => (
          <span key={heading}>{heading}</span>
        ))}
      </div>
      <ul className="divide-y divide-admin-line-soft">
        {items.map((row) => (
          <li
            key={row.id}
            className={cn(
              "grid items-center gap-x-4 gap-y-1.5 px-4 py-3 text-sm wrap-anywhere text-admin-ink-soft md:px-5",
              COLUMNS,
            )}
          >
            <time dateTime={row.created_at} className="text-xs text-admin-ink-muted md:text-sm">
              {formatDateTime(row.created_at)}
            </time>
            <span>{row.actor?.name ?? TEXT.unknownAdmin}</span>
            <span className="font-semibold text-admin-ink">
              {AUDIT_ACTION_LABELS[row.action] ?? row.action}
            </span>
            <div>
              <span className="md:sr-only">{HEADINGS[3]} </span>
              {AUDIT_ENTITY_LABELS[row.entity_type] ?? row.entity_type}
              {row.entity_id ? (
                <span
                  title={row.entity_id}
                  className="ml-2 font-mono text-xs text-admin-ink-muted md:ml-0 md:block"
                >
                  {row.entity_id.slice(0, 8)}
                </span>
              ) : null}
            </div>
            <div>
              <span className="md:sr-only">{HEADINGS[4]} </span>
              <span className="font-mono text-xs">{row.changed_fields.join(", ") || "-"}</span>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-col items-center gap-3 border-t border-admin-line-soft px-4 py-3 sm:flex-row sm:justify-between sm:px-5">
        <p className="text-xs text-admin-ink-subtle">
          {TEXT.range(first, first + items.length - 1, pagination.total_items)}
        </p>
        <Pagination
          currentPage={pagination.page}
          totalPages={pagination.total_pages}
          getHref={(target) => listHref(BASE_PATH, { action, entity_type, from, to, page: target })}
          label={TEXT.navigation}
          className="flex-wrap pt-0"
        />
      </div>
    </>
  );
}
