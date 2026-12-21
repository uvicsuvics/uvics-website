import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  }),
}));
vi.mock("@/lib/supabase/server", () => ({ serverClient: async () => ({}) }));
vi.mock("@/lib/auth/admin", () => ({ requireAdmin: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound,
  redirect: vi.fn(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import EditNewsPage from "@/app/admin/(protected)/news/[id]/page";
import {
  archiveNewsAction,
  createNewsAction,
  publishNewsAction,
  updateNewsAction,
} from "@/app/admin/(protected)/news/actions";
import NewNewsPage from "@/app/admin/(protected)/news/new/page";
import AdminNewsPage from "@/app/admin/(protected)/news/page";
import { MOCK_POSTS } from "@/data/mock/admin";
import { cmsErrorMap, cmsPublicHref } from "@/lib/admin/cms";
import { ADMIN_MOCK_MESSAGE } from "@/lib/admin/mock";
import {
  NEWS_NOT_CONNECTED,
  newsFormSchema,
  newsToForm,
  toNewsPayload,
} from "@/lib/admin/news";
import { getAdminNews, listAdminNews } from "@/lib/admin/news-source";
import { slugSchema } from "@/lib/backend/validation";

const sp = (values: Record<string, string> = {}) => Promise.resolve(values);
const mockMode = (on: boolean) => vi.stubEnv("ADMIN_MOCK_DATA", on ? "1" : "");

afterEach(() => vi.unstubAllEnvs());

describe("form berita", () => {
  const valid = {
    title: "Rapat Kerja",
    slug: "rapat-kerja",
    excerpt: "",
    content: "",
    category: "",
    author: "",
  };
  const parse = (values: object) =>
    newsFormSchema.safeParse({ ...valid, ...values }, { error: cmsErrorMap });

  it("menerima judul dan slug; field lain opsional", () => {
    expect(parse({}).success).toBe(true);
  });

  it("menolak judul kosong, slug bukan kebab-case, dan field kepanjangan dengan pesan Indonesia", () => {
    const result = parse({
      title: "",
      slug: "Rapat Kerja",
      excerpt: "x".repeat(501),
      category: "x".repeat(101),
      author: "x".repeat(256),
    });
    expect(result.success).toBe(false);
    const messages = Object.fromEntries(
      result.error!.issues.map((issue) => [issue.path[0], issue.message]),
    );
    expect(messages).toEqual({
      title: "Judul wajib diisi, maksimal 255 karakter.",
      slug: "Gunakan huruf kecil, angka, dan tanda hubung, misalnya tentang-kami.",
      excerpt: "Maksimal 500 karakter.",
      category: "Maksimal 100 karakter.",
      author: "Maksimal 255 karakter.",
    });
  });

  it("memetakan berita tersimpan ke form dan payload (kosong menjadi null)", () => {
    expect(newsToForm()).toEqual({ ...valid, title: "", slug: "" });
    const post = MOCK_POSTS[0];
    expect(newsToForm({ ...post, excerpt: null, category: null })).toMatchObject({
      title: post.title,
      excerpt: "",
      category: "",
    });
    expect(
      toNewsPayload({ ...valid, title: "  Rapat  ", excerpt: " ", category: "Kegiatan", author: "" }),
    ).toEqual({
      title: "Rapat",
      slug: "rapat-kerja",
      excerpt: null,
      content: "",
      category: "Kegiatan",
      author: null,
    });
  });

  it("tautan publik berita Terbit menuju /news/slug", () => {
    expect(cmsPublicHref("berita", "rapat-kerja", "PUBLISHED")).toBe("/news/rapat-kerja");
    expect(cmsPublicHref("berita", "rapat-kerja", "DRAFT")).toBeUndefined();
  });
});

describe("data contoh berita", () => {
  it("id dan slug unik, slug valid, dan semua status terwakili", () => {
    expect(new Set(MOCK_POSTS.map((post) => post.id)).size).toBe(MOCK_POSTS.length);
    expect(new Set(MOCK_POSTS.map((post) => post.slug)).size).toBe(MOCK_POSTS.length);
    for (const post of MOCK_POSTS) expect(slugSchema.safeParse(post.slug).success).toBe(true);
    expect(new Set(MOCK_POSTS.map((post) => post.status))).toEqual(
      new Set(["DRAFT", "PUBLISHED", "ARCHIVED"]),
    );
  });

  it("draf belum punya published_at, yang pernah terbit punya", () => {
    for (const post of MOCK_POSTS)
      expect(post.published_at === null).toBe(post.status === "DRAFT");
  });

  it("judul diawali Contoh: (D22)", () => {
    for (const post of MOCK_POSTS) expect(post.title.startsWith("Contoh: ")).toBe(true);
  });
});

describe("sumber data berita sebelum #77", () => {
  it("mode normal tidak berpura-pura punya data", async () => {
    mockMode(false);
    expect(await listAdminNews()).toEqual({
      ok: false,
      error: { code: "SERVICE_UNAVAILABLE", message: NEWS_NOT_CONNECTED },
    });
  });

  it("mode mock mengurutkan terbaru diperbarui dulu dan 404 untuk id asing", async () => {
    mockMode(true);
    const result = await listAdminNews();
    if (!result.ok) throw new Error("harus ok");
    const times = result.data.map((post) => post.updated_at);
    expect(times).toEqual([...times].sort().reverse());
    expect((await getAdminNews(MOCK_POSTS[0].id)).ok).toBe(true);
    expect(await getAdminNews("x")).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });

  it("semua mutasi ditolak dengan pesan sesuai mode", async () => {
    mockMode(false);
    for (const result of [
      await createNewsAction({}),
      await updateNewsAction("x", {}),
      await publishNewsAction("x"),
      await archiveNewsAction("x"),
    ])
      expect(result).toEqual({
        ok: false,
        error: { code: "SERVICE_UNAVAILABLE", message: NEWS_NOT_CONNECTED },
      });
    mockMode(true);
    expect(await publishNewsAction("x")).toMatchObject({ error: { message: ADMIN_MOCK_MESSAGE } });
  });
});

describe("/admin/news", () => {
  beforeEach(() => {
    notFound.mockClear();
  });

  it("mode normal menampilkan keadaan belum terhubung, tanpa tombol tambah", async () => {
    mockMode(false);
    const html = renderToStaticMarkup(await AdminNewsPage({ searchParams: sp() }));
    expect(html).toContain("Modul berita belum terhubung ke database");
    expect(html).not.toContain('href="/admin/news/new"');
    expect(html).not.toContain("Aksi untuk");
  });

  it("mode mock menampilkan daftar dengan kategori, penulis, dan menu aksi", async () => {
    mockMode(true);
    const html = renderToStaticMarkup(await AdminNewsPage({ searchParams: sp() }));
    const post = MOCK_POSTS.find((item) => item.status === "PUBLISHED")!;
    expect(html).toContain("<h1");
    expect(html).toContain(`aria-label="Aksi untuk ${post.title}"`);
    expect(html).toContain(`href="/news/${post.slug}"`);
    expect(html).toContain(post.category!);
    expect(html).toContain(post.author!);
    expect(html).toContain('href="/admin/news/new"');
  });

  it("form baru dan form edit memakai field berita", async () => {
    mockMode(true);
    const created = renderToStaticMarkup(await NewNewsPage());
    expect(created).toContain("Tambah berita");
    expect(created).toContain("Simpan sebagai draf");
    for (const field of ["title", "slug", "excerpt", "content", "category", "author"])
      expect(created).toContain(`id="news-${field}"`);

    const post = MOCK_POSTS.find((item) => item.status === "PUBLISHED")!;
    const edit = renderToStaticMarkup(
      await EditNewsPage({ params: Promise.resolve({ id: post.id }), searchParams: sp() }),
    );
    expect(edit).toMatch(new RegExp(`<h1[^>]*>${post.title}</h1>`));
    expect(edit).toContain(`value="${post.slug}"`);
    expect(edit).toContain(`aria-label="Arsipkan ${post.title}"`);
    expect(edit).toContain("Lihat di website");
  });

  it("mode normal: halaman tambah dan edit juga jujur belum terhubung", async () => {
    mockMode(false);
    expect(renderToStaticMarkup(await NewNewsPage())).toContain(
      "Modul berita belum terhubung ke database",
    );
    expect(
      renderToStaticMarkup(
        await EditNewsPage({ params: Promise.resolve({ id: "x" }), searchParams: sp() }),
      ),
    ).toContain("Modul berita belum terhubung ke database");
  });

  it("id tidak dikenal di mode mock menjadi 404", async () => {
    mockMode(true);
    await expect(
      EditNewsPage({ params: Promise.resolve({ id: "x" }), searchParams: sp() }),
    ).rejects.toThrow("404");
  });
});
