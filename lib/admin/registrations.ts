import { z } from "zod";
import type { FailureError } from "@/lib/admin/cms";
import type {
  DepartmentOption,
  PlacementOptions,
  RegistrationReviewStatus,
} from "@/lib/backend/registration-review";
import { calendarDateSchema } from "@/lib/backend/validation";
import { formatDate } from "@/lib/format/date";

/** Sama dengan batas `admin_notes` di `reviewRegistrationInputSchema` dan constraint SQL. */
export const ADMIN_NOTES_MAX = 2000;

const NOTICES = {
  reviewing: "Pendaftaran mulai ditinjau.",
  accepted: "Pendaftaran diterima.",
  rejected: "Pendaftaran ditolak.",
  notes: "Catatan berhasil disimpan.",
  converted: "Pendaftar berhasil dijadikan anggota aktif.",
};
export type RegistrationNotice = keyof typeof NOTICES;
export const REGISTRATION_NOTICES = Object.keys(NOTICES) as RegistrationNotice[];
export const registrationNotice = (notice?: RegistrationNotice) => notice && NOTICES[notice];

type RegistrationState = { status: string; converted_member_id: string | null };

export interface ReviewStep {
  status: RegistrationReviewStatus;
  label: string;
  variant: "primary" | "danger";
  notice: RegistrationNotice;
  confirm?: { title: (name: string) => string; description: string; tone: "danger" };
}

const STEPS: Partial<Record<string, ReviewStep[]>> = {
  SUBMITTED: [
    { status: "UNDER_REVIEW", label: "Mulai tinjau", variant: "primary", notice: "reviewing" },
  ],
  UNDER_REVIEW: [
    { status: "ACCEPTED", label: "Terima", variant: "primary", notice: "accepted" },
    {
      status: "REJECTED",
      label: "Tolak",
      variant: "danger",
      notice: "rejected",
      confirm: {
        title: (name) => `Tolak pendaftaran ${name}?`,
        description:
          "Keputusan ini tidak bisa diubah lagi. Pendaftar masih boleh mengirim pendaftaran baru.",
        tone: "danger",
      },
    },
  ],
};

/** Perubahan status yang diterima RPC review dari status saat ini; status final tidak punya langkah. */
export const reviewSteps = ({ status }: RegistrationState): ReviewStep[] => STEPS[status] ?? [];

/** D12: hanya `ACCEPTED` yang belum menghasilkan member. */
export const isConvertible = ({ status, converted_member_id }: RegistrationState) =>
  status === "ACCEPTED" && !converted_member_id;

/** Nama departemen pilihan pendaftar; id tanpa pasangan berarti daftar departemen gagal dimuat. */
export function departmentName(departments: readonly DepartmentOption[], id: string | null): string {
  if (!id) return "Belum memilih";
  return departments.find((department) => department.id === id)?.name ?? "Nama belum bisa dimuat";
}

/** D24: hanya posisi inti dan advisor yang boleh tanpa departemen. */
export const needsDepartment = (level?: string) => level !== "CORE" && level !== "ADVISOR";

const DEPARTMENT_REQUIRED = "Posisi ini wajib memiliki departemen. Pilih departemennya.";

/**
 * Form konversi. Rentang tanggal dan departemen diperiksa di sini karena RPC menolaknya sebagai
 * CONFLICT umum yang tidak menyebut isian mana yang salah.
 */
export const conversionFormSchema = ({ periods, positions }: PlacementOptions) =>
  z
    .object({
      organization_period_id: z.string().min(1, "Pilih periode kepengurusan."),
      position_id: z.string().min(1, "Pilih posisi."),
      department_id: z.string(),
      start_date: z.string(),
    })
    .superRefine((values, ctx) => {
      const issue = (path: string, message: string) =>
        ctx.addIssue({ code: "custom", path: [path], message });
      const position = positions.find(({ id }) => id === values.position_id);
      if (position && needsDepartment(position.level) && !values.department_id)
        issue("department_id", DEPARTMENT_REQUIRED);

      const period = periods.find(({ id }) => id === values.organization_period_id);
      if (!calendarDateSchema.safeParse(values.start_date).success)
        issue("start_date", "Isi tanggal mulai.");
      else if (
        period &&
        (values.start_date < period.start_date || values.start_date > period.end_date)
      )
        issue("start_date", `Pilih tanggal dalam periode ini: ${periodRange(period)}.`);
    });
export type ConversionFormValues = z.infer<ReturnType<typeof conversionFormSchema>>;

export const periodRange = (period: { start_date: string; end_date: string }) =>
  `${formatDate(period.start_date)} sampai ${formatDate(period.end_date)}`;

/** Isi dialog konfirmasi: seluruh penempatan yang akan dibuat. */
export function conversionSummary(
  name: string,
  values: ConversionFormValues,
  { periods, positions }: PlacementOptions,
  departments: readonly DepartmentOption[],
): string {
  const position = positions.find(({ id }) => id === values.position_id)?.name;
  const period = periods.find(({ id }) => id === values.organization_period_id)?.name;
  const department = values.department_id
    ? `di ${departmentName(departments, values.department_id)}`
    : "tanpa departemen";
  return `${name} menjadi anggota aktif sebagai ${position} ${department}, periode ${period}, mulai ${formatDate(values.start_date)}. Setelah itu pendaftaran dan catatannya tidak bisa diubah lagi.`;
}

/** Galat konversi untuk UI; `field` terisi bila galat milik satu isian. */
export function conversionFailure(error: FailureError): {
  field?: "department_id";
  message: string;
} {
  if (error.field_errors?.department_id)
    return { field: "department_id", message: DEPARTMENT_REQUIRED };
  if (error.code === "CONFLICT" || error.code === "NOT_FOUND")
    return {
      message:
        "Pendaftar belum dijadikan anggota. NIM atau email ini mungkin sudah terdaftar sebagai anggota, atau data pendaftaran, periode, posisi, maupun departemen baru saja berubah. Muat ulang halaman, lalu periksa kembali.",
    };
  return { message: error.message };
}
