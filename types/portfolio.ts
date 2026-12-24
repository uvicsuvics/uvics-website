import { Constants, type Enums } from '@/types/database';

// DTO publik portfolio: hasil mapper `lib/services/contentMappers.ts` dari proyeksi `lib/backend/content.ts`.

export type ContentLevel = Enums<'content_level'>;

/** Kode level yang valid, dipakai UI tanpa mengimpor `@/types/database`. */
export const CONTENT_LEVELS = Constants.public.Enums.content_level;

export type ProjectStatus = Enums<'project_status'>;

/** Kode status project yang valid, dipakai UI tanpa mengimpor `@/types/database`. */
export const PROJECT_STATUSES = Constants.public.Enums.project_status;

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

/** Filter URL `/achievements`; nilai kosong berarti "Semua". */
export interface AchievementFilters {
  year?: string;
  level?: ContentLevel;
  ranking?: string;
  category?: string;
}

export interface AchievementQuery extends AchievementFilters {
  page?: number;
  page_size?: number;
}

/** Pilihan filter yang disusun dari data terbit. */
export interface AchievementFilterOptions {
  years: string[];
  rankings: string[];
  categories: string[];
}

/** Filter URL `/projects`; nilai kosong berarti "Semua". */
export interface ProjectFilters {
  year?: string;
  status?: ProjectStatus;
  category?: string;
}

export interface ProjectQuery extends ProjectFilters {
  page?: number;
  page_size?: number;
}

/** Pilihan filter yang disusun dari data terbit. */
export interface ProjectFilterOptions {
  years: string[];
  categories: string[];
}

export interface ProjectWithRelations {
  project: Project;
  members: PortfolioTeamMember[];
}

export interface ProjectDetail extends ProjectWithRelations {
  /** Prestasi yang relasi `project`-nya menunjuk project ini, terbaru lebih dulu. */
  achievements: AchievementWithRelations[];
}
