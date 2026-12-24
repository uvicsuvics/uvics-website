import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Trophy } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { AchievementCard } from '@/components/portfolio/AchievementCard';
import { PortfolioFilter } from '@/components/portfolio/PortfolioFilter';
import { ProjectCard } from '@/components/portfolio/ProjectCard';
import { TeamMemberList } from '@/components/portfolio/TeamMemberList';
import { getRankTier } from '@/components/portfolio/portfolioLabels';
import { ProjectsSection } from '@/components/sections/ProjectsSection';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { CONTENT_LEVEL_LABELS, toOptions } from '@/lib/format/labels';
import type { Achievement, Project, ProjectWithRelations } from '@/types/portfolio';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/achievements',
}));

const noop = () => undefined;

const ACHIEVEMENT: Achievement = {
  id: 'a1', slug: 'contoh-juara-1', title: 'Contoh: Juara 1', competitionName: 'Lomba Contoh', organizer: null,
  level: 'NASIONAL', ranking: 'Juara 1', achievementDate: '2026-08-14', description: 'Deskripsi prestasi',
  coverImage: '/images/img/foto-1.webp', category: null, featured: false,
};
const PROJECT: Project = {
  id: 'p1', slug: 'contoh-portal', title: 'Contoh: Portal', summary: 'Ringkasan project', description: 'Deskripsi project',
  category: null, coverImage: null, projectUrl: null, repositoryUrl: null, startDate: '2025-08-01', endDate: '2026-03-31',
  status: 'COMPLETED', featured: true,
};

describe('portfolioLabels', () => {
  it('menurunkan tier warna dari teks ranking', () => {
    expect(getRankTier('Juara 1')).toBe('gold');
    expect(getRankTier('juara 2 (Silver Medal)')).toBe('silver');
    expect(getRankTier('Juara 3')).toBe('bronze');
    expect(getRankTier('Top 5 Finalis')).toBe('neutral');
    expect(getRankTier('Juara 10')).toBe('neutral');
  });
});

describe('AchievementCard', () => {
  it('menampilkan kompetisi, tim, tanggal, dan tautan detail tanpa badge ranking dan level', () => {
    const achievement = ACHIEVEMENT;
    const html = renderToStaticMarkup(
      createElement(AchievementCard, { achievement, members: ['Dave', 'Sarah', 'Kevin', 'Kezia'] }),
    );
    expect(html).not.toContain(`>${achievement.ranking}<`);
    expect(html).toContain(achievement.competitionName);
    expect(html).toContain('Dave, Sarah, Kevin +1 lainnya');
    expect(html).not.toContain('Nasional');
    expect(html).toContain(`dateTime="${achievement.achievementDate}"`);
    expect(html).toContain(`href="/achievements/${achievement.slug}"`);
  });

  it('menggabungkan nama yang ada dan menghitung anggota tanpa nama sebagai sisanya', () => {
    const achievement = ACHIEVEMENT;
    const named = renderToStaticMarkup(
      createElement(AchievementCard, { achievement, members: ['Dave', null, 'Sarah'] }),
    );
    expect(named).toContain('Dave, Sarah +1 lainnya');
    const unnamed = renderToStaticMarkup(createElement(AchievementCard, { achievement, members: [null, null] }));
    expect(unnamed).toContain('2 Anggota UVICS');
    expect(unnamed).not.toContain('lainnya');
  });

  it('tetap dirender tanpa gambar, level, dan anggota', () => {
    const achievement = { ...ACHIEVEMENT, coverImage: null, level: null };
    const html = renderToStaticMarkup(createElement(AchievementCard, { achievement }));
    expect(html).not.toContain('<img');
    expect(html).not.toContain('lainnya');
  });
});

describe('ProjectCard', () => {
  it('menampilkan status, ringkasan, tahun, dan tautan detail', () => {
    const project = PROJECT;
    const html = renderToStaticMarkup(createElement(ProjectCard, { project }));
    expect(html).toContain('Selesai');
    expect(html).toContain(project.summary);
    expect(html).toContain('>2025<');
    expect(html).toContain(`href="/projects/${project.slug}"`);
  });

  it('tidak menampilkan tahun bila tanggal kosong', () => {
    const project = { ...PROJECT, startDate: null, endDate: null };
    expect(renderToStaticMarkup(createElement(ProjectCard, { project }))).not.toContain('<time');
  });
});

describe('ProjectsSection', () => {
  const toRelations = (project: Project): ProjectWithRelations => ({ project, members: [] });

  it('menampilkan project unggulan saja walau ada project non-unggulan yang lebih baru', () => {
    const newerNonFeatured = {
      ...PROJECT,
      id: 'proj-newer',
      slug: 'proyek-terbaru',
      title: 'Proyek Terbaru Non-Unggulan',
      startDate: '2026-09-01',
      featured: false,
    };
    const html = renderToStaticMarkup(
      createElement(ProjectsSection, { projects: [newerNonFeatured, PROJECT].map(toRelations) }),
    );

    expect(html).toContain(`href="/projects/${PROJECT.slug}"`);
    expect(html).not.toContain(`href="/projects/${newerNonFeatured.slug}"`);
  });

  it('memakai semua project bila belum ada yang ditandai unggulan', () => {
    const projects = [toRelations({ ...PROJECT, featured: false })];
    const html = renderToStaticMarkup(createElement(ProjectsSection, { projects }));
    expect(html).toContain(`href="/projects/${PROJECT.slug}"`);
  });

  it('membuka Live Demo di tab baru', () => {
    const project = { ...PROJECT, projectUrl: 'https://demo.example.com/app' };
    const html = renderToStaticMarkup(createElement(ProjectsSection, { projects: [toRelations(project)] }));
    expect(html).toContain('<a href="https://demo.example.com/app" target="_blank" rel="noopener noreferrer"');
  });
});

describe('TeamMemberList', () => {
  it('menampilkan nama dan peran, dengan pengganti untuk anggota tanpa nama publik', () => {
    const html = renderToStaticMarkup(
      createElement(TeamMemberList, {
        members: [
          { id: 'a', name: 'Dave', role: 'Project Lead' },
          { id: 'b', name: null, role: null },
        ],
      }),
    );
    expect(html).toContain('Dave');
    expect(html).toContain('Project Lead');
    expect(html).toContain('Anggota UVICS');
  });

  it('menampilkan teks kosong bila tidak ada anggota', () => {
    const html = renderToStaticMarkup(createElement(TeamMemberList, { members: [] }));
    expect(html).toContain('Data tim belum tersedia.');
    expect(html).not.toContain('<li');
  });
});

describe('PortfolioFilter', () => {
  const fields = [{ id: 'level', label: 'Level Kompetisi', options: toOptions(CONTENT_LEVEL_LABELS) }];

  it('menampilkan label, opsi, dan jumlah hasil tanpa tombol reset saat filter kosong', () => {
    const html = renderToStaticMarkup(
      createElement(PortfolioFilter, {
        fields,
        values: {},
        totalResults: 4,
        resultLabel: 'prestasi',
      }),
    );
    expect(html).toContain('Level Kompetisi');
    expect(html).toContain('Internasional');
    expect(html).toContain('prestasi');
    expect(html).not.toContain('Reset filter');
  });

  it('menampilkan tombol reset saat ada filter aktif', () => {
    const html = renderToStaticMarkup(
      createElement(PortfolioFilter, {
        fields,
        values: { level: 'NASIONAL' },
      }),
    );
    expect(html).toContain('Reset filter');
  });
});

describe('Pagination', () => {
  const render = (currentPage: number, totalPages: number) =>
    renderToStaticMarkup(
      createElement(Pagination, { currentPage, totalPages, onPageChange: noop }),
    );

  it('tidak dirender untuk satu halaman', () => {
    expect(render(1, 1)).toBe('');
  });

  it('menandai halaman aktif dan menonaktifkan tombol sebelumnya di halaman pertama', () => {
    const html = render(1, 3);
    expect(html).toContain('aria-current="page"');
    expect(html).toMatch(/disabled=""[^>]*aria-label="Halaman sebelumnya"|aria-label="Halaman sebelumnya"[^>]*disabled=""/);
  });

  it('memakai elipsis untuk daftar halaman panjang', () => {
    const html = render(5, 10);
    expect(html).toContain('…');
    expect(html).toContain('aria-label="Halaman 10"');
    expect(html).not.toContain('aria-label="Halaman 2"');
  });

  it('mode tautan merender link dan span nonaktif tanpa button', () => {
    const html = renderToStaticMarkup(
      createElement(Pagination, {
        currentPage: 1,
        totalPages: 3,
        getHref: (p: number) => `/competitions?page=${p}`,
      }),
    );
    expect(html).toContain('href="/competitions?page=2"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toContain('<button');
  });
});

describe('EmptyState', () => {
  it('menampilkan pesan, judul, dan aksi', () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        title: 'Tidak ditemukan',
        message: 'Belum ada prestasi untuk filter yang dipilih.',
        action: createElement('button', null, 'Reset'),
      }),
    );
    expect(html).toContain('Tidak ditemukan');
    expect(html).toContain('Belum ada prestasi untuk filter yang dipilih.');
    expect(html).toContain('Reset');
  });
});

describe('EmptyState dengan ikon', () => {
  it('merender svg hanya bila icon diberikan', () => {
    const withIcon = renderToStaticMarkup(createElement(EmptyState, { message: 'Kosong.', icon: Trophy }));
    expect(withIcon).toContain('<svg');
    expect(withIcon).toContain('Kosong.');
    expect(renderToStaticMarkup(createElement(EmptyState, { message: 'Kosong.' }))).not.toContain('<svg');
  });
});

describe('Button tautan eksternal', () => {
  it('membuka tab baru dengan rel aman bila external', () => {
    const html = renderToStaticMarkup(Button({ href: 'https://x.test', external: true, children: 'Buka' }));
    expect(html).toContain('href="https://x.test"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('tetap tautan internal tanpa target bila tidak external', () => {
    const html = renderToStaticMarkup(Button({ href: '/projects', children: 'Buka' }));
    expect(html).toContain('href="/projects"');
    expect(html).not.toContain('target=');
  });

  it('meneruskan aria-label ke tautan internal dan eksternal', () => {
    for (const external of [false, true]) {
      const html = renderToStaticMarkup(Button({ href: '/x', external, 'aria-label': 'Lihat detail X', children: 'Detail' }));
      expect(html).toContain('aria-label="Lihat detail X"');
    }
  });
});
