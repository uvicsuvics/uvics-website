import type { Metadata } from "next";
import { ProjectCard } from "@/components/portfolio/ProjectCard";
import { ProjectsExplorer } from "@/components/portfolio/ProjectsExplorer";
import { PageHero } from "@/components/sections/PageHero";
import { EmptyState } from "@/components/ui/EmptyState";
import type { PageHeroContent } from "@/data/mock/about";
import { getAllProjects, getProjectFilterOptions, getProjects } from "@/lib/services/projectService";
import { orNotFound, readEnum, readPage, type SearchParams } from "@/lib/services/query";
import { PROJECT_STATUSES } from "@/types/portfolio";

const description = "Karya dan proyek teknologi yang dibangun anggota UVICS.";

export const metadata: Metadata = { title: "Project | UVICS", description };

const HERO: PageHeroContent = {
  title: "Project",
  titleHighlight: "UVICS",
  description,
  image: {
    src: "/images/img/foto-7.webp",
    alt: "Anggota UVICS berfoto bersama di ruang kelas Universitas Klabat",
  },
};

const PAGE_SIZE = 6;

interface ProjectsPageProps {
  searchParams: Promise<SearchParams>;
}

// loading.tsx ada di route group (list) supaya tidak membungkus /projects/[slug]: slug tak dikenal tetap HTTP 404.
export default async function ProjectsPage({ searchParams }: ProjectsPageProps) {
  const params = await searchParams;
  const [items, options] = await Promise.all([getAllProjects(), getProjectFilterOptions()]);
  const filters = {
    year: readEnum(params, "year", options.years),
    status: readEnum(params, "status", PROJECT_STATUSES),
    category: readEnum(params, "category", options.categories),
  };
  const result = await orNotFound(getProjects({ ...filters, page: readPage(params), page_size: PAGE_SIZE }));

  if (items.length === 0) {
    return (
      <div>
        <PageHero hero={HERO} />
        <div className="mx-auto px-4 py-12 w-full max-w-7xl sm:px-6 lg:px-8">
          <EmptyState message="Belum ada project yang tersedia." />
        </div>
      </div>
    );
  }

  const featured = items.filter(({ project }) => project.featured);

  return (
    <div>
      <PageHero hero={HERO} />

      {featured.length > 0 ? (
        <section
          aria-labelledby="featured-projects-heading"
          className="flex flex-col gap-6 mx-auto px-4 pt-12 w-full max-w-7xl sm:px-6 lg:px-8 lg:pt-16"
        >
          <h2 id="featured-projects-heading" className="font-heading text-2xl font-bold text-gray-900">
            Project Unggulan
          </h2>
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map(({ project }) => (
              <li key={project.id}>
                <ProjectCard project={project} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ProjectsExplorer result={result} filters={filters} options={options} />
    </div>
  );
}
