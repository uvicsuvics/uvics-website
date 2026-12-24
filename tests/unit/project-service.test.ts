import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAllProjects,
  getProjectBySlug,
  getProjectFilterOptions,
  getProjects,
  getRelatedProjects,
} from "@/lib/services/projectService";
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

const NEWEST_FIRST = [
  "contoh-sistem-desain", // 2026-04
  "contoh-klasifikasi-tanaman", // 2026-02
  "contoh-portal-kegiatan", // 2025-08
  "contoh-pencatat-inventaris", // 2025-03
  "contoh-arena-latihan-ctf", // 2025-01
  "contoh-bot-pengingat", // 2024-09
  "contoh-project-tanpa-detail", // tanpa startDate
];
const DRAFT = tables.projects.find((row) => row.publication_status === "DRAFT")!;
const slugs = (items: { project: { slug: string } }[]) => items.map(({ project }) => project.slug);

describe("project service", () => {
  it("membaca semua project terbit dalam satu query, startDate terbaru dulu dan kosong di akhir", async () => {
    expect(slugs(await getAllProjects())).toEqual(NEWEST_FIRST);

    const { client, urls } = clientReplying(200, []);
    serverClient.mockResolvedValue(client);
    await expect(getAllProjects()).resolves.toEqual([]);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("publication_status=eq.PUBLISHED");
    expect(urls[0]).toContain("limit=100");
  });

  it("memotong per halaman dan menolak halaman di luar jangkauan", async () => {
    const { items, pagination } = await getProjects({ page: 2, page_size: 6 });
    expect(slugs(items)).toEqual(NEWEST_FIRST.slice(6));
    expect(pagination).toEqual({ page: 2, page_size: 6, total_items: 7, total_pages: 2 });
    await expect(getProjects({ page: 99, page_size: 6 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("menyaring tahun, status, dan kategori secara bersamaan", async () => {
    const query = async (filters: Parameters<typeof getProjects>[0]) => slugs((await getProjects(filters)).items);
    expect(await query({ year: "2026" })).toEqual(NEWEST_FIRST.slice(0, 2));
    expect(await query({ status: "PLANNED" })).toEqual(["contoh-project-tanpa-detail"]);
    expect(await query({ category: "Aplikasi Web" })).toEqual(["contoh-portal-kegiatan", "contoh-pencatat-inventaris"]);
    expect(await query({ year: "2025", status: "ARCHIVED" })).toEqual(["contoh-arena-latihan-ctf"]);
    expect(await query({ year: "2024", status: "ONGOING" })).toEqual([]);
  });

  it("tahun project memakai endDate bila startDate kosong", async () => {
    const [row] = tables.projects.filter(({ slug }) => slug === "contoh-bot-pengingat");
    serverClient.mockResolvedValue(clientReplying(200, [{ ...row, start_date: null }]).client);
    await expect(getProjectFilterOptions()).resolves.toMatchObject({ years: ["2024"] });
    await expect(getProjects({ year: "2024" })).resolves.toMatchObject({ pagination: { total_items: 1 } });
  });

  it("menyusun pilihan filter dari data terbit: tahun terbaru dulu, tanpa nilai kosong atau ganda", async () => {
    await expect(getProjectFilterOptions()).resolves.toEqual({
      years: ["2026", "2025", "2024"],
      categories: ["Aplikasi Web", "Keamanan Siber", "Machine Learning", "UI/UX"],
    });
  });

  it("detail membawa tim dan prestasi yang relasinya menunjuk project ini", async () => {
    const detail = await getProjectBySlug("contoh-portal-kegiatan");
    expect(detail?.members.map(({ name }) => name)).toEqual(["Peserta Contoh Satu", null]);
    expect(detail?.achievements.map(({ achievement }) => achievement.slug)).toEqual(["contoh-juara-hackathon"]);
    await expect(getProjectBySlug("contoh-sistem-desain")).resolves.toMatchObject({ achievements: [] });
  });

  it("slug tidak dikenal, tidak valid, dan draft menjadi null; galat lain dilempar", async () => {
    for (const slug of ["tidak-ada", "Bukan Slug!", DRAFT.slug]) {
      await expect(getProjectBySlug(slug)).resolves.toBeNull();
      await expect(getRelatedProjects(slug)).resolves.toEqual([]);
    }
    serverClient.mockResolvedValue(clientReplying(500, { code: "XX000", message: "rahasia provider" }).client);
    await expect(getProjectBySlug("contoh-portal-kegiatan")).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    await expect(getProjects()).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });

  it("project lain: status sama dulu, lalu sisanya, tanpa dirinya sendiri, sesuai batas", async () => {
    expect(slugs(await getRelatedProjects("contoh-portal-kegiatan", 4))).toEqual([
      "contoh-klasifikasi-tanaman",
      "contoh-pencatat-inventaris",
      "contoh-bot-pengingat",
      "contoh-sistem-desain",
    ]);
  });
});
