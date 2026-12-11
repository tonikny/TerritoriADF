import path from "node:path";
import { fileURLToPath } from "node:url";

import { E2E_PASSWORD } from "./fixtures/accounts";

/**
 * Rutes i entorn dels servidors de proves. Els comparteixen el config del
 * servidor de desenvolupament (`playwright.config.ts`) i el del build de
 * producció (`playwright.production.config.ts`).
 */
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const E2E_DIR = path.resolve(HERE, "..", ".e2e");

export const BACK_PORT = 3105;
export const DEV_FRONT_PORT = 3103;
export const PROD_FRONT_PORT = 3107;
export const TELEGRAM_STUB_PORT = 3106;
export const OSM_STUB_PORT = 3108;

export const BACKEND_URL = `http://127.0.0.1:${BACK_PORT}`;
export const DEV_FRONT_URL = `http://127.0.0.1:${DEV_FRONT_PORT}`;
export const PROD_FRONT_URL = `http://127.0.0.1:${PROD_FRONT_PORT}`;
export const TELEGRAM_STUB_URL = `http://127.0.0.1:${TELEGRAM_STUB_PORT}`;
export const OSM_STUB_URL = `http://127.0.0.1:${OSM_STUB_PORT}`;

export function inheritedEnv(): Record<string, string> {
  const inherited: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      inherited[key] = value;
    }
  }
  return inherited;
}

/**
 * Entorn del backend de proves. `NODE_ENV=test` fa que `config.ts` no llegeixi
 * `back/.env` (els secrets reals no hi entren); els dummies cobreixen les
 * variables obligatòries i Telegram/OSM apunten als servidors de proves. MQTT
 * queda apuntat a un port mort a propòsit.
 */
export function backendEnv(frontPort: number): Record<string, string> {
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
    BASE_DOMAIN_URL: `127.0.0.1:${frontPort}`,
    FASTIFY_LOGLEVEL: "warn",
    TELEGRAM_BOT_TOKEN: "",
    TELEGRAM_CHAT_ID: "",
    // Els punts de Telegram (getChat, sendMessage...) van al servidor de proves.
    TELEGRAM_API_URL: TELEGRAM_STUB_URL,
    // L'OSM de proves triga a crear cada node, perquè el push es puga veure
    // mentre dura. Sense token, el job fallaria abans de començar.
    OSM_ACCESS_TOKEN: "e2e-osm-token",
    OSM_API_URL: OSM_STUB_URL,
    GRAPHHOPPER_API_KEY: "",
    MONITOR_STATE_DIR: path.join(E2E_DIR, "monitor"),
  };
}

/** Entorn del front: el proxy `/api` apunta al backend de proves. */
export function frontEnv(): Record<string, string> {
  return {
    ...inheritedEnv(),
    VITE_API_PROXY_TARGET: BACKEND_URL,
  };
}
