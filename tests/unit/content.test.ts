import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/backend/errors";
import {
  achievementCertificateSchema,
  achievementSchema,
  competitionSchema,
  contentMemberSchema,
  getPublicAchievementBySlug,
  getPublicCompetitionBySlug,
  getPublicProjectBySlug,
  listPublicAchievements,
  listPublicCompetitions,
  listPublicProjects,
  normalizeSearch,
  projectSchema,
} from "@/lib/backend/content";
import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];
const competitionRow: Pick<Tables["competitions"]["Row"], "status" | "publication_status"> = {
  status: "OPEN",
  publication_status: "DRAFT",
};
const achievementRow: Pick<Tables["achievements"]["Row"], "publication_status" | "cover_image" | "project_id" | "featured" | "category"> = {
  publication_status: "PUBLISHED",
  cover_image: null,
  project_id: null,
  featured: false,
  category: null,
};
const certificateRow: Pick<Tables["achievement_certificates"]["Insert"], "achievement_id" | "certificate_file"> = {
  achievement_id: "00000000-0000-4000-8000-000000000721",
  certificate_file: "uvics/private/certificate-721",
};
// @ts-expect-error certificate_file pindah ke achievement_certificates (U18)
const legacyCertificate: Pick<Tables["achievements"]["Row"], "certificate_file"> = { certificate_file: null };
const achievementMember: Pick<Tables["achievement_members"]["Row"], "member_id" | "member_name" | "role"> = {
  member_id: null,
  member_name: "Peserta Luar",
  role: null,
};
const projectRow: Pick<Tables["projects"]["Row"], "status" | "publication_status" | "category"> = {
  status: "ARCHIVED",
  publication_status: "PUBLISHED",
  category: null,
};
const projectMember: Pick<Tables["project_members"]["Insert"], "project_id" | "member_id"> = {
  project_id: "00000000-0000-4000-8000-000000000731",
  member_id: "00000000-0000-4000-8000-000000000701",
};
const competitionMedia: Pick<Tables["competitions"]["Row"], "poster" | "level"> = { poster: null, level: "NASIONAL" };
// @ts-expect-error poster_url diganti poster (referensi media)
const legacyPoster: Pick<Tables["competitions"]["Row"], "poster_url"> = { poster_url: null };
// @ts-expect-error level memakai kode baku content_level (U17)
const freeTextLevel: Tables["achievements"]["Row"]["level"] = "Nasional";
// @ts-expect-error lifecycle bukan teks bebas
const freeTextStatus: Tables["competitions"]["Row"]["status"] = "Open";
// @ts-expect-error boolean published diganti publication_status (D17)
const legacyPublished: Pick<Tables["achievements"]["Row"], "published"> = { published: true };

describe("database types mirror content_foundation migration", () => {
  it("exposes publication_status, lifecycle enums and member links", () => {
    expect([competitionRow, achievementRow, achievementMember, projectRow, projectMember, freeTextStatus, legacyPublished, competitionMedia, legacyPoster, freeTextLevel, certificateRow, legacyCertificate]).toHaveLength(12);
  });
});

function fakeClient(
  result: { data: unknown; error: { code?: string } | null; count: number | null },
  rpcResult: { data: unknown; error: { code?: string } | null } = { data: {}, error: null },
) {
  const calls: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {
    then: (resolve: (value: typeof result) => unknown) => resolve(result),
    rpc: (...args: unknown[]) => {
      calls.push(["rpc", args]);
      return Promise.resolve(rpcResult);
    },
  };
  for (const method of ["from", "select", "eq", "ilike", "or", "order", "range", "maybeSingle"])
    builder[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return builder;
    };
  return { client: builder as unknown as SupabaseClient<Database>, calls };
}
const empty = { data: [], error: null, count: 0 };

describe("content input validation", () => {
  const competition = { title: "Lomba", slug: "lomba", organizer: "Org" };

  it("applies lifecycle defaults", () => {
    expect(competitionSchema.parse(competition).status).toBe("UPCOMING");
    expect(projectSchema.parse({ title: "P", slug: "p", summary: "S" }).status).toBe("PLANNED");
  });

  it("leaves publication_status out of the input: status changes only via publish_* RPCs", () => {
    const achievement = { title: "A", slug: "a", competition_name: "C", ranking: "1", achievement_date: "2026-01-01" };
    const project = { title: "P", slug: "p", summary: "S" };
    const publication_status = "PUBLISHED";
    expect(competitionSchema.parse({ ...competition, publication_status })).not.toHaveProperty("publication_status");
    expect(achievementSchema.parse({ ...achievement, publication_status })).not.toHaveProperty("publication_status");
    expect(projectSchema.parse({ ...project, publication_status })).not.toHaveProperty("publication_status");
  });

  it("enforces date order, real calendar dates and http(s) links", () => {
    expect(competitionSchema.safeParse({ ...competition, registration_deadline: "2026-10-20", competition_date: "2026-10-20" }).success).toBe(true);
    expect(competitionSchema.safeParse({ ...competition, level: "NASIONAL", poster: "00000000-0000-4000-8000-000000000901" }).success).toBe(true);
    for (const bad of [
      { registration_deadline: "2026-10-21", competition_date: "2026-10-20" },
      { competition_date: "2026-02-30" },
      { registration_url: "javascript:alert(1)" },
      { status: "Open" },
      { level: "Nasional" },
      { poster: "a".repeat(501) },
      // Referensi media = ID upload intent, bukan path atau URL provider.
      { poster: "uvics/published/poster-1" },
      { poster: "https://res.cloudinary.com/x/image/upload/v1/a.png" },
    ])
      expect(competitionSchema.safeParse({ ...competition, ...bad }).success).toBe(false);
    expect(projectSchema.safeParse({ title: "P", slug: "p", summary: "S", start_date: "2026-02-01", end_date: "2026-01-01" }).success).toBe(false);
    expect(achievementSchema.safeParse({ title: "A", slug: "a", competition_name: "C", ranking: "1", achievement_date: "2026-01-01", published: true }).success).toBe(true);
    expect(achievementSchema.parse({ title: "A", slug: "a", competition_name: "C", ranking: "1", achievement_date: "2026-01-01" })).not.toHaveProperty("published");
  });

  it("enforces the same length limits as the database", () => {
    const achievement = { title: "A", slug: "a", competition_name: "C", ranking: "1", achievement_date: "2026-01-01" };
    const project = { title: "P", slug: "p", summary: "S" };
    for (const bad of [{ category: "a".repeat(121) }, { team_size: "a".repeat(101) }, { eligibility: "a".repeat(2001) }, { description: "a".repeat(20001) }])
      expect(competitionSchema.safeParse({ ...competition, ...bad }).success).toBe(false);
    for (const bad of [{ organizer: "a".repeat(256) }, { ranking: "a".repeat(121) }, { ranking: "  " }, { description: "a".repeat(20001) }])
      expect(achievementSchema.safeParse({ ...achievement, ...bad }).success).toBe(false);
    for (const bad of [{ summary: "   " }, { summary: "a".repeat(501) }, { description: "a".repeat(20001) }])
      expect(projectSchema.safeParse({ ...project, ...bad }).success).toBe(false);
    expect(contentMemberSchema.safeParse({ member_name: "X", role: "a".repeat(121) }).success).toBe(false);
    expect(competitionSchema.parse({ ...competition, category: "  UI/UX  " }).category).toBe("UI/UX");
  });

  it("keeps certificates out of the public achievement input (U18)", () => {
    const achievement = { title: "A", slug: "a", competition_name: "C", ranking: "1", achievement_date: "2026-01-01" };
    expect(achievementSchema.parse({ ...achievement, certificate_file: "x" })).not.toHaveProperty("certificate_file");
    expect(achievementCertificateSchema.safeParse({ achievement_id: "00000000-0000-4000-8000-000000000721", certificate_file: "00000000-0000-4000-8000-000000000903" }).success).toBe(true);
    for (const certificate_file of ["", "  ", "a".repeat(501), "uvics/private/c"])
      expect(achievementCertificateSchema.safeParse({ achievement_id: "00000000-0000-4000-8000-000000000721", certificate_file }).success).toBe(false);
  });

  it("requires member_id or member_name (D18)", () => {
    expect(contentMemberSchema.safeParse({ member_name: "Peserta Luar" }).success).toBe(true);
    expect(contentMemberSchema.safeParse({ member_id: "00000000-0000-4000-8000-000000000701" }).success).toBe(true);
    expect(contentMemberSchema.safeParse({ role: "Ketua" }).success).toBe(false);
  });
});

describe("public content queries", () => {
  it.each([
    ["competitions", listPublicCompetitions],
    ["achievements", listPublicAchievements],
    ["projects", listPublicProjects],
  ] as const)("%s always filters PUBLISHED and paginates", async (table, list) => {
    const { client, calls } = fakeClient({ data: [], error: null, count: 25 });
    const result = await list(client, { page: "2", page_size: "10" });
    expect(calls).toContainEqual(["from", [table]]);
    expect(calls).toContainEqual(["eq", ["publication_status", "PUBLISHED"]]);
    expect(calls).toContainEqual(["range", [10, 19]]);
    const fields = String(calls.find(([method]) => method === "select")?.[1][0]);
    expect(fields).not.toMatch(/certificate_file|member_id|publication_status|\*/);
    expect(result).toEqual({ items: [], pagination: { page: 2, page_size: 10, total_items: 25, total_pages: 3 } });
  });

  it("applies allowlisted filters and ignores an empty search", async () => {
    const { client, calls } = fakeClient(empty);
    await listPublicCompetitions(client, { search: "ui", status: "OPEN", level: "NASIONAL", category: "UI/UX" });
    expect(calls).toEqual(expect.arrayContaining([
      ["or", ["title.ilike.%ui%,organizer.ilike.%ui%"]],
      ["eq", ["status", "OPEN"]],
      ["eq", ["level", "NASIONAL"]],
      ["eq", ["category", "UI/UX"]],
    ]));
    const blank = fakeClient(empty);
    await listPublicProjects(blank.client, { search: "  " });
    expect(blank.calls.some(([method]) => method === "ilike")).toBe(false);
    const fields = String(calls.find(([method]) => method === "select")?.[1][0]);
    expect(fields.split(",")).toContain("poster");
    expect(fields).not.toMatch(/poster_url/);
  });

  it.each([",", "(", ")", '"', "'", "\\", "*", "%", "_", ":"])("normalizeSearch strips %s", (ch) => {
    expect(normalizeSearch(`a${ch}b`)).toBe("ab");
  });

  it("searches organizer and competition_name with a sanitized term", async () => {
    const competitions = fakeClient(empty);
    await listPublicCompetitions(competitions.client, { search: String.raw`  ui,(x)"y'z\*%_:  ux  ` });
    expect(competitions.calls).toContainEqual(["or", ["title.ilike.%uixyz ux%,organizer.ilike.%uixyz ux%"]]);
    const achievements = fakeClient(empty);
    await listPublicAchievements(achievements.client, { search: "hack" });
    expect(achievements.calls).toContainEqual(["or", ["title.ilike.%hack%,competition_name.ilike.%hack%"]]);
    const projects = fakeClient(empty);
    await listPublicProjects(projects.client, { search: "portal_%" });
    expect(projects.calls).toContainEqual(["ilike", ["title", "%portal%"]]);
    const onlySpecial = fakeClient(empty);
    await listPublicCompetitions(onlySpecial.client, { search: "%_*,()" });
    expect(onlySpecial.calls.some(([method]) => method === "or" || method === "ilike")).toBe(false);
  });

  it("filters featured content and treats empty form values as no filter", async () => {
    const featured = fakeClient(empty);
    await listPublicCompetitions(featured.client, { featured: "true" });
    expect(featured.calls).toContainEqual(["eq", ["featured", true]]);
    const featuredAch = fakeClient(empty);
    await listPublicAchievements(featuredAch.client, { featured: "true", category: "Hackathon" });
    expect(featuredAch.calls).toEqual(expect.arrayContaining([
      ["eq", ["featured", true]],
      ["eq", ["category", "Hackathon"]],
    ]));
    expect(featuredAch.calls.some(([method]) => method === "rpc")).toBe(false);
    const notFeatured = fakeClient(empty);
    await listPublicProjects(notFeatured.client, { featured: "false", category: "Web App" });
    expect(notFeatured.calls).toEqual(expect.arrayContaining([
      ["eq", ["featured", false]],
      ["eq", ["category", "Web App"]],
    ]));
    const blank = fakeClient(empty);
    await listPublicCompetitions(blank.client, { status: "", level: "", category: "", featured: "" });
    expect(blank.calls.filter(([method]) => method === "eq")).toEqual([["eq", ["publication_status", "PUBLISHED"]]]);
  });

  it("validates D40 achievement and project fields", () => {
    const achBase = { title: "A", slug: "a", competition_name: "C", ranking: "1", achievement_date: "2026-01-01" };
    expect(achievementSchema.parse(achBase).featured).toBe(false);
    expect(achievementSchema.safeParse({
      ...achBase,
      project_id: "00000000-0000-4000-8000-000000000731",
      featured: true,
      category: "Hackathon",
    }).success).toBe(true);
    expect(achievementSchema.safeParse({ ...achBase, project_id: "not-a-uuid" }).success).toBe(false);
    expect(achievementSchema.safeParse({ ...achBase, category: "   " }).success).toBe(false);
    expect(achievementSchema.safeParse({ ...achBase, category: "a".repeat(121) }).success).toBe(false);
    expect(projectSchema.safeParse({ title: "P", slug: "p", summary: "S", category: "Web App" }).success).toBe(true);
    expect(projectSchema.safeParse({ title: "P", slug: "p", summary: "S", category: "   " }).success).toBe(false);
    expect(projectSchema.safeParse({ title: "P", slug: "p", summary: "S", category: "a".repeat(121) }).success).toBe(false);
  });

  it("enriches public achievements with published project links via RPC without selecting raw project_id", async () => {
    const achId = "00000000-0000-4000-8000-000000000721";
    const otherAchId = "00000000-0000-4000-8000-000000000722";
    const project = {
      id: "00000000-0000-4000-8000-000000000731",
      slug: "published-proj",
      title: "Published Proj",
    };
    const list = fakeClient(
      { data: [{ id: achId, slug: "a" }, { id: otherAchId, slug: "b" }], error: null, count: 2 },
      { data: { [achId]: project }, error: null },
    );
    const res = await listPublicAchievements(list.client, {});
    const fields = String(list.calls.find(([method]) => method === "select")?.[1][0]);
    expect(fields).not.toMatch(/project_id/);
    expect(fields.split(",")).toEqual(expect.arrayContaining(["featured", "category"]));
    expect(list.calls).toContainEqual(["rpc", ["read_public_achievement_projects"]]);
    expect(res.items).toEqual([
      { id: achId, slug: "a", project },
      { id: otherAchId, slug: "b", project: null },
    ]);

    const malformed = fakeClient(
      { data: { id: achId, slug: "a" }, error: null, count: null },
      { data: { [achId]: { id: "bad", slug: "x", title: "y" } }, error: null },
    );
    await expect(getPublicAchievementBySlug(malformed.client, "a")).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });

  it.each([
    ["competitions", getPublicCompetitionBySlug],
    ["projects", getPublicProjectBySlug],
  ] as const)("%s detail reads one PUBLISHED row by slug", async (table, get) => {
    const { client, calls } = fakeClient({ data: { slug: "lomba-a" }, error: null, count: null });
    await expect(get(client, "lomba-a")).resolves.toEqual({ slug: "lomba-a" });
    expect(calls).toEqual(expect.arrayContaining([
      ["from", [table]],
      ["eq", ["publication_status", "PUBLISHED"]],
      ["eq", ["slug", "lomba-a"]],
    ]));
  });

  it("achievements detail reads one PUBLISHED row by slug and attaches project ref", async () => {
    const achId = "00000000-0000-4000-8000-000000000721";
    const { client, calls } = fakeClient({ data: { id: achId, slug: "lomba-a" }, error: null, count: null });
    await expect(getPublicAchievementBySlug(client, "lomba-a")).resolves.toEqual({
      id: achId,
      slug: "lomba-a",
      project: null,
    });
    expect(calls).toEqual(expect.arrayContaining([
      ["from", ["achievements"]],
      ["eq", ["publication_status", "PUBLISHED"]],
      ["eq", ["slug", "lomba-a"]],
      ["rpc", ["read_public_achievement_projects"]],
    ]));
  });

  it("detail maps a missing row or malformed slug to NOT_FOUND", async () => {
    await expect(getPublicCompetitionBySlug(fakeClient({ data: null, error: null, count: null }).client, "tidak-ada")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getPublicProjectBySlug(fakeClient(empty).client, "../Admin")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects invalid filters and pagination with VALIDATION_ERROR", async () => {
    for (const raw of [{ status: "DRAFT" }, { page_size: "101" }, { page: "0" }, { level: "Nasional" }])
      await expect(listPublicCompetitions(fakeClient(empty).client, raw)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(listPublicAchievements(fakeClient(empty).client, { level: "National" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("maps database failures without leaking provider errors", async () => {
    await expect(listPublicAchievements(fakeClient({ data: null, error: { code: "PGRST103" }, count: null }).client, { page: "99" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(listPublicProjects(fakeClient({ data: null, error: { code: "08006" }, count: null }).client, {})).rejects.toBeInstanceOf(AppError);
  });

  it("forwards read_public_achievement_projects failures as AppError", async () => {
    const id = "00000000-0000-4000-8000-000000000721";
    // data {} valid dan kode 42501: tanpa penerusan error, prestasi lolos dengan project null
    const denied = { data: {}, error: { code: "42501" } };
    for (const request of [
      listPublicAchievements(fakeClient({ data: [{ id }], error: null, count: 1 }, denied).client, {}),
      getPublicAchievementBySlug(fakeClient({ data: { id }, error: null, count: null }, denied).client, "a"),
    ]) {
      const failure = await request.catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(AppError);
      expect(failure).toMatchObject({ code: "FORBIDDEN" });
    }
  });
});
