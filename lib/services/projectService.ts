import { cache } from "react";
import { getPublicProjectBySlug, listPublicProjects } from "@/lib/backend/content";
import { getAllAchievements } from "@/lib/services/achievementService";
import { toProject } from "@/lib/services/contentMappers";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, orNull, paginate, type Paginated } from "@/lib/services/query";
import { uniqueSorted } from "@/lib/services/shared";
import { serverClient } from "@/lib/supabase/server";
import type {
  Project,
  ProjectDetail,
  ProjectFilterOptions,
  ProjectQuery,
  ProjectWithRelations,
} from "@/types/portfolio";

/** Tahun project = tahun startDate, atau endDate bila startDate kosong; null bila keduanya kosong. */
function yearOf({ startDate, endDate }: Project): string | null {
  return (startDate ?? endDate)?.slice(0, 4) ?? null;
}

// shortcut: backend belum bisa menyaring tahun dan mengurutkan menurut start_date, jadi semua project terbit
// (maks 100) dibaca sekali per request lalu diolah di sini. Bila data melewati 100, pindahkan ke backend.
/** Semua project terbit, terbaru (startDate) lebih dulu; tanpa startDate di urutan akhir. */
export const getAllProjects = cache(async (): Promise<ProjectWithRelations[]> => {
  const { items } = await listPublicProjects(await serverClient(), { page_size: MAX_PAGE_SIZE });
  return items
    .map(toProject)
    .sort((a, b) => (b.project.startDate ?? "").localeCompare(a.project.startDate ?? ""));
});

/**
 * Daftar project terbit dengan filter dan pagination, terbaru lebih dulu.
 * @throws AppError NOT_FOUND bila `page` melewati total halaman.
 */
export async function getProjects(query: ProjectQuery = {}): Promise<Paginated<ProjectWithRelations>> {
  const { year, status, category, page = 1, page_size = DEFAULT_PAGE_SIZE } = query;
  const items = (await getAllProjects()).filter(
    ({ project }) =>
      (year === undefined || yearOf(project) === year) &&
      (status === undefined || project.status === status) &&
      (category === undefined || project.category === category),
  );
  return paginate(items, page, page_size);
}

/** Pilihan filter dari semua project terbit; tahun terbaru lebih dulu. */
export async function getProjectFilterOptions(): Promise<ProjectFilterOptions> {
  const projects = (await getAllProjects()).map(({ project }) => project);
  return {
    years: uniqueSorted(projects.map(yearOf)).reverse(),
    categories: uniqueSorted(projects.map(({ category }) => category)),
  };
}

/** Dibungkus `cache` supaya `generateMetadata` dan page berbagi satu hasil per request. */
export const getProjectBySlug = cache(async (slug: string): Promise<ProjectDetail | null> => {
  const row = await orNull(getPublicProjectBySlug(await serverClient(), slug));
  if (!row) return null;
  const detail = toProject(row);
  // Backend hanya mengirim relasi dari sisi prestasi.
  const achievements = (await getAllAchievements()).filter(({ project }) => project?.id === detail.project.id);
  return { ...detail, achievements };
});

/** Project lain dengan status yang sama lebih dulu, lalu sisanya; terbaru lebih dulu di tiap kelompok. */
export async function getRelatedProjects(slug: string, limit = 3): Promise<ProjectWithRelations[]> {
  const current = (await getProjectBySlug(slug))?.project;
  if (!current) return [];

  const others = (await getAllProjects()).filter(({ project }) => project.id !== current.id);
  const sameStatus = others.filter(({ project }) => project.status === current.status);
  const rest = others.filter(({ project }) => project.status !== current.status);
  return [...sameStatus, ...rest].slice(0, limit);
}
