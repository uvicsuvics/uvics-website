import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { Constants, type Database } from "@/types/database";
import type { PublicEvent } from "@/types/event";
import { normalizeSearch, optional, parseQuery, rangeOf } from "./content";
import { AppError, databaseError } from "./errors";
import { datetimeSchema, httpUrlSchema, paginationMeta, paginationSchema, slugSchema } from "./validation";

type Client = SupabaseClient<Database>;

export const eventStatusSchema = z.enum(Constants.public.Enums.event_status);
const mediaSchema = z.uuid().nullable().optional();

const hasValidEndRange = (v: { start_at?: string | null; end_at?: string | null }) =>
  !v.start_at || !v.end_at || Date.parse(v.end_at) >= Date.parse(v.start_at);

export const createEventSchema = z
  .object({
    title: z.string().trim().min(1).max(255),
    slug: slugSchema,
    description: z.string().trim().max(20000).default(""),
    location: z.string().trim().min(1).max(255).nullable().optional(),
    start_at: datetimeSchema,
    end_at: datetimeSchema.nullable().optional(),
    registration_url: httpUrlSchema.nullable().optional(),
    poster: mediaSchema,
    status: eventStatusSchema.default("UPCOMING"),
    featured: z.boolean().default(false),
  })
  .strict()
  .refine(hasValidEndRange, {
    message: "Waktu selesai harus setelah atau sama dengan waktu mulai.",
    path: ["end_at"],
  });

export const updateEventSchema = z
  .object({
    title: z.string().trim().min(1).max(255),
    slug: slugSchema,
    description: z.string().trim().max(20000),
    location: z.string().trim().min(1).max(255).nullable(),
    start_at: datetimeSchema,
    end_at: datetimeSchema.nullable(),
    registration_url: httpUrlSchema.nullable(),
    poster: z.uuid().nullable(),
    status: eventStatusSchema,
    featured: z.boolean(),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, "Tidak ada field yang diubah.")
  .refine(hasValidEndRange, {
    message: "Waktu selesai harus setelah atau sama dengan waktu mulai.",
    path: ["end_at"],
  });

export const eventSchema = createEventSchema;
export type EventInput = z.infer<typeof createEventSchema>;

export const adminEventDto = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  location: z.string().nullable(),
  start_at: datetimeSchema,
  end_at: datetimeSchema.nullable(),
  registration_url: z.string().nullable(),
  poster: z.string().nullable(),
  status: eventStatusSchema,
  publication_status: z.enum(Constants.public.Enums.content_status),
  featured: z.boolean(),
  created_at: datetimeSchema,
  updated_at: datetimeSchema,
});

export type AdminEventDto = z.output<typeof adminEventDto>;

export const publicEventRowDto = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  location: z.string().nullable(),
  start_at: datetimeSchema,
  end_at: datetimeSchema.nullable(),
  registration_url: z.string().nullable(),
  poster: z.string().nullable(),
  status: eventStatusSchema,
  featured: z.boolean(),
});

const PUBLIC_EVENT_FIELDS =
  "id,slug,title,description,location,start_at,end_at,registration_url,poster,status,featured";

const eventSearchSchema = z
  .string()
  .max(100)
  .optional()
  .transform((v) => (v ? normalizeSearch(v) : "") || undefined);

const eventFilterSchema = z.object({
  search: eventSearchSchema,
  status: optional(eventStatusSchema),
  featured: optional(z.stringbool()),
});

/** Memetakan baris `events` terbit ke DTO publik D41 (`PublicEvent`). */
export function toPublicEvent(row: unknown): PublicEvent {
  const parsed = publicEventRowDto.safeParse(row);
  if (!parsed.success) throw new AppError("SERVICE_UNAVAILABLE");
  const { start_at, end_at, registration_url, ...rest } = parsed.data;
  return {
    ...rest,
    startAt: start_at,
    endAt: end_at,
    registrationUrl: registration_url,
  };
}

/**
 * Daftar event publik (`publication_status = 'PUBLISHED'`) dengan proyeksi D41.
 */
export async function listPublicEvents(client: Client, raw: unknown = {}) {
  const pagination = parseQuery(paginationSchema, raw);
  const filter = parseQuery(eventFilterSchema, raw);
  let query = client.from("events").select(PUBLIC_EVENT_FIELDS, { count: "exact" }).eq("publication_status", "PUBLISHED");
  if (filter.search) query = query.or(`title.ilike.%${filter.search}%,location.ilike.%${filter.search}%`);
  if (filter.status) query = query.eq("status", filter.status);
  if (filter.featured !== undefined) query = query.eq("featured", filter.featured);

  const { data, error, count } = await query
    .order("start_at", { ascending: false })
    .order("id", { ascending: false })
    .range(...rangeOf(pagination));

  if (error) databaseError(error);
  return {
    items: (data ?? []).map(toPublicEvent),
    pagination: paginationMeta(pagination.page, pagination.page_size, count ?? 0),
  };
}

/** Detail satu event terbit berdasarkan slug dengan proyeksi D41. */
export async function getPublicEventBySlug(client: Client, slug: string): Promise<PublicEvent> {
  if (!slugSchema.safeParse(slug).success) throw new AppError("NOT_FOUND");

  const { data, error } = await client
    .from("events")
    .select(PUBLIC_EVENT_FIELDS)
    .eq("publication_status", "PUBLISHED")
    .eq("slug", slug)
    .maybeSingle();

  if (error) databaseError(error);
  if (!data) throw new AppError("NOT_FOUND");
  return toPublicEvent(data);
}

function writeError(error: { code?: string; message?: string }): never {
  if (error.code === "23505") throw new AppError("CONFLICT", { fieldErrors: { slug: ["Slug sudah dipakai."] } });
  if (error.code === "23514" && error.message?.includes("events_end_after_start_check")) {
    throw new AppError("VALIDATION_ERROR", {
      fieldErrors: { end_at: ["Waktu selesai harus setelah atau sama dengan waktu mulai."] },
    });
  }
  databaseError(error);
}

/** Daftar event untuk dashboard admin (D43, maksimal 100 baris). */
export async function listAdminEvents(client: Client): Promise<AdminEventDto[]> {
  await requireAdmin(client);

  const { data, error } = await client
    .from("events")
    .select("*")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(100);

  if (error) databaseError(error);
  return (data ?? []).map((row) => {
    const parsed = adminEventDto.safeParse(row);
    if (!parsed.success) throw new AppError("SERVICE_UNAVAILABLE");
    return parsed.data;
  });
}

/** Detail event untuk admin berdasarkan ID. */
export async function getAdminEvent(client: Client, id: string): Promise<AdminEventDto> {
  await requireAdmin(client);
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND");

  const { data, error } = await client.from("events").select("*").eq("id", id).maybeSingle();
  if (error) databaseError(error);
  if (!data) throw new AppError("NOT_FOUND");

  const parsed = adminEventDto.safeParse(data);
  if (!parsed.success) throw new AppError("SERVICE_UNAVAILABLE");
  return parsed.data;
}

export const getAdminEventById = getAdminEvent;

/** Membuat event baru berstatus publikasi `DRAFT` melalui RPC ter-audit `create_event`. */
export async function createEvent(client: Client, input: unknown): Promise<AdminEventDto> {
  await requireAdmin(client);

  const parsed = createEventSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", { fieldErrors: parsed.error.flatten().fieldErrors });
  }

  const { data, error } = await client.rpc("create_event", { p_values: parsed.data });
  if (error) writeError(error);

  const result = adminEventDto.safeParse(data);
  if (!result.success) throw new AppError("SERVICE_UNAVAILABLE");
  return result.data;
}

/** Memperbarui event melalui RPC ter-audit `update_event`. */
export async function updateEvent(client: Client, id: string, input: unknown): Promise<AdminEventDto> {
  await requireAdmin(client);
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND");

  const parsed = updateEventSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", { fieldErrors: parsed.error.flatten().fieldErrors });
  }

  const { data, error } = await client.rpc("update_event", { p_id: id, p_changes: parsed.data });
  if (error) writeError(error);

  const result = adminEventDto.safeParse(data);
  if (!result.success) throw new AppError("SERVICE_UNAVAILABLE");
  return result.data;
}

/** Menerbitkan event melalui RPC ter-audit `publish_event`. */
export async function publishEvent(client: Client, id: string): Promise<AdminEventDto> {
  await requireAdmin(client);
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND");

  const { data, error } = await client.rpc("publish_event", { p_id: id });
  if (error) databaseError(error);

  const result = adminEventDto.safeParse(data);
  if (!result.success) throw new AppError("SERVICE_UNAVAILABLE");
  return result.data;
}

/** Mengarsipkan event melalui RPC ter-audit `archive_event` (hapus permanen tidak disediakan). */
export async function archiveEvent(client: Client, id: string): Promise<AdminEventDto> {
  await requireAdmin(client);
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND");

  const { data, error } = await client.rpc("archive_event", { p_id: id });
  if (error) databaseError(error);

  const result = adminEventDto.safeParse(data);
  if (!result.success) throw new AppError("SERVICE_UNAVAILABLE");
  return result.data;
}
