import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import ProjectsPage from "@/app/(public)/projects/(list)/page";
import ProjectDetailPage, { generateMetadata } from "@/app/(public)/projects/[slug]/page";
import { tables } from "@/tests/e2e/support/fixtures.mjs";
import { clientReplying, startStub } from "@/tests/stub-client";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/projects",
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

const PUBLISHED = tables.projects.filter((row) => row.publication_status === "PUBLISHED");
const DRAFT = tables.projects.find((row) => row.publication_status === "DRAFT")!;
const NOT_FOUND = { digest: expect.stringContaining("404") };

const render = async (params: Record<string, string> = {}) =>
  renderToStaticMarkup(await ProjectsPage({ searchParams: Promise.resolve(params) }));
const renderDetail = async (slug: string) =>
  renderToStaticMarkup(await ProjectDetailPage({ params: Promise.resolve({ slug }) }));
/** Bagian daftar saja; project unggulan di atasnya juga menaut ke detail. */
const listOf = (html: string) => html.slice(html.indexOf('id="semua-project"'));
const cardsOf = (html: string) =>
  [...listOf(html).matchAll(/href="\/projects\/([a-z0-9-]+)"/g)].map((match) => match[1]);

describe("halaman /projects", () => {
  it("menampilkan project unggulan di atas daftar", async () => {
    const html = await render();
    const featured = html.slice(html.indexOf('id="featured-projects-heading"'), html.indexOf('id="semua-project"'));
    expect([...featured.matchAll(/href="\/projects\/([a-z0-9-]+)"/g)].map((match) => match[1])).toEqual([
      "contoh-sistem-desain",
      "contoh-portal-kegiatan",
    ]);
  });

  it("memotong 6 per halaman; tautan halaman membawa anchor daftar", async () => {
    const first = await render();
    expect(cardsOf(first)).toHaveLength(6);
    expect(first).toContain('href="/projects?page=2#semua-project"');
    expect(cardsOf(await render({ page: "2" }))).toHaveLength(PUBLISHED.length - 6);
  });

  it("menerapkan filter dari URL dan menampilkan pilihannya", async () => {
    const html = await render({ year: "2025", status: "COMPLETED", category: "Aplikasi Web" });
    expect(cardsOf(html)).toEqual(["contoh-portal-kegiatan", "contoh-pencatat-inventaris"]);
    expect(html).toContain('<option value="COMPLETED" selected="">Selesai</option>');
    expect(html).toContain('<option value="Aplikasi Web" selected="">Aplikasi Web</option>');
  });

  it("nilai URL yang tidak dikenal jatuh ke default; halaman di luar jangkauan menjadi 404", async () => {
    const fallback = await render({ page: "abc", year: "abc", status: "foo", category: "zzz" });
    expect(cardsOf(fallback)).toEqual(cardsOf(await render()));
    await expect(render({ page: "99" })).rejects.toMatchObject(NOT_FOUND);
  });

  it("filter tanpa hasil: pesan dan reset, sedangkan hero tetap tampil", async () => {
    const html = await render({ year: "2024", status: "ONGOING" });
    expect(html).toContain("Belum ada project untuk filter yang dipilih.");
    expect(listOf(html)).toContain('href="/projects#semua-project"');
    expect(html).toContain("<h1");
  });

  it("kategori tampil di kartu dan filter hanya bila datanya ada", async () => {
    const html = await render();
    expect(html).toContain(">Kategori</label>");
    expect(html).toContain('<p class="text-xs font-semibold text-primary">Machine Learning</p>');

    const plain = await startStub({ ...tables, projects: tables.projects.filter((row) => row.category === null) });
    serverClient.mockResolvedValue(plain.client);
    const without = await render();
    plain.close();
    expect(without).not.toContain(">Kategori</label>");
    expect(without).not.toContain("text-xs font-semibold text-primary");
  });

  it("tanpa data: hero dan pesan kosong; galat backend dilempar ke error.tsx", async () => {
    serverClient.mockResolvedValue(clientReplying(200, []).client);
    const html = await render();
    expect(html).toContain("<h1");
    expect(html).toContain("Belum ada project yang tersedia.");
    serverClient.mockResolvedValue(clientReplying(500, { code: "XX000" }).client);
    await expect(render()).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });

  it("draft tidak tampil walau paling baru dan ditandai unggulan", async () => {
    expect(await render()).not.toContain(DRAFT.slug);
  });
});

describe("halaman /projects/[slug]", () => {
  it("menampilkan ringkasan, tim, tautan, prestasi terkait, dan project lain", async () => {
    const html = await renderDetail("contoh-portal-kegiatan");
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("Ikhtisar");
    // Baris baru dari admin tetap terlihat sebagai paragraf terpisah.
    expect(html).toMatch(/<p class="[^"]*whitespace-pre-line[^"]*">Contoh aplikasi web/);
    expect(html).toContain("Anggota UVICS");
    expect(html).toContain('href="https://example.com/portal" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain('href="/achievements/contoh-juara-hackathon"');
    expect(html).toContain("Project Lainnya");
  });

  it("aman untuk field opsional kosong dan menyembunyikan bagian deskripsi", async () => {
    const html = await renderDetail("contoh-project-tanpa-detail");
    expect(html).not.toMatch(/undefined|>null<|Invalid Date/);
    expect(html).not.toContain("Ikhtisar");
    expect(html).not.toContain("Prestasi Terkait");
    expect(html).toContain("Belum ada tautan untuk project ini.");
    expect(html).toContain("Data tim belum tersedia.");
  });

  it("slug tidak dikenal dan draft menjadi 404, dengan judul metadata yang sesuai", async () => {
    for (const slug of ["tidak-ada", DRAFT.slug]) {
      await expect(renderDetail(slug)).rejects.toMatchObject(NOT_FOUND);
      await expect(generateMetadata({ params: Promise.resolve({ slug }) })).resolves.toMatchObject({
        title: "Project Tidak Ditemukan | UVICS",
      });
    }
  });
});
