import { buildApp } from "../app.js";
import { openDefaultDatabase } from "../db/database.js";
import { config } from "../utils/config.js";
import { logger } from "../utils/logger.js";
import { prepareE2EDatabase } from "./seedE2E.js";

/**
 * Servidor del backend per als tests de navegador.
 *
 * Fa el mateix que `server.ts` (construir l'app i escoltar) amb tres diferències
 * que només vol el test: escolta a loopback, no arranca MQTT (els recorreguts no
 * el fan servir i un broker absent només faria soroll) i abans de res recrea la
 * BD de `.e2e/` amb `prepareE2EDatabase()`. Playwright l'engega com a
 * `webServer`, així que cada execució parteix del mateix món.
 */
const dbPath = prepareE2EDatabase();
const database = openDefaultDatabase();
const app = await buildApp({ database });

await app.listen({ host: "127.0.0.1", port: config.PORT });
logger
  .child({ module: "e2e", operation: "startup" })
  .info({ port: config.PORT, db_path: dbPath }, "Servidor e2e escoltant");

let shuttingDown = false;
const shutdown = (): void => {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  void app.close().finally(() => {
    database.close();
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
