import type { AddressInfo } from "node:net";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  getPublicAchievementBySlug,
  getPublicCompetitionBySlug,
  getPublicProjectBySlug,
  listPublicAchievements,
  listPublicCompetitions,
  listPublicProjects,
} from "@/lib/backend/content";
import { tables } from "@/tests/e2e/support/fixtures.mjs";
import { createStub } from "@/tests/e2e/support/postgrest-stub.mjs";
import type { Database } from "@/types/database";

// Query backend asli dijalankan ke stub: fixture yang tertinggal dari kontrak langsung gagal di sini.
const stub = createStub();
let origin: string;
let client: SupabaseClient<Database>;

beforeAll(async () => {
  await new Promise<void>((resolve) => stub.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(stub.address() as AddressInfo).port}`;
  client = createClient<Database>(origin, "sb_publishable_test");
});
afterAll(() => {
  stub.close();
});

const isPublished = (row: { publication_status: string }) => row.publication_status === "PUBLISHED";
const isDraft = (row: { publication_status: string }) => row.publication_status === "DRAFT";

describe("stub PostgREST untuk e2e", () => {
  it("melayani ketiga daftar publik tanpa draft dan tanpa kolom yang tidak diminta", async () => {
    for (const [list, rows] of [
      [listPublicCompetitions, tables.competitions],
      [listPublicAchievements, tables.achievements],
      [listPublicProjects, tables.projects],
    ] as const) {
      const { items, pagination } = await list(client, { page_size: "100" });
      expect(rows.some(isDraft)).toBe(true);
      expect(items.map(({ id }) => id).sort()).toEqual(rows.filter(isPublished).map(({ id }) => id).sort());
      expect(pagination.total_items).toBe(items.length);
      expect(JSON.stringify(items)).not.toMatch(/publication_status|member_id|project_id/);
    }
  });

  it("menghitung total sebelum memotong halaman, menyaring, dan mengurutkan", async () => {
    const all = (await listPublicCompetitions(client, { page_size: "100" })).items;
    const second = await listPublicCompetitions(client, { page: "2", page_size: "2" });
    expect(second.items).toEqual(all.slice(2, 4));
    expect(second.pagination.total_items).toBe(all.length);
    expect(all.map((c) => c.created_at)).toEqual(all.map((c) => c.created_at).sort().reverse());

    const featured = (await listPublicCompetitions(client, { featured: "true" })).items;
    expect(featured.length).toBeGreaterThan(0);
    expect(featured.every((c) => c.featured)).toBe(true);
  });

  it("detail hanya untuk baris terbit", async () => {
    for (const [get, rows] of [
      [getPublicCompetitionBySlug, tables.competitions],
      [getPublicAchievementBySlug, tables.achievements],
      [getPublicProjectBySlug, tables.projects],
    ] as const) {
      const published = rows.find(isPublished)!;
      await expect(get(client, published.slug)).resolves.toMatchObject({ id: published.id });
      await expect(get(client, rows.find(isDraft)!.slug)).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
  });

  it("relasi prestasi hanya ke project terbit", async () => {
    const { items } = await listPublicAchievements(client, { page_size: "100" });
    const drafts = tables.projects.filter(isDraft).map(({ id }) => id);
    const toDraft = tables.achievements.find((a) => a.project_id !== null && drafts.includes(a.project_id))!;
    expect(items.find(({ id }) => id === toDraft.id)?.project).toBeNull();
    expect(items.some(({ project }) => project !== null)).toBe(true);
  });

  it("menolak filter yang belum didukung dan membalas 404 untuk path lain", async () => {
    // Diam-diam mengabaikan filter akan membuat tes e2e lulus dengan data yang salah.
    await expect(listPublicCompetitions(client, { search: "hackathon" })).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    for (const path of ["/rest/v1/rpc/read_public_settings", "/rest/v1/members", "/auth/v1/user"]) {
      expect((await fetch(origin + path)).status).toBe(404);
    }
  });
});
