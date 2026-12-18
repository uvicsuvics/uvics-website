import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { clientForPage } = vi.hoisted(() => ({ clientForPage: {} }));
vi.mock("@/lib/supabase/server", () => ({ serverClient: async () => clientForPage }));
vi.mock("@/lib/auth/admin", () => ({ requireAdmin: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/lib/backend/audit-logs", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/backend/audit-logs")>();
  return { ...original, listAuditLogs: vi.fn(original.listAuditLogs) };
});

import AdminAuditLogsPage from "@/app/admin/(protected)/audit-logs/page";
import { listAuditLogs, type AuditLogRow } from "@/lib/backend/audit-logs";
import { AppError } from "@/lib/backend/errors";
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS } from "@/lib/format/labels";
import type { SearchParams } from "@/lib/services/query";
import type { Database } from "@/types/database";

function fakeClient(
  result: {
    data: unknown;
    error: { code: string } | null;
    count: number | null;
  } = { data: [], error: null, count: 45 },
) {
  const calls: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {
    then: (resolve: (value: typeof result) => unknown) => resolve(result),
  };
  for (const method of ["from", "select", "eq", "gte", "lt", "order", "range"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return builder;
    };
  }
  return { client: builder as unknown as SupabaseClient<Database>, calls };
}

const FILTER = {
  action: "PAGE_UPDATED",
  entity_type: "page",
  from: "2026-12-01",
  to: "2026-12-16",
};

describe("listAuditLogs", () => {
  it("membaca 20 entri terbaru dengan proyeksi terbatas dan urutan stabil", async () => {
    const { client, calls } = fakeClient();
    const result = await listAuditLogs(client, {});

    expect(calls).toContainEqual(["from", ["audit_logs"]]);
    expect(calls).toContainEqual([
      "select",
      [
        "id,action,entity_type,entity_id,created_at,changed_fields:new_values->changed_fields,actor:admins(name)",
        { count: "exact" },
      ],
    ]);
    expect(calls.filter(([m]) => m === "order")).toEqual([
      ["order", ["created_at", { ascending: false }]],
      ["order", ["id", { ascending: false }]],
    ]);
    expect(calls).toContainEqual(["range", [0, 19]]);
    expect(calls.some(([m]) => ["eq", "gte", "lt"].includes(m))).toBe(false);
    expect(result.pagination).toEqual({
      page: 1,
      page_size: 20,
      total_items: 45,
      total_pages: 3,
    });
  });

  it("memadukan filter aksi, entitas, dan tanggal WITA di halaman kedua", async () => {
    const { client, calls } = fakeClient();
    await listAuditLogs(client, { ...FILTER, page: "2" });

    expect(calls).toContainEqual(["eq", ["action", "PAGE_UPDATED"]]);
    expect(calls).toContainEqual(["eq", ["entity_type", "page"]]);
    expect(calls).toContainEqual(["gte", ["created_at", "2026-12-01T00:00:00+08:00"]]);
    expect(calls).toContainEqual(["lt", ["created_at", "2026-12-17T00:00:00+08:00"]]);
    expect(calls).toContainEqual(["range", [20, 39]]);
  });

  it.each([
    ["2026-12-31", "2027-01-01T00:00:00+08:00"],
    ["2028-02-28", "2028-02-29T00:00:00+08:00"],
  ])("membatasi akhir %s hingga sebelum tengah malam berikutnya", async (to, end) => {
    const { client, calls } = fakeClient();
    await listAuditLogs(client, { to });
    expect(calls).toContainEqual(["lt", ["created_at", end]]);
  });

  it("menerima satu hari WITA penuh dan kode yang belum berlabel", async () => {
    const { client, calls } = fakeClient();
    await listAuditLogs(client, {
      action: "SOMETHING_NEW",
      entity_type: "unknown_thing",
      from: "2026-12-16",
      to: "2026-12-16",
    });
    expect(calls).toContainEqual(["eq", ["action", "SOMETHING_NEW"]]);
    expect(calls).toContainEqual(["eq", ["entity_type", "unknown_thing"]]);
    expect(calls).toContainEqual(["gte", ["created_at", "2026-12-16T00:00:00+08:00"]]);
    expect(calls).toContainEqual(["lt", ["created_at", "2026-12-17T00:00:00+08:00"]]);
  });

  it("mengabaikan seluruh filter kosong dari form GET", async () => {
    const { client, calls } = fakeClient();
    await listAuditLogs(client, { action: "", entity_type: "", from: "", to: "" });
    expect(calls.some(([m]) => ["eq", "gte", "lt"].includes(m))).toBe(false);
  });

  it.each([
    { page: "0" },
    { action: "page_updated" },
    { action: "PAGE UPDATED" },
    { action: "A".repeat(81) },
    { entity_type: "Page" },
    { entity_type: "page,id.gt.0" },
    { from: "2026-02-30" },
    { to: "16-12-2026" },
    { from: "2026-12-17", to: "2026-12-16" },
    { action: ["A", "B"] },
  ])("menolak %j sebelum mengirim query", async (raw) => {
    const { client, calls } = fakeClient();
    await expect(listAuditLogs(client, raw)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(calls.some(([method]) => method === "from")).toBe(false);
  });

  it("hanya meneruskan nama field berupa string dan mempertahankan nilai nullable", async () => {
    const fields = [["title", "slug"], null, { a: 1 }, "title", ["title", 3, null]];
    const data = fields.map((changed_fields, index) => ({
      id: String(index),
      action: "PAGE_UPDATED",
      entity_type: "page",
      entity_id: null,
      created_at: "2026-11-08T06:30:00Z",
      actor: null,
      changed_fields,
    }));
    const { client } = fakeClient({ data, error: null, count: data.length });
    const { items } = await listAuditLogs(client, {});

    expect(items.map((row) => row.changed_fields)).toEqual([
      ["title", "slug"],
      [],
      [],
      [],
      ["title"],
    ]);
    expect(items[0]).toMatchObject({ actor: null, entity_id: null });
  });

  it("mengembalikan daftar kosong bila data null", async () => {
    const { client } = fakeClient({ data: null, error: null, count: 0 });
    expect((await listAuditLogs(client, {})).items).toEqual([]);
  });

  it.each([
    ["42501", "FORBIDDEN"],
    ["PGRST103", "NOT_FOUND"],
  ])("memetakan galat %s ke %s", async (code, expected) => {
    const { client } = fakeClient({ data: null, error: { code }, count: null });
    await expect(listAuditLogs(client, {})).rejects.toMatchObject({ code: expected });
  });

  it("tidak membaca payload audit utuh di jalur mana pun", () => {
    const source = readFileSync("lib/backend/audit-logs.ts", "utf8");
    expect(source).not.toContain("old_values");
    expect(source).not.toMatch(/new_values(?!->changed_fields)/);
  });
});

describe("label log audit", () => {
  it("mencakup aksi dan entitas yang ditulis migration", () => {
    expect(AUDIT_ACTION_LABELS.ADMIN_LOGIN).toBe("Masuk ke dashboard admin");
    expect(AUDIT_ACTION_LABELS.EVENT_ARCHIVED).toBe("Mengarsipkan event");
    expect(AUDIT_ACTION_LABELS.MEMBERSHIP_HISTORY_CREATED).toBe("Menempatkan anggota");
    expect(AUDIT_ENTITY_LABELS.upload_intent).toBe("Media");
    expect(Object.keys(AUDIT_ACTION_LABELS)).toHaveLength(51);
    expect(Object.keys(AUDIT_ENTITY_LABELS)).toHaveLength(16);
  });
});

describe("/admin/audit-logs", () => {
  const list = vi.mocked(listAuditLogs);
  const row: AuditLogRow = {
    id: "a1",
    action: "PAGE_UPDATED",
    entity_type: "page",
    entity_id: "1a2b3c4d-0000-4000-8000-000000000001",
    created_at: "2026-11-08T06:30:00Z",
    changed_fields: ["title", "slug"],
    actor: { name: "Dion Kobi" },
  };
  const params = { ...FILTER, action: ["PAGE_UPDATED", "X"], page: "3" };
  const renderList = async (params: SearchParams = {}) =>
    renderToStaticMarkup(await AdminAuditLogsPage({ searchParams: Promise.resolve(params) }));

  beforeEach(() => {
    list.mockResolvedValue({
      items: [
        row,
        {
          id: "a2",
          action: "SOMETHING_NEW",
          entity_type: "unknown_thing",
          entity_id: null,
          created_at: "2026-11-07T23:05:00Z",
          changed_fields: [],
          actor: null,
        },
      ],
      pagination: { page: 1, page_size: 20, total_items: 2, total_pages: 1 },
    });
  });

  afterEach(() => {
    list.mockReset();
  });

  it("menampilkan waktu WITA, admin, aksi, entitas, dan nama field di setiap baris", async () => {
    const html = await renderList();
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain("Daftar log audit");
    const rows = html.match(/<ul\b[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? "";
    for (const text of [
      "Memperbarui halaman",
      "Dion Kobi",
      'dateTime="2026-11-08T06:30:00Z"',
      "8 Nov 2026, 14.30 WITA",
      "Halaman",
      ">1a2b3c4d<",
      'title="1a2b3c4d-0000-4000-8000-000000000001"',
      "title, slug",
      "SOMETHING_NEW",
      "unknown_thing",
      "Admin tidak dikenal",
      ">-<",
    ])
      expect(rows).toContain(text);
    expect(rows).not.toContain("href=");
    expect(html).toContain("Menampilkan 1 sampai 2 dari 2 entri");
    expect(html).not.toMatch(/null|undefined/);
  });

  it("memakai nilai pertama parameter berulang dan halaman 1 untuk nomor tidak valid", async () => {
    await renderList(params);
    expect(list).toHaveBeenCalledWith(clientForPage, { ...FILTER, page: 3 });
    await renderList({ page: "abc" });
    expect(list).toHaveBeenLastCalledWith(clientForPage, expect.objectContaining({ page: 1 }));
  });

  it("mencerminkan URL di form GET tanpa mengirim nomor halaman", async () => {
    const html = await renderList(params);
    expect(html).toMatch(/<form[^>]*action="\/admin\/audit-logs"/);
    expect(html).not.toContain('name="page"');
    expect(html).toContain('value="PAGE_UPDATED" selected=""');
    expect(html).toContain('value="page" selected=""');
    expect(html).toMatch(/<input[^>]*name="from"[^>]*value="2026-12-01"/);
    expect(html).toMatch(/<input[^>]*name="to"[^>]*value="2026-12-16"/);
    expect(html).toContain("Hapus filter");
    expect(await renderList()).not.toContain("Hapus filter");
    const unknown = await renderList({ action: "SOMETHING_NEW", entity_type: "unknown_thing" });
    expect(unknown).toContain('value="SOMETHING_NEW" selected="">SOMETHING_NEW');
    expect(unknown).toContain('value="unknown_thing" selected="">unknown_thing');
  });

  it("mempertahankan filter di pagination dan menghilangkan page untuk halaman pertama", async () => {
    list.mockResolvedValue({
      items: Array.from({ length: 20 }, (_, i) => ({ ...row, id: String(i) })),
      pagination: { page: 2, page_size: 20, total_items: 87, total_pages: 5 },
    });
    const html = await renderList({ ...FILTER, page: "2" });
    expect(html).toContain("Menampilkan 21 sampai 40 dari 87 entri");
    expect(html).toContain('aria-label="Navigasi halaman log audit"');
    expect(html).toContain(
      'href="/admin/audit-logs?action=PAGE_UPDATED&amp;entity_type=page&amp;from=2026-12-01&amp;to=2026-12-16&amp;page=3"',
    );
    expect(html).toContain(
      'href="/admin/audit-logs?action=PAGE_UPDATED&amp;entity_type=page&amp;from=2026-12-01&amp;to=2026-12-16"',
    );
  });

  it("membedakan log kosong dari filter tanpa hasil", async () => {
    list.mockResolvedValue({
      items: [],
      pagination: { page: 1, page_size: 20, total_items: 0, total_pages: 0 },
    });
    const empty = await renderList();
    expect(empty).toContain("Belum ada aktivitas");
    expect(empty).toContain("Aktivitas admin yang tercatat muncul di sini.");
    const filtered = await renderList(FILTER);
    expect(filtered).toContain("Tidak ada log audit yang cocok dengan filter ini.");
    expect(filtered).toContain('href="/admin/audit-logs"');
  });

  it("menawarkan halaman pertama dengan filter yang sama hanya untuk NOT_FOUND setelah halaman 1", async () => {
    list.mockRejectedValue(new AppError("NOT_FOUND"));
    const html = await renderList({ page: "9", action: "PAGE_UPDATED" });
    expect(html).toContain("Halaman ini tidak tersedia");
    expect(html).toContain("Nomor halaman melebihi jumlah log yang cocok.");
    expect(html).toMatch(/href="\/admin\/audit-logs\?action=PAGE_UPDATED"[^>]*>Ke halaman pertama/);
    expect(await renderList({ page: "1" })).toContain("Log audit belum bisa dimuat");
  });

  it("tetap menampilkan form beserta pesan aman saat validasi gagal", async () => {
    list.mockRejectedValue(new AppError("VALIDATION_ERROR"));
    const html = await renderList({ from: "2026-12-17", to: "2026-12-16", page: "2" });
    expect(html).toContain("Log audit belum bisa dimuat");
    expect(html).toContain("Periksa kembali data yang diisi.");
    expect(html).toContain('name="from"');
    expect(html).not.toContain("<time");
  });
});
