import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  retries: 0,
  reporter: "list",
  // CI: data konten publik dari stub di alamat NEXT_PUBLIC_SUPABASE_URL workflow, bukan Supabase.
  webServer: process.env.CI
    ? [
        {
          command: "node tests/e2e/support/postgrest-stub.mjs",
          url: "http://127.0.0.1:54321/rest/v1/competitions",
          reuseExistingServer: false,
          timeout: 10000,
        },
        {
          command: "npm run start",
          url: "http://localhost:3000",
          reuseExistingServer: false,
          timeout: 60000,
        },
      ]
    : undefined,
  use: {
    baseURL: process.env.TEST_APP_URL || "http://localhost:3000",
    trace: "off",
    screenshot: "only-on-failure",
    ignoreHTTPSErrors: process.env.TEST_APP_URL === "https://localhost:3000",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        channel: process.env.CI ? "chromium" : "chrome",
      },
    },
  ],
});
