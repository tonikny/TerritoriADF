import { getDatabase } from "./db/index.js";
import { buildApp } from "./app.js";
import { config } from "./utils/config.js";
import { logger } from "./utils/logger.js";
import { flushStats } from "./plugins/metrics.js";
import { flushLeafletCases } from "./services/engineUsage.js";
import { reconcileAttachmentFiles } from "./services/federationAttachmentStore.js";
import { startMqttService, stopMqttService } from "./services/mqtt.js";
import { resumeSyncJobs } from "./services/syncJobs.js";
import { telegramConfigured } from "./utils/telegram.js";

/**
 * Punt d'entrada del procés: construeix l'app (`buildApp()`) amb la BD del
 * procés, escolta el port, arrenca MQTT i instal·la l'aturada ordenada. Tota la
 * resta (plugins, rutes, autorització) viu a `app.ts` i als mòduls de `routes/`,
 * de manera que un test pot importar `buildApp()` sense obrir cap port.
 */
/**
 * Errors que arriben fora d'una petició: només s'hi registren, perquè no hi ha
 * ni ruta ni `requestId` per creuar-los. Amb un `listener` l'excepció no atura
 * el procés, així que el segon handler ho fa explícitament.
 */
process.on("unhandledRejection", (reason) => {
  logger
    .child({ module: "process", operation: "unhandledRejection" })
    .error({ err: reason }, "Promesa rebutjada sense gestionar");
});

process.on("uncaughtException", (error) => {
  logger
    .child({ module: "process", operation: "uncaughtException" })
    .fatal({ err: error }, "Excepció no capturada");
  process.exit(1);
});

const start = async (): Promise<void> => {
  const database = getDatabase();
  const app = await buildApp({ database });

  try {
    await app.listen({
      host: "0.0.0.0",
      port: config.PORT,
    });
    app.log.child({ operation: "startup" }).info({ port: config.PORT }, "API running");

    // Un desplegament sense bot tindria alertes i digest muts: es diu a
    // l'arrencada (i el panell ho ensenya) en lloc de callar.
    if (!telegramConfigured()) {
      app.log
        .child({ operation: "startup" })
        .warn(
          "Alertes i digest del monitoratge desactivats: falten TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID",
        );
    }

    startMqttService().catch((err: Error) => {
      app.log
        .child({ operation: "startup" })
        .warn({ err: err.message }, "Servei MQTT no disponible");
    });

    // Jobs de push d'OSM (V4-03): un push interromput per un reinici o una
    // caiguda torna a la cua i es reprèn des del que la BD diu que falta.
    resumeSyncJobs();

    // Adjunts de comunicats (ADR 0041): esborra els fitxers orfes d'una
    // escriptura interrompuda o d'un esborrat que va fallar.
    try {
      const attachments = reconcileAttachmentFiles();
      app.log.child({ operation: "startup" }).info({ attachments }, "Adjunts reconciliats");
    } catch (err) {
      app.log
        .child({ operation: "startup" })
        .warn({ err }, "No s'han pogut reconciliar els adjunts");
    }
  } catch (err) {
    app.log.child({ operation: "startup" }).fatal({ err }, "Error arrencant servidor");
    process.exit(1);
  }

  // Aturada ordenada (Ctrl+C / SIGTERM): tanca Fastify, MQTT i SQLite perquè
  // tsx watch surti net.
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    app.log.child({ operation: "shutdown" }).info("Aturant servei...");
    try {
      void app.close();
    } catch {
      /* noop */
    }
    stopMqttService();
    // Últim abocament de les mètriques i dels casos de Leaflet: l'interval de
    // 60 s pot no haver arribat.
    flushStats();
    flushLeafletCases();
    try {
      database.close();
    } catch {
      /* noop */
    }
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
};

void start().catch((err: unknown) => {
  logger.child({ operation: "startup" }).fatal({ err }, "No s'ha pogut arrencar el servei");
  process.exit(1);
});
