import { defineConfig } from "@playwright/test";
import { OWN_SERVERS, apart, normal, seeded, short } from "./e2e/addresses.js";

const server = (url, env = {}) => ({ command: "./build/server", env: { PORT: new URL(url).port, ...env }, url, reuseExistingServer: false });

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  workers: 4,
  use: { baseURL: normal, viewport: { width: 1100, height: 850 } },
  webServer: OWN_SERVERS ? [
    server(normal),
    server(seeded, { TEST_SEED: "31" }),
    server(short, { TEST_SEED: "31", TEST_GAME_SECONDS: "12" }),
    { command: `sh deploy/site.sh ${seeded} site-test && exec node e2e/netlify.mjs build/site-test 8126`, url: apart, reuseExistingServer: false },
  ] : [],
});
