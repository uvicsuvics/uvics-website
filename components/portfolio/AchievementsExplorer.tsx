import { SearchX } from 'lucide-react';
import { AchievementCard } from '@/components/portfolio/AchievementCard';
import { PortfolioFilter, type PortfolioFilterField } from '@/components/portfolio/PortfolioFilter';
import { toValueOptions } from '@/components/portfolio/portfolioLabels';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { CONTENT_LEVEL_LABELS, toOptions } from '@/lib/format/labels';
import type { Paginated } from '@/lib/services/query';
import { listHref } from '@/lib/utils';
import type { AchievementFilterOptions, AchievementFilters, AchievementWithRelations } from '@/types/portfolio';

const LIST_ID = 'semua-prestasi';

interface AchievementsExplorerProps {
  result: Paginated<AchievementWithRelations>;
  filters: AchievementFilters;
  options: AchievementFilterOptions;
}

/** Filter, grid, pagination, dan pesan tanpa hasil daftar prestasi; filter dan halaman hidup di URL. */
export function AchievementsExplorer({ result, filters, options }: AchievementsExplorerProps) {
  const { items, pagination } = result;
  const fields: PortfolioFilterField[] = [
    { id: 'year', label: 'Tahun', options: toValueOptions(options.years) },
    { id: 'level', label: 'Level Kompetisi', options: toOptions(CONTENT_LEVEL_LABELS) },
    { id: 'ranking', label: 'Ranking', options: toValueOptions(options.rankings) },
    ...(options.categories.length > 0
      ? [{ id: 'category', label: 'Kategori', options: toValueOptions(options.categories) }]
      : []),
  ];

  return (
    <section
      id={LIST_ID}
      aria-labelledby="all-achievements-heading"
      className="flex flex-col gap-6 mx-auto px-4 py-12 w-full max-w-7xl scroll-mt-20 sm:px-6 lg:px-8 lg:py-16"
    >
      <div className="flex flex-col gap-1">
        <h2 id="all-achievements-heading" className="font-heading text-2xl font-bold text-gray-900">
          Semua Prestasi
        </h2>
        <p className="text-sm text-gray-500">Telusuri berdasarkan tahun, level kompetisi, atau ranking.</p>
      </div>

      <PortfolioFilter
        fields={fields}
        values={{ ...filters }}
        totalResults={pagination.total_items}
        resultLabel="prestasi"
      />

      {items.length > 0 ? (
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ achievement, members }) => (
            <li key={achievement.id}>
              <AchievementCard achievement={achievement} members={members.map((member) => member.name)} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={SearchX}
          title="Prestasi tidak ditemukan"
          message="Belum ada prestasi untuk filter yang dipilih."
          action={
            <Button variant="outline" size="sm" href={`/achievements#${LIST_ID}`}>
              Reset filter
            </Button>
          }
        />
      )}

      <Pagination
        currentPage={pagination.page}
        totalPages={pagination.total_pages}
        getHref={(page) => `${listHref('/achievements', { ...filters, page })}#${LIST_ID}`}
        label="Navigasi halaman prestasi"
      />
    </section>
  );
}
