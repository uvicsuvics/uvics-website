import "server-only";
import { MOCK_POSTS } from "@/data/mock/admin";
import { ADMIN_MOCK_MESSAGE, isAdminMockMode } from "@/lib/admin/mock";
import { NEWS_NOT_CONNECTED, type AdminPost } from "@/lib/admin/news";
import { loadForAdmin } from "@/lib/admin/server";
import { AppError, type OperationResult } from "@/lib/backend/errors";

/*
 * shortcut: sumber data berita sementara sampai #77 menyediakan tabel `posts` dan RPC admin.
 * Hanya mode mock yang punya data; mode normal melapor belum terhubung dan semua mutasi ditolak.
 * Saat #77 merge: `listAdminNews`/`getAdminNews` memanggil fungsi baca lib/backend lewat
 * `loadForAdmin`, aksi memakai `mutate` seperti pages/actions.ts, dan `isNewsConnected` dihapus.
 */
export const isNewsConnected = isAdminMockMode;

const notConnected = {
  ok: false,
  error: { code: "SERVICE_UNAVAILABLE", message: NEWS_NOT_CONNECTED },
} as const;

/** Berita untuk daftar admin, terbaru diperbarui dulu. */
export async function listAdminNews(): Promise<OperationResult<AdminPost[]>> {
  if (!isNewsConnected()) return notConnected;
  return loadForAdmin(async () =>
    [...MOCK_POSTS].sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
  );
}

export async function getAdminNews(id: string): Promise<OperationResult<AdminPost>> {
  if (!isNewsConnected()) return notConnected;
  return loadForAdmin(async () => {
    const post = MOCK_POSTS.find((item) => item.id === id);
    if (!post) throw new AppError("NOT_FOUND");
    return post;
  });
}

/** Tolak mutasi berita dengan jujur: tidak ada tempat menyimpan sebelum #77. */
export function rejectNewsMutation(): OperationResult<never> {
  return {
    ok: false,
    error: {
      code: "SERVICE_UNAVAILABLE",
      message: isAdminMockMode() ? ADMIN_MOCK_MESSAGE : NEWS_NOT_CONNECTED,
    },
  };
}
