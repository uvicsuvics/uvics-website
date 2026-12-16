import Link from "next/link";
import { Inbox, SearchX } from "lucide-react";
import { ListSearch, StatusTabs } from "@/components/admin/cms/ListFilters";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pagination } from "@/components/ui/Pagination";
import { departmentName } from "@/lib/admin/registrations";
import type { OperationResult } from "@/lib/backend/errors";
import {
  registrationFilterSchema,
  type DepartmentOption,
  type listAdminRegistrations,
  type RegistrationReviewStatus,
} from "@/lib/backend/registration-review";
import { formatDate, toWitaDate } from "@/lib/format/date";
import { REGISTRATION_STATUS_LABELS } from "@/lib/format/labels";
import { cn, listHref } from "@/lib/utils";
import { RegistrationStatusBadge } from "./RegistrationStatusBadge";

const BASE_PATH = "/admin/registrations";
const COLUMNS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_9rem_7rem]";

interface RegistrationIndexProps {
  result: OperationResult<Awaited<ReturnType<typeof listAdminRegistrations>>>;
  departments: DepartmentOption[];
  status?: RegistrationReviewStatus;
  search?: string;
  page: number;
}

/**
 * Daftar pendaftaran: filter, pencarian, dan pagination dikerjakan backend lewat parameter URL.
 * Tab dan pencarian tetap tampil di setiap keadaan agar admin selalu bisa mengubah filter.
 */
export function RegistrationIndex(props: RegistrationIndexProps) {
  const { result, status, search } = props;
  return (
    <section
      aria-labelledby="registration-list-title"
      className="rounded-xl border border-admin-line/80 bg-admin-panel shadow-xs"
    >
      <div className="flex flex-col gap-3 px-4 pt-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2
            id="registration-list-title"
            className="text-sm font-semibold tracking-tight text-admin-ink sm:text-base"
          >
            Daftar pendaftaran
          </h2>
          {result.ok ? (
            <p className="mt-0.5 text-xs text-admin-ink-subtle">
              {`${result.data.pagination.total_items} pendaftaran`}
            </p>
          ) : null}
        </div>
        <ListSearch
          id="registration-search"
          basePath={BASE_PATH}
          label="Cari nama atau NIM"
          status={status}
          search={search}
        />
      </div>
      <StatusTabs
        basePath={BASE_PATH}
        labels={REGISTRATION_STATUS_LABELS}
        status={status}
        search={search}
      />
      <RegistrationRows {...props} />
    </section>
  );
}

function RegistrationRows({ result, departments, status, search, page }: RegistrationIndexProps) {
  if (!result.ok) {
    if (!registrationFilterSchema.safeParse({ search }).success)
      return (
        <ListMessage
          title="Kata kunci terlalu pendek"
          message="Ketik minimal 2 karakter untuk mencari nama atau NIM."
          href={listHref(BASE_PATH, { status })}
          action="Hapus pencarian"
        />
      );
    // Status dan kata kunci sudah sah di titik ini, jadi yang ditolak adalah nomor halamannya.
    if (page > 1 && (result.error.code === "NOT_FOUND" || result.error.code === "VALIDATION_ERROR"))
      return (
        <ListMessage
          title="Halaman ini tidak tersedia"
          message="Jumlah pendaftaran mungkin berkurang setelah ditinjau."
          href={listHref(BASE_PATH, { status, search })}
          action="Ke halaman pertama"
        />
      );
    return (
      <ErrorState
        title="Daftar pendaftaran belum bisa dimuat"
        message={result.error.message}
        className="m-4"
      />
    );
  }

  const { items, pagination } = result.data;
  if (!items.length)
    return status || search ? (
      <ListMessage
        title="Tidak ada yang cocok"
        message="Tidak ada pendaftaran yang cocok dengan filter ini."
        href={BASE_PATH}
        action="Hapus filter"
      />
    ) : (
      <EmptyState
        icon={Inbox}
        title="Belum ada pendaftaran"
        message="Pendaftaran yang dikirim dari halaman Join muncul di sini."
        className="m-4 border-0"
      />
    );

  const first = (pagination.page - 1) * pagination.page_size + 1;
  return (
    <>
      <div
        aria-hidden="true"
        className={cn(
          "hidden gap-4 border-b border-admin-line-soft bg-admin-sunken px-5 py-2.5 text-xs font-semibold tracking-wider text-admin-ink-subtle uppercase md:grid dark:bg-admin-raised/40",
          COLUMNS,
        )}
      >
        <span>Pendaftar</span>
        <span>Program studi</span>
        <span>Departemen pilihan</span>
        <span>Status</span>
        <span>Dikirim</span>
      </div>
      <ul className="divide-y divide-admin-line-soft">
        {items.map((row) => (
          <li
            key={row.id}
            className={cn(
              "relative grid items-center gap-x-4 gap-y-1.5 px-4 py-3 hover:bg-admin-sunken md:px-5 dark:hover:bg-admin-raised/40",
              COLUMNS,
            )}
          >
            <div className="min-w-0">
              {/* after:inset-0 membuat seluruh baris bisa diklik untuk membuka detail. */}
              <Link
                href={`${BASE_PATH}/${row.id}`}
                className="font-semibold text-admin-ink after:absolute after:inset-0 hover:text-admin-brand-ink focus-visible:outline-2 focus-visible:outline-admin-focus md:text-sm"
              >
                {row.full_name}
              </Link>
              <p className="truncate font-mono text-xs text-admin-ink-subtle">
                <span className="sr-only">NIM </span>
                {row.nim}
              </p>
            </div>
            <p className="text-xs text-admin-ink-soft md:text-sm">
              {row.study_program}
              <span className="text-admin-ink-subtle md:block md:text-xs">
                <span className="md:hidden"> · </span>
                {`Angkatan ${row.batch}`}
              </span>
            </p>
            <p className="text-xs text-admin-ink-soft md:text-sm">
              <span className="md:sr-only">Departemen pilihan: </span>
              {departmentName(departments, row.preferred_department_id)}
            </p>
            {/* Mobile: badge dan tanggal satu baris; desktop: kolom sendiri. */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 md:contents">
              <div>
                <RegistrationStatusBadge status={row.status} />
              </div>
              <p className="text-xs text-admin-ink-muted md:text-sm">
                <span className="md:sr-only">Dikirim </span>
                {formatDate(toWitaDate(row.submitted_at))}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-col items-center gap-3 border-t border-admin-line-soft px-4 py-3 sm:flex-row sm:justify-between sm:px-5">
        <p className="text-xs text-admin-ink-subtle">
          {`Menampilkan ${first} sampai ${first + items.length - 1} dari ${pagination.total_items} pendaftaran`}
        </p>
        <Pagination
          currentPage={pagination.page}
          totalPages={pagination.total_pages}
          getHref={(target) => listHref(BASE_PATH, { status, search, page: target })}
          label="Navigasi halaman pendaftaran"
          className="pt-0"
        />
      </div>
    </>
  );
}

function ListMessage({
  title,
  message,
  href,
  action,
}: {
  title: string;
  message: string;
  href: string;
  action: string;
}) {
  return (
    <EmptyState
      icon={SearchX}
      title={title}
      message={message}
      action={
        <Button href={href} variant="outline" size="sm">
          {action}
        </Button>
      }
      className="m-4 border-0"
    />
  );
}
