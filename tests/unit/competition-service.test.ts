import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CompetitionsSection } from "@/components/sections/CompetitionsSection";
import { UVICS_COMPETITIONS } from "@/data/mock/competitions";
import {
  getCompetitionBoard,
  getCompetitionBySlug,
  getCompetitionCategories,
  getCompetitions,
  getRelatedCompetitions,
  groupCompetitions,
} from "@/lib/services/competitionService";
import { tables } from "@/tests/e2e/support/fixtures.mjs";
import { clientReplying, startStub } from "@/tests/stub-client";
import { Constants } from "@/types/database";
import type { Competition } from "@/types/competition";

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

const PUBLISHED = tables.competitions.filter((row) => row.publication_status === "PUBLISHED");
const DRAFT = tables.competitions.find((row) => row.publication_status === "DRAFT")!;

describe("competition service", () => {
  it("mengembalikan DTO terbit dan meta pagination backend", async () => {
    const { items, pagination } = await getCompetitions({ page: 2, page_size: 3 });
    expect(items.map(({ id }) => id)).toEqual(PUBLISHED.slice(3, 6).map(({ id }) => id));
    expect(items[0]).toHaveProperty("registrationDeadline");
    expect(items[0]).not.toHaveProperty("registration_deadline");
    expect(pagination).toEqual({
      page: 2,
      page_size: 3,
      total_items: PUBLISHED.length,
      total_pages: Math.ceil(PUBLISHED.length / 3),
    });
  });

  it("memfilter status dan featured di backend; boolean featured dikirim sebagai string GET", async () => {
    const { items } = await getCompetitions({ status: "OPEN", page_size: 100 });
    expect(items.length).toBeGreaterThan(0);
    expect(items.every(({ status }) => status === "OPEN")).toBe(true);

    const featured = await getCompetitions({ featured: true, page_size: 1 });
    expect(featured.items[0]?.featured).toBe(true);
    const others = await getCompetitions({ featured: false, page_size: 100 });
    expect(others.items.length).toBeGreaterThan(0);
    expect(others.items.some((c) => c.featured)).toBe(false);
  });

  it("meneruskan pencarian ke backend", async () => {
    const { client, urls } = clientReplying(200, []);
    serverClient.mockResolvedValue(client);
    await expect(getCompetitions({ search: "hackathon%" })).resolves.toMatchObject({
      items: [],
      pagination: { total_items: 0 },
    });
    expect(urls[0]).toContain("or=(title.ilike.%hackathon%,organizer.ilike.%hackathon%)");
    expect(urls[0]).toContain("publication_status=eq.PUBLISHED");
  });

  it("detail null untuk slug tidak dikenal, tidak valid, dan draft", async () => {
    expect((await getCompetitionBySlug(PUBLISHED[0].slug))?.id).toBe(PUBLISHED[0].id);
    for (const slug of ["tidak-ada", "Slug Tidak Valid", DRAFT.slug]) {
      expect(await getCompetitionBySlug(slug)).toBeNull();
      expect(await getRelatedCompetitions(slug)).toEqual([]);
    }
  });

  it("galat backend dilempar, bukan disamarkan sebagai kosong atau tidak ditemukan", async () => {
    serverClient.mockResolvedValue(clientReplying(500, { code: "XX000", message: "rahasia provider" }).client);
    for (const call of [
      () => getCompetitions(),
      () => getCompetitionBySlug(PUBLISHED[0].slug),
      () => getRelatedCompetitions(PUBLISHED[0].slug),
      () => getCompetitionBoard(),
      () => getCompetitionCategories(),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
      await expect(call()).rejects.not.toThrow(/rahasia/);
    }
  });

  it("404 dari backend untuk halaman di luar total diteruskan", async () => {
    serverClient.mockResolvedValue(clientReplying(416, { code: "PGRST103" }).client);
    await expect(getCompetitions({ page: 99, page_size: 6 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("kompetisi terkait: kategori atau level sama, tanpa dirinya sendiri, maksimal limit", async () => {
    const current = PUBLISHED.find((c) => c.category === "Hackathon" && c.level === "NASIONAL")!;
    const related = await getRelatedCompetitions(current.slug, 2);
    expect(related).toHaveLength(2);
    for (const c of await getRelatedCompetitions(current.slug, 100)) {
      expect(c.id).not.toBe(current.id);
      expect(c.category === current.category || c.level === current.level).toBe(true);
    }
    // Kategori dan level kosong tidak dianggap sama dengan yang kosong lainnya.
    const bare = PUBLISHED.find((c) => c.category === null && c.level === null)!;
    expect(await getRelatedCompetitions(bare.slug)).toEqual([]);
  });

  it("mock hanya berisi field DTO, kode enum DB, dan tanggal YYYY-MM-DD", () => {
    const keys = ["category", "competitionDate", "description", "eligibility", "featured", "guidebookUrl", "id", "level", "organizer", "poster", "registrationDeadline", "registrationUrl", "slug", "status", "teamSize", "title"];
    for (const c of UVICS_COMPETITIONS) {
      expect(Object.keys(c).sort()).toEqual(keys);
      expect(Constants.public.Enums.competition_status).toContain(c.status);
      if (c.level) expect(Constants.public.Enums.content_level).toContain(c.level);
      for (const d of [c.registrationDeadline, c.competitionDate]) if (d) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

const fixture = (overrides: Partial<Competition>): Competition => ({
  id: "x", slug: "x", title: "Judul X", organizer: "Penyelenggara X", description: "Deskripsi X",
  category: null, level: null, registrationDeadline: null, competitionDate: null,
  registrationUrl: null, guidebookUrl: null, poster: null, teamSize: null, eligibility: null,
  status: "OPEN", featured: false, ...overrides,
});

describe("papan kompetisi", () => {
  it("mengelompokkan per status dengan urutan tampilan dan tanpa grup kosong", () => {
    const groups = groupCompetitions([
      fixture({ id: "f", status: "FINISHED" }),
      fixture({ id: "o", status: "OPEN" }),
      fixture({ id: "u", status: "UPCOMING" }),
    ]);
    expect(groups.map((g) => g.status)).toEqual(["OPEN", "UPCOMING", "FINISHED"]);
  });

  it("mengurutkan deadline terdekat dulu, tanggal kosong di akhir", () => {
    const [open] = groupCompetitions([
      fixture({ id: "late", registrationDeadline: "2026-11-15" }),
      fixture({ id: "none", registrationDeadline: null }),
      fixture({ id: "early", registrationDeadline: "2026-10-05" }),
    ]);
    expect(open.items.map((c) => c.id)).toEqual(["early", "late", "none"]);
  });

  it("mengurutkan yang berlangsung menurut pelaksanaan, arsip menurut pelaksanaan terbaru", () => {
    const groups = groupCompetitions([
      fixture({ id: "ongoing-late", status: "ONGOING", competitionDate: "2026-12-01" }),
      fixture({ id: "ongoing-early", status: "ONGOING", competitionDate: "2026-09-10" }),
      fixture({ id: "closed-none", status: "CLOSED", registrationDeadline: "2026-10-30", competitionDate: null }),
      fixture({ id: "closed-old", status: "CLOSED", registrationDeadline: "2026-10-20", competitionDate: "2026-11-05" }),
      fixture({ id: "closed-new", status: "CLOSED", registrationDeadline: "2026-10-01", competitionDate: "2026-12-10" }),
      fixture({ id: "done-old", status: "FINISHED", competitionDate: "2025-01-10" }),
      fixture({ id: "done-new", status: "FINISHED", competitionDate: "2025-12-15" }),
    ]);
    expect(groups.map((g) => g.status)).toEqual(["ONGOING", "CLOSED", "FINISHED"]);
    expect(groups[0].items.map((c) => c.id)).toEqual(["ongoing-early", "ongoing-late"]);
    expect(groups[1].items.map((c) => c.id)).toEqual(["closed-new", "closed-old", "closed-none"]);
    expect(groups[2].items.map((c) => c.id)).toEqual(["done-new", "done-old"]);
  });

  it("hitungan status mengabaikan filter status tetapi mengikuti filter lain", async () => {
    const board = await getCompetitionBoard({ status: "OPEN", level: "NASIONAL" });
    expect(board.groups.map((g) => g.status)).toEqual(["OPEN"]);
    expect(board.groups[0].items.every((c) => c.level === "NASIONAL")).toBe(true);
    const nasional = PUBLISHED.filter((c) => c.level === "NASIONAL");
    expect(board.statusCounts.CLOSED).toBe(nasional.filter((c) => c.status === "CLOSED").length);
    expect(board.total).toBe(nasional.length);
  });

  it("memfilter pencarian dan kategori seperti backend", async () => {
    const board = await getCompetitionBoard({ search: "HACKATHON%", category: "Hackathon" });
    const items = board.groups.flatMap((g) => g.items);
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((c) => c.category === "Hackathon" && /hackathon/i.test(`${c.title} ${c.organizer}`))).toBe(true);
  });

  it("deadline terdekat: kompetisi dibuka yang batasnya belum lewat, tanpa melihat filter", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = PUBLISHED.filter(
      (c) => c.status === "OPEN" && c.registration_deadline !== null && c.registration_deadline >= today,
    ).sort((a, b) => a.registration_deadline!.localeCompare(b.registration_deadline!));
    expect(upcoming.length).toBeGreaterThan(0);
    const board = await getCompetitionBoard({ status: "FINISHED" }, { today });
    expect(board.nearestDeadline?.id).toBe(upcoming[0].id);
    expect(board.nearestDeadline!.registrationDeadline! >= today).toBe(true);
    expect((await getCompetitionBoard({}, { today: "2099-01-01" })).nearestDeadline).toBeNull();
  });

  it("daftar kategori unik dan terurut", async () => {
    const categories = await getCompetitionCategories();
    expect(categories).toEqual([...new Set(categories)].sort((a, b) => a.localeCompare(b)));
    expect(categories).toContain("Hackathon");
  });
});

describe("CompetitionsSection", () => {
  it("aman untuk field nullable", () => {
    const fixture: Competition = {
      id: "x", slug: "x", title: "Judul X", organizer: "Penyelenggara X", description: "Deskripsi X",
      category: null, level: null, registrationDeadline: null, competitionDate: null,
      registrationUrl: null, guidebookUrl: null, poster: null, teamSize: null, eligibility: null,
      status: "OPEN", featured: false,
    };
    const html = renderToStaticMarkup(createElement(CompetitionsSection, { competitions: [fixture] }));
    expect(html).toContain("Belum ditentukan");
    expect(html).not.toMatch(/undefined|null|Invalid Date/);
  });
});
