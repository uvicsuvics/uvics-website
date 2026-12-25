import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/admin";
import { Constants, type Database, type Json } from "@/types/database";
import {
  achievementSchema,
  competitionSchema,
  competitionStatusSchema,
  contentMemberSchema,
  levelSchema,
  normalizeSearch,
  optional,
  parseQuery,
  projectSchema,
  projectStatusSchema,
} from "./content";
import { AppError, databaseError, DB_ERROR_HINT } from "./errors";
import { calendarDateSchema, datetimeSchema } from "./validation";

type Client = SupabaseClient<Database>;
type MediaField = "poster" | "cover_image" | "certificate_file";

const ADMIN_LIST_LIMIT = 100;
const MEDIA_INVALID_MESSAGE = "Referensi media tidak valid atau tidak dapat dipakai.";
const COMPETITION_DATE_MESSAGE = "Batas pendaftaran harus sebelum atau sama dengan tanggal lomba.";
const PROJECT_DATE_MESSAGE = "Tanggal mulai harus sebelum atau sama dengan tanggal selesai.";

// Tanpa project_id: kolom itu tidak di-grant ke authenticated (D40), jadi select("*") gagal 42501.
const ADMIN_ACHIEVEMENT_FIELDS =
  "id,title,slug,competition_name,organizer,level,ranking,achievement_date,description,cover_image,featured,category,publication_status,created_at,updated_at";

export const publicationStatusSchema = z.enum(Constants.public.Enums.content_status);

// Ditolak di sini supaya 23505 dari RPC hanya berarti slug duplikat, tanpa mencocokkan teks error (#121).
const membersSchema = z.array(contentMemberSchema).refine((members) => {
  const ids = members.flatMap((m) => (m.member_id ? [m.member_id.toLowerCase()] : []));
  return new Set(ids).size === ids.length;
}, "Member yang sama tidak boleh dipilih lebih dari sekali.");

const hasValidCompetitionDates = (v: {
  registration_deadline?: string | null;
  competition_date?: string | null;
}) => !v.registration_deadline || !v.competition_date || v.registration_deadline <= v.competition_date;

const hasValidProjectDates = (v: { start_date?: string | null; end_date?: string | null }) =>
  !v.start_date || !v.end_date || v.start_date <= v.end_date;

export const createCompetitionSchema = z
  .object(competitionSchema.shape)
  .strict()
  .refine(hasValidCompetitionDates, {
    message: COMPETITION_DATE_MESSAGE,
    path: ["registration_deadline"],
  });

export const updateCompetitionSchema = z
  .object({
    ...competitionSchema.shape,
    // Tanpa .default() agar partial update hanya mengirim field yang benar-benar diubah.
    description: z.string().trim().max(20000),
    status: competitionStatusSchema,
    featured: z.boolean(),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, "Tidak ada field yang diubah.")
  .refine(hasValidCompetitionDates, {
    message: COMPETITION_DATE_MESSAGE,
    path: ["registration_deadline"],
  });

export const createAchievementSchema = z
  .object({
    ...achievementSchema.shape,
    certificate_file: z.uuid().nullable().optional(),
    members: membersSchema.optional(),
  })
  .strict();

export const updateAchievementSchema = z
  .object({
    ...achievementSchema.shape,
    // Tanpa .default() agar partial update tidak mencabut featured atau mengosongkan description.
    description: z.string().trim().max(20000),
    featured: z.boolean(),
    certificate_file: z.uuid().nullable(),
    members: membersSchema,
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, "Tidak ada field yang diubah.");

export const createProjectSchema = z
  .object({
    ...projectSchema.shape,
    members: membersSchema.optional(),
  })
  .strict()
  .refine(hasValidProjectDates, {
    message: PROJECT_DATE_MESSAGE,
    path: ["start_date"],
  });

export const updateProjectSchema = z
  .object({
    ...projectSchema.shape,
    description: z.string().trim().max(20000),
    status: projectStatusSchema,
    featured: z.boolean(),
    members: membersSchema,
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, "Tidak ada field yang diubah.")
  .refine(hasValidProjectDates, {
    message: PROJECT_DATE_MESSAGE,
    path: ["start_date"],
  });

export type CreateCompetitionInput = z.infer<typeof createCompetitionSchema>;
export type UpdateCompetitionInput = z.infer<typeof updateCompetitionSchema>;
export type CreateAchievementInput = z.infer<typeof createAchievementSchema>;
export type UpdateAchievementInput = z.infer<typeof updateAchievementSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const adminContentMemberDto = z.object({
  id: z.uuid(),
  member_id: z.uuid().nullable(),
  member_name: z.string().nullable(),
  role: z.string().nullable(),
  created_at: datetimeSchema,
});

export const adminCompetitionDto = z.object({
  id: z.uuid(),
  title: z.string(),
  slug: z.string(),
  organizer: z.string(),
  description: z.string(),
  category: z.string().nullable(),
  level: levelSchema.nullable(),
  registration_deadline: calendarDateSchema.nullable(),
  competition_date: calendarDateSchema.nullable(),
  registration_url: z.string().nullable(),
  guidebook_url: z.string().nullable(),
  poster: z.string().nullable(),
  team_size: z.string().nullable(),
  eligibility: z.string().nullable(),
  status: competitionStatusSchema,
  featured: z.boolean(),
  publication_status: publicationStatusSchema,
  created_at: datetimeSchema,
  updated_at: datetimeSchema,
});

export const adminAchievementDto = z.object({
  id: z.uuid(),
  title: z.string(),
  slug: z.string(),
  competition_name: z.string(),
  organizer: z.string().nullable(),
  level: levelSchema.nullable(),
  ranking: z.string(),
  achievement_date: calendarDateSchema,
  description: z.string(),
  cover_image: z.string().nullable(),
  featured: z.boolean(),
  category: z.string().nullable(),
  publication_status: publicationStatusSchema,
  created_at: datetimeSchema,
  updated_at: datetimeSchema,
});

// Hasil RPC mutasi: project_id hanya tersedia lewat RPC, tidak di daftar (D40).
export const adminAchievementMutationDto = adminAchievementDto.extend({
  project_id: z.uuid().nullable(),
});

export const adminAchievementDetailDto = adminAchievementMutationDto.extend({
  certificate_file: z.string().nullable(),
  members: z.array(adminContentMemberDto),
});

export const adminProjectDto = z.object({
  id: z.uuid(),
  title: z.string(),
  slug: z.string(),
  summary: z.string(),
  description: z.string(),
  category: z.string().nullable(),
  cover_image: z.string().nullable(),
  project_url: z.string().nullable(),
  repository_url: z.string().nullable(),
  start_date: calendarDateSchema.nullable(),
  end_date: calendarDateSchema.nullable(),
  status: projectStatusSchema,
  featured: z.boolean(),
  publication_status: publicationStatusSchema,
  created_at: datetimeSchema,
  updated_at: datetimeSchema,
});

export const adminProjectDetailDto = adminProjectDto.extend({
  members: z.array(adminContentMemberDto),
});

export type AdminContentMemberDto = z.output<typeof adminContentMemberDto>;
export type AdminCompetitionDto = z.output<typeof adminCompetitionDto>;
export type AdminAchievementDto = z.output<typeof adminAchievementDto>;
export type AdminAchievementMutationDto = z.output<typeof adminAchievementMutationDto>;
export type AdminAchievementDetailDto = z.output<typeof adminAchievementDetailDto>;
export type AdminProjectDto = z.output<typeof adminProjectDto>;
export type AdminProjectDetailDto = z.output<typeof adminProjectDetailDto>;

const adminSearchSchema = z
  .string()
  .max(100)
  .optional()
  .transform((v) => (v ? normalizeSearch(v) : "") || undefined);

const adminBooleanSchema = z.preprocess(
  (v) => (v === "" ? undefined : typeof v === "boolean" ? String(v) : v),
  z.stringbool().optional(),
);

const adminCompetitionFilterSchema = z.object({
  search: adminSearchSchema,
  publication_status: optional(publicationStatusSchema),
  status: optional(competitionStatusSchema),
  level: optional(levelSchema),
  category: optional(z.string().trim().min(1).max(120)),
  featured: adminBooleanSchema,
});

const adminAchievementFilterSchema = z.object({
  search: adminSearchSchema,
  publication_status: optional(publicationStatusSchema),
  level: optional(levelSchema),
});

const adminProjectFilterSchema = z.object({
  search: adminSearchSchema,
  publication_status: optional(publicationStatusSchema),
  status: optional(projectStatusSchema),
  featured: adminBooleanSchema,
});

function assertId(id: string) {
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND");
}

function parseDto<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new AppError("SERVICE_UNAVAILABLE");
  return result.data;
}

function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(z.flattenError(parsed.error).fieldErrors)) {
      if (Array.isArray(value)) {
        fieldErrors[key] = value.map(String);
      }
    }
    throw new AppError("VALIDATION_ERROR", { fieldErrors });
  }
  return parsed.data;
}

function contentWriteError(
  error: { code?: string; hint?: string | null },
  mediaFields: ReadonlyArray<MediaField>,
): never {
  if (error.code === "23505") {
    throw new AppError("CONFLICT", { fieldErrors: { slug: ["Slug sudah dipakai."] } });
  }
  // Tanpa pencocokan teks error.message/details (#121): petakan 22023 ke field media yang dikirim.
  if (error.code === "22023" && error.hint !== DB_ERROR_HINT.MEDIA_NOT_PUBLIC && mediaFields.length > 0) {
    const fieldErrors: Record<string, string[]> = {};
    for (const field of mediaFields) fieldErrors[field] = [MEDIA_INVALID_MESSAGE];
    throw new AppError("VALIDATION_ERROR", { fieldErrors });
  }
  // Sertifikat selalu privat (D21), jadi gate #88 hanya bisa menolak field gambarnya.
  databaseError(error, mediaFields.find((field) => field !== "certificate_file"));
}

/**
 * Daftar lomba untuk dashboard admin (D43, maksimal 100 baris).
 * @param client - Supabase client dengan sesi admin aktif
 * @param raw - Filter opsional (search, publication_status, status, level, category, featured)
 */
export async function listAdminCompetitions(
  client: Client,
  raw: unknown = {},
): Promise<AdminCompetitionDto[]> {
  await requireAdmin(client);
  const filter = parseQuery(adminCompetitionFilterSchema, raw);

  let query = client.from("competitions").select("*");
  if (filter.search) {
    query = query.or(`title.ilike.%${filter.search}%,organizer.ilike.%${filter.search}%`);
  }
  if (filter.publication_status) {
    query = query.eq("publication_status", filter.publication_status);
  }
  if (filter.status) query = query.eq("status", filter.status);
  if (filter.level) query = query.eq("level", filter.level);
  if (filter.category) query = query.eq("category", filter.category);
  if (filter.featured !== undefined) query = query.eq("featured", filter.featured);

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(ADMIN_LIST_LIMIT);

  if (error) databaseError(error);
  return (data ?? []).map((row) => parseDto(adminCompetitionDto, row));
}

/**
 * Detail satu lomba untuk dashboard admin berdasarkan ID.
 * @param client - Supabase client dengan sesi admin aktif
 * @param id - UUID lomba
 */
export async function getAdminCompetition(
  client: Client,
  id: string,
): Promise<AdminCompetitionDto> {
  await requireAdmin(client);
  assertId(id);

  const { data, error } = await client.from("competitions").select("*").eq("id", id).maybeSingle();
  if (error) databaseError(error);
  if (!data) throw new AppError("NOT_FOUND");
  return parseDto(adminCompetitionDto, data);
}

/**
 * Daftar prestasi untuk dashboard admin (D43, maksimal 100 baris).
 * @param client - Supabase client dengan sesi admin aktif
 * @param raw - Filter opsional (search, publication_status, level)
 */
export async function listAdminAchievements(
  client: Client,
  raw: unknown = {},
): Promise<AdminAchievementDto[]> {
  await requireAdmin(client);
  const filter = parseQuery(adminAchievementFilterSchema, raw);

  let query = client.from("achievements").select(ADMIN_ACHIEVEMENT_FIELDS);
  if (filter.search) {
    query = query.or(`title.ilike.%${filter.search}%,competition_name.ilike.%${filter.search}%`);
  }
  if (filter.publication_status) {
    query = query.eq("publication_status", filter.publication_status);
  }
  if (filter.level) query = query.eq("level", filter.level);

  const { data, error } = await query
    .order("achievement_date", { ascending: false })
    .order("id", { ascending: false })
    .limit(ADMIN_LIST_LIMIT);

  if (error) databaseError(error);
  return (data ?? []).map((row) => parseDto(adminAchievementDto, row));
}

/**
 * Detail prestasi untuk admin melalui RPC `get_admin_achievement` (termasuk `members` dan `certificate_file` privat D21).
 * @param client - Supabase client dengan sesi admin aktif
 * @param id - UUID prestasi
 */
export async function getAdminAchievement(
  client: Client,
  id: string,
): Promise<AdminAchievementDetailDto> {
  await requireAdmin(client);
  assertId(id);

  const { data, error } = await client.rpc("get_admin_achievement", { p_id: id });
  if (error) databaseError(error);
  return parseDto(adminAchievementDetailDto, data);
}

/**
 * Daftar project untuk dashboard admin (D43, maksimal 100 baris).
 * @param client - Supabase client dengan sesi admin aktif
 * @param raw - Filter opsional (search, publication_status, status, featured)
 */
export async function listAdminProjects(
  client: Client,
  raw: unknown = {},
): Promise<AdminProjectDto[]> {
  await requireAdmin(client);
  const filter = parseQuery(adminProjectFilterSchema, raw);

  let query = client.from("projects").select("*");
  if (filter.search) query = query.ilike("title", `%${filter.search}%`);
  if (filter.publication_status) {
    query = query.eq("publication_status", filter.publication_status);
  }
  if (filter.status) query = query.eq("status", filter.status);
  if (filter.featured !== undefined) query = query.eq("featured", filter.featured);

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(ADMIN_LIST_LIMIT);

  if (error) databaseError(error);
  return (data ?? []).map((row) => parseDto(adminProjectDto, row));
}

/**
 * Detail project untuk admin melalui RPC `get_admin_project` (termasuk `members`).
 * @param client - Supabase client dengan sesi admin aktif
 * @param id - UUID project
 */
export async function getAdminProject(
  client: Client,
  id: string,
): Promise<AdminProjectDetailDto> {
  await requireAdmin(client);
  assertId(id);

  const { data, error } = await client.rpc("get_admin_project", { p_id: id });
  if (error) databaseError(error);
  return parseDto(adminProjectDetailDto, data);
}

/** Membuat lomba baru berstatus publikasi `DRAFT` melalui RPC ter-audit `create_competition`. */
export async function createCompetition(
  client: Client,
  input: unknown,
): Promise<AdminCompetitionDto> {
  await requireAdmin(client);
  const parsed = parseInput(createCompetitionSchema, input);

  const { data, error } = await client.rpc("create_competition", {
    p_values: parsed as Json,
  });
  if (error) contentWriteError(error, parsed.poster ? ["poster"] : []);
  return parseDto(adminCompetitionDto, data);
}

/** Memperbarui lomba melalui RPC ter-audit `update_competition`. */
export async function updateCompetition(
  client: Client,
  id: string,
  input: unknown,
): Promise<AdminCompetitionDto> {
  await requireAdmin(client);
  assertId(id);
  const parsed = parseInput(updateCompetitionSchema, input);

  const { data, error } = await client.rpc("update_competition", {
    p_id: id,
    p_changes: parsed as Json,
  });
  if (error) contentWriteError(error, parsed.poster ? ["poster"] : []);
  return parseDto(adminCompetitionDto, data);
}

/** Menerbitkan lomba melalui RPC ter-audit `publish_competition` dan mengembalikan data terbaru. */
export async function publishCompetition(
  client: Client,
  id: string,
): Promise<AdminCompetitionDto> {
  await requireAdmin(client);
  assertId(id);

  const { error } = await client.rpc("publish_competition", { p_id: id });
  if (error) databaseError(error, "poster");
  return getAdminCompetition(client, id);
}

/** Mengarsipkan lomba melalui RPC ter-audit `archive_competition`. */
export async function archiveCompetition(
  client: Client,
  id: string,
): Promise<AdminCompetitionDto> {
  await requireAdmin(client);
  assertId(id);

  const { data, error } = await client.rpc("archive_competition", { p_id: id });
  if (error) databaseError(error);
  return parseDto(adminCompetitionDto, data);
}

/** Membuat prestasi baru berstatus publikasi `DRAFT` melalui RPC ter-audit `create_achievement`. */
export async function createAchievement(
  client: Client,
  input: unknown,
): Promise<AdminAchievementMutationDto> {
  await requireAdmin(client);
  const parsed = parseInput(createAchievementSchema, input);
  const mediaFields: MediaField[] = [
    ...(parsed.cover_image ? (["cover_image"] as const) : []),
    ...(parsed.certificate_file ? (["certificate_file"] as const) : []),
  ];

  const { data, error } = await client.rpc("create_achievement", {
    p_values: parsed as Json,
  });
  if (error) contentWriteError(error, mediaFields);
  return parseDto(adminAchievementMutationDto, data);
}

/** Memperbarui prestasi melalui RPC ter-audit `update_achievement`. */
export async function updateAchievement(
  client: Client,
  id: string,
  input: unknown,
): Promise<AdminAchievementMutationDto> {
  await requireAdmin(client);
  assertId(id);
  const parsed = parseInput(updateAchievementSchema, input);
  const mediaFields: MediaField[] = [
    ...(parsed.cover_image ? (["cover_image"] as const) : []),
    ...(parsed.certificate_file ? (["certificate_file"] as const) : []),
  ];

  const { data, error } = await client.rpc("update_achievement", {
    p_id: id,
    p_changes: parsed as Json,
  });
  if (error) contentWriteError(error, mediaFields);
  return parseDto(adminAchievementMutationDto, data);
}

/** Menerbitkan prestasi melalui RPC ter-audit `publish_achievement` dan mengembalikan detail terbaru. */
export async function publishAchievement(
  client: Client,
  id: string,
): Promise<AdminAchievementDetailDto> {
  await requireAdmin(client);
  assertId(id);

  const { error } = await client.rpc("publish_achievement", { p_id: id });
  if (error) databaseError(error, "cover_image");
  return getAdminAchievement(client, id);
}

/** Mengarsipkan prestasi melalui RPC ter-audit `archive_achievement`. */
export async function archiveAchievement(
  client: Client,
  id: string,
): Promise<AdminAchievementMutationDto> {
  await requireAdmin(client);
  assertId(id);

  const { data, error } = await client.rpc("archive_achievement", { p_id: id });
  if (error) databaseError(error);
  return parseDto(adminAchievementMutationDto, data);
}

/** Membuat project baru berstatus publikasi `DRAFT` melalui RPC ter-audit `create_project`. */
export async function createProject(
  client: Client,
  input: unknown,
): Promise<AdminProjectDto> {
  await requireAdmin(client);
  const parsed = parseInput(createProjectSchema, input);

  const { data, error } = await client.rpc("create_project", {
    p_values: parsed as Json,
  });
  if (error) contentWriteError(error, parsed.cover_image ? ["cover_image"] : []);
  return parseDto(adminProjectDto, data);
}

/** Memperbarui project melalui RPC ter-audit `update_project`. */
export async function updateProject(
  client: Client,
  id: string,
  input: unknown,
): Promise<AdminProjectDto> {
  await requireAdmin(client);
  assertId(id);
  const parsed = parseInput(updateProjectSchema, input);

  const { data, error } = await client.rpc("update_project", {
    p_id: id,
    p_changes: parsed as Json,
  });
  if (error) contentWriteError(error, parsed.cover_image ? ["cover_image"] : []);
  return parseDto(adminProjectDto, data);
}

/** Menerbitkan project melalui RPC ter-audit `publish_project` dan mengembalikan detail terbaru. */
export async function publishProject(
  client: Client,
  id: string,
): Promise<AdminProjectDetailDto> {
  await requireAdmin(client);
  assertId(id);

  const { error } = await client.rpc("publish_project", { p_id: id });
  if (error) databaseError(error, "cover_image");
  return getAdminProject(client, id);
}

/** Mengarsipkan project melalui RPC ter-audit `archive_project`. */
export async function archiveProject(
  client: Client,
  id: string,
): Promise<AdminProjectDto> {
  await requireAdmin(client);
  assertId(id);

  const { data, error } = await client.rpc("archive_project", { p_id: id });
  if (error) databaseError(error);
  return parseDto(adminProjectDto, data);
}
