import "server-only";
import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requirePageAdmin } from "@/lib/auth/page";
import { toFailure, type OperationResult } from "@/lib/backend/errors";
import { serverClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

/**
 * Jalankan mutasi admin lewat fungsi backend #30 (requireAdmin + Zod + RPC ter-audit).
 * Sukses me-refresh route modul beserta route di bawahnya (daftar dan halaman edit);
 * galat apa pun menjadi hasil aman `toFailure`.
 */
export async function mutate<T>(
  path: string,
  run: (client: Client) => Promise<T>,
): Promise<OperationResult<T>> {
  try {
    // Writable: Server Action boleh menulis cookie sesi yang diperbarui Supabase.
    const data = await run(await serverClient(true));
    revalidatePath(path, "layout");
    return { ok: true, data };
  } catch (error) {
    return toFailure(error);
  }
}

/**
 * Muat data admin untuk Server Component. Hanya cek admin (requirePageAdmin, di-cache per request
 * bersama layout) yang mengarahkan ke login. Galat dari `load` selalu menjadi hasil aman untuk
 * ErrorState, termasuk FORBIDDEN dari query yang ditolak izin (42501) untuk admin yang sah.
 */
export async function loadForAdmin<T>(
  load: (client: Client) => Promise<T>,
): Promise<OperationResult<T>> {
  await requirePageAdmin();
  try {
    return { ok: true, data: await load(await serverClient()) };
  } catch (error) {
    return toFailure(error);
  }
}
