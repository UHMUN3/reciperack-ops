import { defineConfig } from "@playwright/test";

const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./spec",
  testIgnore: /\.student\./,
  timeout: 30000,
  expect: { timeout: 5000 },
  // A test that only passes on a retry is a bug, so CI never retries; it
  // also fails the run if a test.only was committed by mistake.
  retries: 0,
  forbidOnly: CI,
  reporter: CI
    ? [["github"], ["list"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    // One explicit address, not "localhost": Vite listens on IPv6 ::1 only,
    // and proxied API responses close their connection, so every API call
    // opens a new one. Through "localhost", Playwright's request client
    // stalled about 5 s on roughly one connection in a thousand (seen as
    // intermittent NF1 failures); a fixed address removed the stalls.
    baseURL: "http://127.0.0.1:5174",
    actionTimeout: 10000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // Functional (F1, F2) and validation (NF2) tests run first against the
    // seeded database...
    { name: "functional", testMatch: /\/(f1|f2|nf2)-[^/]+\.spec\.ts$/ },
    // ...then the performance test (NF1) adds 500 recipes and times the API,
    // so its data never changes what the functional tests see.
    { name: "performance", testMatch: /\/nf1-[^/]+\.spec\.ts$/, dependencies: ["functional"] },
  ],
  webServer: [
    {
      command: "cd ../backend && rm -f reciperack-test.db && DB_PATH=reciperack-test.db node seed.ts && PORT=3002 DB_PATH=reciperack-test.db node server.ts",
      port: 3002,
      reuseExistingServer: false,
      timeout: 30000,
    },
    {
      command: "cd ../frontend && BACKEND_PORT=3002 npx vite --host 127.0.0.1 --port 5174 --strictPort",
      url: "http://127.0.0.1:5174",
      reuseExistingServer: false,
    },
  ],
});
