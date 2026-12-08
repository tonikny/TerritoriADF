import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

import { E2E_PASSWORD, storagePath } from "./e2e/fixtures/accounts";

/**
 * Tests de navegador (fase B de l'AUDITv6; decisió a l'ADR 0023).
 *
 * Playwright arrenca **els seus** servidors: el backend a 3105 amb una BD pròpia
 * a `.e2e/` (recreada a cada execució per `back/src/scripts/e2eServe.ts`) i el
 * front a 3103, amb el proxy `/api` apuntant-hi. Així no cal un `npm run dev`
 * obert, no es toca `back/data/` i dos desenvolupadors poden treballar alhora.
 *
 * Els tests van amb `?engine=leaflet` (sense WebGL2: arrencada ràpida i estable
 * al CI) i les peticions a tessel·les i serveis externs s'intercepten al fixture
 * `e2e/fixtures/test.ts`. Açò no substitueix `npm test`: la lògica pura i els
 * formularis continuen provant-se amb Vitest.
 */
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const E2E_DIR = path.join(ROOT, ".e2e");

const FRONT_PORT = 3103;
const BACK_PORT = 3105;
const FRONT_URL = `http://127.0.0.1:${FRONT_PORT}`;

/**
 * Entorn del backend de proves. `NODE_ENV=test` fa que `config.ts` no llegeixi
 * `back/.env` (els secrets reals no hi entren); els dummies cobreixen les
 * variables obligatòries i Telegram/MQTT/OSM queden sense configurar a propòsit.
 */
function inheritedEnv(): Record<string, string> {
  const inherited: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      inherited[key] = value;
    }
  }
  return inherited;
}

function backendEnv(): Record<string, string> {
  return {
    ...inheritedEnv(),
    NODE_ENV: "test",
    DB_PATH: path.join(E2E_DIR, "territoriadf.db"),
    PORT: String(BACK_PORT),
    E2E_ROUTES: "1",
    E2E_PASSWORD,
    JWT_SECRET: "e2e-jwt-secret-territoriadf-0123456789",
    ENCRYPTION_SECRET: "e2e-encryption-secret-territoriadf-0123456789",
    MQTT_ADMIN_PASSWORD: "e2e-admin-password",
    MQTT_BACKEND_PASSWORD: "e2e-backend-password",
    MQTT_BROKER_URL: "mqtt://127.0.0.1:1",
    BASE_DOMAIN_URL: `127.0.0.1:${FRONT_PORT}`,
    FASTIFY_LOGLEVEL: "warn",
    TELEGRAM_BOT_TOKEN: "",
    TELEGRAM_CHAT_ID: "",
    OSM_ACCESS_TOKEN: "",
    GRAPHHOPPER_API_KEY: "",
    MONITOR_STATE_DIR: path.join(E2E_DIR, "monitor"),
  };
}

export default defineConfig({
  testDir: "./e2e",
  outputDir: "test-results",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Pressupost del pla: si el CI s'allarga més de 3 minuts, alguna cosa va malament.
  globalTimeout: process.env.CI ? 180_000 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: FRONT_URL,
    locale: "ca-ES",
    timezoneId: "Europe/Madrid",
    viewport: { width: 1440, height: 900 },
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    // Un login per API i un `storageState` per usuari; cap test no torna a fer
    // el formulari de login si no és el que vol provar.
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      testIgnore: /auth\.setup\.ts/,
      use: { browserName: "chromium", storageState: storagePath("admin") },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    {
      command: "npm run e2e:serve -w back",
      url: `http://127.0.0.1:${BACK_PORT}/healthz`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: backendEnv(),
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      command: "npm run e2e:serve -w front",
      url: FRONT_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        ...inheritedEnv(),
        VITE_API_PROXY_TARGET: `http://127.0.0.1:${BACK_PORT}`,
      },
      stdout: "pipe",
      stderr: "pipe",
    },
  ],
});
