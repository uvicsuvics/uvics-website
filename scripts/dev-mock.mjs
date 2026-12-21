// `npm run dev:mock`: `next dev` dengan data contoh admin (ADMIN_MOCK_DATA=1), lintas shell.
import { spawnSync } from "node:child_process";

const { status } = spawnSync("npx", ["next", "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, ADMIN_MOCK_DATA: "1" },
});
process.exit(status ?? 1);
