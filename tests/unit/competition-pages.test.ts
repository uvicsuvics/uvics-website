import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import NotFound from "@/app/(public)/not-found";
import CompetitionDetailPage from "@/app/(public)/competitions/[slug]/page";
import CompetitionsPage from "@/app/(public)/competitions/page";
import { CompetitionDetailContent } from "@/components/competitions/CompetitionDetailContent";
import { CompetitionDetailHeader } from "@/components/competitions/CompetitionDetailHeader";
import { competitionDates } from "@/components/competitions/DateTile";
import { CompetitionsSection } from "@/components/sections/CompetitionsSection";
import { tables } from "@/tests/e2e/support/fixtures.mjs";
import { startStub } from "@/tests/stub-client";
import type { Competition, CompetitionStatus } from "@/types/competition";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/competitions",
}));
const { serverClient } = vi.hoisted(() => ({ serverClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ serverClient }));

let stub: Awaited<ReturnType<typeof startStub>>;
beforeAll(async () => {
  stub = await startStub();
  serverClient.mockResolvedValue(stub.client);
});
afterAll(() => stub.close());

const PUBLISHED = tables.competitions.filter((row) => row.publication_status === "PUBLISHED");
const DRAFT = tables.competitions.find((row) => row.publication_status === "DRAFT")!;

const render = async (params: Record<string, string>) =>
  renderToStaticMarkup(await CompetitionsPage({ searchParams: Promise.resolve(params) }));
const slugOf = (match: (c: (typeof PUBLISHED)[number]) => boolean) => PUBLISHED.find(match)!.slug;
// Daftar dimulai dari ringkasan hasil; header dan banner unggulan juga menaut ke detail kompetisi.
const listOf = (html: string) => html.slice(html.indexOf('aria-live="polite"'));

describe("halaman /competitions", () => {
  it("menampilkan grup aktif berurutan dan menyimpan arsip di balik details", async () => {
    const html = await render({});
    const open = html.indexOf(">Pendaftaran Dibuka</h2>");
    const upcoming = html.indexOf(">Segera Dibuka</h2>");
    const ongoing = html.indexOf(">Sedang Berlangsung</h2>");
    expect(open).toBeGreaterThan(-1);
    expect(open).toBeLessThan(upcoming);
    expect(upcoming).toBeLessThan(ongoing);
    const archived = PUBLISHED.filter((c) => c.status === "CLOSED" || c.status === "FINISHED").length;
    expect(html).toMatch(new RegExp(`Kompetisi yang sudah ditutup atau selesai \\((<!-- -->)?${archived}(<!-- -->)?\\)`));
    expect(html.indexOf("<details")).toBeLessThan(html.indexOf(`href="/competitions/${slugOf((c) => c.status === "FINISHED")}"`));
    expect(html).not.toMatch(/<details[^>]*open/);
  });

  it("tidak menampilkan draft, walau paling baru dan ditandai unggulan", async () => {
    expect(await render({})).not.toContain(DRAFT.slug);
    expect(await render({ status: DRAFT.status })).not.toContain(DRAFT.slug);
  });

  it("membuka arsip bila hanya arsip yang cocok", async () => {
    const finished = PUBLISHED.find((c) => c.status === "FINISHED")!;
    // Tanpa awalan "Contoh:": titik dua dibuang dari kata kunci (normalizeSearch), sama seperti di backend.
    const html = await render({ search: finished.title.split(": ")[1] });
    expect(html).toMatch(/<details[^>]*open/);
    expect(html).toContain(`href="/competitions/${finished.slug}"`);
  });

  it("filter kategori hanya menampilkan kategori itu", async () => {
    const list = listOf(await render({ category: "Hackathon" }));
    for (const c of PUBLISHED) {
      const linked = list.includes(`href="/competitions/${c.slug}"`);
      expect(linked).toBe(c.category === "Hackathon");
    }
  });

  it("filter status hanya menampilkan grup itu dan membuka arsip yang dipilih", async () => {
    const html = await render({ status: "CLOSED" });
    expect(html).toContain(">Pendaftaran Ditutup</h2>");
    expect(html).not.toContain(">Pendaftaran Dibuka</h2>");
    expect(html).not.toContain("<details");
    expect(listOf(html)).not.toContain(`href="/competitions/${slugOf((c) => c.status === "OPEN" && !c.featured)}"`);
  });

  it("menyembunyikan kompetisi unggulan saat filter aktif", async () => {
    const featured = slugOf((c) => c.featured);
    expect((await render({})).match(new RegExp(`href="/competitions/${featured}"`, "g"))!.length).toBeGreaterThan(1);
    expect((await render({ level: "INTERNASIONAL" }))).not.toContain(`href="/competitions/${featured}"`);
  });

  it("menampilkan empty state filter dengan tombol reset", async () => {
    const html = await render({ search: "tidakadayangcocok" });
    expect(html).toContain("Belum ada kompetisi untuk filter yang dipilih.");
    expect(html).toContain('href="/competitions"');
  });

  it("parameter rusak jatuh ke default", async () => {
    const html = await render({ status: "foo", level: "bar", category: "tidak-ada", page: "abc" });
    expect(html).toContain(">Pendaftaran Dibuka</h2>");
    expect(html).not.toContain("Belum ada kompetisi untuk filter yang dipilih.");
  });
});

describe("halaman detail kompetisi", () => {
  const NULLABLE: Competition = {
    id: "x", slug: "x", title: "Judul X", organizer: "Penyelenggara X", description: "Deskripsi X",
    category: null, level: null, registrationDeadline: null, competitionDate: null,
    registrationUrl: null, guidebookUrl: null, poster: null, teamSize: null, eligibility: null,
    status: "OPEN", featured: false,
  };
  const renderDetail = async (slug: string) =>
    renderToStaticMarkup(await CompetitionDetailPage({ params: Promise.resolve({ slug }) }));

  it("menampilkan header, ringkasan pendaftaran, dan kompetisi terkait", async () => {
    const competition = PUBLISHED.find((c) => c.status === "OPEN" && c.registration_url && c.guidebook_url)!;
    const html = await renderDetail(competition.slug);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Breadcrumb"');
    expect(html).toContain('aria-label="Ringkasan pendaftaran"');
    expect(html).toContain(`<a href="${competition.registration_url}" target="_blank" rel="noopener noreferrer"`);
    expect(html).toContain(`href="${competition.guidebook_url}"`);
    expect(html).toContain(">Kompetisi terkait</h2>");
    expect(html).toContain(">Lihat semua kompetisi</a>");
  });

  it("slug tidak dikenal dan draft menjadi 404", async () => {
    for (const slug of ["tidak-ada", DRAFT.slug]) {
      await expect(renderDetail(slug)).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    }
  });

  it("header dan isi aman untuk field nullable", () => {
    const html = [
      renderToStaticMarkup(createElement(CompetitionDetailHeader, { competition: NULLABLE })),
      renderToStaticMarkup(createElement(CompetitionDetailContent, { competition: NULLABLE })),
    ].join("");
    expect(html).not.toMatch(/undefined|>null<|Invalid Date/);
    expect(html).toContain("Belum ditentukan");
    expect(html).not.toContain("Daftar Sekarang");
    expect(html).not.toContain("Lihat Guidebook");
    expect(html).not.toContain("Syarat dan format");
  });

  it("menyembunyikan bagian Tentang kompetisi bila deskripsi kosong", () => {
    const detail = (description: string) =>
      renderToStaticMarkup(createElement(CompetitionDetailContent, { competition: { ...NULLABLE, description } }));
    expect(detail("Isi deskripsi")).toContain("Tentang kompetisi");
    // Baris baru dari admin tetap terlihat sebagai paragraf terpisah.
    expect(detail("Satu\n\nDua")).toMatch(/<p class="[^"]*whitespace-pre-line[^"]*">Satu\n\nDua</);
    expect(detail("")).not.toContain("Tentang kompetisi");
  });

  it("menyorot batas pendaftaran selama masih bisa didaftar, lalu tanggal pelaksanaan", () => {
    const dates = (status: Competition["status"]) =>
      competitionDates({ ...NULLABLE, status, registrationDeadline: "2026-10-01", competitionDate: "2026-11-01" });
    for (const status of ["OPEN", "UPCOMING"] as const) {
      expect(dates(status).primary).toEqual({ label: "Batas pendaftaran", date: "2026-10-01" });
    }
    for (const status of ["ONGOING", "CLOSED", "FINISHED"] as const) {
      expect(dates(status).primary).toEqual({ label: "Pelaksanaan", date: "2026-11-01" });
    }
  });
});

describe("pendaftaran kompetisi mengikuti status", () => {
  const REGISTRATION_URL = "https://contoh.test/daftar";
  const GUIDEBOOK_URL = "https://contoh.test/panduan";
  const base: Competition = {
    id: "y", slug: "y", title: "Judul Y", organizer: "Penyelenggara Y", description: "Deskripsi Y",
    category: null, level: null, registrationDeadline: "2026-10-01", competitionDate: "2026-10-15",
    registrationUrl: REGISTRATION_URL, guidebookUrl: null, poster: null, teamSize: null, eligibility: null,
    status: "OPEN", featured: false,
  };
  // Record memaksa status baru di enum mendapat teks yang diharapkan di sini.
  const CLOSED_TEXT: Record<Exclude<CompetitionStatus, "OPEN">, string> = {
    UPCOMING: "Pendaftaran Belum Dibuka",
    ONGOING: "Pendaftaran Ditutup",
    CLOSED: "Pendaftaran Ditutup",
    FINISHED: "Pendaftaran Ditutup",
  };
  const closedCases = Object.entries(CLOSED_TEXT) as [CompetitionStatus, string][];
  const detail = (override: Partial<Competition>) =>
    renderToStaticMarkup(createElement(CompetitionDetailContent, { competition: { ...base, ...override } }));
  const section = (override: Partial<Competition>) =>
    renderToStaticMarkup(createElement(CompetitionsSection, { competitions: [{ ...base, ...override }] }));

  it("detail OPEN menautkan pendaftaran di tab baru", () => {
    const html = detail({ status: "OPEN" });
    expect(html).toMatch(
      new RegExp(`<a href="${REGISTRATION_URL}" target="_blank" rel="noopener noreferrer"[^>]*>Daftar Sekarang<`),
    );
    expect(html).toContain("Pendaftaran dilakukan di situs penyelenggara.");
    expect(html).not.toMatch(/Pendaftaran (Ditutup|Belum Dibuka)/);
  });

  it.each(closedCases)("detail %s menampilkan \"%s\" tanpa tautan pendaftaran", (status, text) => {
    const html = detail({ status });
    expect(html).not.toContain(REGISTRATION_URL);
    expect(html).not.toContain("Daftar Sekarang");
    expect(html).not.toContain("Pendaftaran dilakukan di situs penyelenggara.");
    // Teks biasa, bukan tombol disabled atau tautan mati.
    expect(html).toMatch(new RegExp(`<p[^>]*><svg[^>]*aria-hidden="true"[^>]*>(?:(?!</p>).)*</svg>${text}</p>`));
    expect(html).not.toMatch(/<button|<a /);
  });

  it("detail CLOSED tanpa registrationUrl tetap menampilkan status pendaftaran", () => {
    expect(detail({ status: "CLOSED", registrationUrl: null })).toContain("Pendaftaran Ditutup");
  });

  it("detail OPEN tanpa registrationUrl tidak menampilkan CTA pendaftaran", () => {
    const html = detail({ status: "OPEN", registrationUrl: null });
    expect(html).not.toMatch(/Daftar Sekarang|situs penyelenggara|Pendaftaran (Ditutup|Belum Dibuka)/);
  });

  it("guidebook tetap tampil setelah pendaftaran ditutup", () => {
    const html = detail({ status: "CLOSED", guidebookUrl: GUIDEBOOK_URL });
    expect(html).toContain(`<a href="${GUIDEBOOK_URL}" target="_blank" rel="noopener noreferrer"`);
    expect(html).not.toContain(REGISTRATION_URL);
  });

  it.each(["CLOSED", "FINISHED"] as const)("data %s dengan registration_url tidak menautkannya di detail", async (status) => {
    const competitions = PUBLISHED.filter((c) => c.status === status && c.registration_url);
    expect(competitions.length).toBeGreaterThan(0);
    for (const { slug, registration_url } of competitions) {
      const html = renderToStaticMarkup(await CompetitionDetailPage({ params: Promise.resolve({ slug }) }));
      expect(html).not.toContain(registration_url);
    }
  });

  it("kartu beranda OPEN menautkan pendaftaran di tab baru", () => {
    const html = section({ status: "OPEN" });
    expect(html).toContain(`href="${REGISTRATION_URL}"`);
    expect(html).toContain('aria-label="Daftar Judul Y (buka tab baru)"');
    expect(html).toContain('href="/competitions/y"');
  });

  it.each(closedCases)("kartu beranda %s hanya menautkan detail lomba", (status) => {
    const html = section({ status });
    expect(html).not.toContain(REGISTRATION_URL);
    expect(html).not.toContain("Daftar Judul Y");
    expect(html).toContain('href="/competitions/y"');
  });
});

describe("not-found publik", () => {
  it("menampilkan satu h1 dan tautan kembali ke beranda", () => {
    const html = renderToStaticMarkup(createElement(NotFound));
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("Halaman tidak ditemukan");
    expect(html).toContain('href="/"');
  });
});
