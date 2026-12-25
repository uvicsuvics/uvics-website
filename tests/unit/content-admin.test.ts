import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const { requireAdmin } = vi.hoisted(() => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/auth/admin", () => ({ requireAdmin }));

import { getPublicAchievementBySlug, listPublicAchievements } from "@/lib/backend/content";
import {
  adminAchievementDto,
  archiveAchievement,
  archiveCompetition,
  archiveProject,
  createAchievement,
  createCompetition,
  createProject,
  getAdminAchievement,
  getAdminCompetition,
  getAdminProject,
  listAdminAchievements,
  listAdminCompetitions,
  listAdminProjects,
  publishAchievement,
  publishCompetition,
  publishProject,
  updateAchievement,
  updateCompetition,
  updateProject,
} from "@/lib/backend/content-admin";
import { AppError, toFailure } from "@/lib/backend/errors";

type Result = {
  data: unknown;
  error: { code?: string; message?: string; hint?: string | null } | null;
  count?: number | null;
};
const ok = (data: unknown, count?: number): Result => ({ data, error: null, count });
const fail = (code: string, hint?: string | null): Result => ({
  data: null,
  error: { code, hint: hint ?? null },
});

const validAchievement = {
  title: "A",
  slug: "a",
  competition_name: "C",
  ranking: "1",
  achievement_date: "2026-11-15",
};
const validProject = { title: "P", slug: "p", summary: "S" };

function fakeClient({ query = ok(null), rpc = ok(null) }: { query?: Result; rpc?: Result } = {}) {
  const calls: Array<[string, unknown[]]> = [];
  const builder: Record<string, unknown> = {
    then: (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve(query).then(resolve, reject),
    maybeSingle: () => {
      calls.push(["maybeSingle", []]);
      return Promise.resolve(query);
    },
  };
  for (const method of ["select", "eq", "ilike", "or", "order", "range", "limit"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return builder;
    };
  }
  const rpcFn = vi.fn(async () => rpc);
  const from = vi.fn((table: string) => {
    calls.push(["from", [table]]);
    return builder;
  });
  return {
    client: { from, rpc: rpcFn } as unknown as SupabaseClient<Database>,
    calls,
    rpc: rpcFn,
    from,
  };
}

const COMP_ID = "00000000-0000-4000-8000-000000001101";
const ACH_ID = "00000000-0000-4000-8000-000000001102";
const PROJ_ID = "00000000-0000-4000-8000-000000001103";
const MEMBER_ROW_ID = "00000000-0000-4000-8000-000000001104";
const MEMBER_ID = "00000000-0000-4000-8000-000000001105";
const MEDIA_A = "00000000-0000-4000-8000-000000001901";
const MEDIA_B = "00000000-0000-4000-8000-000000001902";

const TS = "2026-12-01T00:00:00.000Z";

const competitionRow = {
  id: COMP_ID,
  title: "UI/UX National",
  slug: "ui-ux-national",
  organizer: "UVICS",
  description: "Deskripsi lomba",
  category: "UI/UX",
  level: "NASIONAL" as const,
  registration_deadline: "2026-12-10",
  competition_date: "2026-12-20",
  registration_url: "https://uvics.id/daftar",
  guidebook_url: "https://uvics.id/guidebook",
  poster: MEDIA_A,
  team_size: "3 orang",
  eligibility: "Mahasiswa aktif",
  status: "OPEN" as const,
  featured: true,
  publication_status: "DRAFT" as const,
  created_at: TS,
  updated_at: TS,
};

const achievementRow = {
  id: ACH_ID,
  title: "Juara 1 Hackathon",
  slug: "juara-1-hackathon",
  competition_name: "Hackathon UNKLAB",
  organizer: "UNKLAB",
  level: "NASIONAL" as const,
  ranking: "Juara 1",
  achievement_date: "2026-11-15",
  description: "Menang lomba",
  cover_image: MEDIA_A,
  featured: true,
  category: "Hackathon",
  publication_status: "DRAFT" as const,
  created_at: TS,
  updated_at: TS,
};

// Hasil RPC mutasi memuat baris achievements lengkap, termasuk project_id (D40).
const achievementRpcRow = { ...achievementRow, project_id: PROJ_ID };

const memberDtoRow = {
  id: MEMBER_ROW_ID,
  member_id: MEMBER_ID,
  member_name: "Jofan",
  role: "Ketua",
  created_at: TS,
};

const achievementDetailRow = {
  ...achievementRpcRow,
  certificate_file: MEDIA_B,
  members: [memberDtoRow],
};

const projectRow = {
  id: PROJ_ID,
  title: "UVICS Portal",
  slug: "uvics-portal",
  summary: "Portal web resmi",
  description: "Deskripsi lengkap",
  category: "Web",
  cover_image: MEDIA_A,
  project_url: "https://uvics.id",
  repository_url: "https://github.com/uvicsuvics/uvics-website",
  start_date: "2026-09-01",
  end_date: "2026-12-31",
  status: "ONGOING" as const,
  featured: true,
  publication_status: "DRAFT" as const,
  created_at: TS,
  updated_at: TS,
};

const projectDetailRow = {
  ...projectRow,
  members: [memberDtoRow],
};

async function rejectsWith(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe(code);
  return error as AppError;
}

beforeEach(() => {
  vi.clearAllMocks();
  requireAdmin.mockResolvedValue({
    id: "00000000-0000-4000-8000-000000000001",
    name: "Admin",
    sessionId: COMP_ID,
  });
});

describe("requireAdmin guard (#114)", () => {
  it("propagates UNAUTHENTICATED/FORBIDDEN and blocks DB/RPC calls", async () => {
    const cases: Array<() => Promise<unknown>> = [
      () => listAdminCompetitions(fakeClient().client),
      () => getAdminCompetition(fakeClient().client, COMP_ID),
      () => listAdminAchievements(fakeClient().client),
      () => getAdminAchievement(fakeClient().client, ACH_ID),
      () => listAdminProjects(fakeClient().client),
      () => getAdminProject(fakeClient().client, PROJ_ID),
      () => createCompetition(fakeClient().client, { title: "L", slug: "l", organizer: "O" }),
      () => updateCompetition(fakeClient().client, COMP_ID, { title: "L" }),
      () => publishCompetition(fakeClient().client, COMP_ID),
      () => archiveCompetition(fakeClient().client, COMP_ID),
      () =>
        createAchievement(fakeClient().client, {
          title: "A",
          slug: "a",
          competition_name: "C",
          ranking: "1",
          achievement_date: "2026-11-15",
        }),
      () => updateAchievement(fakeClient().client, ACH_ID, { title: "A" }),
      () => publishAchievement(fakeClient().client, ACH_ID),
      () => archiveAchievement(fakeClient().client, ACH_ID),
      () => createProject(fakeClient().client, { title: "P", slug: "p", summary: "S" }),
      () => updateProject(fakeClient().client, PROJ_ID, { title: "P" }),
      () => publishProject(fakeClient().client, PROJ_ID),
      () => archiveProject(fakeClient().client, PROJ_ID),
    ];

    for (const run of cases) {
      requireAdmin.mockRejectedValueOnce(new AppError("FORBIDDEN"));
      await rejectsWith(run(), "FORBIDDEN");
    }

    requireAdmin.mockRejectedValueOnce(new AppError("UNAUTHENTICATED"));
    const blocked = fakeClient();
    await rejectsWith(listAdminCompetitions(blocked.client), "UNAUTHENTICATED");
    expect(blocked.from).not.toHaveBeenCalled();
    expect(blocked.rpc).not.toHaveBeenCalled();
  });
});

describe("admin content listing and detail reads (#114)", () => {
  it("lists competitions with all statuses, limit 100, filters, and sanitized search", async () => {
    const rows = [
      competitionRow,
      { ...competitionRow, id: ACH_ID, publication_status: "PUBLISHED" as const },
      { ...competitionRow, id: PROJ_ID, publication_status: "ARCHIVED" as const },
    ];
    const { client, calls } = fakeClient({ query: ok(rows) });
    const result = await listAdminCompetitions(client, {
      search: String.raw`  ui,(x)*_%:  ux  `,
      publication_status: "DRAFT",
      status: "OPEN",
      level: "NASIONAL",
      category: "UI/UX",
      featured: true,
    });

    expect(result).toHaveLength(3);
    expect(calls).toContainEqual(["from", ["competitions"]]);
    expect(calls).toContainEqual(["or", ["title.ilike.%uix ux%,organizer.ilike.%uix ux%"]]);
    expect(calls).toContainEqual(["eq", ["publication_status", "DRAFT"]]);
    expect(calls).toContainEqual(["eq", ["status", "OPEN"]]);
    expect(calls).toContainEqual(["eq", ["level", "NASIONAL"]]);
    expect(calls).toContainEqual(["eq", ["category", "UI/UX"]]);
    expect(calls).toContainEqual(["eq", ["featured", true]]);
    expect(calls).toContainEqual(["limit", [100]]);
    expect(calls).toContainEqual(["order", ["created_at", { ascending: false }]]);
    expect(calls).toContainEqual(["order", ["id", { ascending: false }]]);
  });

  it("lists achievements and projects with limit 100, filters, and empty-string reset", async () => {
    const ach = fakeClient({ query: ok([achievementRow]) });
    const achRes = await listAdminAchievements(ach.client, {
      search: "hack_%",
      publication_status: "ARCHIVED",
      level: "NASIONAL",
    });
    expect(achRes[0].publication_status).toBe("DRAFT");
    expect(ach.calls).toContainEqual(["or", ["title.ilike.%hack%,competition_name.ilike.%hack%"]]);
    expect(ach.calls).toContainEqual(["eq", ["publication_status", "ARCHIVED"]]);
    expect(ach.calls).toContainEqual(["eq", ["level", "NASIONAL"]]);
    expect(ach.calls).toContainEqual(["limit", [100]]);
    expect(ach.calls).toContainEqual(["order", ["achievement_date", { ascending: false }]]);

    const proj = fakeClient({ query: ok([projectRow]) });
    const projRes = await listAdminProjects(proj.client, {
      search: "portal",
      publication_status: "PUBLISHED",
      status: "ONGOING",
      featured: "false",
    });
    expect(projRes[0].id).toBe(PROJ_ID);
    expect(proj.calls).toContainEqual(["ilike", ["title", "%portal%"]]);
    expect(proj.calls).toContainEqual(["eq", ["publication_status", "PUBLISHED"]]);
    expect(proj.calls).toContainEqual(["eq", ["status", "ONGOING"]]);
    expect(proj.calls).toContainEqual(["eq", ["featured", false]]);
    expect(proj.calls).toContainEqual(["limit", [100]]);

    const blank = fakeClient({ query: ok([]) });
    await listAdminCompetitions(blank.client, {
      publication_status: "",
      status: "",
      level: "",
      category: "",
      featured: "",
      search: "%_*()",
    });
    expect(blank.calls.filter(([m]) => m === "eq" || m === "or")).toEqual([]);
  });

  it("rejects invalid filters with VALIDATION_ERROR and malformed rows with SERVICE_UNAVAILABLE", async () => {
    await rejectsWith(
      listAdminCompetitions(fakeClient().client, { publication_status: "UNKNOWN" }),
      "VALIDATION_ERROR",
    );
    await rejectsWith(
      listAdminAchievements(fakeClient().client, { level: "Nasional" }),
      "VALIDATION_ERROR",
    );
    await rejectsWith(
      listAdminProjects(fakeClient().client, { status: "INVALID" }),
      "VALIDATION_ERROR",
    );

    await rejectsWith(
      listAdminCompetitions(fakeClient({ query: ok([{ bad: true }]) }).client),
      "SERVICE_UNAVAILABLE",
    );
    await rejectsWith(
      listAdminAchievements(fakeClient({ query: ok([{ bad: true }]) }).client),
      "SERVICE_UNAVAILABLE",
    );
    await rejectsWith(
      listAdminProjects(fakeClient({ query: ok([{ bad: true }]) }).client),
      "SERVICE_UNAVAILABLE",
    );
  });

  it("reads single competition, achievement detail (with certificate_file & members), and project detail", async () => {
    const comp = fakeClient({ query: ok(competitionRow) });
    expect((await getAdminCompetition(comp.client, COMP_ID)).id).toBe(COMP_ID);
    expect(comp.calls).toContainEqual(["eq", ["id", COMP_ID]]);

    const ach = fakeClient({ rpc: ok(achievementDetailRow) });
    const achDetail = await getAdminAchievement(ach.client, ACH_ID);
    expect(ach.rpc).toHaveBeenCalledWith("get_admin_achievement", { p_id: ACH_ID });
    expect(achDetail.certificate_file).toBe(MEDIA_B);
    expect(achDetail.members).toEqual([memberDtoRow]);

    const proj = fakeClient({ rpc: ok(projectDetailRow) });
    const projDetail = await getAdminProject(proj.client, PROJ_ID);
    expect(proj.rpc).toHaveBeenCalledWith("get_admin_project", { p_id: PROJ_ID });
    expect(projDetail.members).toEqual([memberDtoRow]);
  });

  it("maps invalid UUID, missing rows, P0002, and malformed detail DTOs safely", async () => {
    const bad = fakeClient();
    await rejectsWith(getAdminCompetition(bad.client, "not-a-uuid"), "NOT_FOUND");
    await rejectsWith(getAdminAchievement(bad.client, "not-a-uuid"), "NOT_FOUND");
    await rejectsWith(getAdminProject(bad.client, "not-a-uuid"), "NOT_FOUND");
    expect(bad.from).not.toHaveBeenCalled();
    expect(bad.rpc).not.toHaveBeenCalled();

    await rejectsWith(getAdminCompetition(fakeClient({ query: ok(null) }).client, COMP_ID), "NOT_FOUND");
    await rejectsWith(getAdminAchievement(fakeClient({ rpc: fail("P0002") }).client, ACH_ID), "NOT_FOUND");
    await rejectsWith(getAdminProject(fakeClient({ rpc: fail("P0002") }).client, PROJ_ID), "NOT_FOUND");

    await rejectsWith(
      getAdminAchievement(fakeClient({ rpc: ok({ ...achievementRpcRow, members: "bad" }) }).client, ACH_ID),
      "SERVICE_UNAVAILABLE",
    );
    await rejectsWith(
      getAdminProject(fakeClient({ rpc: ok({ ...projectRow }) }).client, PROJ_ID),
      "SERVICE_UNAVAILABLE",
    );
  });
});

describe("admin content mutations (#114)", () => {
  it("runs create, update, publish (refetched), and archive RPCs for all three entities", async () => {
    const createComp = fakeClient({ rpc: ok(competitionRow) });
    const createdComp = await createCompetition(createComp.client, {
      title: "UI/UX National",
      slug: "ui-ux-national",
      organizer: "UVICS",
    });
    expect(createdComp.publication_status).toBe("DRAFT");
    expect(createComp.rpc).toHaveBeenCalledWith("create_competition", {
      p_values: expect.objectContaining({
        title: "UI/UX National",
        slug: "ui-ux-national",
        organizer: "UVICS",
        status: "UPCOMING",
        featured: false,
      }),
    });

    const updateComp = fakeClient({ rpc: ok({ ...competitionRow, title: "Baru" }) });
    expect((await updateCompetition(updateComp.client, COMP_ID, { title: "Baru" })).title).toBe("Baru");
    expect(updateComp.rpc).toHaveBeenCalledWith("update_competition", {
      p_id: COMP_ID,
      p_changes: { title: "Baru" },
    });

    const pubComp = fakeClient({
      rpc: ok(undefined),
      query: ok({ ...competitionRow, publication_status: "PUBLISHED" }),
    });
    expect((await publishCompetition(pubComp.client, COMP_ID)).publication_status).toBe("PUBLISHED");
    expect(pubComp.rpc).toHaveBeenCalledWith("publish_competition", { p_id: COMP_ID });

    const archComp = fakeClient({ rpc: ok({ ...competitionRow, publication_status: "ARCHIVED" }) });
    expect((await archiveCompetition(archComp.client, COMP_ID)).publication_status).toBe("ARCHIVED");
    expect(archComp.rpc).toHaveBeenCalledWith("archive_competition", { p_id: COMP_ID });

    const createAch = fakeClient({ rpc: ok(achievementRpcRow) });
    await createAchievement(createAch.client, {
      title: "Juara 1 Hackathon",
      slug: "juara-1-hackathon",
      competition_name: "Hackathon UNKLAB",
      ranking: "Juara 1",
      achievement_date: "2026-11-15",
      certificate_file: MEDIA_B,
      members: [{ member_id: MEMBER_ID, role: "Ketua" }],
    });
    expect(createAch.rpc).toHaveBeenCalledWith("create_achievement", {
      p_values: expect.objectContaining({
        certificate_file: MEDIA_B,
        members: [{ member_id: MEMBER_ID, role: "Ketua" }],
      }),
    });

    const updateAch = fakeClient({ rpc: ok({ ...achievementRpcRow, ranking: "Juara 2" }) });
    expect((await updateAchievement(updateAch.client, ACH_ID, { ranking: "Juara 2" })).ranking).toBe("Juara 2");
    expect(updateAch.rpc).toHaveBeenCalledWith("update_achievement", {
      p_id: ACH_ID,
      p_changes: { ranking: "Juara 2" },
    });

    const pubAchRpc = vi.fn(async (name: string) =>
      name === "publish_achievement"
        ? ok(undefined)
        : ok({ ...achievementDetailRow, publication_status: "PUBLISHED" }),
    );
    const pubAchClient = { rpc: pubAchRpc } as unknown as SupabaseClient<Database>;
    const publishedAch = await publishAchievement(pubAchClient, ACH_ID);
    expect(publishedAch.publication_status).toBe("PUBLISHED");
    expect(publishedAch.certificate_file).toBe(MEDIA_B);
    expect(pubAchRpc).toHaveBeenNthCalledWith(1, "publish_achievement", { p_id: ACH_ID });
    expect(pubAchRpc).toHaveBeenNthCalledWith(2, "get_admin_achievement", { p_id: ACH_ID });

    const archAch = fakeClient({ rpc: ok({ ...achievementRpcRow, publication_status: "ARCHIVED" }) });
    expect((await archiveAchievement(archAch.client, ACH_ID)).publication_status).toBe("ARCHIVED");

    const createProj = fakeClient({ rpc: ok(projectRow) });
    await createProject(createProj.client, {
      title: "UVICS Portal",
      slug: "uvics-portal",
      summary: "Portal web resmi",
      members: [{ member_name: "Peserta Luar" }],
    });
    expect(createProj.rpc).toHaveBeenCalledWith("create_project", {
      p_values: expect.objectContaining({
        status: "PLANNED",
        featured: false,
        members: [{ member_name: "Peserta Luar" }],
      }),
    });

    const updateProj = fakeClient({ rpc: ok({ ...projectRow, summary: "Ringkas baru" }) });
    expect((await updateProject(updateProj.client, PROJ_ID, { summary: "Ringkas baru" })).summary).toBe(
      "Ringkas baru",
    );
    expect(updateProj.rpc).toHaveBeenCalledWith("update_project", {
      p_id: PROJ_ID,
      p_changes: { summary: "Ringkas baru" },
    });

    const pubProjRpc = vi.fn(async (name: string) =>
      name === "publish_project"
        ? ok(undefined)
        : ok({ ...projectDetailRow, publication_status: "PUBLISHED" }),
    );
    const pubProjClient = { rpc: pubProjRpc } as unknown as SupabaseClient<Database>;
    const publishedProj = await publishProject(pubProjClient, PROJ_ID);
    expect(publishedProj.publication_status).toBe("PUBLISHED");
    expect(publishedProj.members).toEqual([memberDtoRow]);
    expect(pubProjRpc).toHaveBeenNthCalledWith(1, "publish_project", { p_id: PROJ_ID });
    expect(pubProjRpc).toHaveBeenNthCalledWith(2, "get_admin_project", { p_id: PROJ_ID });

    const archProj = fakeClient({ rpc: ok({ ...projectRow, publication_status: "ARCHIVED" }) });
    expect((await archiveProject(archProj.client, PROJ_ID)).publication_status).toBe("ARCHIVED");
  });

  it("never injects .default() values for omitted fields on partial updates", async () => {
    const comp = fakeClient({ rpc: ok(competitionRow) });
    await updateCompetition(comp.client, COMP_ID, { title: "Hanya Judul" });
    expect(comp.rpc).toHaveBeenCalledWith("update_competition", {
      p_id: COMP_ID,
      p_changes: { title: "Hanya Judul" },
    });

    const ach = fakeClient({ rpc: ok(achievementRpcRow) });
    await updateAchievement(ach.client, ACH_ID, { ranking: "Juara 3" });
    expect(ach.rpc).toHaveBeenCalledWith("update_achievement", {
      p_id: ACH_ID,
      p_changes: { ranking: "Juara 3" },
    });

    const proj = fakeClient({ rpc: ok(projectRow) });
    await updateProject(proj.client, PROJ_ID, { summary: "Hanya Ringkasan" });
    expect(proj.rpc).toHaveBeenCalledWith("update_project", {
      p_id: PROJ_ID,
      p_changes: { summary: "Hanya Ringkasan" },
    });
  });

  it("rejects invalid inputs with VALIDATION_ERROR without calling RPC", async () => {
    const { client, rpc } = fakeClient();

    await rejectsWith(updateCompetition(client, COMP_ID, {}), "VALIDATION_ERROR");
    await rejectsWith(updateAchievement(client, ACH_ID, {}), "VALIDATION_ERROR");
    await rejectsWith(updateProject(client, PROJ_ID, {}), "VALIDATION_ERROR");

    const badDateComp = await rejectsWith(
      createCompetition(client, {
        title: "L",
        slug: "l",
        organizer: "O",
        registration_deadline: "2026-12-25",
        competition_date: "2026-12-20",
      }),
      "VALIDATION_ERROR",
    );
    expect(badDateComp.details.fieldErrors?.registration_deadline).toBeDefined();

    const badDateProj = await rejectsWith(
      updateProject(client, PROJ_ID, {
        start_date: "2026-12-25",
        end_date: "2026-12-20",
      }),
      "VALIDATION_ERROR",
    );
    expect(badDateProj.details.fieldErrors?.start_date).toBeDefined();

    await rejectsWith(
      createCompetition(client, {
        title: "L",
        slug: "BAD SLUG",
        organizer: "O",
      }),
      "VALIDATION_ERROR",
    );
    await rejectsWith(
      createCompetition(client, {
        title: "L",
        slug: "l",
        organizer: "O",
        publication_status: "PUBLISHED",
      }),
      "VALIDATION_ERROR",
    );
    await rejectsWith(
      createAchievement(client, {
        title: "A",
        slug: "a",
        competition_name: "C",
        ranking: "1",
        achievement_date: "2026-11-15",
        members: [{ role: "Ketua" }],
      }),
      "VALIDATION_ERROR",
    );
    await rejectsWith(
      createProject(client, {
        title: "P",
        slug: "p",
        summary: "S",
        extra_field: true,
      }),
      "VALIDATION_ERROR",
    );

    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps duplicate slug (23505) to CONFLICT with field_errors.slug", async () => {
    const dup = () => fakeClient({ rpc: fail("23505") }).client;
    for (const run of [
      () => createCompetition(dup(), { title: "L", slug: "l", organizer: "O" }),
      () => updateCompetition(dup(), COMP_ID, { slug: "l" }),
      () =>
        createAchievement(dup(), {
          title: "A",
          slug: "a",
          competition_name: "C",
          ranking: "1",
          achievement_date: "2026-11-15",
        }),
      () => updateAchievement(dup(), ACH_ID, { slug: "a" }),
      () => createProject(dup(), { title: "P", slug: "p", summary: "S" }),
      () => updateProject(dup(), PROJ_ID, { slug: "p" }),
    ]) {
      const err = await rejectsWith(run(), "CONFLICT");
      expect(toFailure(err).error.field_errors).toEqual({ slug: ["Slug sudah dipakai."] });
    }
  });

  it("maps rejected media (22023) to VALIDATION_ERROR on active media field(s)", async () => {
    const mediaFail = () => fakeClient({ rpc: fail("22023") }).client;

    const compErr = await rejectsWith(
      createCompetition(mediaFail(), { title: "L", slug: "l", organizer: "O", poster: MEDIA_A }),
      "VALIDATION_ERROR",
    );
    expect(compErr.details.fieldErrors?.poster).toBeDefined();

    const compUpdateErr = await rejectsWith(
      updateCompetition(mediaFail(), COMP_ID, { poster: MEDIA_A }),
      "VALIDATION_ERROR",
    );
    expect(compUpdateErr.details.fieldErrors?.poster).toBeDefined();

    const achCoverErr = await rejectsWith(
      updateAchievement(mediaFail(), ACH_ID, { cover_image: MEDIA_A }),
      "VALIDATION_ERROR",
    );
    expect(Object.keys(achCoverErr.details.fieldErrors ?? {})).toEqual(["cover_image"]);

    const achCertErr = await rejectsWith(
      updateAchievement(mediaFail(), ACH_ID, { certificate_file: MEDIA_B }),
      "VALIDATION_ERROR",
    );
    expect(Object.keys(achCertErr.details.fieldErrors ?? {})).toEqual(["certificate_file"]);

    const achBothErr = await rejectsWith(
      createAchievement(mediaFail(), {
        title: "A",
        slug: "a",
        competition_name: "C",
        ranking: "1",
        achievement_date: "2026-11-15",
        cover_image: MEDIA_A,
        certificate_file: MEDIA_B,
      }),
      "VALIDATION_ERROR",
    );
    expect(Object.keys(achBothErr.details.fieldErrors ?? {}).sort()).toEqual([
      "certificate_file",
      "cover_image",
    ]);

    const projErr = await rejectsWith(
      createProject(mediaFail(), { title: "P", slug: "p", summary: "S", cover_image: MEDIA_A }),
      "VALIDATION_ERROR",
    );
    expect(projErr.details.fieldErrors?.cover_image).toBeDefined();

    // Tanpa field media aktif, 22023 jatuh ke pemetaan standar databaseError().
    const noMediaErr = await rejectsWith(
      updateCompetition(mediaFail(), COMP_ID, { title: "Tanpa Media" }),
      "VALIDATION_ERROR",
    );
    expect(noMediaErr.details.fieldErrors).toBeUndefined();
  });

  it("maps the media_not_public hint to the image field on publish and update (#88)", async () => {
    const rejected = () => fakeClient({ rpc: fail("22023", "media_not_public") }).client;
    const cases: Array<[string, () => Promise<unknown>]> = [
      ["poster", () => publishCompetition(rejected(), COMP_ID)],
      ["poster", () => updateCompetition(rejected(), COMP_ID, { poster: MEDIA_A })],
      ["cover_image", () => publishAchievement(rejected(), ACH_ID)],
      // Sertifikat tidak pernah diperiksa gate, jadi tidak ikut ditandai.
      ["cover_image", () => updateAchievement(rejected(), ACH_ID, { certificate_file: MEDIA_B, cover_image: MEDIA_A })],
      ["cover_image", () => publishProject(rejected(), PROJ_ID)],
      ["cover_image", () => updateProject(rejected(), PROJ_ID, { cover_image: MEDIA_A })],
    ];
    for (const [field, run] of cases) {
      const err = await rejectsWith(run(), "VALIDATION_ERROR");
      expect(err.details.fieldErrors).toEqual({
        [field]: ["Gambar belum dipublikasikan, jadi belum bisa tampil di konten terbit."],
      });
    }

    // 22023 tanpa hint pada publish tetap seperti sebelumnya.
    const plain = await rejectsWith(publishCompetition(fakeClient({ rpc: fail("22023") }).client, COMP_ID), "VALIDATION_ERROR");
    expect(plain.details.fieldErrors).toBeUndefined();
  });

  it("maps invalid UUID and RPC P0002 to NOT_FOUND across mutations", async () => {
    const unused = fakeClient();
    for (const run of [
      () => updateCompetition(unused.client, "bad-id", { title: "L" }),
      () => publishCompetition(unused.client, "bad-id"),
      () => archiveCompetition(unused.client, "bad-id"),
      () => updateAchievement(unused.client, "bad-id", { title: "A" }),
      () => publishAchievement(unused.client, "bad-id"),
      () => archiveAchievement(unused.client, "bad-id"),
      () => updateProject(unused.client, "bad-id", { title: "P" }),
      () => publishProject(unused.client, "bad-id"),
      () => archiveProject(unused.client, "bad-id"),
    ]) {
      await rejectsWith(run(), "NOT_FOUND");
    }
    expect(unused.rpc).not.toHaveBeenCalled();

    const missing = () => fakeClient({ rpc: fail("P0002") }).client;
    for (const run of [
      () => updateCompetition(missing(), COMP_ID, { title: "L" }),
      () => publishCompetition(missing(), COMP_ID),
      () => archiveCompetition(missing(), COMP_ID),
      () => updateAchievement(missing(), ACH_ID, { title: "A" }),
      () => publishAchievement(missing(), ACH_ID),
      () => archiveAchievement(missing(), ACH_ID),
      () => updateProject(missing(), PROJ_ID, { title: "P" }),
      () => publishProject(missing(), PROJ_ID),
      () => archiveProject(missing(), PROJ_ID),
    ]) {
      await rejectsWith(run(), "NOT_FOUND");
    }
  });
});

describe("duplicate members (#114)", () => {
  // UUID dengan huruf supaya beda kapitalisasi benar-benar teruji.
  const HEX_ID = "abcdef00-0000-4000-8000-00000000abcd";
  const runs: Array<[string, (c: SupabaseClient<Database>, members: unknown) => Promise<unknown>]> = [
    ["createAchievement", (c, members) => createAchievement(c, { ...validAchievement, members })],
    ["updateAchievement", (c, members) => updateAchievement(c, ACH_ID, { members })],
    ["createProject", (c, members) => createProject(c, { ...validProject, members })],
    ["updateProject", (c, members) => updateProject(c, PROJ_ID, { members })],
  ];

  it.each(runs)("%s rejects a repeated member_id on the members field, ignoring case", async (_name, run) => {
    for (const second of [HEX_ID, HEX_ID.toUpperCase()]) {
      const { client, rpc } = fakeClient();
      const err = await rejectsWith(
        run(client, [{ member_id: HEX_ID, role: "Ketua" }, { member_id: second }]),
        "VALIDATION_ERROR",
      );
      expect(err.details.fieldErrors).toEqual({
        members: ["Member yang sama tidak boleh dipilih lebih dari sekali."],
      });
      expect(rpc).not.toHaveBeenCalled();
    }
  });

  it.each(runs)("%s accepts distinct members and several non-member participants", async (name, run) => {
    const members = [
      { member_id: HEX_ID },
      { member_id: MEMBER_ID },
      { member_name: "Peserta Luar" },
      { member_id: null, member_name: "Peserta Luar" },
    ];
    const row = name.endsWith("Achievement") ? achievementRpcRow : projectRow;
    const { client, rpc } = fakeClient({ rpc: ok(row) });
    await run(client, members);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

describe("D40 fields in the admin API (#114, #115)", () => {
  it("lists achievements with exactly the DTO columns, never * or the ungranted project_id", async () => {
    const { client, calls } = fakeClient({ query: ok([achievementRpcRow]) });
    const [item] = await listAdminAchievements(client);
    const columns = String(calls.find(([m]) => m === "select")?.[1][0]).split(",");
    expect(columns).not.toContain("*");
    expect(columns).not.toContain("project_id");
    expect([...columns].sort()).toEqual(Object.keys(adminAchievementDto.shape).sort());
    expect(item).toEqual(achievementRow);
  });

  it("returns project_id from the detail and mutation RPCs", async () => {
    const detail = await getAdminAchievement(fakeClient({ rpc: ok(achievementDetailRow) }).client, ACH_ID);
    expect(detail).toEqual(achievementDetailRow);

    const client = () => fakeClient({ rpc: ok(achievementRpcRow) }).client;
    expect(await createAchievement(client(), validAchievement)).toEqual(achievementRpcRow);
    expect(await updateAchievement(client(), ACH_ID, { title: "A" })).toEqual(achievementRpcRow);
    expect(await archiveAchievement(client(), ACH_ID)).toEqual(achievementRpcRow);
  });

  it("returns category from project list and detail", async () => {
    const [item] = await listAdminProjects(fakeClient({ query: ok([projectRow]) }).client);
    expect(item.category).toBe("Web");
    const detail = await getAdminProject(fakeClient({ rpc: ok(projectDetailRow) }).client, PROJ_ID);
    expect(detail.category).toBe("Web");
  });

  it("sends D40 inputs to the create and update RPCs, including explicit false and null", async () => {
    const d40 = { project_id: PROJ_ID, featured: true, category: "Hackathon" };
    const create = fakeClient({ rpc: ok(achievementRpcRow) });
    await createAchievement(create.client, { ...validAchievement, ...d40 });
    expect(create.rpc).toHaveBeenCalledWith("create_achievement", {
      p_values: { ...validAchievement, description: "", ...d40 },
    });

    const cleared = { project_id: null, featured: false, category: null };
    const update = fakeClient({ rpc: ok(achievementRpcRow) });
    await updateAchievement(update.client, ACH_ID, cleared);
    expect(update.rpc).toHaveBeenCalledWith("update_achievement", { p_id: ACH_ID, p_changes: cleared });

    const createProj = fakeClient({ rpc: ok(projectRow) });
    await createProject(createProj.client, { ...validProject, category: "Web" });
    expect(createProj.rpc).toHaveBeenCalledWith("create_project", {
      p_values: expect.objectContaining({ category: "Web" }),
    });

    const project = fakeClient({ rpc: ok(projectRow) });
    await updateProject(project.client, PROJ_ID, { category: null });
    expect(project.rpc).toHaveBeenCalledWith("update_project", {
      p_id: PROJ_ID,
      p_changes: { category: null },
    });
  });

  it("rejects unknown fields on every create and update schema", async () => {
    const { client, rpc } = fakeClient();
    const extra = { extra_field: true };
    for (const run of [
      () => createCompetition(client, { title: "L", slug: "l", organizer: "O", ...extra }),
      () => updateCompetition(client, COMP_ID, { title: "L", ...extra }),
      () => createAchievement(client, { ...validAchievement, ...extra }),
      () => updateAchievement(client, ACH_ID, { title: "A", ...extra }),
      () => createProject(client, { ...validProject, ...extra }),
      () => updateProject(client, PROJ_ID, { title: "P", ...extra }),
    ]) {
      await rejectsWith(run(), "VALIDATION_ERROR");
    }
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("public achievement certificate privacy boundary (#114)", () => {
  it("never selects certificate_file in public achievement list or detail queries", async () => {
    const listClient = fakeClient({ query: ok([], 0) });
    await listPublicAchievements(listClient.client, { page: "1", page_size: "10" });
    const listSelect = String(listClient.calls.find(([m]) => m === "select")?.[1][0]);
    expect(listSelect).not.toMatch(/certificate_file|\*/);

    // Detail publik juga memanggil RPC read_public_achievement_projects (D40).
    const detailClient = fakeClient({
      query: ok({ ...achievementRow, achievement_members: [] }),
      rpc: ok({}),
    });
    const detail = await getPublicAchievementBySlug(detailClient.client, "juara-1-hackathon");
    const detailSelect = String(detailClient.calls.find(([m]) => m === "select")?.[1][0]);
    expect(detailSelect).not.toMatch(/certificate_file|\*/);
    expect(detail).not.toHaveProperty("certificate_file");
  });
});
