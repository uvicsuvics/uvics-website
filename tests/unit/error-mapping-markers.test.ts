import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// Hanya nama constraint yang boleh dicocokkan pada teks error database (#110).
const ALLOWED_ARGUMENTS = ['"events_end_after_start_check"'];
const TEXT_FIELD = String.raw`\.(?:message|details)\b`;
const METHOD_CALL = new RegExp(
  String.raw`${TEXT_FIELD}\s*\??\.\s*(?:includes|startsWith|endsWith|indexOf|match|matchAll|search)\s*\(([^)]*)\)`,
  "g",
);
// Field harus menempel pada operator, supaya `details.fieldErrors === x` tidak ikut terhitung.
const EQUALITY = new RegExp(
  String.raw`${TEXT_FIELD}\s*[!=]==?|[!=]==?\s*[\w.?]*${TEXT_FIELD}(?!\s*\??\.)`,
  "g",
);
const REGEX_TEST = new RegExp(String.raw`\.test\s*\([^)]*${TEXT_FIELD}`, "g");

function scan(source: string) {
  return {
    callArguments: [...source.matchAll(METHOD_CALL)].map((match) =>
      match[1].trim().replace(/,$/, "").trim(),
    ),
    comparisons: [...source.matchAll(EQUALITY), ...source.matchAll(REGEX_TEST)].map(
      (match) => match[0],
    ),
  };
}

it("lib/backend tidak mencocokkan teks pesan bebas dari error database", () => {
  const dir = join(process.cwd(), "lib/backend");
  const callArguments: string[] = [];
  for (const file of readdirSync(dir, { recursive: true }) as string[]) {
    if (!file.endsWith(".ts") || file.endsWith(".test.ts")) continue;
    const found = scan(readFileSync(join(dir, file), "utf8"));
    expect(found.comparisons, file).toEqual([]);
    callArguments.push(...found.callArguments);
  }
  expect(callArguments).toEqual(ALLOWED_ARGUMENTS);
});

it("pola penjaga menangkap pemanggilan multi-baris, perbandingan, dan regex", () => {
  expect(scan('error.message?.includes("teks bebas")').callArguments).toEqual(['"teks bebas"']);
  expect(
    scan('error.message\n  ?.includes(\n    "teks bebas",\n  )').callArguments,
  ).toEqual(['"teks bebas"']);
  for (const source of [
    'error.message === "teks bebas"',
    '"teks bebas" !== error?.details',
    "/teks/.test(error.message)",
  ]) {
    expect(scan(source).comparisons, source).toHaveLength(1);
  }
  expect(
    scan('a.details.fieldErrors === undefined; b === a.details.fieldErrors; a.message = "x"')
      .comparisons,
  ).toEqual([]);
});
