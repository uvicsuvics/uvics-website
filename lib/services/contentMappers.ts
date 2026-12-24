import type { listPublicAchievements, listPublicCompetitions, listPublicProjects } from "@/lib/backend/content";
import type { Competition } from "@/types/competition";
import type { AchievementWithRelations, PortfolioTeamMember, ProjectWithRelations } from "@/types/portfolio";

// Baris proyeksi publik `lib/backend/content.ts` menjadi DTO `types/`. Field disebut satu per satu,
// supaya kolom baru di backend tidak ikut terkirim ke halaman publik tanpa sengaja.

// Tipe diambil dari fungsi daftar: fungsi detail memilih kolom yang sama, tetapi hasilnya terinferensi `never`.
type RowOf<List extends (...args: never[]) => Promise<{ items: unknown[] }>> = Awaited<ReturnType<List>>["items"][number];
type CompetitionRow = RowOf<typeof listPublicCompetitions>;
type AchievementRow = RowOf<typeof listPublicAchievements>;
type ProjectRow = RowOf<typeof listPublicProjects>;

// shortcut: `poster` dan `cover_image` berisi UUID upload intent, bukan URL, sehingga next/image akan
// melempar galat. Selalu null (ikon pengganti tampil) sampai #88 menyediakan URL media publik.
const PENDING_MEDIA = null;

/** Anggota tim tanpa id baris (tidak ada di proyeksi publik): diurutkan nama lalu peran, tanpa nama di akhir. */
function toMembers(
  parentId: string,
  rows: readonly { member_name: string | null; role: string | null }[],
): PortfolioTeamMember[] {
  return [...rows]
    .sort(
      (a, b) =>
        Number(a.member_name === null) - Number(b.member_name === null) ||
        (a.member_name ?? "").localeCompare(b.member_name ?? "", "id") ||
        (a.role ?? "").localeCompare(b.role ?? "", "id"),
    )
    .map((row, index) => ({ id: `${parentId}-${index}`, name: row.member_name, role: row.role }));
}

export function toCompetition(row: CompetitionRow): Competition {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    organizer: row.organizer,
    description: row.description,
    category: row.category,
    level: row.level,
    registrationDeadline: row.registration_deadline,
    competitionDate: row.competition_date,
    registrationUrl: row.registration_url,
    guidebookUrl: row.guidebook_url,
    poster: PENDING_MEDIA,
    teamSize: row.team_size,
    eligibility: row.eligibility,
    status: row.status,
    featured: row.featured,
  };
}

export function toAchievement(row: AchievementRow): AchievementWithRelations {
  return {
    achievement: {
      id: row.id,
      slug: row.slug,
      title: row.title,
      competitionName: row.competition_name,
      organizer: row.organizer,
      level: row.level,
      ranking: row.ranking,
      achievementDate: row.achievement_date,
      description: row.description,
      coverImage: PENDING_MEDIA,
      category: row.category,
      featured: row.featured,
    },
    members: toMembers(row.id, row.achievement_members),
    project: row.project,
  };
}

/** Prestasi terkait digabungkan service, karena backend tidak mengirimnya bersama project. */
export function toProject(row: ProjectRow): Omit<ProjectWithRelations, "achievements"> {
  return {
    project: {
      id: row.id,
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      description: row.description,
      category: row.category,
      coverImage: PENDING_MEDIA,
      projectUrl: row.project_url,
      repositoryUrl: row.repository_url,
      startDate: row.start_date,
      endDate: row.end_date,
      status: row.status,
      featured: row.featured,
    },
    members: toMembers(row.id, row.project_members),
  };
}
