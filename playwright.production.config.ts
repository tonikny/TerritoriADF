import { defineConfig } from "@playwright/test";

import { storagePath } from "./e2e/fixtures/accounts";
import {
  BACKEND_URL,
  OSM_STUB_URL,
  PROD_FRONT_PORT,
  PROD_FRONT_URL,
  TELEGRAM_STUB_URL,
  backendEnv,
  frontEnv,
} from "./e2e/servers";

/**
 * Tests de navegador contra el **build de producció** (AUDITv7 V7-02; ADR 0028).
 *
 * És un config a part a propòsit: `vite build` triga i el service worker només
 * existeix a `dist/`. Així `npm run test:e2e` continua sent la suite ràpida del
 * servidor de desenvolupament, i aquesta s'executa quan es vol provar el
 * precache, la recàrrega offline i la neteja de cachés en tancar sessió.
 *
 * El front es construeix i se serveix amb `vite preview` al 3107; el proxy
 * `/api` apunta al mateix backend e2e del 3105.
 */
export default defineConfig({
  testDir: "./e2e",
  outputDir: "test-results/production",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // El build del front entra al pressupost: ~30 s més que la suite de dev.
  globalTimeout: process.env.CI ? 300_000 : 0,
  workers: 1,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never", outputFolder: "playwright-report-production" }]]
    : [["list"], ["html", { open: "never", outputFolder: "playwright-report-production" }]],
  timeout: 60_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: PROD_FRONT_URL,
    locale: "ca-ES",
    timezoneId: "Europe/Madrid",
    viewport: { width: 1440, height: 900 },
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "production",
      testMatch: "**/production/*.spec.ts",
      use: { browserName: "chromium", storageState: storagePath("admin") },
      metadata: { engine: "leaflet", layout: "desktop" },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    {
      command: "npm run e2e:telegram-stub -w back",
      url: `${TELEGRAM_STUB_URL}/healthz`,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      // `backendEnv` hi apunta `OSM_API_URL`, així que el servidor ha d'existir
      // encara que aquests recorreguts no facen cap push.
      command: "npm run e2e:osm-stub -w back",
      url: `${OSM_STUB_URL}/healthz`,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      command: "npm run e2e:serve -w back",
      url: `${BACKEND_URL}/healthz`,
      // Mai no reutilitzis un servidor: el backend recrea la BD en arrencar i,
      // si és vell, la suite passaria contra un món que no toca.
      reuseExistingServer: false,
      timeout: 120_000,
      env: backendEnv(PROD_FRONT_PORT),
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      command: `npm run build -w front && npm run preview -w front -- --host 127.0.0.1 --port ${PROD_FRONT_PORT} --strictPort`,
      url: PROD_FRONT_URL,
      // Un `vite preview` vell serveix un `dist/` anterior: reutilitzar-lo faria
      // passar la prova contra codi que no és l'actual. Sempre build nou.
      reuseExistingServer: false,
      timeout: 180_000,
      env: frontEnv(),
      stdout: "pipe",
      stderr: "pipe",
    },
  ],
});
