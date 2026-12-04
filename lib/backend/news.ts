import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { toWitaDate } from "@/lib/format/date";
import { Constants, type Database } from "@/types/database";
import type { NewsArticle } from "@/types/news";
import { normalizeSearch, optional, parseQuery, rangeOf } from "./content";
import { AppError, databaseError } from "./errors";
import { datetimeSchema, paginationMeta, paginationSchema, slugSchema } from "./validation";

type Client = SupabaseClient<Database>;

const mediaSchema = z.uuid().nullable().optional();

export const createPostSchema = z
  .object({
    title: z.string().trim().min(1).max(255),
    slug: slugSchema,
    excerpt: z.string().trim().max(1000).default(""),
    content: z.string().max(50000).default(""),
    thumbnail: mediaSchema,
    category: z.string().trim().min(1).max(120).nullable().optional(),
    author: z.string().trim().min(1).max(160).nullable().optional(),
  })
  .strict();

export const updatePostSchema = z
  .object({
    title: z.string().trim().min(1).max(255),
    slug: slugSchema,
    excerpt: z.string().trim().max(1000),
    content: z.string().max(50000),
    thumbnail: z.uuid().nullable(),
    category: z.string().trim().min(1).max(120).nullable(),
    author: z.string().trim().min(1).max(160).nullable(),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, "Tidak ada field yang diubah.");

export const postSchema = createPostSchema;
export type PostInput = z.infer<typeof createPostSchema>;

export const adminPostDto = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  content: z.string(),
  thumbnail: z.string().nullable(),
  category: z.string().nullable(),
  author: z.string().nullable(),
  status: z.enum(Constants.public.Enums.content_status),
  published_at: datetimeSchema.nullable(),
  created_at: datetimeSchema,
  updated_at: datetimeSchema,
});

export type AdminPostDto = z.output<typeof adminPostDto>;

export const publicPostRowDto = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  content: z.string(),
  thumbnail: z.string().nullable(),
  category: z.string().nullable(),
  author: z.string().nullable(),
  published_at: datetimeSchema,
});

const PUBLIC_POST_FIELDS = "id,slug,title,excerpt,content,thumbnail,category,author,published_at";

const newsSearchSchema = z
  .string()
  .max(100)
  .optional()
  .transform((v) => (v ? normalizeSearch(v) : "") || undefined);

const newsFilterSchema = z.object({
  search: newsSearchSchema,
  category: optional(z.string().trim().min(1).max(120)),
});

/** Memetakan baris `posts` terbit ke DTO publik D41 (`NewsArticle`), dengan tanggal WITA. */
export function toNewsArticle(row: unknown): NewsArticle {
  const parsed = publicPostRowDto.safeParse(row);
  if (!parsed.success) throw new AppError("SERVICE_UNAVAILABLE");
  const { published_at, ...rest } = parsed.data;
  return {
    ...rest,
    publishedAt: toWitaDate(published_at),
  };
}

/**
 * Daftar berita publik (`status = 'PUBLISHED'`) dengan pencarian judul & isi (PRD §41) dan DTO D41.
 */
export async function listPublicPosts(client: Client, raw: unknown = {}) {
  const pagination = parseQuery(paginationSchema, raw);
  const filter = parseQuery(newsFilterSchema, raw);
  let query = client.from("posts").select(PUBLIC_POST_FIELDS, { count: "exact" }).eq("status", "PUBLISHED");
  if (filter.search) query = query.or(`title.ilike.%${filter.search}%,content.ilike.%${filter.search}%`);
  if (filter.category) query = query.eq("category", filter.category);

  const { data, error, count } = await query
    .order("published_at", { ascending: false })
    .order("id", { ascending: false })
    .range(...rangeOf(pagination));

  if (error) databaseError(error);
  return {
    items: (data ?? []).map(toNewsArticle),
    pagination: paginationMeta(pagination.page, pagination.page_size, count ?? 0),
  };
}

export const listPublicNews = listPublicPosts;

/** Detail satu berita terbit berdasarkan slug dengan proyeksi D41. */
export async function getPublicPostBySlug(client: Client, slug: string): Promise<NewsArticle> {
  if (!slugSchema.safeParse(slug).success) throw new AppError("NOT_FOUND");

  const { data, error } = await client
    .from("posts")
    .select(PUBLIC_POST_FIELDS)
    .eq("status", "PUBLISHED")
    .eq("slug", slug)
    .maybeSingle();

  if (error) databaseError(error);
  if (!data) throw new AppError("NOT_FOUND");
  return toNewsArticle(data);
}

export const getPublicNewsBySlug = getPublicPostBySlug;

function writeError(error: { code?: string }): never {
  if (error.code === "23505") throw new AppError("CONFLICT", { fieldErrors: { slug: ["Slug sudah dipakai."] } });
  databaseError(error);
}

/** Daftar berita untuk dashboard admin (D43, maksimal 100 baris). */
export async function listAdminPosts(client: Client): Promise<AdminPostDto[]> {
  await requireAdmin(client);

  const { data, error } = await client
    .from("posts")
    .select("*")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(100);

  if (error) databaseError(error);
  return (data ?? []).map((row) => {
    const parsed = adminPostDto.safeParse(row);
    if (!parsed.success) throw new AppError("SERVICE_UNAVAILABLE");
    return parsed.data;
  });
}

/** Detail berita untuk admin berdasarkan ID. */
export async function getAdminPost(client: Client, id: string): Promise<AdminPostDto> {
  await requireAdmin(client);
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND");

  const { data, error } = await client.from("posts").select("*").eq("id", id).maybeSingle();
  if (error) databaseError(error);
  if (!data) throw new AppError("NOT_FOUND");

  const parsed = adminPostDto.safeParse(data);
  if (!parsed.success) throw new AppError("SERVICE_UNAVAILABLE");
  return parsed.data;
}

export const getAdminPostById = getAdminPost;

/** Membuat berita baru berstatus `DRAFT` melalui RPC ter-audit `create_post`. */
export async function createPost(client: Client, input: unknown): Promise<AdminPostDto> {
  await requireAdmin(client);

  const parsed = createPostSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", { fieldErrors: parsed.error.flatten().fieldErrors });
  }

  const { data, error } = await client.rpc("create_post", { p_values: parsed.data });
  if (error) writeError(error);

  const result = adminPostDto.safeParse(data);
  if (!result.success) throw new AppError("SERVICE_UNAVAILABLE");
  return result.data;
}

/** Memperbarui berita melalui RPC ter-audit `update_post`. */
export async function updatePost(client: Client, id: string, input: unknown): Promise<AdminPostDto> {
  await requireAdmin(client);
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND");

  const parsed = updatePostSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", { fieldErrors: parsed.error.flatten().fieldErrors });
  }

  const { data, error } = await client.rpc("update_post", { p_id: id, p_changes: parsed.data });
  if (error) writeError(error);

  const result = adminPostDto.safeParse(data);
  if (!result.success) throw new AppError("SERVICE_UNAVAILABLE");
  return result.data;
}

/** Menerbitkan berita melalui RPC ter-audit `publish_post`. */
export async function publishPost(client: Client, id: string): Promise<AdminPostDto> {
  await requireAdmin(client);
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND");

  const { data, error } = await client.rpc("publish_post", { p_id: id });
  if (error) databaseError(error);

  const result = adminPostDto.safeParse(data);
  if (!result.success) throw new AppError("SERVICE_UNAVAILABLE");
  return result.data;
}

/** Mengarsipkan berita melalui RPC ter-audit `archive_post` (hapus permanen tidak disediakan). */
export async function archivePost(client: Client, id: string): Promise<AdminPostDto> {
  await requireAdmin(client);
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND");

  const { data, error } = await client.rpc("archive_post", { p_id: id });
  if (error) databaseError(error);

  const result = adminPostDto.safeParse(data);
  if (!result.success) throw new AppError("SERVICE_UNAVAILABLE");
  return result.data;
}
