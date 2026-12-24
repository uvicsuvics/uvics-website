import { DynamicServerError } from "next/dist/client/components/hooks-server-context";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/(public)/page";
import { orEmpty } from "@/lib/services/query";
import { clientReplying, startStub } from "@/tests/stub-client";

const { serverClient } = vi.hoisted(() => ({ serverClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ serverClient }));

const CONTENT = {
  competitions: "Contoh: Hackathon Nasional Mahasiswa",
  projects: "Contoh: Portal Kegiatan Mahasiswa",
  achievements: "Contoh: Juara 1 Hackathon Nasional",
};
type Domain = keyof typeof CONTENT;
const DOMAINS = Object.keys(CONTENT) as Domain[];

let stub: Awaited<ReturnType<typeof startStub>>;
beforeAll(async () => {
  stub = await startStub();
});
const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
beforeEach(() => {
  consoleError.mockClear();
  serverClient.mockReset().mockResolvedValue(stub.client);
});
afterAll(() => {
  stub.close();
  consoleError.mockRestore();
});

describe("beranda", () => {
  it("menampilkan konten terbit ketiga domain", async () => {
    const html = renderToStaticMarkup(await Home());
    for (const domain of DOMAINS) expect(html).toContain(CONTENT[domain]);
    expect(html).not.toContain("Contoh: Draf");
    expect(consoleError).not.toHaveBeenCalled();
  });

  it.each(DOMAINS)("%s gagal: section lain tetap tampil dan galat tercatat di server", async (failed) => {
    const down = clientReplying(500, { code: "XX000", message: "rahasia provider" }).client;
    serverClient.mockResolvedValue({
      from: (table: Domain) => (table === failed ? down : stub.client).from(table),
      rpc: (name: "read_public_achievement_projects") => stub.client.rpc(name),
    });
    const html = renderToStaticMarkup(await Home());
    expect(html).not.toContain(CONTENT[failed]);
    for (const domain of DOMAINS.filter((d) => d !== failed)) expect(html).toContain(CONTENT[domain]);
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      "home.section_unavailable",
      failed,
      expect.objectContaining({ code: "SERVICE_UNAVAILABLE" }),
    );
  });
});

describe("orEmpty", () => {
  it("berhenti menunggu sumber yang menggantung, supaya beranda tidak ikut tertahan", async () => {
    vi.useFakeTimers();
    const result = orEmpty("projects", new Promise<never[]>(() => undefined));
    await vi.advanceTimersByTimeAsync(5_000);
    vi.useRealTimers();
    await expect(Promise.race([result, Promise.resolve("masih menunggu")])).resolves.toEqual([]);
    expect(consoleError).toHaveBeenCalledExactlyOnceWith("home.section_unavailable", "projects", expect.any(Error));
  });

  it("meneruskan galat internal Next.js, supaya cookies() tetap menandai beranda dinamis saat build", async () => {
    const bailout = new DynamicServerError("cookies");
    await expect(orEmpty("projects", Promise.reject(bailout))).rejects.toBe(bailout);
    expect(consoleError).not.toHaveBeenCalled();
  });
});
