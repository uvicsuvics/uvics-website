import { SearchX } from 'lucide-react';
import { PortfolioFilter, type PortfolioFilterField } from '@/components/portfolio/PortfolioFilter';
import { ProjectCard } from '@/components/portfolio/ProjectCard';
import { toValueOptions } from '@/components/portfolio/portfolioLabels';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { PROJECT_STATUS_LABELS, toOptions } from '@/lib/format/labels';
import type { Paginated } from '@/lib/services/query';
import { listHref } from '@/lib/utils';
import type { ProjectFilterOptions, ProjectFilters, ProjectWithRelations } from '@/types/portfolio';

const LIST_ID = 'semua-project';

interface ProjectsExplorerProps {
  result: Paginated<ProjectWithRelations>;
  filters: ProjectFilters;
  options: ProjectFilterOptions;
}

/** Filter, grid, pagination, dan pesan tanpa hasil daftar project; filter dan halaman hidup di URL. */
export function ProjectsExplorer({ result, filters, options }: ProjectsExplorerProps) {
  const { items, pagination } = result;
  const fields: PortfolioFilterField[] = [
    { id: 'year', label: 'Tahun', options: toValueOptions(options.years) },
    { id: 'status', label: 'Status', options: toOptions(PROJECT_STATUS_LABELS) },
    ...(options.categories.length > 0
      ? [{ id: 'category', label: 'Kategori', options: toValueOptions(options.categories) }]
      : []),
  ];

  return (
    <section
      id={LIST_ID}
      aria-labelledby="all-projects-heading"
      className="flex flex-col gap-6 mx-auto px-4 py-12 w-full max-w-7xl scroll-mt-20 sm:px-6 lg:px-8 lg:py-16"
    >
      <div className="flex flex-col gap-1">
        <h2 id="all-projects-heading" className="font-heading text-2xl font-bold text-gray-900">
          Semua Project
        </h2>
        <p className="text-sm text-gray-500">Telusuri karya UVICS berdasarkan tahun atau status.</p>
      </div>

      <PortfolioFilter
        fields={fields}
        values={{ ...filters }}
        totalResults={pagination.total_items}
        resultLabel="project"
      />

      {items.length > 0 ? (
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ project }) => (
            <li key={project.id}>
              <ProjectCard project={project} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={SearchX}
          title="Project tidak ditemukan"
          message="Belum ada project untuk filter yang dipilih."
          action={
            <Button variant="outline" size="sm" href={`/projects#${LIST_ID}`}>
              Reset filter
            </Button>
          }
        />
      )}

      <Pagination
        currentPage={pagination.page}
        totalPages={pagination.total_pages}
        getHref={(page) => `${listHref('/projects', { ...filters, page })}#${LIST_ID}`}
        label="Navigasi halaman project"
      />
    </section>
  );
}
