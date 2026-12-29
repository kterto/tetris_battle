import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  workers: 4,
  use: { baseURL: "http://127.0.0.1:8123", viewport: { width: 1100, height: 850 } },
  webServer: { command: "./build/server", env: { PORT: "8123" }, url: "http://127.0.0.1:8123", reuseExistingServer: false },
});
