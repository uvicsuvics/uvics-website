// Stub PostgREST baca-saja untuk e2e dan QA visual (#26). Hanya melayani query yang dikirim
// lib/backend/content.ts; tidak diimpor kode aplikasi. Cara pakai: documents/frontend-convention.md §5.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { tables as fixtures } from "./fixtures.mjs";

const PORT = 54321;
const MODIFIERS = ["select", "order", "limit", "offset"];

/** @param {string} message */
const badRequest = (message) => ({ status: 400, body: { code: "PGRST100", message } });

/** @param {Record<string, any>[]} rows @param {URLSearchParams} params */
function select(rows, params) {
  // Embed `tabel(kolom)` dibaca sebagai nama tabelnya.
  const columns = (params.get("select") ?? "id").split(/,(?![^(]*\))/).map((part) => part.split("(")[0]);
  const filters = [...params].filter(([column]) => !MODIFIERS.includes(column));
  let matching = [...rows];
  for (const [column, value] of filters) {
    if (!value.startsWith("eq.")) return badRequest(`Filter belum didukung stub: ${column}=${value}`);
    matching = matching.filter((row) => String(row[column]) === value.slice(3));
  }
  // Array.sort stabil, jadi kunci urut terakhir diterapkan lebih dulu.
  for (const key of (params.get("order") ?? "").split(",").filter(Boolean).reverse()) {
    const [column, direction] = key.split(".");
    const sign = direction === "desc" ? -1 : 1;
    matching.sort((a, b) => sign * String(a[column]).localeCompare(String(b[column])));
  }
  const offset = Number(params.get("offset") ?? 0);
  const page = matching.slice(offset, offset + Number(params.get("limit") ?? matching.length));
  const unknown = [...columns, ...filters.map(([column]) => column)].find((c) => rows.length > 0 && !(c in rows[0]));
  if (unknown) return badRequest(`Kolom tidak ada di fixture: ${unknown}`);
  return {
    status: 200,
    body: page.map((row) => Object.fromEntries(columns.map((column) => [column, row[column]]))),
    range: `${page.length ? `${offset}-${offset + page.length - 1}` : "*"}/${matching.length}`,
  };
}

/** Meniru RPC read_public_achievement_projects(): relasi hanya bila kedua sisi PUBLISHED. @param {typeof fixtures} tables */
function achievementProjects({ achievements, projects }) {
  return Object.fromEntries(
    achievements.flatMap((achievement) => {
      const project = projects.find(({ id }) => id === achievement.project_id);
      return achievement.publication_status === "PUBLISHED" && project?.publication_status === "PUBLISHED"
        ? [[achievement.id, { id: project.id, slug: project.slug, title: project.title }]]
        : [];
    }),
  );
}

/** @param {typeof fixtures} tables */
export function createStub(tables = fixtures) {
  return createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://stub");
    const table = pathname.replace("/rest/v1/", "");
    /** @type {{ status: number, body: unknown, range?: string }} */
    let result = { status: 404, body: { code: "PGRST205", message: "Tidak dilayani stub." } };
    if (request.method === "GET" && Object.hasOwn(tables, table)) {
      result = select(tables[/** @type {keyof typeof tables} */ (table)], searchParams);
    } else if (request.method === "POST" && table === "rpc/read_public_achievement_projects") {
      result = { status: 200, body: achievementProjects(tables) };
    }
    response.writeHead(result.status, {
      "content-type": "application/json",
      ...(result.range ? { "content-range": result.range } : {}),
    });
    response.end(JSON.stringify(result.body));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const empty = process.argv.includes("--empty");
  createStub(empty ? { competitions: [], achievements: [], projects: [] } : fixtures).listen(PORT, "127.0.0.1", () =>
    console.log(`Stub PostgREST di http://127.0.0.1:${PORT}${empty ? " (tanpa data)" : ""}`),
  );
}
