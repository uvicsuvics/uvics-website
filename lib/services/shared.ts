export interface ListOptions {
  /** Batasi jumlah item, mis. 6 untuk program di beranda. */
  limit?: number;
}

export function applyLimit<T>(items: readonly T[], limit?: number): T[] {
  return limit && limit > 0 ? items.slice(0, limit) : [...items];
}

/** Null bila tidak ketemu, supaya halaman detail bisa memanggil notFound(). */
export function findBySlug<T extends { slug: string }>(items: readonly T[], slug: string): T | null {
  return items.find((item) => item.slug === slug) ?? null;
}

/** Nilai unik tanpa null, terurut alfabet Indonesia; untuk pilihan filter dari data. */
export function uniqueSorted(values: readonly (string | null)[]): string[] {
  return [...new Set(values.filter((value) => value !== null))].sort((a, b) => a.localeCompare(b, "id"));
}
