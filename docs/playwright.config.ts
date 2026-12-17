import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://127.0.0.1:4403" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "astro preview --host 127.0.0.1 --port 4403",
    url: "http://127.0.0.1:4403",
    reuseExistingServer: !process.env.CI,
  },
});
