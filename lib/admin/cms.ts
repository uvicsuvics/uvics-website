import { z } from "zod";
import { pageSchema, programSchema } from "@/lib/backend/cms";
import type { OperationResult } from "@/lib/backend/errors";
import { CONTENT_STATUSES, type ContentStatus } from "@/types/cms";

/** Kata benda modul untuk teks UI; huruf kecil, dikapitalisasi bila perlu. */
export type CmsNoun = "halaman" | "program" | "berita";
export type FailureError = Extract<
  OperationResult<never>,
  { ok: false }
>["error"];

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

// Pesan Indonesia per field; teks Zod dari server (Inggris) tidak pernah ditampilkan.
export const CMS_FIELD_MESSAGES: Record<string, string> = {
  title: "Judul wajib diisi, maksimal 255 karakter.",
  name: "Nama wajib diisi, maksimal 255 karakter.",
  slug: "Gunakan huruf kecil, angka, dan tanda hubung, misalnya tentang-kami.",
  meta_title: "Maksimal 255 karakter.",
  meta_description: "Maksimal 500 karakter.",
  short_description: "Maksimal 500 karakter.",
  excerpt: "Maksimal 500 karakter.",
  category: "Maksimal 100 karakter.",
  author: "Maksimal 255 karakter.",
  display_order: "Isi dengan bilangan bulat.",
  organization_name: "Wajib memuat huruf atau angka, maksimal 255 karakter.",
  website_title: "Wajib memuat huruf atau angka, maksimal 255 karakter.",
  default_meta_title: "Wajib memuat huruf atau angka, maksimal 255 karakter.",
  footer_text: "Wajib memuat huruf atau angka, maksimal 500 karakter.",
  address: "Wajib memuat huruf atau angka, maksimal 500 karakter.",
  default_meta_description:
    "Wajib memuat huruf atau angka, maksimal 500 karakter.",
  email: "Masukkan email yang valid, misalnya nama@domain.ac.id.",
  phone: "Awali dengan kode negara, misalnya +6281234567890, atau 08.",
  instagram_url: "Masukkan URL lengkap yang diawali https://, tanpa port.",
  linkedin_url: "Masukkan URL lengkap yang diawali https://, tanpa port.",
  github_url: "Masukkan URL lengkap yang diawali https://, tanpa port.",
  youtube_url: "Masukkan URL lengkap yang diawali https://, tanpa port.",
};
const FIELD_FALLBACK = "Periksa kembali isian ini.";
const SLUG_TAKEN = "Slug sudah dipakai. Pilih slug lain.";

/** Error map Zod untuk form admin CMS: satu pesan per field. */
export const cmsErrorMap: z.core.$ZodErrorMap = (issue) =>
  CMS_FIELD_MESSAGES[String(issue.path?.[0])] ?? FIELD_FALLBACK;

/**
 * Field form halaman: judul dan slug memakai skema backend; field opsional berupa string
 * (kosong menjadi null di `toPagePayload`). Status diubah lewat aksi terbit/arsip.
 */
export const pageFormSchema = z.object({
  title: pageSchema.shape.title,
  slug: pageSchema.shape.slug,
  content: z.string(),
  meta_title: z.string().max(255),
  meta_description: z.string().max(500),
});
export type PageFormValues = z.input<typeof pageFormSchema>;

/** Field form program: kolom yang ada (K2); `image` menunggu jalur media CMS (K3). */
export const programFormSchema = z.object({
  name: programSchema.shape.name,
  slug: programSchema.shape.slug,
  short_description: z.string().max(500),
  description: z.string(),
  display_order: z.number().int(),
});
export type ProgramFormValues = z.input<typeof programFormSchema>;

const orNull = (value: string) => value.trim() || null;

/** Saran slug dari judul: huruf kecil, tanpa diakritik, dipisah tanda hubung, maksimal 160 karakter. */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 160)
    .replace(/^-+|-+$/g, "");
}

/**
 * Nilai form dari halaman tersimpan atau payload `toPagePayload` (null menjadi "").
 * Dipakai untuk reset setelah simpan, karena update tanpa perubahan tidak mengganti `updated_at`.
 */
export function pageToForm(page?: {
  title: string;
  slug: string;
  content: string | null;
  meta_title: string | null;
  meta_description: string | null;
}): PageFormValues {
  return {
    title: page?.title ?? "",
    slug: page?.slug ?? "",
    content: page?.content ?? "",
    meta_title: page?.meta_title ?? "",
    meta_description: page?.meta_description ?? "",
  };
}

/** Nilai form dari program tersimpan atau payload `toProgramPayload` (null menjadi ""). */
export function programToForm(program?: {
  name: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  display_order: number;
}): ProgramFormValues {
  return {
    name: program?.name ?? "",
    slug: program?.slug ?? "",
    short_description: program?.short_description ?? "",
    description: program?.description ?? "",
    display_order: program?.display_order ?? 0,
  };
}

export function toPagePayload(values: PageFormValues) {
  return {
    title: values.title.trim(),
    slug: values.slug,
    content: values.content,
    meta_title: orNull(values.meta_title),
    meta_description: orNull(values.meta_description),
  };
}

export function toProgramPayload(values: ProgramFormValues) {
  return {
    name: values.name.trim(),
    slug: values.slug,
    short_description: orNull(values.short_description),
    description: values.description,
    display_order: values.display_order,
  };
}

export type StatusAction = {
  kind: "publish" | "archive";
  label: string;
  confirm?: {
    title: string;
    description: string;
    confirmLabel: string;
    tone: "primary" | "danger";
  };
};

/** Satu aksi status per status saat ini: DRAFT terbit, PUBLISHED arsip, ARCHIVED terbit ulang. */
export function statusAction(
  status: ContentStatus,
  noun: CmsNoun,
  title: string,
): StatusAction {
  if (status === "DRAFT") return { kind: "publish", label: "Terbitkan" };
  if (status === "PUBLISHED")
    return {
      kind: "archive",
      label: "Arsipkan",
      confirm: {
        title: `Arsipkan "${title}"?`,
        description: `${capitalize(noun)} tidak lagi tampil di website. Anda bisa menerbitkannya ulang kapan saja.`,
        confirmLabel: "Arsipkan",
        tone: "danger",
      },
    };
  return {
    kind: "publish",
    label: "Terbitkan ulang",
    confirm: {
      title: `Terbitkan ulang "${title}"?`,
      description: `${capitalize(noun)} akan tampil lagi di website.`,
      confirmLabel: "Terbitkan ulang",
      tone: "primary",
    },
  };
}

// Route publik per modul. Halaman CMS belum punya route publik per slug, jadi tidak ada tautan.
const PUBLIC_BASE: Partial<Record<CmsNoun, string>> = {
  program: "/programs",
  berita: "/news",
};

/** Alamat entri di website; hanya untuk entri Terbit pada modul yang punya route publik. */
export function cmsPublicHref(
  noun: CmsNoun,
  slug: string,
  status: ContentStatus,
): string | undefined {
  const base = PUBLIC_BASE[noun];
  return base && status === "PUBLISHED" ? `${base}/${slug}` : undefined;
}

const NOTICES = {
  created: (noun: CmsNoun) =>
    `${capitalize(noun)} berhasil dibuat sebagai Draf.`,
  saved: () => "Perubahan berhasil disimpan.",
  published: (noun: CmsNoun) => `${capitalize(noun)} berhasil diterbitkan.`,
  archived: (noun: CmsNoun) => `${capitalize(noun)} berhasil diarsipkan.`,
};
export type CmsNotice = keyof typeof NOTICES;
export const CMS_NOTICES = Object.keys(NOTICES) as CmsNotice[];

const NETWORK_FAILURE =
  "Gagal terhubung ke server. Periksa koneksi internet, lalu coba lagi.";

/**
 * Panggil Server Action dari komponen klien. Galat jaringan (fetch gagal, versi deploy berubah)
 * menjadi hasil gagal biasa agar tidak naik ke error boundary dan menghapus isian form.
 */
export async function callAction<T>(
  action: () => Promise<OperationResult<T>>,
): Promise<OperationResult<T>> {
  try {
    return await action();
  } catch {
    return {
      ok: false,
      error: { code: "SERVICE_UNAVAILABLE", message: NETWORK_FAILURE },
    };
  }
}

/** Pesan sukses dari parameter `notice`; nilai tak dikenal diabaikan. */
export function noticeMessage(
  notice: string | undefined,
  noun: CmsNoun,
): string | undefined {
  return notice && notice in NOTICES
    ? NOTICES[notice as CmsNotice](noun)
    : undefined;
}

type Listable = { title: string; slug: string; status: ContentStatus };

/** Batas baris daftar admin dari backend: `.limit(100)` di listAdminPages dan `limit 100` di read_admin_programs. */
export const CMS_LIST_LIMIT = 100;

// shortcut: filter dan hitungan status di memori atas hasil listAdmin* yang terpotong di CMS_LIST_LIMIT
// (CmsIndex memberi tanda saat batas tercapai); pindahkan ke query backend bila entri melewati batas itu.
export function filterCmsItems<T extends Listable>(
  items: readonly T[],
  { status, search }: { status?: ContentStatus; search?: string },
): T[] {
  const needle = search?.toLowerCase();
  return items.filter(
    (item) =>
      (!status || item.status === status) &&
      (!needle ||
        item.title.toLowerCase().includes(needle) ||
        item.slug.includes(needle)),
  );
}

export function countByStatus(
  items: readonly Listable[],
): Record<ContentStatus | "ALL", number> {
  const counts = { ALL: items.length } as Record<ContentStatus | "ALL", number>;
  for (const status of CONTENT_STATUSES)
    counts[status] = items.filter((item) => item.status === status).length;
  return counts;
}

export type FailureView<K extends string> =
  | { kind: "fields"; fields: Array<[K, string]> }
  | { kind: "banner"; message: string };

/**
 * Ubah hasil gagal Server Action menjadi galat field atau banner.
 * Slug duplikat datang dari #30 sebagai CONFLICT dengan `field_errors.slug`.
 */
export function cmsFailureView<K extends string>(
  error: FailureError,
  rendered: readonly K[],
): FailureView<K> {
  const fields = rendered
    .filter((name) => error.field_errors?.[name]?.length)
    .map((name): [K, string] => [
      name,
      error.code === "CONFLICT" && name === "slug"
        ? SLUG_TAKEN
        : (CMS_FIELD_MESSAGES[name] ?? FIELD_FALLBACK),
    ]);
  return fields.length
    ? { kind: "fields", fields }
    : { kind: "banner", message: error.message };
}
