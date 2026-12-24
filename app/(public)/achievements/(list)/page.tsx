import type { Metadata } from "next";
import { AchievementsExplorer } from "@/components/portfolio/AchievementsExplorer";
import { FeaturedAchievement } from "@/components/portfolio/FeaturedAchievement";
import { PageHero } from "@/components/sections/PageHero";
import { EmptyState } from "@/components/ui/EmptyState";
import type { PageHeroContent } from "@/data/mock/about";
import {
  getAchievementFilterOptions,
  getAchievements,
  getAllAchievements,
} from "@/lib/services/achievementService";
import { orNotFound, readEnum, readPage, type SearchParams } from "@/lib/services/query";
import { CONTENT_LEVELS } from "@/types/portfolio";

const description = "Capaian mahasiswa UVICS di kompetisi nasional dan internasional.";

export const metadata: Metadata = { title: "Prestasi | UVICS", description };

const HERO: PageHeroContent = {
  title: "Prestasi",
  titleHighlight: "UVICS",
  description,
  image: {
    src: "/images/img/foto-8.webp",
    alt: "Anggota UVICS berkaus biru berfoto bersama di pantai dengan pohon kelapa dan gazebo",
  },
};

const PAGE_SIZE = 6;

interface AchievementsPageProps {
  searchParams: Promise<SearchParams>;
}

// loading.tsx ada di route group (list) supaya tidak membungkus /achievements/[slug]: slug tak dikenal tetap HTTP 404.
export default async function AchievementsPage({ searchParams }: AchievementsPageProps) {
  const params = await searchParams;
  const [items, options] = await Promise.all([getAllAchievements(), getAchievementFilterOptions()]);
  const filters = {
    year: readEnum(params, "year", options.years),
    level: readEnum(params, "level", CONTENT_LEVELS),
    ranking: readEnum(params, "ranking", options.rankings),
    category: readEnum(params, "category", options.categories),
  };
  const result = await orNotFound(getAchievements({ ...filters, page: readPage(params), page_size: PAGE_SIZE }));

  if (items.length === 0) {
    return (
      <div>
        <PageHero hero={HERO} />
        <div className="mx-auto px-4 py-12 w-full max-w-7xl sm:px-6 lg:px-8">
          <EmptyState message="Belum ada prestasi yang tersedia saat ini." />
        </div>
      </div>
    );
  }

  // Daftar terurut terbaru, jadi tanpa penanda unggulan yang terbaru disorot.
  const featured = items.find(({ achievement }) => achievement.featured) ?? items[0];
  const nationalPlus = items.filter(
    ({ achievement }) => achievement.level === "NASIONAL" || achievement.level === "INTERNASIONAL",
  ).length;

  const stats = [
    { label: "Total Prestasi", value: items.length },
    { label: "Tingkat Nasional & Internasional", value: nationalPlus },
  ];

  return (
    <div>
      <PageHero hero={HERO} />

      <section
        aria-label="Statistik prestasi"
        className="mx-auto px-4 -mt-8 w-full max-w-7xl relative sm:px-6 lg:px-8"
      >
        <dl className="grid grid-cols-1 gap-px overflow-hidden bg-gray-200 rounded-xl border border-gray-200 shadow-md sm:grid-cols-2">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col gap-1 px-6 py-5 bg-white">
              <dt className="order-2 text-sm text-gray-600">{stat.label}</dt>
              <dd className="order-1 font-heading text-3xl font-bold text-primary">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-labelledby="featured-achievement-heading"
        className="flex flex-col gap-6 mx-auto px-4 pt-12 w-full max-w-7xl sm:px-6 lg:px-8 lg:pt-16"
      >
        <h2 id="featured-achievement-heading" className="font-heading text-2xl font-bold text-gray-900">
          Prestasi Unggulan
        </h2>
        <FeaturedAchievement achievement={featured.achievement} />
      </section>

      <AchievementsExplorer result={result} filters={filters} options={options} />
    </div>
  );
}
