/**
 * Data contoh untuk mode mock admin (ADMIN_MOCK_DATA=1, hanya `npm run dev`).
 * Bentuk baris mengikuti `types/database.ts`; kolom yang tidak dibaca halaman admin dihilangkan.
 */
import { UVICS_NEWS } from "@/data/mock/news";
import { UVICS_PROGRAMS } from "@/data/mock/programs";
import type { AdminPost } from "@/lib/admin/news";
import type { AuditLogRow } from "@/lib/backend/audit-logs";
import type { Tables } from "@/types/database";

/** UUID v4 deterministik agar URL edit stabil antar restart dev server. */
const id = (group: number, n: number) =>
  `00000000-0000-4000-8000-${String(group * 1000 + n).padStart(12, "0")}`;

/** Waktu ISO mundur `hours` jam dari 4 Des 2026 09.00 WITA. */
const at = (hours: number) =>
  new Date(Date.UTC(2026, 11, 4, 1) - hours * 3_600_000).toISOString();

export const MOCK_ADMIN: Pick<Tables<"admins">, "id" | "name"> = {
  id: id(1, 1),
  name: "Admin Mock UVICS",
};

const page = (
  n: number,
  title: string,
  slug: string,
  status: Tables<"pages">["status"],
  ageHours: number,
  content: string,
): Tables<"pages"> => ({
  id: id(2, n),
  title,
  slug,
  content,
  meta_title: n % 2 ? `${title} | UVICS` : null,
  meta_description: n % 2 ? `Ringkasan ${title.toLowerCase()} untuk mesin pencari.` : null,
  status,
  published_at: status === "DRAFT" ? null : at(ageHours - 2),
  created_at: at(ageHours),
  updated_at: at(ageHours - 4),
});

export const MOCK_PAGES: Tables<"pages">[] = [
  page(1, "Tentang UVICS", "tentang", "PUBLISHED", 900, "UVICS adalah organisasi mahasiswa Ilmu Komputer Universitas Klabat yang berfokus pada prestasi, kolaborasi, dan pengembangan karakter."),
  page(2, "Visi dan Misi", "visi-misi", "PUBLISHED", 850, "Visi: menjadi komunitas Ilmu Komputer yang unggul dalam prestasi dan karakter. Misi: membina, mendampingi, dan menghubungkan anggota."),
  page(3, "Panduan Lengkap Pendaftaran Anggota Baru UVICS Periode 2026/2027 untuk Mahasiswa Fakultas Ilmu Komputer", "panduan-lengkap-pendaftaran-anggota-baru-uvics-periode-2026-2027-fakultas-ilmu-komputer", "DRAFT", 30, "Langkah pendaftaran, berkas yang disiapkan, dan jadwal seleksi anggota baru."),
  page(4, "Kebijakan Privasi", "kebijakan-privasi", "DRAFT", 12, ""),
  page(5, "Kegiatan Dies Natalis 2025", "dies-natalis-2025", "ARCHIVED", 4000, "Rangkuman kegiatan Dies Natalis UVICS tahun 2025."),
  page(6, "Kontak dan Lokasi Sekretariat", "kontak", "PUBLISHED", 600, "Sekretariat UVICS berada di Gedung Fakultas Ilmu Komputer, Universitas Klabat, Airmadidi."),
];

const PROGRAM_STATUSES: Tables<"programs">["status"][] = ["PUBLISHED", "PUBLISHED", "DRAFT", "PUBLISHED", "ARCHIVED", "DRAFT"];

export const MOCK_PROGRAMS: Tables<"programs">[] = UVICS_PROGRAMS.slice(0, 6).map(
  (program, index) => ({
    id: id(3, index + 1),
    department_id: null,
    name: program.title,
    slug: program.slug,
    short_description: program.description,
    description: `${program.description} Program ini terbuka untuk seluruh anggota aktif UVICS.`,
    image: null,
    status: PROGRAM_STATUSES[index],
    // Dua program berurutan sama agar urutan sekunder (created_at) ikut teruji.
    display_order: [1, 2, 3, 3, 5, 10][index],
    created_at: at(2000 - index * 100),
    updated_at: at(200 - index * 10),
  }),
);

const NEWS_AUTHORS = ["Humas UVICS", "Departemen Web Development", "Sekretaris UVICS"];

/** Berita contoh: enam berita publik (data/mock/news, D22) ditambah draf dan arsip. */
export const MOCK_POSTS: AdminPost[] = [
  ...UVICS_NEWS.map((item, index): AdminPost => ({
    id: id(10, index + 1),
    title: item.title,
    slug: item.slug,
    excerpt: item.excerpt,
    content: item.content,
    thumbnail: null,
    category: item.category,
    author: NEWS_AUTHORS[index % NEWS_AUTHORS.length],
    status: "PUBLISHED",
    published_at: `${item.isoDate}T01:00:00.000Z`,
    created_at: `${item.isoDate}T00:00:00.000Z`,
    updated_at: at(48 + index * 160),
  })),
  {
    id: id(10, 7),
    title: "Contoh: Hasil Seleksi Anggota Baru Periode 2026/2027",
    slug: "contoh-hasil-seleksi-anggota-baru-2026-2027",
    excerpt: "Contoh ringkasan: daftar peserta yang lolos seleksi dan jadwal orientasi anggota baru.",
    content:
      "Contoh paragraf pembuka: pengumuman hasil seleksi anggota baru.\n\nContoh paragraf kedua: jadwal orientasi dan hal yang perlu disiapkan.",
    thumbnail: null,
    category: "Pengumuman",
    author: "Sekretaris UVICS",
    status: "DRAFT",
    published_at: null,
    created_at: at(30),
    updated_at: at(3),
  },
  {
    id: id(10, 8),
    title: "Contoh: Liputan Workshop Git dan GitHub untuk Pemula",
    slug: "contoh-liputan-workshop-git-github",
    excerpt: null,
    content: "",
    thumbnail: null,
    category: null,
    author: null,
    status: "DRAFT",
    published_at: null,
    created_at: at(20),
    updated_at: at(20),
  },
  {
    id: id(10, 9),
    title: "Contoh: Pendaftaran Lomba Gemastik 2025 Ditutup",
    slug: "contoh-pendaftaran-gemastik-2025-ditutup",
    excerpt: "Contoh ringkasan: pengumuman lama yang tidak lagi relevan dan diarsipkan.",
    content: "Contoh paragraf: pendaftaran tim UVICS untuk lomba ini sudah ditutup.",
    thumbnail: null,
    category: "Kompetisi",
    author: "Humas UVICS",
    status: "ARCHIVED",
    published_at: "2025-08-01T01:00:00.000Z",
    created_at: "2025-07-28T01:00:00.000Z",
    updated_at: at(2500),
  },
];

const SETTINGS: Record<string, Tables<"website_settings">["value"]> = {
  organization_name: "UVICS (Unklab Virtue In Computer Science)",
  website_title: "UVICS | Organisasi Mahasiswa Ilmu Komputer Universitas Klabat",
  footer_text: "UVICS, Fakultas Ilmu Komputer, Universitas Klabat.",
  email: "sekretariat@example.invalid",
  phone: "+6281234567890",
  address: "Jl. Arnold Mononutu, Airmadidi Bawah, Minahasa Utara, Sulawesi Utara 95371",
  instagram_url: "https://instagram.com/example",
  linkedin_url: "https://linkedin.com/company/example",
  github_url: "https://github.com/example",
  youtube_url: "https://youtube.com/@example",
  default_meta_title: "UVICS Universitas Klabat",
  default_meta_description: "Organisasi mahasiswa Ilmu Komputer Universitas Klabat: program, prestasi, dan pendaftaran anggota.",
  registration_open: true,
  maintenance_mode: false,
};

export const MOCK_SETTINGS: Tables<"website_settings">[] = Object.entries(SETTINGS).map(
  ([key, value], index) => ({ key, value, updated_at: at(48 + index), updated_by: MOCK_ADMIN.id }),
);

export const MOCK_MEMBERS: Pick<Tables<"members">, "id" | "status" | "deleted_at">[] = [
  ...Array.from({ length: 128 }, (_, n) => ({ id: id(4, n), status: "ACTIVE" as const, deleted_at: null })),
  ...Array.from({ length: 342 }, (_, n) => ({ id: id(5, n), status: "ALUMNI" as const, deleted_at: null })),
  { id: id(4, 999), status: "ACTIVE", deleted_at: at(10) },
];

export const MOCK_PERIODS: Pick<Tables<"organization_periods">, "id" | "name" | "start_date" | "end_date" | "status">[] = [
  { id: id(11, 1), name: "2025/2026", start_date: "2025-08-01", end_date: "2026-07-31", status: "ENDED" },
  { id: id(11, 2), name: "2026/2027", start_date: "2026-08-01", end_date: "2027-07-31", status: "ACTIVE" },
  { id: id(11, 3), name: "2027/2028", start_date: "2027-08-01", end_date: "2028-07-31", status: "UPCOMING" },
];

export const MOCK_POSITIONS: Pick<Tables<"positions">, "id" | "name" | "level" | "active" | "display_order">[] = [
  ["Advisor", "ADVISOR", true],
  ["President", "CORE", true],
  ["Secretary", "CORE", true],
  ["Koordinator Departemen", "COORDINATOR", true],
  ["Anggota", "MEMBER", true],
  ["Wakil Ketua (nonaktif)", "CORE", false],
].map(([name, level, active], n) => ({
  id: id(12, n),
  name: name as string,
  level: level as string,
  active: active as boolean,
  display_order: n,
}));

export const MOCK_DEPARTMENTS: Pick<Tables<"departments">, "id" | "name" | "active" | "display_order">[] = [
  ["Web Development", true],
  ["Data Science", true],
  ["UI/UX Design", true],
  ["Robotika (nonaktif)", false],
].map(([name, active], n) => ({
  id: id(13, n),
  name: name as string,
  active: active as boolean,
  display_order: n,
}));

const REGISTRANTS: [string, Tables<"registrations">["status"]][] = [
  ["Gabriella Theresia Wenas", "SUBMITTED"],
  ["Christopher Immanuel Pangemanan Rumengan", "UNDER_REVIEW"],
  ["Nadia Kalalo", "SUBMITTED"],
  ["Rafael Sumampouw", "ACCEPTED"],
  ["Josephine Mandagi", "REJECTED"],
  ["Kevin Lumowa", "UNDER_REVIEW"],
  ["Contoh Sudah Dikonversi", "ACCEPTED"],
  // Baris tambahan agar daftar melewati satu halaman (20 baris).
  ...Array.from({ length: 18 }, (_, n): [string, string] => [
    `Pendaftar Contoh ${n + 1}`,
    ["SUBMITTED", "UNDER_REVIEW", "ACCEPTED", "REJECTED"][n % 4],
  ]),
];

/** Pendaftar sintetis: NIM, email, dan telepon bukan milik siapa pun. */
export const MOCK_REGISTRATIONS: Tables<"registrations">[] = REGISTRANTS.map(([full_name, status], n) => {
  const submitted = at(n * 7 + 1);
  const decided = at(n * 7);
  // Baris kelipatan tiga tanpa jawaban opsional agar state "Tidak diisi" ikut teruji.
  const complete = n % 3 !== 2;
  return {
    id: id(6, n),
    full_name,
    nim: `MOCK-${String(n + 1).padStart(3, "0")}`,
    email: `pendaftar${n + 1}@example.invalid`,
    phone: `+62812000000${String(n + 1).padStart(2, "0")}`,
    faculty: "Fakultas Ilmu Komputer",
    study_program: n % 2 ? "Sistem Informasi" : "Informatika",
    batch: 2024 + (n % 3),
    preferred_department_id: complete ? MOCK_DEPARTMENTS[n % MOCK_DEPARTMENTS.length].id : null,
    skills: complete ? "React, TypeScript, dan dasar SQL" : null,
    experience: complete ? "Panitia seminar kampus dan proyek kelas pemrograman web." : null,
    motivation: complete
      ? "Saya ingin belajar membangun produk bersama tim.\n\nSaya juga ingin ikut lomba pemrograman dan membantu kegiatan belajar bersama."
      : null,
    portfolio_url: complete ? `https://example.invalid/portofolio/pendaftar-${n + 1}` : null,
    photo: null,
    status,
    admin_notes: status === "SUBMITTED" ? null : "Contoh catatan: wawancara dijadwalkan bersama koordinator.",
    consent_at: submitted,
    submitted_at: submitted,
    created_at: submitted,
    accepted_at: status === "ACCEPTED" ? decided : null,
    rejected_at: status === "REJECTED" ? decided : null,
    converted_member_id: full_name === "Contoh Sudah Dikonversi" ? id(4, 1) : null,
    updated_at: status === "SUBMITTED" ? submitted : decided,
  };
});

type Achievement = Pick<Tables<"achievements">, "id" | "title" | "ranking" | "achievement_date" | "publication_status">;
export const MOCK_ACHIEVEMENTS: Achievement[] = [
  ["Gemastik XIX Divisi Pengembangan Perangkat Lunak", "Juara 2", "2026-11-20", "PUBLISHED"],
  ["Hackathon Smart City Sulawesi Utara 2026", "Juara 1", "2026-10-28", "PUBLISHED"],
  ["Kompetisi Data Science Nasional Mahasiswa", "Finalis", "2026-09-15", "DRAFT"],
  ["UI/UX Design Challenge Antar Universitas Kawasan Timur Indonesia Tingkat Nasional", "Juara Harapan 1", "2026-08-02", "PUBLISHED"],
  ["Capture The Flag Regional Manado", "Juara 3", "2026-06-11", "ARCHIVED"],
  ["Lomba Karya Tulis Ilmiah Teknologi", "Juara 2", "2026-04-30", "PUBLISHED"],
].map(([title, ranking, achievement_date, publication_status], n) => ({
  id: id(7, n),
  title,
  ranking,
  achievement_date,
  publication_status: publication_status as Achievement["publication_status"],
}));

export const MOCK_COMPETITIONS: Pick<Tables<"competitions">, "id" | "status" | "publication_status">[] = [
  { id: id(8, 1), status: "OPEN", publication_status: "PUBLISHED" },
  { id: id(8, 2), status: "OPEN", publication_status: "PUBLISHED" },
  { id: id(8, 3), status: "OPEN", publication_status: "DRAFT" },
  { id: id(8, 4), status: "CLOSED", publication_status: "PUBLISHED" },
];

export const MOCK_AUDIT_LOGS = [
  {
    action: "PAGE_UPDATED",
    entity_type: "page",
    entity_id: id(2, 1),
    actor: MOCK_ADMIN.name,
    changed_fields: ["slug", "title"],
  },
  {
    action: "REGISTRATION_REVIEWED",
    entity_type: "registration",
    entity_id: id(6, 1),
    actor: "Sekretaris UVICS",
  },
  {
    action: "PROGRAM_PUBLISHED",
    entity_type: "program",
    entity_id: id(3, 1),
    actor: MOCK_ADMIN.name,
  },
  {
    action: "SETTING_UPDATED",
    entity_type: "website_settings",
    entity_id: null,
    actor: MOCK_ADMIN.name,
  },
  {
    action: "ADMIN_LOGIN",
    entity_type: "admin",
    entity_id: MOCK_ADMIN.id,
    actor: "Sekretaris UVICS",
  },
  { action: "MEDIA_COMPLETED", entity_type: "upload_intent", entity_id: id(14, 1), actor: null },
].map(
  ({ actor, changed_fields, ...entry }, n) =>
    ({
      ...entry,
      id: id(9, n),
      created_at: at(n * 12 + 8.5),
      changed_fields: changed_fields ?? [],
      actor: actor ? { name: actor } : null,
    }) satisfies AuditLogRow,
);
