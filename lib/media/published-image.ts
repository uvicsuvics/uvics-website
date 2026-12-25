import "server-only";
import { z } from "zod";
import { cloudinaryCloudName } from "@/lib/env/server";

/**
 * URL publik untuk gambar konten terbit, atau null supaya komponen menampilkan ikon pengganti.
 * Hanya untuk baris PUBLISHED: gate #88 menjamin gambarnya sudah PUBLIC.
 * @param intentId - UUID upload intent di kolom poster, cover_image, atau thumbnail
 */
export function publishedImageUrl(intentId: string | null): string | null {
  const cloudName = cloudinaryCloudName();
  if (!cloudName || !z.uuid().safeParse(intentId).success) return null;
  // v1 cukup sebagai versi: salinan publik memakai public ID per intent dan tidak pernah ditimpa.
  return `https://res.cloudinary.com/${cloudName}/image/upload/c_limit,w_1600,q_auto,f_auto/v1/uvics/published/${intentId}`;
}
