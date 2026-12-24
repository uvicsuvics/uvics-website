import type { RegistrationReviewStatus } from '@/lib/backend/registration-review';
import type { ContentStatus } from '@/types/cms';
import type { CompetitionStatus } from '@/types/competition';
import type { EventStatus } from '@/types/event';
import type { ContentLevel, ProjectStatus } from '@/types/portfolio';

// Urutan key mengikuti Constants.public.Enums karena menjadi urutan opsi filter.
export const CONTENT_LEVEL_LABELS: Record<ContentLevel, string> = {
  INTERNAL: 'Internal',
  REGIONAL: 'Regional',
  NASIONAL: 'Nasional',
  INTERNASIONAL: 'Internasional',
};

export const COMPETITION_STATUS_LABELS: Record<CompetitionStatus, string> = {
  UPCOMING: 'Segera Dibuka',
  OPEN: 'Pendaftaran Dibuka',
  CLOSED: 'Pendaftaran Ditutup',
  ONGOING: 'Sedang Berlangsung',
  FINISHED: 'Selesai',
};

/** Teks area pendaftaran di detail kompetisi (D46); hanya OPEN yang berupa tautan. */
export const COMPETITION_REGISTRATION_LABELS: Record<CompetitionStatus, string> = {
  UPCOMING: 'Pendaftaran Belum Dibuka',
  OPEN: 'Daftar Sekarang',
  CLOSED: 'Pendaftaran Ditutup',
  ONGOING: 'Pendaftaran Ditutup',
  FINISHED: 'Pendaftaran Ditutup',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  PLANNED: 'Direncanakan',
  ONGOING: 'Berjalan',
  COMPLETED: 'Selesai',
  ARCHIVED: 'Diarsipkan',
};

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  DRAFT: 'Draf',
  PUBLISHED: 'Terbit',
  ARCHIVED: 'Diarsipkan',
};

export const REGISTRATION_STATUS_LABELS: Record<RegistrationReviewStatus, string> = {
  SUBMITTED: 'Baru masuk',
  UNDER_REVIEW: 'Sedang ditinjau',
  ACCEPTED: 'Diterima',
  REJECTED: 'Ditolak',
};

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  UPCOMING: 'Akan Datang',
  ONGOING: 'Sedang Berlangsung',
  FINISHED: 'Selesai',
  CANCELLED: 'Dibatalkan',
};

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  achievement: 'Prestasi',
  admin: 'Admin',
  competition: 'Kompetisi',
  department: 'Departemen',
  event: 'Event',
  member: 'Anggota',
  membership_history: 'Penempatan anggota',
  organization_period: 'Periode organisasi',
  page: 'Halaman',
  position: 'Posisi',
  post: 'Berita',
  program: 'Program',
  project: 'Project',
  registration: 'Pendaftaran',
  upload_intent: 'Media',
  website_settings: 'Pengaturan website',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  ACHIEVEMENT_CREATED: 'Membuat prestasi',
  ACHIEVEMENT_UPDATED: 'Memperbarui prestasi',
  ACHIEVEMENT_DELETED: 'Menghapus prestasi',
  ACHIEVEMENT_PUBLISHED: 'Menerbitkan prestasi',
  ACHIEVEMENT_ARCHIVED: 'Mengarsipkan prestasi',
  ADMIN_LOGIN: 'Masuk ke dashboard admin',
  COMPETITION_CREATED: 'Membuat kompetisi',
  COMPETITION_UPDATED: 'Memperbarui kompetisi',
  COMPETITION_DELETED: 'Menghapus kompetisi',
  COMPETITION_PUBLISHED: 'Menerbitkan kompetisi',
  COMPETITION_ARCHIVED: 'Mengarsipkan kompetisi',
  DEPARTMENT_CREATED: 'Membuat departemen',
  DEPARTMENT_UPDATED: 'Memperbarui departemen',
  DEPARTMENT_DELETED: 'Menghapus departemen',
  EVENT_CREATED: 'Membuat event',
  EVENT_UPDATED: 'Memperbarui event',
  EVENT_PUBLISHED: 'Menerbitkan event',
  EVENT_ARCHIVED: 'Mengarsipkan event',
  MEMBER_SOFT_DELETED: 'Menghapus data anggota',
  MEMBERSHIP_HISTORY_CREATED: 'Menempatkan anggota',
  MEMBERSHIP_HISTORY_ENDED: 'Mengakhiri penempatan anggota',
  ORGANIZATION_PERIOD_CREATED: 'Membuat periode organisasi',
  ORGANIZATION_PERIOD_UPDATED: 'Memperbarui periode organisasi',
  ORGANIZATION_PERIOD_DELETED: 'Menghapus periode organisasi',
  ORGANIZATION_PERIOD_ACTIVATED: 'Mengaktifkan periode organisasi',
  ORGANIZATION_PERIOD_ENDED: 'Mengakhiri periode organisasi',
  PAGE_CREATED: 'Membuat halaman',
  PAGE_UPDATED: 'Memperbarui halaman',
  PAGE_PUBLISHED: 'Menerbitkan halaman',
  PAGE_ARCHIVED: 'Mengarsipkan halaman',
  POSITION_CREATED: 'Membuat posisi',
  POSITION_UPDATED: 'Memperbarui posisi',
  POSITION_DELETED: 'Menghapus posisi',
  POST_CREATED: 'Membuat berita',
  POST_UPDATED: 'Memperbarui berita',
  POST_PUBLISHED: 'Menerbitkan berita',
  POST_ARCHIVED: 'Mengarsipkan berita',
  PROGRAM_CREATED: 'Membuat program',
  PROGRAM_UPDATED: 'Memperbarui program',
  PROGRAM_PUBLISHED: 'Menerbitkan program',
  PROGRAM_ARCHIVED: 'Mengarsipkan program',
  PROJECT_CREATED: 'Membuat project',
  PROJECT_UPDATED: 'Memperbarui project',
  PROJECT_DELETED: 'Menghapus project',
  PROJECT_PUBLISHED: 'Menerbitkan project',
  PROJECT_ARCHIVED: 'Mengarsipkan project',
  REGISTRATION_REVIEWED: 'Meninjau pendaftaran',
  APPLICANT_CONVERTED: 'Mengonversi pendaftar menjadi anggota',
  MEDIA_COMPLETED: 'Mengunggah media',
  MEDIA_PUBLISHED: 'Memublikasikan media',
  SETTING_UPDATED: 'Memperbarui pengaturan website',
};

/** Ubah record label menjadi opsi filter dengan urutan key yang sama. */
export function toOptions<T extends string>(labels: Record<T, string>): { value: T; label: string }[] {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}
