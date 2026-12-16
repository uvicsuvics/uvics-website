import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { cn, listHref } from "@/lib/utils";

interface ListSearchProps {
  id: string;
  basePath: string;
  label: string;
  status?: string;
  search?: string;
}

/** Pencarian daftar admin lewat URL; filter status aktif dipertahankan, halaman kembali ke 1. */
export function ListSearch({ id, basePath, label, status, search }: ListSearchProps) {
  return (
    // GET tanpa tombol: Enter mengirim form (implicit submission), tetap jalan tanpa JS.
    <form role="search" action={basePath} className="relative sm:w-72">
      {status ? <input type="hidden" name="status" value={status} /> : null}
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-admin-ink-subtle"
      />
      <Input
        id={id}
        type="search"
        name="search"
        defaultValue={search}
        placeholder={label}
        className="h-11 border-admin-line pl-9 text-sm shadow-none sm:h-10"
      />
    </form>
  );
}

interface StatusTabsProps<T extends string> {
  basePath: string;
  /** Label per status; urutan key menjadi urutan tab. */
  labels: Record<T, string>;
  status?: T;
  search?: string;
  /** Jumlah per status; tanpa nilai, angka tidak dirender. */
  counts?: Record<T | "ALL", number>;
}

/** Tab filter status daftar admin lewat URL; kata kunci pencarian dipertahankan. */
export function StatusTabs<T extends string>({
  basePath,
  labels,
  status,
  search,
  counts,
}: StatusTabsProps<T>) {
  return (
    <nav
      aria-label="Filter status"
      className="flex gap-5 overflow-x-auto whitespace-nowrap border-b border-admin-line px-4 sm:px-5"
    >
      {[undefined, ...(Object.keys(labels) as T[])].map((value) => {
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
            {value ? labels[value] : "Semua"}
            {counts ? (
              <span
                className={cn(
                  "min-w-5 rounded-full bg-admin-raised px-1.5 text-center text-xs",
                  active && "bg-admin-brand-soft text-admin-brand-ink",
                )}
              >
                {counts[value ?? "ALL"]}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
