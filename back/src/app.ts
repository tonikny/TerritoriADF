import { randomUUID } from "node:crypto";
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";

import type { DatabaseHandle } from "./db/database.js";
import { setDatabase } from "./db/index.js";
import { registerAuth } from "./plugins/auth.js";
import { registerErrorHandler, registerNotFound } from "./plugins/errors.js";
import { registerMetrics } from "./plugins/metrics.js";
import { registerOpenApi } from "./plugins/openapi.js";
import { registerOriginGuard } from "./plugins/originGuard.js";
import { registerRoutes } from "./routes/index.js";
import { defaultDeps, type ServiceDeps } from "./services/deps.js";
import { config } from "./utils/config.js";
import { logger, maskSecretUrl } from "./utils/logger.js";

/** Capçalera per on viatja l'ID de la petició, d'entrada i de sortida. */
const REQUEST_ID_HEADER = "x-request-id";

/**
 * Només s'accepta un ID extern si és curt i d'un alfabet innocu: el valor acaba
 * al log, i una capçalera lliure hi podria injectar línies o inflar-lo.
 */
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;

function requestIdFromHeader(header: string | string[] | undefined): string | null {
  const raw = Array.isArray(header) ? header[0] : header;
  const candidate = raw?.trim();
  return candidate && REQUEST_ID_PATTERN.test(candidate) ? candidate : null;
}

/**
 * Dependències que `buildApp()` accepta. Totes són opcionals: sense elles
 * l'aplicació fa servir la BD i la configuració del procés, com sempre.
 */
export interface AppDependencies {
  /** BD on treballarà aquesta aplicació (tests, eines i futurs E2E). */
  database?: DatabaseHandle;
  /**
   * Ports de servei (notifier i rellotge). El que no s'hi passi fa servir el
   * `defaultDeps` del mòdul; els tests hi passen un `Notifier` i un `Clock`
   * falsos perquè cap test surti a la xarxa ni esperi el rellotge real.
   */
  services?: Partial<ServiceDeps>;
}

/**
 * Fàbrica de l'aplicació: munta plugins, guards i rutes i retorna la instància
 * de Fastify **sense escoltar cap port**. Qui arrenca el servei és `server.ts`
 * (o un test, que pot fer `app.inject()` directament).
 *
 * `deps.database` decideix contra quina BD treballa l'aplicació. És una
 * dependència de procés, no de petició: `better-sqlite3` és síncrona i cada
 * procés obre un sol fitxer.
 *
 * Orde: primer els compiladors d'esquema, el guard d'origen i l'autenticació
 * (les rutes en depenen), després l'error handler, l'OpenAPI i les rutes.
 */
export async function buildApp(deps: AppDependencies = {}): Promise<FastifyInstance> {
  if (deps.database) {
    setDatabase(deps.database);
  }

  const services: ServiceDeps = { ...defaultDeps, ...deps.services };

  const app = Fastify({
    // `FastifyBaseLogger` explícit: la instància queda tipada amb el logger de
    // Fastify (no amb el `Logger` concret de pino) i es pot passar a qualsevol
    // plugin que rebi `FastifyInstance`.
    loggerInstance: logger.child({ module: "server", operation: "api" }) as FastifyBaseLogger,
    // Darrere d'un proxy invers, X-Forwarded-For és la IP real (necessari per als
    // límits de login). Desactivat per defecte: només s'activa amb TRUST_PROXY=true.
    trustProxy: config.TRUST_PROXY,
    // L'ID de petició és el fil que uneix client, resposta i log: si el client (o
    // un proxy) n'envia un de vàlid, es respecta; si no, se'n genera un d'únic.
    genReqId: (req) => requestIdFromHeader(req.headers[REQUEST_ID_HEADER]) ?? randomUUID(),
  });

  if (process.env.NODE_ENV === "production" && !config.TRUST_PROXY) {
    logger.warn(
      "TRUST_PROXY=false en producció: el límit de login per IP queda desactivat; activa'l darrere de nginx",
    );
  }

  // Validació i serialització amb els esquemes Zod de cada ruta.
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.addHook("onRequest", (request, reply, done) => {
    // `operation` acaba a cada línia de la petició: el camí del webhook de
    // Telegram hi portaria el secret del bot.
    request.log = request.log.child({
      module: "http",
      operation: maskSecretUrl(request.url.split("?")[0] ?? request.url),
    });
    // El mateix ID torna al client a totes les respostes (també a les d'èxit),
    // perquè qualsevol incidència es pugui creuar amb el log del backend.
    reply.header(REQUEST_ID_HEADER, request.id);
    done();
  });

  // Abans de l'autenticació: una mutació d'origen aliè es descarta sense
  // desxifrar cap token (vegeu `plugins/originGuard.ts`).
  registerOriginGuard(app);

  await registerAuth(app);
  registerErrorHandler(app, services);
  // Comptador de peticions: el hook `onResponse` i l'interval de 60 s que
  // l'aboca a la BD. Va abans de les rutes perquè totes hi passin.
  registerMetrics(app, services);
  await registerOpenApi(app);

  // Totes les rutes són natives: esquema Zod i `preHandler` (sessió, permís i
  // abast d'ADF) declarats al costat del handler.
  registerRoutes(app, services);

  registerNotFound(app);

  return app;
}
