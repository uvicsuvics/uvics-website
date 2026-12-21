import { z } from "zod";
import { pageSchema } from "@/lib/backend/cms";
import type { ContentStatus } from "@/types/cms";

/*
 * shortcut: kontrak berita admin ditulis di sini karena tabel `posts`, RPC admin, dan DTO belum ada.
 * Bentuknya mengikuti cakupan #77 (PRD §46.1 ditambah `category` dan `author` teks D41, status
 * `content_status` D17, slug kebab-case, `thumbnail` referensi media). Saat #77 merge, ganti
 * `AdminPost` dengan DTO dari lib/backend dan samakan batas panjang field dengan constraint SQL-nya.
 */
export interface AdminPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  /** Teks polos; Tiptap di luar cakupan (D44). */
  content: string | null;
  /** Id referensi media; belum diedit dari admin sampai jalur media CMS ada (D44). */
  thumbnail: string | null;
  category: string | null;
  author: string | null;
  status: ContentStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export const NEWS_NOT_CONNECTED = "Modul berita belum terhubung ke database.";

/** Field form berita; status diubah lewat aksi terbit/arsip, thumbnail menunggu jalur media. */
export const newsFormSchema = z.object({
  title: pageSchema.shape.title,
  slug: pageSchema.shape.slug,
  excerpt: z.string().max(500),
  content: z.string(),
  category: z.string().max(100),
  author: z.string().max(255),
});
export type NewsFormValues = z.input<typeof newsFormSchema>;

/** Nilai form dari berita tersimpan atau payload `toNewsPayload` (null menjadi ""). */
export function newsToForm(
  post?: Pick<AdminPost, "title" | "slug" | "excerpt" | "content" | "category" | "author">,
): NewsFormValues {
  return {
    title: post?.title ?? "",
    slug: post?.slug ?? "",
    excerpt: post?.excerpt ?? "",
    content: post?.content ?? "",
    category: post?.category ?? "",
    author: post?.author ?? "",
  };
}

const orNull = (value: string) => value.trim() || null;

export function toNewsPayload(values: NewsFormValues) {
  return {
    title: values.title.trim(),
    slug: values.slug,
    excerpt: orNull(values.excerpt),
    content: values.content,
    category: orNull(values.category),
    author: orNull(values.author),
  };
}
