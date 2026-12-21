import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  MOCK_ACHIEVEMENTS,
  MOCK_ADMIN,
  MOCK_AUDIT_LOGS,
  MOCK_COMPETITIONS,
  MOCK_DEPARTMENTS,
  MOCK_MEMBERS,
  MOCK_PAGES,
  MOCK_PERIODS,
  MOCK_POSITIONS,
  MOCK_PROGRAMS,
  MOCK_REGISTRATIONS,
  MOCK_SETTINGS,
} from "@/data/mock/admin";
import type { Database } from "@/types/database";

/**
 * Mode mock admin: data contoh dari kode untuk menguji desain halaman admin tanpa database.
 * Aktif hanya bila `ADMIN_MOCK_DATA=1` dan NODE_ENV bukan production; di build production
 * flag diabaikan sepenuhnya.
 */
export function isAdminMockMode(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.ADMIN_MOCK_DATA === "1";
}

export const ADMIN_MOCK_MESSAGE = "Mode mock: perubahan tidak disimpan.";

type Row = Readonly<Record<string, unknown>>;

const TABLES: Record<string, readonly Row[]> = {
  admins: [MOCK_ADMIN],
  pages: MOCK_PAGES,
  programs: MOCK_PROGRAMS,
  website_settings: MOCK_SETTINGS,
  members: MOCK_MEMBERS,
  registrations: MOCK_REGISTRATIONS,
  organization_periods: MOCK_PERIODS,
  positions: MOCK_POSITIONS,
  departments: MOCK_DEPARTMENTS,
  achievements: MOCK_ACHIEVEMENTS,
  competitions: MOCK_COMPETITIONS,
  audit_logs: MOCK_AUDIT_LOGS,
};

type Sort = { column: string; ascending: boolean };

function compare(a: Row, b: Row, sorts: Sort[]): number {
  for (const { column, ascending } of sorts) {
    const [x, y] = [a[column], b[column]] as [string | number, string | number];
    if (x !== y) return (x < y ? -1 : 1) * (ascending ? 1 : -1);
  }
  return 0;
}

/**
 * Query builder baca-saja yang meniru subset PostgREST yang dipakai halaman admin:
 * select (kolom diabaikan; baris mock hanya memuat kolom yang dibaca), eq, gte, lt, in, is, or (ilike),
 * order, limit, range, single/maybeSingle, dan count.
 */
function query(table: string) {
  let rows = [...(TABLES[table] ?? [])];
  const sorts: Sort[] = [];
  let start = 0;
  let end = Infinity;
  let head = false;
  const result = () => [...rows].sort((a, b) => compare(a, b, sorts)).slice(start, end);

  const builder = {
    select(_columns?: string, options?: { head?: boolean }) {
      head = options?.head === true;
      return builder;
    },
    eq(column: string, value: unknown) {
      rows = rows.filter((row) => row[column] === value);
      return builder;
    },
    // ponytail: hanya untuk kolom waktu; tambah perbandingan umum bila modul lain memakainya.
    gte(column: string, value: string) {
      const startTime = Date.parse(value);
      rows = rows.filter((row) => Date.parse(String(row[column])) >= startTime);
      return builder;
    },
    lt(column: string, value: string) {
      const endTime = Date.parse(value);
      rows = rows.filter((row) => Date.parse(String(row[column])) < endTime);
      return builder;
    },
    in(column: string, values: readonly unknown[]) {
      rows = rows.filter((row) => values.includes(row[column]));
      return builder;
    },
    is(column: string, value: null) {
      rows = rows.filter((row) => (row[column] ?? null) === value);
      return builder;
    },
    /** Hanya bentuk `kolom.ilike.%kata%` yang dipisah koma. */
    or(filters: string) {
      const terms = filters.split(",").map((filter) => {
        const [column, , ...pattern] = filter.split(".");
        return [column, pattern.join(".").slice(1, -1).toLowerCase()];
      });
      rows = rows.filter((row) =>
        terms.some(([column, term]) => String(row[column] ?? "").toLowerCase().includes(term)),
      );
      return builder;
    },
    order(column: string, options?: { ascending?: boolean }) {
      sorts.push({ column, ascending: options?.ascending ?? true });
      return builder;
    },
    limit(count: number) {
      end = count;
      return builder;
    },
    range(from: number, to: number) {
      start = from;
      end = to + 1;
      return builder;
    },
    async maybeSingle() {
      return { data: result()[0] ?? null, error: null };
    },
    async single() {
      const [row] = result();
      return row ? { data: row, error: null } : { data: null, error: { code: "PGRST116" } };
    },
    then<A, B = never>(
      resolve?:
        | ((value: { data: Row[] | null; count: number; error: { code: string } | null }) => A)
        | null,
      reject?: ((reason: unknown) => B) | null,
    ) {
      // PostgREST menolak offset di luar jumlah baris (416), kecuali offset 0.
      const outside = start > 0 && start >= rows.length;
      return Promise.resolve({
        data: head || outside ? null : result(),
        count: rows.length,
        error: outside ? { code: "PGRST103" } : null,
      }).then(resolve, reject);
    },
  };
  return builder;
}

async function rpc(name: string, args: { p_id?: string } = {}) {
  if (name === "has_active_admin_session") return { data: true, error: null };
  if (name === "read_admin_programs") {
    const rows = query("programs").order("display_order").order("created_at", { ascending: false });
    const { data } = await (args.p_id ? rows.eq("id", args.p_id) : rows);
    return { data, error: null };
  }
  // Mutasi tidak pernah sampai ke sini (mutate menolak lebih dulu); RPC lain tidak punya data mock.
  return { data: null, error: { code: "MOCK", message: ADMIN_MOCK_MESSAGE } };
}

/**
 * Klien Supabase palsu untuk mode mock. Dipakai SETELAH guard admin asli (`requirePageAdmin`)
 * lolos; jawaban auth di sini hanya agar `requireAdmin` di dalam fungsi backend bisa berjalan.
 */
export function adminMockClient(): SupabaseClient<Database> {
  const client = {
    from: query,
    rpc,
    auth: {
      getUser: async () => ({ data: { user: { id: MOCK_ADMIN.id } }, error: null }),
      getClaims: async () => ({
        data: { claims: { session_id: "00000000-0000-4000-8000-000000000002" } },
        error: null,
      }),
    },
  };
  // shortcut: hanya subset query yang dipakai Dashboard, Halaman, Program, Pendaftaran, dan Pengaturan; tambah metode saat modul admin lain memakai mode mock.
  return client as unknown as SupabaseClient<Database>;
}
