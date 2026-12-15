import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// Hanya nama constraint yang boleh dicocokkan pada teks error database (#110).
const ALLOWED_ARGUMENTS = ['"events_end_after_start_check"'];
const TEXT_MATCH =
  /\.(?:message|details)\??\.(?:includes|startsWith|endsWith|indexOf|match|matchAll|search)\(([^)]*)\)/g;
const REGEX_TEST = /\.test\([^)]*\.(?:message|details)\b/;

it("lib/backend tidak mencocokkan teks pesan bebas dari error database", () => {
  const dir = join(process.cwd(), "lib/backend");
  const found: string[] = [];
  for (const file of readdirSync(dir, { recursive: true }) as string[]) {
    if (!file.endsWith(".ts") || file.endsWith(".test.ts")) continue;
    const source = readFileSync(join(dir, file), "utf8");
    expect(REGEX_TEST.test(source), file).toBe(false);
    for (const match of source.matchAll(TEXT_MATCH)) found.push(match[1].trim());
  }
  expect(found).toEqual(ALLOWED_ARGUMENTS);
});
