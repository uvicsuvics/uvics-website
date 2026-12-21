import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);

async function buildUtilities(candidates: string[]) {
  const compiler = await compile(readFileSync("app/globals.css", "utf8"), {
    base: process.cwd(),
    loadStylesheet: async (id) => {
      const path = require.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
      return { path, base: dirname(path), content: readFileSync(path, "utf8") };
    },
  });
  return compiler.build(candidates);
}

describe("theme tokens", () => {
  it("keeps text-base a font-size utility, not a color", async () => {
    const css = await buildUtilities(["text-base"]);
    const rule = [...css.matchAll(/\.text-base\s*\{[^}]*\}/g)].join("\n");
    expect(rule).toMatch(/font-size:\s*var\(--text-base\)/);
    expect(rule).not.toMatch(/(^|[;{\s])color:/);
  });
});

describe("admin theme tokens", () => {
  const adminCandidates = [
    "canvas", "panel", "field", "sunken", "raised", "line-soft", "line", "line-strong",
    "ink", "ink-soft", "ink-muted", "ink-subtle", "scrim", "brand", "brand-ink",
    "brand-soft", "focus", "success", "warning", "danger",
  ].map((token) => `bg-admin-${token}`);

  it("resolves every light token to a variable that is emitted", async () => {
    const css = await buildUtilities(adminCandidates);
    const lightTokens = [...css.matchAll(/--color-admin-[\w-]+:\s*var\((--[\w-]+)\)/g)];
    expect(lightTokens.length).toBeGreaterThanOrEqual(adminCandidates.length);
    for (const [, ref] of lightTokens) {
      expect(css, `${ref} is not defined`).toMatch(new RegExp(String.raw`${ref}:\s*[^;]+;`));
    }
  });

  it("overrides tokens only inside the admin wrapper, for dark and for system in a dark OS", async () => {
    const css = await buildUtilities(adminCandidates);
    expect(css).toMatch(/\[data-admin-theme\]:where\(\[data-admin-theme="dark"\][^{]*\{[^}]*--color-admin-panel:\s*#171717/);
    expect(css).toMatch(/@media \(prefers-color-scheme: dark\)\s*\{\s*\[data-admin-theme\]:where\(\[data-admin-theme="system"\][^{]*\{[^}]*--color-admin-panel:\s*#171717/);
  });

  it("darkens the page scrollbar and overscroll area while an admin page is dark", async () => {
    const css = await buildUtilities([]);
    expect(css).toMatch(/html:has\(\[data-admin-theme="dark"\]\)\s*\{[^}]*color-scheme:\s*dark;[^}]*background-color:\s*#0a0a0a/);
    expect(css).toMatch(/@media \(prefers-color-scheme: dark\)\s*\{\s*html:has\(\[data-admin-theme="system"\]\)\s*\{[^}]*color-scheme:\s*dark/);
  });

  it("scopes the dark variant to the admin wrapper", async () => {
    const css = await buildUtilities(["dark:bg-admin-canvas"]);
    const rules = css.slice(css.indexOf(String.raw`.dark\:bg-admin-canvas`));
    expect(rules).toMatch(/^\.dark\\:bg-admin-canvas:where\(\[data-admin-theme="dark"\]/);
    expect(rules).not.toMatch(/^\.dark\\:bg-admin-canvas\s*\{/m);
  });
});
