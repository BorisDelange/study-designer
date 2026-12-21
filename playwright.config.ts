import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 4327);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;
// The server mode's journeys (e2e/server), on a stack of their own: the API and the site built for
// it under a base path (scripts/e2e-server.mjs). `npm run test:e2e:server`, or E2E_SERVER=1.
const SERVER = !!process.env.E2E_SERVER;
const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 4328);
const SERVER_URL = `http://localhost:${SERVER_PORT}/sd/`;
const ONLY_SERVER = process.env.E2E_SERVER === "only";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? "list" : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },
  projects: [
    ...(ONLY_SERVER ? [] : [{ name: "client", testIgnore: "server/**", use: { ...devices["Desktop Chrome"] } }]),
    ...(SERVER ? [{ name: "server", testDir: "e2e/server", use: { ...devices["Desktop Chrome"], baseURL: SERVER_URL } }] : []),
  ],
  // Tests the production build, as deployed. E2E_SKIP_BUILD=1 serves an existing dist/.
  webServer: [
    ...(process.env.E2E_BASE_URL || ONLY_SERVER
      ? []
      : [{ command: `${process.env.E2E_SKIP_BUILD ? "" : "npm run build && "}npx astro preview --port ${PORT}`, url: BASE_URL, reuseExistingServer: false, timeout: 180_000 }]),
    ...(SERVER ? [{ command: "node scripts/e2e-server.mjs", url: `${SERVER_URL}api/v1/health`, reuseExistingServer: false, timeout: 240_000 }] : []),
  ],
});
