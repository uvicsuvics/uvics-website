import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { backend, client, notFound, requireAdmin, revalidatePath, serverClient, url } = vi.hoisted(() => ({
  backend: {
    listAdminRegistrations: vi.fn(),
    getAdminRegistrationById: vi.fn(),
    listDepartmentOptions: vi.fn(),
    listPlacementOptions: vi.fn(),
  },
  client: { rpc: vi.fn() },
  notFound: vi.fn(() => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  }),
  requireAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  serverClient: vi.fn(),
  url: { params: new URLSearchParams() },
}));
vi.mock("@/lib/supabase/server", () => ({ serverClient }));
vi.mock("@/lib/auth/admin", () => ({ requireAdmin }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({
  notFound,
  redirect: vi.fn(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => url.params,
}));
vi.mock("@/lib/backend/registration-review", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/backend/registration-review")>()),
  ...backend,
}));

import {
  convertRegistrationAction,
  reviewRegistrationAction,
} from "@/app/admin/(protected)/registrations/actions";
import RegistrationDetailPage from "@/app/admin/(protected)/registrations/[id]/page";
import AdminRegistrationsPage from "@/app/admin/(protected)/registrations/page";
import {
  conversionFailure,
  conversionFormSchema,
  conversionSummary,
  departmentName,
  isConvertible,
  reviewSteps,
} from "@/lib/admin/registrations";
import { AppError, toFailure } from "@/lib/backend/errors";

const ID = "00000000-0000-4000-8000-000000000601";
const MEMBER = "00000000-0000-4000-8000-000000000401";
const PERIOD = "00000000-0000-4000-8000-000000000101";
const CORE = "00000000-0000-4000-8000-000000000201";
const STAFF = "00000000-0000-4000-8000-000000000202";
const WEB = "00000000-0000-4000-8000-000000000301";
const OLD = "00000000-0000-4000-8000-000000000302";

const PLACEMENT = {
  periods: [
    { id: PERIOD, name: "2026/2027", start_date: "2026-08-01", end_date: "2027-07-31", status: "ACTIVE" },
  ],
  positions: [
    { id: CORE, name: "President", level: "CORE" },
    { id: STAFF, name: "Anggota", level: "MEMBER" },
  ],
};
const DEPARTMENTS = [
  { id: WEB, name: "Web Development", active: true },
  { id: OLD, name: "Departemen Lama", active: false },
];

const row = (overrides = {}) => ({
  id: ID,
  full_name: "Nadia Contoh",
  nim: "MOCK-001",
  study_program: "Informatika",
  batch: 2025,
  preferred_department_id: WEB,
  status: "SUBMITTED",
  submitted_at: "2026-12-01T17:30:00+00:00",
  ...overrides,
});
const detail = (overrides = {}) => ({
  ...row(),
  email: "nadia@example.invalid",
  phone: "+6281200000001",
  faculty: "Ilmu Komputer",
  skills: "React",
  experience: null,
  motivation: "Ingin belajar.\n\nDan berkontribusi.",
  portfolio_url: "https://example.invalid/nadia",
  photo: null,
  admin_notes: "Catatan rahasia",
  accepted_at: null,
  rejected_at: null,
  converted_member_id: null,
  consent_at: "2026-12-01T17:30:00+00:00",
  created_at: "2026-12-01T17:30:00+00:00",
  updated_at: "2026-12-01T17:30:00+00:00",
  ...overrides,
});
const paged = (items: unknown[], pagination = {}) => ({
  items,
  pagination: { page: 1, page_size: 20, total_items: items.length, total_pages: 1, ...pagination },
});

const sp = (params: Record<string, string> = {}) => Promise.resolve(params);
const renderList = async (params?: Record<string, string>) =>
  renderToStaticMarkup(await AdminRegistrationsPage({ searchParams: sp(params) }));
const renderDetail = async (registration = detail(), params?: Record<string, string>) => {
  backend.getAdminRegistrationById.mockResolvedValue(registration);
  return renderToStaticMarkup(
    await RegistrationDetailPage({ params: Promise.resolve({ id: ID }), searchParams: sp(params) }),
  );
};

beforeEach(() => {
  vi.resetAllMocks();
  notFound.mockImplementation(() => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  });
  requireAdmin.mockResolvedValue({ id: "admin", name: "Admin", sessionId: "s" });
  serverClient.mockResolvedValue(client);
  backend.listAdminRegistrations.mockResolvedValue(paged([row()]));
  backend.listDepartmentOptions.mockResolvedValue(DEPARTMENTS);
  backend.listPlacementOptions.mockResolvedValue(PLACEMENT);
  url.params = new URLSearchParams("notice=accepted");
});

describe("langkah review per status", () => {
  const targets = (status: string, converted_member_id: string | null = null) =>
    reviewSteps({ status, converted_member_id }).map((step) => step.status);

  it("hanya menawarkan transisi yang diterima backend", () => {
    expect(targets("SUBMITTED")).toEqual(["UNDER_REVIEW"]);
    expect(targets("UNDER_REVIEW")).toEqual(["ACCEPTED", "REJECTED"]);
    expect(targets("ACCEPTED")).toEqual([]);
    expect(targets("REJECTED")).toEqual([]);
  });

  it("hanya penolakan yang meminta konfirmasi", () => {
    const [accept, reject] = reviewSteps({ status: "UNDER_REVIEW", converted_member_id: null });
    expect(accept.confirm).toBeUndefined();
    expect(reject.confirm).toMatchObject({ tone: "danger" });
  });

  it("konversi hanya untuk ACCEPTED yang belum dikonversi (D12)", () => {
    expect(isConvertible({ status: "ACCEPTED", converted_member_id: null })).toBe(true);
    expect(isConvertible({ status: "ACCEPTED", converted_member_id: MEMBER })).toBe(false);
    for (const status of ["SUBMITTED", "UNDER_REVIEW", "REJECTED"])
      expect(isConvertible({ status, converted_member_id: null })).toBe(false);
  });
});

describe("validasi form konversi", () => {
  const valid = {
    organization_period_id: PERIOD,
    position_id: STAFF,
    department_id: WEB,
    start_date: "2026-12-16",
  };
  const errors = (values: Record<string, string>) => {
    const result = conversionFormSchema(PLACEMENT).safeParse(values);
    return result.success
      ? {}
      : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join("."), issue.message]));
  };

  it("menerima penempatan lengkap dan batas tanggal periode", () => {
    expect(errors(valid)).toEqual({});
    expect(errors({ ...valid, start_date: "2026-08-01" })).toEqual({});
    expect(errors({ ...valid, start_date: "2027-07-31" })).toEqual({});
  });

  it("menolak tanggal di luar rentang periode dengan menyebut rentangnya", () => {
    for (const start_date of ["2026-07-31", "2027-08-01"])
      expect(errors({ ...valid, start_date })).toEqual({
        start_date: "Pilih tanggal dalam periode ini: 1 Agu 2026 sampai 31 Jul 2027.",
      });
  });

  it("departemen wajib selain untuk posisi CORE dan ADVISOR (D24)", () => {
    expect(Object.keys(errors({ ...valid, department_id: "" }))).toEqual(["department_id"]);
    expect(errors({ ...valid, position_id: CORE, department_id: "" })).toEqual({});
  });

  it("form kosong menandai setiap isian wajib sekaligus", () => {
    const empty = { organization_period_id: "", position_id: "", department_id: "", start_date: "" };
    expect(Object.keys(errors(empty)).sort()).toEqual(["organization_period_id", "position_id", "start_date"]);
  });

  it("ringkasan dialog menyebut seluruh penempatan", () => {
    expect(conversionSummary("Nadia Contoh", valid, PLACEMENT, DEPARTMENTS)).toBe(
      "Nadia Contoh menjadi anggota aktif sebagai Anggota di Web Development, periode 2026/2027, mulai 16 Des 2026. Setelah itu pendaftaran dan catatannya tidak bisa diubah lagi.",
    );
    expect(
      conversionSummary("Nadia Contoh", { ...valid, position_id: CORE, department_id: "" }, PLACEMENT, DEPARTMENTS),
    ).toContain("sebagai President tanpa departemen, periode");
  });
});

describe("galat konversi", () => {
  it("CONFLICT dan NOT_FOUND menyebut kemungkinan NIM atau email sudah terdaftar", () => {
    for (const code of ["CONFLICT", "NOT_FOUND"] as const) {
      const failure = conversionFailure(toFailure(new AppError(code)).error);
      expect(failure.field).toBeUndefined();
      expect(failure.message).toContain("NIM atau email");
    }
  });

  it("departemen wajib dari server ditandai di isiannya", () => {
    const error = new AppError("VALIDATION_ERROR", { fieldErrors: { department_id: ["x"] } });
    expect(conversionFailure(toFailure(error).error)).toMatchObject({ field: "department_id" });
  });

  it("galat lain memakai pesan aman apa adanya", () => {
    expect(conversionFailure(toFailure(new AppError("FORBIDDEN")).error)).toEqual({
      message: "Akses tidak diizinkan.",
    });
  });
});

it("nama departemen pilihan mencakup yang kosong, nonaktif, dan gagal dimuat", () => {
  expect(departmentName(DEPARTMENTS, null)).toBe("Belum memilih");
  expect(departmentName(DEPARTMENTS, OLD)).toBe("Departemen Lama");
  expect(departmentName([], WEB)).toBe("Nama belum bisa dimuat");
});

describe("Server Action pendaftaran", () => {
  const convertInput = {
    registration_id: ID,
    organization_period_id: PERIOD,
    position_id: STAFF,
    department_id: WEB,
    start_date: "2026-12-16",
  };

  it("ubah status tanpa catatan mempertahankan catatan lama", async () => {
    client.rpc.mockResolvedValue({ data: { id: ID, status: "ACCEPTED" }, error: null });
    expect(await reviewRegistrationAction({ registration_id: ID, status: "ACCEPTED" })).toEqual({
      ok: true,
      data: null,
    });
    expect(client.rpc).toHaveBeenCalledWith("admin_review_registration", {
      p_registration_id: ID,
      p_status: "ACCEPTED",
      p_admin_notes: undefined,
    });
    expect(serverClient).toHaveBeenCalledWith(true);
    expect(revalidatePath).toHaveBeenCalledWith("/admin/registrations", "layout");
  });

  it("konversi meneruskan penempatan dan me-refresh modul", async () => {
    client.rpc.mockResolvedValue({ data: { member_id: MEMBER }, error: null });
    expect(await convertRegistrationAction(convertInput)).toEqual({ ok: true, data: null });
    expect(client.rpc).toHaveBeenCalledWith("admin_convert_registration_to_member", {
      p_registration_id: ID,
      p_organization_period_id: PERIOD,
      p_position_id: STAFF,
      p_start_date: "2026-12-16",
      p_department_id: WEB,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/registrations", "layout");
  });

  it("sesi bukan admin ditolak sebelum validasi dan RPC", async () => {
    requireAdmin.mockRejectedValue(new AppError("FORBIDDEN"));
    for (const result of [await reviewRegistrationAction({}), await convertRegistrationAction({})])
      expect(result).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("input tidak valid ditolak tanpa RPC", async () => {
    expect(await reviewRegistrationAction({ registration_id: ID, status: "DELETED" })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
    expect(await convertRegistrationAction({ ...convertInput, start_date: "16/12/2026" })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("transisi yang ditolak database menjadi pesan aman", async () => {
    client.rpc.mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "Transisi status REJECTED ke ACCEPTED tidak diizinkan" },
    });
    const result = await reviewRegistrationAction({ registration_id: ID, status: "ACCEPTED" });
    expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(JSON.stringify(result)).not.toContain("Transisi status");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("/admin/registrations", () => {
  it("menampilkan kolom listing dan tautan detail", async () => {
    const html = await renderList();
    expect(html).toMatch(/<h1[^>]*>Pendaftaran<\/h1>/);
    expect(html).toContain(`href="/admin/registrations/${ID}"`);
    for (const text of ["Nadia Contoh", "MOCK-001", "Informatika", "2025", "Web Development", "Baru masuk", "2 Des 2026"])
      expect(html).toContain(text);
    expect(html).not.toContain("tahap integrasi berikutnya");
  });

  it("meneruskan filter, pencarian, dan halaman dari URL ke backend", async () => {
    await renderList({ status: "UNDER_REVIEW", search: " nadia  contoh ", page: "2" });
    expect(backend.listAdminRegistrations).toHaveBeenCalledWith(client, {
      status: "UNDER_REVIEW",
      search: "nadia contoh",
      page: 2,
    });
  });

  it("status asing di URL diabaikan", async () => {
    await renderList({ status: "DELETED" });
    expect(backend.listAdminRegistrations).toHaveBeenCalledWith(client, {
      status: undefined,
      search: undefined,
      page: 1,
    });
  });

  it("tab dan pagination mempertahankan filter lain", async () => {
    backend.listAdminRegistrations.mockResolvedValue(
      paged([row()], { page: 2, total_items: 45, total_pages: 3 }),
    );
    const html = await renderList({ status: "SUBMITTED", search: "nadia", page: "2" });
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/admin\/registrations\?status=SUBMITTED&amp;search=nadia"/);
    expect(html).toContain('href="/admin/registrations?status=ACCEPTED&amp;search=nadia"');
    expect(html).toContain('href="/admin/registrations?status=SUBMITTED&amp;search=nadia&amp;page=3"');
    expect(html).toContain('href="/admin/registrations?status=SUBMITTED&amp;search=nadia"');
    expect(html).toContain("Menampilkan 21 sampai 21 dari 45 pendaftaran");
  });

  it("kosong tanpa filter berbeda dari filter tanpa hasil", async () => {
    backend.listAdminRegistrations.mockResolvedValue(paged([], { total_pages: 0 }));
    expect(await renderList()).toContain("Belum ada pendaftaran");
    const filtered = await renderList({ search: "tidak ada" });
    expect(filtered).toContain("Tidak ada yang cocok");
    expect(filtered).toMatch(/href="\/admin\/registrations"[^>]*>Hapus filter/);
  });

  it("pencarian satu karakter menjelaskan batas minimal", async () => {
    backend.listAdminRegistrations.mockRejectedValue(new AppError("VALIDATION_ERROR"));
    expect(await renderList({ search: "n" })).toContain("minimal 2 karakter");
  });

  it("halaman di luar total memberi jalan ke halaman pertama dengan filter yang sama", async () => {
    for (const code of ["NOT_FOUND", "VALIDATION_ERROR"] as const) {
      backend.listAdminRegistrations.mockRejectedValue(new AppError(code));
      const html = await renderList({ status: "ACCEPTED", page: "99" });
      expect(html).toContain("Halaman ini tidak tersedia");
      expect(html).toMatch(/href="\/admin\/registrations\?status=ACCEPTED"[^>]*>Ke halaman pertama/);
    }
  });

  it("galat memuat tampil aman dan daftar tetap tampil bila hanya nama departemen yang gagal", async () => {
    backend.listAdminRegistrations.mockRejectedValue(new Error('relation "public.registrations" does not exist'));
    const failed = await renderList();
    expect(failed).toContain('role="alert"');
    expect(failed).not.toContain("relation");

    backend.listAdminRegistrations.mockResolvedValue(paged([row()]));
    backend.listDepartmentOptions.mockRejectedValue(new Error("timeout"));
    const html = await renderList();
    expect(html).toContain("Nadia Contoh");
    expect(html).toContain("Nama belum bisa dimuat");
  });
});

describe("/admin/registrations/[id]", () => {
  it("menampilkan identitas, kontak, jawaban, dan catatan admin", async () => {
    const html = await renderDetail();
    expect(html).toMatch(/<h1[^>]*>Nadia Contoh<\/h1>/);
    for (const text of [
      "MOCK-001",
      "Ilmu Komputer",
      'href="mailto:nadia@example.invalid"',
      'href="tel:+6281200000001"',
      "Ingin belajar.",
      "Web Development",
      "Catatan rahasia",
      "Tidak diisi",
    ])
      expect(html).toContain(text);
    expect(html).toMatch(/href="https:\/\/example\.invalid\/nadia"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
  });

  it("aksi mengikuti status dan form konversi tidak tampil sebelum diterima", async () => {
    const submitted = await renderDetail();
    expect(submitted).toContain("Mulai tinjau");
    expect(submitted).not.toMatch(/>Terima</);
    const review = await renderDetail(detail({ status: "UNDER_REVIEW" }));
    expect(review).toMatch(/>Terima</);
    expect(review).toContain('role="alertdialog"');
    expect(review).toContain("Tolak pendaftaran Nadia Contoh?");
    const rejected = await renderDetail(detail({ status: "REJECTED", rejected_at: "2026-12-03T01:00:00+00:00" }));
    expect(rejected).toContain("Ditolak 3 Des 2026");
    for (const html of [submitted, review, rejected]) {
      expect(html).toContain("<textarea");
      expect(html).not.toContain("Jadikan anggota");
    }
    expect(backend.listPlacementOptions).not.toHaveBeenCalled();
  });

  it("spasi di ujung catatan lama tidak dianggap perubahan yang belum disimpan", async () => {
    const html = await renderDetail(detail({ status: "UNDER_REVIEW", admin_notes: "Catatan lama\n" }));
    expect(html).not.toContain("Simpan catatan dulu");
  });

  it("ACCEPTED yang belum dikonversi menampilkan form dengan departemen aktif saja", async () => {
    const html = await renderDetail(detail({ status: "ACCEPTED", preferred_department_id: OLD }));
    expect(html).toContain("Jadikan anggota");
    expect(html).toMatch(/<option value="[^"]*101" selected="">2026\/2027/);
    expect(html).toContain(`<option value="${WEB}">Web Development`);
    expect(html).not.toContain(`<option value="${OLD}"`);
    expect(html).toContain("Pilihan pendaftar: Departemen Lama");
  });

  it("pendaftaran yang sudah dikonversi terkunci", async () => {
    const html = await renderDetail(detail({ status: "ACCEPTED", converted_member_id: MEMBER }));
    expect(html).toContain("Sudah menjadi anggota");
    expect(html).toContain("Catatan rahasia");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("<form");
  });

  it("tanpa periode atau posisi yang bisa dipakai, form diganti penjelasan", async () => {
    backend.listPlacementOptions.mockResolvedValue({ ...PLACEMENT, periods: [] });
    const html = await renderDetail(detail({ status: "ACCEPTED" }));
    expect(html).toContain("Belum ada periode");
    expect(html).not.toContain("<select");
  });

  it("gagal memuat pilihan konversi tidak menghilangkan detail", async () => {
    backend.listPlacementOptions.mockRejectedValue(new Error("secret"));
    const html = await renderDetail(detail({ status: "ACCEPTED" }));
    expect(html).toContain("Catatan rahasia");
    expect(html).toContain("Pilihan penempatan belum bisa dimuat");
    expect(html).not.toContain("secret");
  });

  it("menampilkan notice yang dikenal dan mengabaikan yang asing", async () => {
    expect(await renderDetail(detail({ status: "ACCEPTED" }), { notice: "accepted" })).toContain(
      "Pendaftaran diterima.",
    );
    expect(await renderDetail(detail(), { notice: "<script>" })).not.toContain('role="status"');
  });

  it("id tidak dikenal menjadi 404 dan galat lain tampil aman", async () => {
    const render = () => RegistrationDetailPage({ params: Promise.resolve({ id: "x" }), searchParams: sp() });
    backend.getAdminRegistrationById.mockRejectedValue(new AppError("NOT_FOUND"));
    await expect(render()).rejects.toThrow("404");
    backend.getAdminRegistrationById.mockRejectedValue(new Error("connection string postgres://"));
    const html = renderToStaticMarkup(await render());
    expect(html).toContain('role="alert"');
    expect(html).not.toContain("postgres://");
  });
});
