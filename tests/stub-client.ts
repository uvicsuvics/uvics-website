import type { AddressInfo } from "node:net";
import { createClient } from "@supabase/supabase-js";
import { createStub } from "./e2e/support/postgrest-stub.mjs";
import type { Database } from "@/types/database";

const KEY = "sb_publishable_test";

/** Klien Supabase asli yang mengarah ke stub PostgREST, pengganti `serverClient()` di unit test. */
export async function startStub(tables?: Parameters<typeof createStub>[0]) {
  const server = createStub(tables);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { origin, client: createClient<Database>(origin, KEY), close: () => server.close() };
}

/** Klien Supabase asli dengan jawaban HTTP tetap; `urls` mencatat permintaan yang dikirim. */
export function clientReplying(status: number, body: unknown) {
  const urls: string[] = [];
  const client = createClient<Database>("http://stub.test", KEY, {
    global: {
      fetch: async (input) => {
        urls.push(decodeURIComponent(String(input)).replaceAll("+", " "));
        return new Response(JSON.stringify(body), { status, headers: { "content-range": "*/0" } });
      },
    },
  });
  return { client, urls };
}
