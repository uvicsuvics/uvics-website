import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  MOCK_ACHIEVEMENTS,
  MOCK_ADMIN,
  MOCK_AUDIT_LOGS,
  MOCK_COMPETITIONS,
  MOCK_MEMBERS,
  MOCK_PAGES,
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
 * select (kolom diabaikan; baris mock hanya memuat kolom yang dibaca), eq, in, is, order,
 * limit, single/maybeSingle, dan head count.
 */
function query(table: string) {
  let rows = [...(TABLES[table] ?? [])];
  const sorts: Sort[] = [];
  let max = Infinity;
  let head = false;
  const result = () => [...rows].sort((a, b) => compare(a, b, sorts)).slice(0, max);

  const builder = {
    select(_columns?: string, options?: { head?: boolean }) {
      head = options?.head === true;
      return builder;
    },
    eq(column: string, value: unknown) {
      rows = rows.filter((row) => row[column] === value);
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
    order(column: string, options?: { ascending?: boolean }) {
      sorts.push({ column, ascending: options?.ascending ?? true });
      return builder;
    },
    limit(count: number) {
      max = count;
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
      resolve?: ((value: { data: Row[] | null; count: number; error: null }) => A) | null,
      reject?: ((reason: unknown) => B) | null,
    ) {
      const data = result();
      return Promise.resolve({ data: head ? null : data, count: data.length, error: null }).then(
        resolve,
        reject,
      );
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
  // shortcut: hanya subset query yang dipakai Dashboard, Halaman, Program, dan Pengaturan; tambah metode saat modul admin lain memakai mode mock.
  return client as unknown as SupabaseClient<Database>;
}
