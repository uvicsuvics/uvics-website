import { cache } from "react";
import {
  getPublicAchievementBySlug,
  getPublicProjectBySlug,
  listPublicAchievements,
} from "@/lib/backend/content";
import { toAchievement, toProject } from "@/lib/services/contentMappers";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, orNull, paginate, type Paginated } from "@/lib/services/query";
import { uniqueSorted } from "@/lib/services/shared";
import { serverClient } from "@/lib/supabase/server";
import type {
  AchievementDetail,
  AchievementFilterOptions,
  AchievementQuery,
  AchievementWithRelations,
} from "@/types/portfolio";

const yearOf = (date: string) => date.slice(0, 4);

// shortcut: backend belum bisa menyaring tahun dan ranking, jadi semua prestasi terbit (maks 100) dibaca
// sekali per request lalu disaring dan dipotong di sini. Bila data melewati 100, pindahkan ke backend.
/** Semua prestasi terbit, terbaru lebih dulu. */
export const getAllAchievements = cache(async (): Promise<AchievementWithRelations[]> => {
  const { items } = await listPublicAchievements(await serverClient(), { page_size: MAX_PAGE_SIZE });
  return items.map(toAchievement);
});

/**
 * Daftar prestasi terbit dengan filter dan pagination, terbaru lebih dulu.
 * @throws AppError NOT_FOUND bila `page` melewati total halaman.
 */
export async function getAchievements(query: AchievementQuery = {}): Promise<Paginated<AchievementWithRelations>> {
  const { year, level, ranking, category, page = 1, page_size = DEFAULT_PAGE_SIZE } = query;
  const items = (await getAllAchievements()).filter(
    ({ achievement }) =>
      (year === undefined || yearOf(achievement.achievementDate) === year) &&
      (level === undefined || achievement.level === level) &&
      (ranking === undefined || achievement.ranking === ranking) &&
      (category === undefined || achievement.category === category),
  );
  return paginate(items, page, page_size);
}

/** Pilihan filter dari semua prestasi terbit; tahun terbaru lebih dulu. */
export async function getAchievementFilterOptions(): Promise<AchievementFilterOptions> {
  const achievements = (await getAllAchievements()).map(({ achievement }) => achievement);
  return {
    years: uniqueSorted(achievements.map(({ achievementDate }) => yearOf(achievementDate))).reverse(),
    rankings: uniqueSorted(achievements.map(({ ranking }) => ranking)),
    categories: uniqueSorted(achievements.map(({ category }) => category)),
  };
}

/** Dibungkus `cache` supaya `generateMetadata` dan page berbagi satu hasil per request. */
export const getAchievementBySlug = cache(async (slug: string): Promise<AchievementDetail | null> => {
  const client = await serverClient();
  const row = await orNull(getPublicAchievementBySlug(client, slug));
  if (!row) return null;
  const detail = toAchievement(row);
  // Relasi hanya membawa id, slug, dan judul; kartu project terkait butuh baris lengkapnya.
  const project = detail.project && (await orNull(getPublicProjectBySlug(client, detail.project.slug)));
  return { ...detail, project: project && toProject(project).project };
});

/** Prestasi lain dengan level atau tahun yang sama, terbaru lebih dulu. */
export async function getRelatedAchievements(slug: string, limit = 3): Promise<AchievementWithRelations[]> {
  const current = (await getAchievementBySlug(slug))?.achievement;
  if (!current) return [];
  return (await getAllAchievements())
    .filter(
      ({ achievement }) =>
        achievement.id !== current.id &&
        ((current.level !== null && achievement.level === current.level) ||
          yearOf(achievement.achievementDate) === yearOf(current.achievementDate)),
    )
    .slice(0, limit);
}
