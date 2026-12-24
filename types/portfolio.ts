import { Constants, type Enums } from '@/types/database';

// Bentuk data portfolio mengikuti tabel `achievements`, `projects`, `achievement_members`,
// dan `project_members` (supabase/migrations/20261004080000_content_foundation.sql),
// supaya mock bisa diganti data Supabase tanpa mengubah pemanggil.

export type ContentLevel = Enums<'content_level'>;

/** Kode level yang valid, dipakai UI tanpa mengimpor `@/types/database`. */
export const CONTENT_LEVELS = Constants.public.Enums.content_level;

export type ProjectStatus = Enums<'project_status'>;

export interface Achievement {
  id: string;
  slug: string;
  title: string;
  competitionName: string;
  organizer: string | null;
  level: ContentLevel | null;
  ranking: string;
  /** ISO date (YYYY-MM-DD). */
  achievementDate: string;
  description: string;
  coverImage: string | null;
  category: string | null;
  featured: boolean;
}

export interface Project {
  id: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  category: string | null;
  coverImage: string | null;
  projectUrl: string | null;
  repositoryUrl: string | null;
  /** ISO date (YYYY-MM-DD). */
  startDate: string | null;
  endDate: string | null;
  status: ProjectStatus;
  featured: boolean;
}

/**
 * Peserta yang tertaut ke prestasi atau project (D18): member terdaftar lewat `memberId`,
 * peserta non-member lewat `memberName`. Minimal salah satu terisi.
 */
interface Participation {
  id: string;
  memberId: string | null;
  memberName: string | null;
  role: string | null;
}

export interface AchievementMember extends Participation {
  achievementId: string;
}

export interface ProjectMember extends Participation {
  projectId: string;
}

/**
 * Anggota tim yang sudah digabung oleh service dari baris `achievement_members` atau `project_members`.
 * `name: null` berarti member tertaut tanpa proyeksi nama publik (kontrak #11, D02).
 * Sengaja tanpa `memberId`: objek ini sampai ke komponen client dan payload RSC publik (D21).
 */
export interface PortfolioTeamMember {
  id: string;
  name: string | null;
  role: string | null;
}

/** Relasi ringkas prestasi ke project terbit (RPC `read_public_achievement_projects`, D40). */
export type ProjectReference = Pick<Project, 'id' | 'slug' | 'title'>;

export interface AchievementWithRelations {
  achievement: Achievement;
  members: PortfolioTeamMember[];
  project: ProjectReference | null;
}

/** Detail prestasi: project terkait lengkap untuk `ProjectCard`. */
export interface AchievementDetail extends AchievementWithRelations {
  project: Project | null;
}

export interface ProjectWithRelations {
  project: Project;
  members: PortfolioTeamMember[];
  /** Prestasi yang relasi `project`-nya menunjuk project ini, terbaru lebih dulu. */
  achievements: AchievementWithRelations[];
}
