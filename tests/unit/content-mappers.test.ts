import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toAchievement, toCompetition, toProject } from "@/lib/services/contentMappers";

const MEDIA = "00000000-0000-4000-8000-000000000901";
const MEDIA_URL = `https://res.cloudinary.com/uvics-uji/image/upload/c_limit,w_1600,q_auto,f_auto/v1/uvics/published/${MEDIA}`;
const TIMESTAMPS = { created_at: "2026-01-01T00:00:00+00:00", updated_at: "2026-01-02T00:00:00+00:00" };
// Kolom yang tidak boleh lolos ke DTO publik walau suatu saat ikut terbaca (D02, D21, D40).
const PRIVATE = { publication_status: "PUBLISHED", project_id: "p-raw", member_id: "m-raw", certificate_file: "c-raw" };

const competitionRow: Parameters<typeof toCompetition>[0] = {
  ...TIMESTAMPS,
  id: "00000000-0000-4000-8000-000000001001",
  title: "Contoh: Lomba",
  slug: "contoh-lomba",
  organizer: "Penyelenggara",
  description: "Deskripsi",
  category: "Hackathon",
  level: "NASIONAL",
  registration_deadline: "2026-10-01",
  competition_date: "2026-11-01",
  registration_url: "https://example.com/daftar",
  guidebook_url: "https://example.com/panduan",
  poster: MEDIA,
  team_size: "3 orang",
  eligibility: "Mahasiswa aktif",
  status: "OPEN",
  featured: true,
};

const achievementRow: Parameters<typeof toAchievement>[0] = {
  ...TIMESTAMPS,
  id: "00000000-0000-4000-8000-000000003001",
  title: "Contoh: Juara 1",
  slug: "contoh-juara-1",
  competition_name: "Lomba Contoh",
  organizer: "Penyelenggara",
  level: "INTERNASIONAL",
  ranking: "Juara 1",
  achievement_date: "2026-08-14",
  description: "Deskripsi",
  cover_image: MEDIA,
  featured: true,
  category: "Hackathon",
  achievement_members: [],
  project: { id: "00000000-0000-4000-8000-000000002001", slug: "contoh-project", title: "Contoh: Project" },
};

const projectRow: Parameters<typeof toProject>[0] = {
  ...TIMESTAMPS,
  id: "00000000-0000-4000-8000-000000002001",
  title: "Contoh: Project",
  slug: "contoh-project",
  summary: "Ringkasan",
  description: "Deskripsi",
  category: "Aplikasi Web",
  cover_image: MEDIA,
  project_url: "https://example.com/demo",
  repository_url: "https://example.com/repo",
  start_date: "2026-01-01",
  end_date: "2026-02-01",
  status: "COMPLETED",
  featured: true,
  project_members: [],
};

beforeEach(() => vi.stubEnv("CLOUDINARY_CLOUD_NAME", "uvics-uji"));
afterEach(() => vi.unstubAllEnvs());

// `toEqual` atas objek utuh: field tambahan atau yang hilang sama-sama menggagalkan tes.
describe("mapper konten publik", () => {
  it("toCompetition memetakan setiap field; referensi media menjadi URL publik (#88)", () => {
    expect(toCompetition({ ...competitionRow, ...PRIVATE })).toEqual({
      id: competitionRow.id,
      slug: "contoh-lomba",
      title: "Contoh: Lomba",
      organizer: "Penyelenggara",
      description: "Deskripsi",
      category: "Hackathon",
      level: "NASIONAL",
      registrationDeadline: "2026-10-01",
      competitionDate: "2026-11-01",
      registrationUrl: "https://example.com/daftar",
      guidebookUrl: "https://example.com/panduan",
      poster: MEDIA_URL,
      teamSize: "3 orang",
      eligibility: "Mahasiswa aktif",
      status: "OPEN",
      featured: true,
    });
  });

  it("toAchievement memetakan setiap field dan relasi project ringkas", () => {
    expect(toAchievement({ ...achievementRow, ...PRIVATE })).toEqual({
      achievement: {
        id: achievementRow.id,
        slug: "contoh-juara-1",
        title: "Contoh: Juara 1",
        competitionName: "Lomba Contoh",
        organizer: "Penyelenggara",
        level: "INTERNASIONAL",
        ranking: "Juara 1",
        achievementDate: "2026-08-14",
        description: "Deskripsi",
        coverImage: MEDIA_URL,
        category: "Hackathon",
        featured: true,
      },
      members: [],
      project: { id: projectRow.id, slug: "contoh-project", title: "Contoh: Project" },
    });
  });

  it("toProject memetakan setiap field", () => {
    expect(toProject({ ...projectRow, ...PRIVATE })).toEqual({
      project: {
        id: projectRow.id,
        slug: "contoh-project",
        title: "Contoh: Project",
        summary: "Ringkasan",
        description: "Deskripsi",
        category: "Aplikasi Web",
        coverImage: MEDIA_URL,
        projectUrl: "https://example.com/demo",
        repositoryUrl: "https://example.com/repo",
        startDate: "2026-01-01",
        endDate: "2026-02-01",
        status: "COMPLETED",
        featured: true,
      },
      members: [],
    });
  });

  it("mempertahankan null pada setiap field nullable", () => {
    const competition = toCompetition({
      ...competitionRow,
      category: null, level: null, registration_deadline: null, competition_date: null, registration_url: null,
      guidebook_url: null, poster: null, team_size: null, eligibility: null,
    });
    expect(Object.entries(competition).filter(([, value]) => value === null).map(([key]) => key).sort()).toEqual([
      "category", "competitionDate", "eligibility", "guidebookUrl", "level", "poster", "registrationDeadline",
      "registrationUrl", "teamSize",
    ]);

    const { achievement, project } = toAchievement({
      ...achievementRow, organizer: null, level: null, cover_image: null, category: null, project: null,
    });
    expect(project).toBeNull();
    expect(Object.entries(achievement).filter(([, value]) => value === null).map(([key]) => key).sort()).toEqual([
      "category", "coverImage", "level", "organizer",
    ]);

    const empty = toProject({
      ...projectRow, category: null, cover_image: null, project_url: null, repository_url: null, start_date: null, end_date: null,
    }).project;
    expect(Object.entries(empty).filter(([, value]) => value === null).map(([key]) => key).sort()).toEqual([
      "category", "coverImage", "endDate", "projectUrl", "repositoryUrl", "startDate",
    ]);
  });

  it("tanpa nama cloud, gambar menjadi null supaya ikon pengganti tampil", () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", undefined);
    expect(toCompetition(competitionRow).poster).toBeNull();
    expect(toAchievement(achievementRow).achievement.coverImage).toBeNull();
    expect(toProject(projectRow).project.coverImage).toBeNull();
  });

  it("kategori kompetisi berupa teks kosong (lolos skema backend) dianggap tidak ada", () => {
    expect(toCompetition({ ...competitionRow, category: "" }).category).toBeNull();
  });

  it("anggota: urutan sama untuk urutan baris apa pun, kunci unik, tanpa nama tetap ada di akhir", () => {
    const rows = [
      { member_name: null, role: "Backend Engineer" },
      { member_name: "Citra", role: null },
      { member_name: "Andi", role: "Ketua Tim" },
      { member_name: null, role: null },
      { member_name: "Andi", role: "Anggota" },
    ];
    const expected = [
      { name: "Andi", role: "Anggota" },
      { name: "Andi", role: "Ketua Tim" },
      { name: "Citra", role: null },
      { name: null, role: null },
      { name: null, role: "Backend Engineer" },
    ].map((member, index) => ({ id: `${achievementRow.id}-${index}`, ...member }));

    // Embed PostgREST tidak menjamin urutan baris.
    for (const achievement_members of [rows, [...rows].reverse()]) {
      expect(toAchievement({ ...achievementRow, achievement_members }).members).toEqual(expected);
    }
    const project = toProject({ ...projectRow, project_members: rows.map((row) => ({ ...row, ...PRIVATE })) });
    expect(project.members.map(({ id }) => id)).toEqual(rows.map((_, index) => `${projectRow.id}-${index}`));
    expect(JSON.stringify(project)).not.toMatch(/raw|member_id|publication_status/);
  });
});
