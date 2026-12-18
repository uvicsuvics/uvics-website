import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requirePageAdmin, revalidatePath, serverClient } = vi.hoisted(() => ({
  requirePageAdmin: vi.fn(),
  serverClient: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/auth/page", () => ({ requirePageAdmin }));
vi.mock("@/lib/supabase/server", () => ({ serverClient }));
vi.mock("next/cache", () => ({ revalidatePath }));

import { MOCK_AUDIT_LOGS } from "@/data/mock/admin";
import { adminMockClient, isAdminMockMode, ADMIN_MOCK_MESSAGE } from "@/lib/admin/mock";
import { adminDataClient, loadForAdmin, mutate } from "@/lib/admin/server";
import { settingsToForm } from "@/lib/admin/settings";
import { listAuditLogs } from "@/lib/backend/audit-logs";
import {
  countMembers,
  countOpenCompetitions,
  countPendingRegistrations,
  listRecentAchievements,
  listRecentAuditActivity,
  listRecentRegistrations,
} from "@/lib/backend/dashboard";
import { getAdminPage, listAdminPages } from "@/lib/backend/pages";
import { getAdminProgram, listAdminPrograms } from "@/lib/backend/programs";
import {
  getAdminRegistrationById,
  listAdminRegistrations,
  listDepartmentOptions,
  listPlacementOptions,
} from "@/lib/backend/registration-review";
import { listAdminSettings } from "@/lib/backend/settings";

const realClient = { real: true };

beforeEach(() => {
  vi.clearAllMocks();
  serverClient.mockResolvedValue(realClient);
});
afterEach(() => vi.unstubAllEnvs());

function mode(nodeEnv: string, flag?: string) {
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.stubEnv("ADMIN_MOCK_DATA", flag ?? "");
}

describe("isAdminMockMode", () => {
  it("aktif hanya bila ADMIN_MOCK_DATA=1 di luar production", () => {
    mode("development", "1");
    expect(isAdminMockMode()).toBe(true);
    mode("test", "1");
    expect(isAdminMockMode()).toBe(true);
  });

  it("mengabaikan flag sepenuhnya saat NODE_ENV=production", () => {
    mode("production", "1");
    expect(isAdminMockMode()).toBe(false);
  });

  it("mati tanpa flag atau dengan nilai selain 1", () => {
    mode("development");
    expect(isAdminMockMode()).toBe(false);
    mode("development", "true");
    expect(isAdminMockMode()).toBe(false);
  });
});

describe("seam loader admin", () => {
  it("mode mock: guard admin asli tetap jalan, data dari klien mock", async () => {
    mode("development", "1");
    const result = await loadForAdmin(listAdminPages);
    expect(requirePageAdmin).toHaveBeenCalledTimes(1);
    expect(serverClient).not.toHaveBeenCalled();
    expect(result.ok && result.data.length).toBeGreaterThan(0);
  });

  it("mode mock: guard yang menolak menghentikan pemuatan data mock", async () => {
    mode("development", "1");
    requirePageAdmin.mockRejectedValueOnce(new Error("NEXT_REDIRECT:/admin/login"));
    await expect(loadForAdmin(listAdminPages)).rejects.toThrow("NEXT_REDIRECT:/admin/login");
  });

  it("production dengan flag tetap memakai klien Supabase asli", async () => {
    mode("production", "1");
    const load = vi.fn().mockResolvedValue("data");
    await loadForAdmin(load);
    expect(load).toHaveBeenCalledWith(realClient);
    expect(await adminDataClient()).toBe(realClient);
  });
});

describe("mutasi admin", () => {
  it("mode mock: ditolak dengan pesan jelas tanpa menyentuh Supabase", async () => {
    mode("development", "1");
    const run = vi.fn();
    const result = await mutate("/admin/pages", run);
    expect(result).toEqual({
      ok: false,
      error: { code: "SERVICE_UNAVAILABLE", message: ADMIN_MOCK_MESSAGE },
    });
    expect(run).not.toHaveBeenCalled();
    expect(serverClient).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("production dengan flag tetap menjalankan mutasi asli", async () => {
    mode("production", "1");
    const run = vi.fn().mockResolvedValue(null);
    const result = await mutate("/admin/pages", run);
    expect(result).toEqual({ ok: true, data: null });
    expect(run).toHaveBeenCalledWith(realClient);
  });
});

describe("data mock lolos fungsi backend dan DTO asli", () => {
  const client = adminMockClient();

  it("halaman: semua status, judul dan slug panjang, detail per id", async () => {
    const pages = await listAdminPages(client);
    expect(new Set(pages.map((page) => page.status))).toEqual(
      new Set(["DRAFT", "PUBLISHED", "ARCHIVED"]),
    );
    expect(pages.some((page) => page.title.length > 80)).toBe(true);
    expect(pages.some((page) => page.slug.length > 60)).toBe(true);
    expect(pages[0].created_at >= pages[1].created_at).toBe(true);
    expect((await getAdminPage(client, pages[2].id)).title).toBe(pages[2].title);
    await expect(
      getAdminPage(client, "00000000-0000-4000-8000-000000000000"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("program: semua status, urut display_order, detail per id", async () => {
    const programs = await listAdminPrograms(client);
    expect(new Set(programs.map((program) => program.status))).toEqual(
      new Set(["DRAFT", "PUBLISHED", "ARCHIVED"]),
    );
    const orders = programs.map((program) => program.display_order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
    expect((await getAdminProgram(client, programs[1].id)).name).toBe(programs[1].name);
  });

  it("pengaturan: semua isian form terisi", async () => {
    const form = settingsToForm(await listAdminSettings(client));
    expect(Object.entries(form).filter(([, value]) => value === "")).toEqual([]);
    expect(form.registration_open).toBe(true);
  });

  it("pendaftaran: pagination, filter, dan pencarian mengikuti kontrak listing", async () => {
    const first = await listAdminRegistrations(client, {});
    const { total_items, total_pages } = first.pagination;
    expect(first.items).toHaveLength(20);
    expect(total_pages).toBeGreaterThan(1);
    const last = await listAdminRegistrations(client, { page: total_pages });
    expect(last.items).toHaveLength(total_items - 20 * (total_pages - 1));
    await expect(listAdminRegistrations(client, { page: total_pages + 1 })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    const rejected = await listAdminRegistrations(client, { status: "REJECTED" });
    expect(rejected.items.every((item) => item.status === "REJECTED")).toBe(true);
    expect(rejected.pagination.total_items).toBeLessThan(total_items);

    const { full_name, nim } = first.items[3];
    const byName = await listAdminRegistrations(client, { search: full_name.toLowerCase() });
    expect(byName.items.map((item) => item.nim)).toContain(nim);
    expect((await listAdminRegistrations(client, { search: nim })).items).toHaveLength(1);
    expect((await listAdminRegistrations(client, { search: "tidak-ada", page: 1 })).items).toEqual([]);
    // Titik memisahkan kolom dan operator PostgREST, tetapi sah di dalam kata kunci.
    expect((await listAdminRegistrations(client, { search: "S.Kom" })).items).toEqual([]);
  });

  it("pendaftaran: detail tiap keadaan dan pilihan konversi tersedia", async () => {
    const { items } = await listAdminRegistrations(client, { page_size: 100 });
    const details = await Promise.all(items.map(({ id }) => getAdminRegistrationById(client, id)));
    expect(new Set(details.map((item) => item.status))).toEqual(
      new Set(["SUBMITTED", "UNDER_REVIEW", "ACCEPTED", "REJECTED"]),
    );
    expect(details.some((item) => item.converted_member_id)).toBe(true);
    expect(details.some((item) => item.status === "ACCEPTED" && !item.converted_member_id)).toBe(true);
    expect(details.every((item) => item.email.endsWith("@example.invalid"))).toBe(true);

    const { periods, positions } = await listPlacementOptions(client);
    expect(periods.map((period) => period.status)).not.toContain("ENDED");
    expect(periods.length).toBeGreaterThan(0);
    expect(positions.map((position) => position.level)).toEqual(expect.arrayContaining(["CORE", "MEMBER"]));
    const departments = await listDepartmentOptions(client);
    expect(new Set(departments.map((department) => department.active))).toEqual(new Set([true, false]));
  });

  it("log audit: entitas, nama field, dan pagination mengikuti kontrak listing", async () => {
    const { items, pagination } = await listAuditLogs(client, {});
    expect(items).toHaveLength(MOCK_AUDIT_LOGS.length);
    expect(pagination.total_items).toBe(items.length);
    for (const row of items) expect(row).toHaveProperty("entity_id");
    expect(items.some((row) => row.changed_fields.length > 0)).toBe(true);

    const pages = await listAuditLogs(client, { entity_type: "page" });
    expect(pages.items.length).toBeGreaterThan(0);
    expect(pages.items.every((row) => row.entity_type === "page")).toBe(true);
    await expect(listAuditLogs(client, { page: 2 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("log audit: tanggal 4 Desember WITA mencakup entri pada malam 3 Desember UTC", async () => {
    const { items, pagination } = await listAuditLogs(client, {
      from: "2026-12-04",
      to: "2026-12-04",
    });
    expect(items.map((row) => row.created_at)).toEqual(["2026-12-03T16:30:00.000Z"]);
    expect(pagination.total_items).toBe(1);

    // Batas atas dibandingkan sebagai waktu: entri itu sudah 4 Desember WITA, jadi di luar `to` 3 Desember.
    const before = await listAuditLogs(client, { to: "2026-12-03" });
    expect(before.items.map((row) => row.created_at)).not.toContain("2026-12-03T16:30:00.000Z");
    expect(before.pagination.total_items).toBe(MOCK_AUDIT_LOGS.length - 1);
  });

  it("dashboard: KPI dan widget berisi data", async () => {
    expect(await countMembers(client, "ACTIVE")).toBeGreaterThan(0);
    expect(await countMembers(client, "ALUMNI")).toBeGreaterThan(0);
    expect(await countPendingRegistrations(client)).toBeGreaterThan(0);
    expect(await countOpenCompetitions(client)).toBeGreaterThan(0);
    expect(await listRecentRegistrations(client)).toHaveLength(5);
    expect(await listRecentAchievements(client)).toHaveLength(5);
    const audit = await listRecentAuditActivity(client);
    expect(audit).toHaveLength(5);
    expect(audit[0].actor?.name).toBeTruthy();
  });
});
