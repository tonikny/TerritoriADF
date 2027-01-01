import { defineConfig, devices } from "@playwright/test";

import { storagePath } from "./e2e/fixtures/accounts";
import {
  BACKEND_URL,
  DEV_FRONT_PORT,
  DEV_FRONT_URL,
  OSM_STUB_URL,
  TELEGRAM_STUB_URL,
  backendEnv,
  frontEnv,
} from "./e2e/servers";

/**
 * Tests de navegador (fase B de l'AUDITv6 i fase C de l'AUDITv7; decisions a
 * l'ADR 0023 i l'ADR 0028).
 *
 * Playwright arrenca **els seus** servidors: el backend a 3105 amb una BD pròpia
 * a `.e2e/` (recreada a cada execució per `back/src/scripts/e2eServe.ts`) i el
 * front a 3103, amb el proxy `/api` apuntant-hi. Així no cal un `npm run dev`
 * obert, no es toca `back/data/` i dos desenvolupadors poden treballar alhora.
 *
 * El motor i el layout són metadata del projecte: `chromium` prova Leaflet a
 * escriptori (arrencada ràpida i estable al CI), `chromium-maplibre` repeteix
 * els recorreguts crítics amb el motor per defecte i `mobile-chrome` obre el
 * bottomsheet d'un Pixel 7. Les peticions a tessel·les i serveis externs
 * s'intercepten al fixture `e2e/fixtures/test.ts`. Açò no substitueix
 * `npm test`: la lògica pura i els formularis continuen provant-se amb Vitest.
 */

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
    baseURL: DEV_FRONT_URL,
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
      testIgnore: [/auth\.setup\.ts/, /mobile\.spec\.ts/, /production[\\/]/],
      use: { browserName: "chromium", storageState: storagePath("admin") },
      metadata: { engine: "leaflet", layout: "desktop" },
      dependencies: ["setup"],
    },
    {
      // El motor que ve la majoria d'usuaris amb WebGL2. No duplica la suite
      // sencera: només els recorreguts que toquen mapa, escriptura, permisos i
      // el panell d'OSM, que ha de funcionar igual amb els dos motors.
      name: "chromium-maplibre",
      testMatch: /(a11y|smoke|incidencies|monitoring|permissions|osmPush|puntsInteres)\.spec\.ts/,
      use: { browserName: "chromium", storageState: storagePath("admin") },
      metadata: { engine: "maplibre", layout: "desktop" },
      dependencies: ["setup"],
    },
    {
      name: "mobile-chrome",
      testMatch: /mobile\.spec\.ts/,
      use: { ...devices["Pixel 7"], storageState: storagePath("admin") },
      metadata: { engine: "leaflet", layout: "mobile" },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    {
      // API de Telegram de proves: el backend l'apunta amb `TELEGRAM_API_URL`.
      command: "npm run e2e:telegram-stub -w back",
      url: `${TELEGRAM_STUB_URL}/healthz`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      // OSM de proves: crea cada node amb dos segons de retard, perquè el push
      // d'un job es puga veure al navegador. El backend l'apunta amb
      // `OSM_API_URL` i un token fals.
      command: "npm run e2e:osm-stub -w back",
      url: `${OSM_STUB_URL}/healthz`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      command: "npm run e2e:serve -w back",
      url: `${BACKEND_URL}/healthz`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: backendEnv(DEV_FRONT_PORT),
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      command: "npm run e2e:serve -w front",
      url: DEV_FRONT_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: frontEnv(),
      stdout: "pipe",
      stderr: "pipe",
    },
  ],
});
