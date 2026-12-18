import { readFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { listAuditLogs } from "@/lib/backend/audit-logs";
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS } from "@/lib/format/labels";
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
