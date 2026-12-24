import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import AchievementsPage from "@/app/(public)/achievements/(list)/page";
import AchievementDetailPage, { generateMetadata } from "@/app/(public)/achievements/[slug]/page";
import { tables } from "@/tests/e2e/support/fixtures.mjs";
import { clientReplying, startStub } from "@/tests/stub-client";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/achievements",
}));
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

const PUBLISHED = tables.achievements.filter((row) => row.publication_status === "PUBLISHED");
const DRAFT = tables.achievements.find((row) => row.publication_status === "DRAFT")!;
const NOT_FOUND = { digest: expect.stringContaining("404") };

const render = async (params: Record<string, string> = {}) =>
  renderToStaticMarkup(await AchievementsPage({ searchParams: Promise.resolve(params) }));
const renderDetail = async (slug: string) =>
  renderToStaticMarkup(await AchievementDetailPage({ params: Promise.resolve({ slug }) }));
/** Bagian daftar saja; sorotan unggulan di atasnya juga menaut ke detail. */
const listOf = (html: string) => html.slice(html.indexOf('id="semua-prestasi"'));
const cardsOf = (html: string) =>
  [...listOf(html).matchAll(/href="\/achievements\/([a-z0-9-]+)"/g)].map((match) => match[1]);

describe("halaman /achievements", () => {
  it("menampilkan dua statistik dari data terbit, tanpa jumlah anggota (K4)", async () => {
    const dl = /<dl[\s\S]*?<\/dl>/.exec(await render())?.[0] ?? "";
    const pairs = [...dl.matchAll(/<dt class="([^"]*)">([^<]*)<\/dt><dd class="([^"]*)">([^<]*)<\/dd>/g)];
    const nationalPlus = PUBLISHED.filter(({ level }) => level === "NASIONAL" || level === "INTERNASIONAL").length;
    expect(pairs.map(([, , label, , value]) => [label, value])).toEqual([
      ["Total Prestasi", String(PUBLISHED.length)],
      ["Tingkat Nasional &amp; Internasional", String(nationalPlus)],
    ]);
    // Angka tampil di atas label walau dt mendahului dd.
    expect(pairs[0][1]).toContain("order-2");
    expect(pairs[0][3]).toContain("order-1");
    expect(dl).toContain("sm:grid-cols-2");
  });

  it("menyorot prestasi bertanda unggulan, atau yang terbaru bila tidak ada", async () => {
    const featuredOf = (html: string) => /id="featured-achievement-heading"[\s\S]*?href="([^"]+)"/.exec(html)?.[1];
    expect(featuredOf(await render())).toBe("/achievements/contoh-juara-hackathon");

    const plain = await startStub({ ...tables, achievements: tables.achievements.map((row) => ({ ...row, featured: false })) });
    serverClient.mockResolvedValue(plain.client);
    const html = await render();
    plain.close();
    expect(featuredOf(html)).toBe("/achievements/contoh-prestasi-tanpa-detail");
  });

  it("memotong 6 per halaman; tautan halaman membawa filter dan anchor daftar", async () => {
    const first = await render();
    expect(cardsOf(first)).toHaveLength(6);
    expect(first).toContain('href="/achievements?page=2#semua-prestasi"');
    expect(cardsOf(await render({ page: "2" }))).toHaveLength(PUBLISHED.length - 6);

    const many = await startStub({
      ...tables,
      achievements: PUBLISHED.flatMap((row, n) => [0, 1].map((i) => ({ ...row, id: `${row.id.slice(0, -2)}${n}${i}`, slug: `${row.slug}-${i}`, level: "NASIONAL" }))),
    });
    serverClient.mockResolvedValue(many.client);
    const filtered = await render({ level: "NASIONAL" });
    many.close();
    expect(filtered).toContain('href="/achievements?level=NASIONAL&amp;page=2#semua-prestasi"');
  });

  it("menerapkan filter dari URL dan menampilkan pilihannya", async () => {
    const html = await render({ year: "2025", category: "Hackathon" });
    expect(cardsOf(html)).toEqual(["contoh-juara-internal"]);
    expect(html).toContain('<option value="2025" selected="">2025</option>');
    expect(html).toContain('<option value="Hackathon" selected="">Hackathon</option>');
    expect(html).toContain("Reset filter");
  });

  it("nilai URL yang tidak dikenal jatuh ke default; halaman di luar jangkauan menjadi 404", async () => {
    const fallback = await render({ page: "abc", year: "abc", level: "bar", ranking: "zzz", category: "zzz" });
    expect(cardsOf(fallback)).toEqual(cardsOf(await render()));
    await expect(render({ page: "99" })).rejects.toMatchObject(NOT_FOUND);
  });

  it("filter tanpa hasil: pesan dan reset, sedangkan hero, statistik, dan unggulan tetap tampil", async () => {
    const html = await render({ year: "2024", level: "REGIONAL" });
    expect(html).toContain("Belum ada prestasi untuk filter yang dipilih.");
    expect(listOf(html)).toContain('href="/achievements#semua-prestasi"');
    expect(html).toContain("<h1");
    expect(html).toContain("<dl");
  });

  it("filter Kategori hanya ada bila data punya kategori", async () => {
    expect(await render()).toContain(">Kategori</label>");
    const plain = await startStub({ ...tables, achievements: tables.achievements.filter((row) => row.category === null) });
    serverClient.mockResolvedValue(plain.client);
    const html = await render();
    plain.close();
    expect(html).not.toContain(">Kategori</label>");
    expect(html).toContain(">Ranking</label>");
  });

  it("tanpa data: hero dan pesan kosong tanpa statistik", async () => {
    serverClient.mockResolvedValue(clientReplying(200, []).client);
    const html = await render();
    expect(html).toContain("<h1");
    expect(html).toContain("Belum ada prestasi yang tersedia saat ini.");
    expect(html).not.toContain("<dl");
  });

  it("galat backend dilempar ke error.tsx, bukan tampil sebagai daftar kosong", async () => {
    serverClient.mockResolvedValue(clientReplying(500, { code: "XX000" }).client);
    await expect(render()).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });

  it("draft tidak tampil walau paling baru dan ditandai unggulan", async () => {
    expect(await render()).not.toContain(DRAFT.slug);
  });
});

describe("halaman /achievements/[slug]", () => {
  it("menyatukan judul, hasil, info kompetisi, tim, project, dan prestasi lain", async () => {
    const html = await renderDetail("contoh-juara-hackathon");
    expect(html.match(/<h1/g)).toHaveLength(1);
    for (const text of ["Contoh: Juara 1 Hackathon Nasional", ">Juara 1<", "Kompetisi Contoh", ">Nasional<", 'dateTime="2026-08-14"']) {
      expect(html).toContain(text);
    }
    expect(html).toContain("Tentang Prestasi");
    // Baris baru dari admin tetap terlihat sebagai paragraf terpisah.
    expect(html).toMatch(/<p class="[^"]*whitespace-pre-line[^"]*">Contoh prestasi tim/);
    expect(html).toContain("Anggota UVICS");
    expect(html).toContain('href="/projects/contoh-portal-kegiatan"');
    expect(html).toContain("Prestasi Lainnya");
    expect(html).not.toContain('href="/achievements"');
  });

  it("aman untuk field opsional kosong dan menyembunyikan bagian deskripsi", async () => {
    const html = await renderDetail("contoh-prestasi-tanpa-detail");
    expect(html).not.toMatch(/undefined|>null<|Invalid Date/);
    expect(html).not.toContain("Tentang Prestasi");
    expect(html).not.toContain("Penyelenggara");
    expect(html).toContain("Data tim belum tersedia.");
  });

  it("project terkait yang masih draft tidak tampil", async () => {
    const html = await renderDetail("contoh-juara-desain");
    expect(html).not.toContain("Project Terkait");
    expect(html).not.toContain("contoh-draf-project");
  });

  it("slug tidak dikenal dan draft menjadi 404, dengan judul metadata yang sesuai", async () => {
    for (const slug of ["tidak-ada", DRAFT.slug]) {
      await expect(renderDetail(slug)).rejects.toMatchObject(NOT_FOUND);
      await expect(generateMetadata({ params: Promise.resolve({ slug }) })).resolves.toMatchObject({
        title: "Prestasi Tidak Ditemukan | UVICS",
      });
    }
  });
});
