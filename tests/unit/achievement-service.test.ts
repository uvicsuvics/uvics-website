import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAchievementBySlug,
  getAchievementFilterOptions,
  getAchievements,
  getAllAchievements,
  getRelatedAchievements,
} from "@/lib/services/achievementService";
import { tables } from "@/tests/e2e/support/fixtures.mjs";
import { clientReplying, startStub } from "@/tests/stub-client";

const { serverClient } = vi.hoisted(() => ({ serverClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ serverClient }));

let stub: Awaited<ReturnType<typeof startStub>>;
beforeAll(async () => {
  stub = await startStub();
});
beforeEach(() => {
  serverClient.mockReset().mockResolvedValue(stub.client);
});
afterAll(() => stub.close());

const PUBLISHED = tables.achievements
  .filter((row) => row.publication_status === "PUBLISHED")
  .sort((a, b) => b.achievement_date.localeCompare(a.achievement_date));
const DRAFT = tables.achievements.find((row) => row.publication_status === "DRAFT")!;
const slugs = (items: { achievement: { slug: string } }[]) => items.map(({ achievement }) => achievement.slug);

describe("achievement service", () => {
  it("membaca semua prestasi terbit dalam satu query, terbaru lebih dulu", async () => {
    expect(slugs(await getAllAchievements())).toEqual(PUBLISHED.map(({ slug }) => slug));

    const { client, urls } = clientReplying(200, []);
    serverClient.mockResolvedValue(client);
    await expect(getAllAchievements()).resolves.toEqual([]);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("publication_status=eq.PUBLISHED");
    expect(urls[0]).toContain("limit=100");
  });

  it("memotong per halaman dan menolak halaman di luar jangkauan", async () => {
    const { items, pagination } = await getAchievements({ page: 2, page_size: 6 });
    expect(slugs(items)).toEqual(PUBLISHED.slice(6).map(({ slug }) => slug));
    expect(pagination).toEqual({ page: 2, page_size: 6, total_items: PUBLISHED.length, total_pages: 2 });
    await expect(getAchievements({ page: 99, page_size: 6 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("menyaring tahun, level, ranking, dan kategori secara bersamaan", async () => {
    const query = async (filters: Parameters<typeof getAchievements>[0]) => slugs((await getAchievements(filters)).items);
    const expected = (match: (row: (typeof PUBLISHED)[number]) => boolean) =>
      PUBLISHED.filter(match).map(({ slug }) => slug);

    expect(await query({ year: "2025" })).toEqual(expected((row) => row.achievement_date.startsWith("2025")));
    expect(await query({ level: "NASIONAL" })).toEqual(expected((row) => row.level === "NASIONAL"));
    expect(await query({ ranking: "Finalis" })).toEqual(expected((row) => row.ranking === "Finalis"));
    expect(await query({ category: "Hackathon" })).toEqual(expected((row) => row.category === "Hackathon"));
    expect(await query({ year: "2025", level: "NASIONAL", ranking: "Juara 1" })).toEqual(["contoh-juara-keamanan-siber"]);
    expect(await query({ year: "2024", ranking: "Juara 1" })).toEqual([]);
  });

  it("menyusun pilihan filter dari data terbit: tahun terbaru dulu, tanpa nilai kosong atau ganda", async () => {
    await expect(getAchievementFilterOptions()).resolves.toEqual({
      years: ["2026", "2025", "2024"],
      rankings: ["Finalis", "Juara 1", "Juara 2"],
      categories: ["Cyber Security", "Data Science", "Hackathon", "UI/UX"],
    });
  });

  it("detail membawa project terkait lengkap untuk ProjectCard", async () => {
    const detail = await getAchievementBySlug("contoh-juara-hackathon");
    expect(detail?.members.map(({ name }) => name)).toEqual(["Peserta Contoh Dua", "Peserta Contoh Satu", null]);
    expect(detail?.project).toMatchObject({ slug: "contoh-portal-kegiatan", status: "COMPLETED", startDate: "2025-08-01" });
  });

  it("detail tanpa project bila project terkaitnya draft", async () => {
    await expect(getAchievementBySlug("contoh-juara-desain")).resolves.toMatchObject({ project: null });
  });

  it("detail tetap tampil tanpa project bila project terkaitnya tidak lagi ditemukan", async () => {
    // Relasi dari RPC masih ada, tetapi pembacaan project lewat slug-nya membalas NOT_FOUND.
    const stale = await startStub({
      ...tables,
      projects: tables.projects.map((row) => ({ ...row, slug: "Slug Tidak Valid" })),
    });
    serverClient.mockResolvedValue(stale.client);
    const detail = await getAchievementBySlug("contoh-juara-hackathon");
    stale.close();
    expect(detail?.achievement.slug).toBe("contoh-juara-hackathon");
    expect(detail?.project).toBeNull();
  });

  it("slug tidak dikenal, tidak valid, dan draft menjadi null; galat lain dilempar", async () => {
    for (const slug of ["tidak-ada", "Bukan Slug!", DRAFT.slug]) {
      await expect(getAchievementBySlug(slug)).resolves.toBeNull();
      await expect(getRelatedAchievements(slug)).resolves.toEqual([]);
    }
    serverClient.mockResolvedValue(clientReplying(500, { code: "XX000", message: "rahasia provider" }).client);
    await expect(getAchievementBySlug("contoh-juara-hackathon")).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    await expect(getAchievements()).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });

  it("prestasi terkait: level atau tahun sama, tanpa dirinya sendiri, sesuai batas", async () => {
    // Regional 2026: hanya dua prestasi 2026 lain yang cocok.
    expect(slugs(await getRelatedAchievements("contoh-juara-desain"))).toEqual([
      "contoh-prestasi-tanpa-detail",
      "contoh-juara-hackathon",
    ]);
    expect(await getRelatedAchievements("contoh-juara-hackathon", 2)).toHaveLength(2);
  });
});
