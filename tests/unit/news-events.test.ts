import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { EventStatus, PublicEvent } from "@/types/event";
import type { NewsArticle } from "@/types/news";

const { requireAdmin } = vi.hoisted(() => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/auth/admin", () => ({ requireAdmin }));

import { AppError, toFailure } from "@/lib/backend/errors";
import {
  archivePost,
  createPost,
  getAdminPost,
  getPublicPostBySlug,
  listAdminPosts,
  listPublicPosts,
  publishPost,
  toNewsArticle,
  updatePost,
} from "@/lib/backend/news";
import {
  archiveEvent,
  createEvent,
  getAdminEvent,
  getPublicEventBySlug,
  listAdminEvents,
  listPublicEvents,
  publishEvent,
  toPublicEvent,
  updateEvent,
} from "@/lib/backend/events";

type Result = { data: unknown; error: { code?: string; message?: string; hint?: string } | null; count?: number | null };
const ok = (data: unknown, count?: number): Result => ({ data, error: null, count });
const fail = (code: string, message?: string, hint?: string): Result => ({ data: null, error: { code, message, hint } });

// Compile-time guard: enum DB `event_status` dan proyeksi D41 selaras dengan types frontend.
type DbEventStatus = Database["public"]["Enums"]["event_status"];
const _eventStatusParity: DbEventStatus = "UPCOMING" as EventStatus;
void _eventStatusParity;

function fakeClient({ query = ok(null), rpc = ok(null) }: { query?: Result; rpc?: Result } = {}) {
  const calls: Array<[string, unknown[]]> = [];
  const builder: Record<string, unknown> = {
    then: (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(query).then(resolve, reject),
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
  return { client: { from, rpc: rpcFn } as unknown as SupabaseClient<Database>, calls, rpc: rpcFn, from };
}

const ID = "00000000-0000-4000-8000-000000007701";
const MEDIA_ID = "00000000-0000-4000-8000-000000007901";

const publicPostRow = {
  id: ID,
  slug: "kabar-uvics",
  title: "Kabar UVICS",
  excerpt: "Ringkasan",
  content: "Isi berita",
  thumbnail: MEDIA_ID,
  category: "Pengumuman",
  author: "Pengurus UVICS",
  published_at: "2026-11-01T17:30:00Z", // 01:30 WITA keesokan harinya -> 2026-11-02
};

const adminPostRow = {
  ...publicPostRow,
  status: "DRAFT" as const,
  published_at: null,
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
};

const publicEventRow = {
  id: ID,
  slug: "webinar-uvics",
  title: "Webinar UVICS",
  description: "Deskripsi webinar",
  location: "Online",
  start_at: "2026-12-10T06:00:00Z",
  end_at: "2026-12-10T08:00:00Z",
  registration_url: "https://uvics.id/daftar",
  poster: MEDIA_ID,
  status: "UPCOMING" as const,
  featured: true,
};

const adminEventRow = {
  ...publicEventRow,
  publication_status: "DRAFT" as const,
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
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
  requireAdmin.mockResolvedValue({ id: "00000000-0000-4000-8000-000000000001", name: "Admin", sessionId: ID });
});

describe("public news queries (D41 & PRD §41)", () => {
  it("projects only NewsArticle D41 fields, filters PUBLISHED, and maps publishedAt in WITA", async () => {
    const { client, calls } = fakeClient({ query: ok([publicPostRow], 1) });
    const res = await listPublicPosts(client, { page: "1", page_size: "9" });
    expect(calls).toContainEqual(["from", ["posts"]]);
    expect(calls).toContainEqual(["eq", ["status", "PUBLISHED"]]);
    expect(calls).toContainEqual(["range", [0, 8]]);
    const selected = String(calls.find(([m]) => m === "select")?.[1][0]);
    expect(selected).not.toMatch(/status|created_at|updated_at|\*/);

    const article: NewsArticle = res.items[0];
    expect(article).toEqual({
      id: ID,
      slug: "kabar-uvics",
      title: "Kabar UVICS",
      excerpt: "Ringkasan",
      content: "Isi berita",
      thumbnail: MEDIA_ID,
      category: "Pengumuman",
      author: "Pengurus UVICS",
      publishedAt: "2026-11-02",
    });
    expect(Object.keys(article).sort()).toEqual([
      "author",
      "category",
      "content",
      "excerpt",
      "id",
      "publishedAt",
      "slug",
      "thumbnail",
      "title",
    ]);
    expect(requireAdmin).not.toHaveBeenCalled();
  });

  it("searches title and content with sanitized term and ignores empty/special-only search", async () => {
    const { client, calls } = fakeClient({ query: ok([], 0) });
    await listPublicPosts(client, { search: String.raw`  dev,(web)"*_%:  `, category: "Kegiatan" });
    expect(calls).toContainEqual(["or", ["title.ilike.%devweb%,content.ilike.%devweb%"]]);
    expect(calls).toContainEqual(["eq", ["category", "Kegiatan"]]);

    const blank = fakeClient({ query: ok([], 0) });
    await listPublicPosts(blank.client, { search: "%_*()" });
    expect(blank.calls.some(([m]) => m === "or")).toBe(false);
  });

  it("reads single published post by slug and rejects invalid slug with NOT_FOUND", async () => {
    const { client, calls } = fakeClient({ query: ok(publicPostRow) });
    const article = await getPublicPostBySlug(client, "kabar-uvics");
    expect(article.publishedAt).toBe("2026-11-02");
    expect(calls).toContainEqual(["eq", ["status", "PUBLISHED"]]);
    expect(calls).toContainEqual(["eq", ["slug", "kabar-uvics"]]);

    await rejectsWith(getPublicPostBySlug(fakeClient().client, "../bad"), "NOT_FOUND");
    await rejectsWith(getPublicPostBySlug(fakeClient({ query: ok(null) }).client, "missing"), "NOT_FOUND");
  });

  it("maps toNewsArticle fail-closed if published_at is missing", () => {
    expect(() => toNewsArticle({ ...publicPostRow, published_at: null })).toThrow(AppError);
  });
});

describe("public event queries (D41)", () => {
  it("projects only PublicEvent D41 fields, filters PUBLISHED, and maps camelCase DTO", async () => {
    const { client, calls } = fakeClient({ query: ok([publicEventRow], 1) });
    const res = await listPublicEvents(client, { page: "1", page_size: "9", status: "UPCOMING", featured: "true" });
    expect(calls).toContainEqual(["from", ["events"]]);
    expect(calls).toContainEqual(["eq", ["publication_status", "PUBLISHED"]]);
    expect(calls).toContainEqual(["eq", ["status", "UPCOMING"]]);
    expect(calls).toContainEqual(["eq", ["featured", true]]);
    const selected = String(calls.find(([m]) => m === "select")?.[1][0]);
    expect(selected).not.toMatch(/publication_status|created_at|updated_at|\*/);

    const evt: PublicEvent = res.items[0];
    expect(evt).toEqual({
      id: ID,
      slug: "webinar-uvics",
      title: "Webinar UVICS",
      description: "Deskripsi webinar",
      location: "Online",
      startAt: "2026-12-10T06:00:00.000Z",
      endAt: "2026-12-10T08:00:00.000Z",
      registrationUrl: "https://uvics.id/daftar",
      poster: MEDIA_ID,
      status: "UPCOMING",
      featured: true,
    });
    expect(Object.keys(evt).sort()).toEqual([
      "description",
      "endAt",
      "featured",
      "id",
      "location",
      "poster",
      "registrationUrl",
      "slug",
      "startAt",
      "status",
      "title",
    ]);
    expect(requireAdmin).not.toHaveBeenCalled();
  });

  it("rejects invalid public event filters with VALIDATION_ERROR", async () => {
    for (const raw of [{ status: "DRAFT" }, { page: "0" }, { page_size: "101" }]) {
      await rejectsWith(listPublicEvents(fakeClient().client, raw), "VALIDATION_ERROR");
    }
    expect(toPublicEvent(publicEventRow).slug).toBe("webinar-uvics");
    await rejectsWith(getPublicEventBySlug(fakeClient().client, "Bad Slug"), "NOT_FOUND");
  });
});

describe("admin news & events mutations (#77)", () => {
  it("guards every admin operation with requireAdmin", async () => {
    requireAdmin.mockRejectedValueOnce(new AppError("FORBIDDEN"));
    await rejectsWith(listAdminPosts(fakeClient().client), "FORBIDDEN");
    requireAdmin.mockRejectedValueOnce(new AppError("FORBIDDEN"));
    await rejectsWith(createEvent(fakeClient().client, { title: "E", slug: "e", start_at: "2026-12-10T06:00:00Z" }), "FORBIDDEN");
  });

  it("rejects status/published_at writes in news & event inputs", async () => {
    const { client, rpc } = fakeClient();
    await rejectsWith(createPost(client, { title: "N", slug: "n", status: "PUBLISHED" }), "VALIDATION_ERROR");
    await rejectsWith(updatePost(client, ID, { published_at: "2026-12-01T00:00:00Z" }), "VALIDATION_ERROR");
    await rejectsWith(
      createEvent(client, { title: "E", slug: "e", start_at: "2026-12-10T06:00:00Z", publication_status: "PUBLISHED" }),
      "VALIDATION_ERROR",
    );
    await rejectsWith(updateEvent(client, ID, { publication_status: "PUBLISHED" }), "VALIDATION_ERROR");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects end_at before start_at with VALIDATION_ERROR across timezones (AC #3)", async () => {
    const { client, rpc } = fakeClient();
    const err1 = await rejectsWith(
      createEvent(client, {
        title: "E",
        slug: "e",
        start_at: "2026-12-10T14:00:00+08:00", // 06:00Z
        end_at: "2026-12-10T05:59:59Z",
      }),
      "VALIDATION_ERROR",
    );
    expect(err1.details.fieldErrors?.end_at).toBeDefined();

    const err2 = await rejectsWith(
      updateEvent(client, ID, {
        start_at: "2026-12-10T10:00:00Z",
        end_at: "2026-12-10T09:00:00Z",
      }),
      "VALIDATION_ERROR",
    );
    expect(err2.details.fieldErrors?.end_at).toBeDefined();
    expect(rpc).not.toHaveBeenCalled();

    // DB check constraint violation on partial update { end_at } maps to VALIDATION_ERROR
    const dbViolation = await rejectsWith(
      updateEvent(
        fakeClient({ rpc: fail("23514", 'new row for relation "events" violates check constraint "events_end_after_start_check"') }).client,
        ID,
        { end_at: "2026-12-01T00:00:00Z" },
      ),
      "VALIDATION_ERROR",
    );
    expect(dbViolation.details.fieldErrors?.end_at).toBeDefined();
  });

  it("maps the media_not_public hint to the image field on publish and update (#88)", async () => {
    const rejected = () => fakeClient({ rpc: fail("22023", undefined, "media_not_public") }).client;
    const plain = () => fakeClient({ rpc: fail("22023") }).client;
    const cases: Array<[string, (client: SupabaseClient<Database>) => Promise<unknown>]> = [
      ["thumbnail", (client) => publishPost(client, ID)],
      ["thumbnail", (client) => updatePost(client, ID, { thumbnail: MEDIA_ID })],
      ["poster", (client) => publishEvent(client, ID)],
      ["poster", (client) => updateEvent(client, ID, { poster: MEDIA_ID })],
    ];
    for (const [field, run] of cases) {
      const err = await rejectsWith(run(rejected()), "VALIDATION_ERROR");
      expect(err.details.fieldErrors).toEqual({
        [field]: ["Gambar belum dipublikasikan, jadi belum bisa tampil di konten terbit."],
      });
      // 22023 tanpa hint tetap seperti sebelumnya.
      expect((await rejectsWith(run(plain()), "VALIDATION_ERROR")).details.fieldErrors).toBeUndefined();
    }
  });

  it("maps duplicate slug (23505) to CONFLICT with field_errors.slug on every create/update (AC #2)", async () => {
    const dup = () => fakeClient({ rpc: fail("23505") }).client;
    for (const call of [
      () => createPost(dup(), { title: "N", slug: "n" }),
      () => updatePost(dup(), ID, { slug: "n" }),
      () => createEvent(dup(), { title: "E", slug: "e", start_at: "2026-12-10T06:00:00Z" }),
      () => updateEvent(dup(), ID, { slug: "e" }),
    ]) {
      const err = await rejectsWith(call(), "CONFLICT");
      expect(toFailure(err).error.field_errors).toEqual({ slug: ["Slug sudah dipakai."] });
    }
  });

  it("validates UUID media references and http(s) registration_url", async () => {
    const { client, rpc } = fakeClient();
    await rejectsWith(createPost(client, { title: "N", slug: "n", thumbnail: "uvics/pending/abc" }), "VALIDATION_ERROR");
    await rejectsWith(
      createEvent(client, { title: "E", slug: "e", start_at: "2026-12-10T06:00:00Z", poster: "https://evil.test/x.png" }),
      "VALIDATION_ERROR",
    );
    await rejectsWith(
      createEvent(client, { title: "E", slug: "e", start_at: "2026-12-10T06:00:00Z", registration_url: "javascript:alert(1)" }),
      "VALIDATION_ERROR",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("calls audited RPCs for create, update, publish, and archive", async () => {
    const postRes = await createPost(fakeClient({ rpc: ok(adminPostRow) }).client, { title: "Kabar UVICS", slug: "kabar-uvics" });
    expect(postRes.status).toBe("DRAFT");
    const pubPost = await publishPost(fakeClient({ rpc: ok({ ...adminPostRow, status: "PUBLISHED", published_at: "2026-11-02T01:00:00Z" }) }).client, ID);
    expect(pubPost.status).toBe("PUBLISHED");
    const archPost = await archivePost(fakeClient({ rpc: ok({ ...adminPostRow, status: "ARCHIVED" }) }).client, ID);
    expect(archPost.status).toBe("ARCHIVED");

    const evtRes = await createEvent(fakeClient({ rpc: ok(adminEventRow) }).client, {
      title: "Webinar UVICS",
      slug: "webinar-uvics",
      start_at: "2026-12-10T14:00:00+08:00",
    });
    expect(evtRes.publication_status).toBe("DRAFT");
    const pubEvt = await publishEvent(fakeClient({ rpc: ok({ ...adminEventRow, publication_status: "PUBLISHED" }) }).client, ID);
    expect(pubEvt.publication_status).toBe("PUBLISHED");
    const archEvt = await archiveEvent(fakeClient({ rpc: ok({ ...adminEventRow, publication_status: "ARCHIVED" }) }).client, ID);
    expect(archEvt.publication_status).toBe("ARCHIVED");

    const listP = await listAdminPosts(fakeClient({ query: ok([adminPostRow]) }).client);
    expect(listP).toHaveLength(1);
    const getP = await getAdminPost(fakeClient({ query: ok(adminPostRow) }).client, ID);
    expect(getP.id).toBe(ID);

    const listE = await listAdminEvents(fakeClient({ query: ok([adminEventRow]) }).client);
    expect(listE).toHaveLength(1);
    const getE = await getAdminEvent(fakeClient({ query: ok(adminEventRow) }).client, ID);
    expect(getE.id).toBe(ID);
  });
});
