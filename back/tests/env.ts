/**
 * Entorn de la suite de tests del backend.
 *
 * `DB_PATH` no és aquí: cada fitxer de test obre la seva BD temporal i el fixa
 * a `tests/setupDb.ts` abans que el fitxer importi `src/db/index.ts`. Aquest
 * mòdul només fixa les variables que `config.ts` exigeix (o que canvien el
 * comportament) per no dependre de `back/.env`. Els secrets són dummies: no
 * surten mai del procés de test.
 */
export const testEnv: Record<string, string> = {
  NODE_ENV: "test",
  JWT_SECRET: "test-jwt-secret-territoriadf-0123456789",
  ENCRYPTION_SECRET: "test-encryption-secret-territoriadf-0123456789",
  MQTT_ADMIN_PASSWORD: "test-admin-password",
  MQTT_BACKEND_PASSWORD: "test-backend-password",
  FASTIFY_LOGLEVEL: "silent",
  TRUST_PROXY: "false",
  BASE_DOMAIN_URL: "localhost",
  // Buits a propòsit: cap test ha de sortir a la xarxa (OSM, Telegram).
  OSM_ACCESS_TOKEN: "",
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_CHAT_ID: "",
};
