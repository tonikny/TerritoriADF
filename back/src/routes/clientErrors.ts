import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import {
  createErrorBudget,
  sanitizeClientRoute,
  sanitizeClientStack,
  sanitizeClientText,
} from "../services/clientErrors.js";
import { enqueueClientError } from "../services/clientErrorIssues.js";

/**
 * `POST /api/client-errors` — errors que només veu el navegador.
 *
 * És una de les dues rutes d'escriptura obertes sense sessió (l'altra, el
 * comptador anònim del motor de mapa, `POST /api/map-engine`): els errors de la pantalla
 * de login també compten i el client no hi pot enviar credencials. Per això el
 * cos és petit i tancat (4 KB, camps acotats) i hi ha un fre per IP de 20
 * peticions per minut. El guard d'origen (`plugins/originGuard.ts`) ja rebutja
 * les mutacions d'un altre host, i la resposta és `204`: el client no n'ha de
 * fer res ni reintentar.
 *
 * La simbolització (fins a tres mapes, 2 s cadascun) **no** es fa dins de la
 * petició: s'encua a `services/clientErrorQueue.ts` i la resposta surt abans.
 * Si la cua és plena, l'error es desa amb la pila crua.
 *
 * L'error s'agrupa a `monitoring_issues` amb origen `client` i es veu al panell
 * com qualsevol altre; el motor d'alertes té la seva regla (`client_errors`).
 * Desar-lo no pot canviar mai la resposta: va dins d'un `try`.
 *
 * El text del client no es fa servir mai per decidir res: només s'imprimeix.
 */

/**
 * La pila es queda en el que de debò s'imprimeix: 1.200 caràcters, la capçalera
 * i les primeres línies, no les mil del bundle. El camp de l'esquema i el
 * retall del log comparteixen aquesta xifra, i el front la repeteix
 * (`clientErrorReporter.ts`) per no enviar un cos que es rebutjaria.
 */
const MAX_STACK = 1_200;

/**
 * Cos màxim. Amb els camps de l'esquema (300 + 1.200 + 200 + 40 caràcters) i el
 * pitjor cas d'escapament JSON, 4 KB deixen marge de sobres.
 */
const BODY_LIMIT_BYTES = 4 * 1024;

const clientErrorBody = z.object({
  kind: z
    .enum(["error", "unhandledrejection", "boundary"])
    .describe("Origen de l'error al navegador"),
  message: z.string().min(1).max(300).describe("Missatge de l'excepció"),
  stack: z.string().max(MAX_STACK).optional().describe("Pila, si el navegador en dona"),
  route: z.string().max(200).optional().describe("Camí de la SPA on ha passat (sense query)"),
  app_version: z.string().max(40).optional().describe("Versió o SHA del build del front"),
});

export function registerClientErrorRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const budget = createErrorBudget({ limit: 20, windowMs: 60_000 });

  typed.post(
    "/api/client-errors",
    {
      bodyLimit: BODY_LIMIT_BYTES,
      schema: {
        tags: ["monitoring"],
        summary: "Error del navegador (excepció, promesa rebutjada o error de React)",
        security: [],
        body: clientErrorBody,
      },
    },
    async (request, reply) => {
      if (!budget.allow(request.ip)) {
        request.log.warn({ ip: request.ip }, "Errors de client descartats: fre per IP");
        return reply
          .code(429)
          .header("Retry-After", "60")
          .send({ error: "Massa errors seguits", code: "RATE_LIMITED" });
      }

      const body = request.body;
      // Un `debug` per error: la resposta 204 i l'event ja porten el `requestId`,
      // i una línia `warn` per cada error d'un bucle omplia el log.
      request.log.debug(
        {
          client_error: {
            kind: body.kind,
            message: sanitizeClientText(body.message, 300),
            route: sanitizeClientRoute(body.route),
            app_version: body.app_version ? sanitizeClientText(body.app_version, 40) : null,
            stack: body.stack ? sanitizeClientStack(body.stack, MAX_STACK) : null,
          },
        },
        "Error al client",
      );

      const queued = enqueueClientError({
        kind: body.kind,
        message: sanitizeClientText(body.message, 300),
        stack: body.stack ? sanitizeClientStack(body.stack, MAX_STACK) : null,
        route: sanitizeClientRoute(body.route),
        requestId: String(request.id),
      });

      if (!queued) {
        request.log.warn(
          { route: sanitizeClientRoute(body.route) },
          "Cua d'errors del navegador plena: desat sense traduir",
        );
      }

      // 204 sense cos: el client no ha de fer res amb la resposta.
      return reply.code(204).send("");
    },
  );
}
