import { hasRemoteMatch } from "next/dist/shared/lib/match-remote-pattern";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { publishedImageUrl } from "@/lib/media/published-image";
import nextConfig from "@/next.config";

const ID = "00000000-0000-4000-8000-000000000901";
const URL_FOR_ID = `https://res.cloudinary.com/uvics-uji/image/upload/c_limit,w_1600,q_auto,f_auto/v1/uvics/published/${ID}`;

beforeEach(() => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "uvics-uji");
  // Halaman publik tidak boleh membutuhkan kredensial Cloudinary.
  vi.stubEnv("CLOUDINARY_API_KEY", undefined);
  vi.stubEnv("CLOUDINARY_API_SECRET", undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("publishedImageUrl (#88)", () => {
  it("mengubah UUID intent menjadi URL delivery tanpa API key dan secret", () => {
    expect(publishedImageUrl(ID)).toBe(URL_FOR_ID);
  });

  it.each([null, "", "uvics/published/x", "https://evil.test/a.png", `${ID}/../rahasia`])(
    "mengembalikan null untuk referensi %j",
    (reference) => {
      expect(publishedImageUrl(reference)).toBeNull();
    },
  );

  it.each([undefined, "", "Bukan Cloud/.."])("mengembalikan null bila nama cloud %j", (cloudName) => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", cloudName);
    expect(publishedImageUrl(ID)).toBeNull();
  });
});

describe("images.remotePatterns untuk media terbit", () => {
  const allowed = (url: string) => hasRemoteMatch([], nextConfig.images?.remotePatterns ?? [], new URL(url));

  it("menerima URL dari publishedImageUrl", () => {
    expect(allowed(publishedImageUrl(ID)!)).toBe(true);
  });

  it.each([
    ["folder pending", URL_FOR_ID.replace("published", "pending")],
    ["delivery authenticated", URL_FOR_ID.replace("/image/upload/", "/image/authenticated/")],
    ["fetch dari situs lain", "https://res.cloudinary.com/uvics-uji/image/fetch/https://evil.test/a.png"],
    ["query string", `${URL_FOR_ID}?x=1`],
    ["http", URL_FOR_ID.replace("https:", "http:")],
  ])("menolak %s", (_label, url) => {
    expect(allowed(url)).toBe(false);
  });
});
