"use server";
import type { OperationResult } from "@/lib/backend/errors";
import { rejectNewsMutation } from "@/lib/admin/news-source";

// shortcut: belum ada RPC berita (#77), jadi setiap aksi ditolak; ganti dengan `mutate` seperti pages/actions.ts.

export async function createNewsAction(
  input: unknown,
): Promise<OperationResult<{ id: string }>> {
  void input;
  return rejectNewsMutation();
}

export async function updateNewsAction(
  id: string,
  input: unknown,
): Promise<OperationResult<null>> {
  void id;
  void input;
  return rejectNewsMutation();
}

export async function publishNewsAction(id: string): Promise<OperationResult<null>> {
  void id;
  return rejectNewsMutation();
}

export async function archiveNewsAction(id: string): Promise<OperationResult<null>> {
  void id;
  return rejectNewsMutation();
}
