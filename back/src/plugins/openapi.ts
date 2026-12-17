import fastifySwagger from "@fastify/swagger";
import fastifySwaggerUi from "@fastify/swagger-ui";
import type { FastifyInstance } from "fastify";
import { jsonSchemaTransform } from "fastify-type-provider-zod";

import { APP_NAME } from "../utils/appInfo.js";
import { config } from "../utils/config.js";

/**
 * OpenAPI generat a partir dels esquemes Zod de les rutes natives: el mateix
 * esquema valida la petició, tipa el handler i documenta l'endpoint.
 *
 * - `GET /api/openapi.json`: document màquina-llegible (també per als agents).
 * - `GET /api/docs`: UI de Swagger.
 *
 * Només existeix quan `OPENAPI_ENABLED` és cert (per defecte, fora de
 * producció): al servidor desplegat no es publica l'inventari de l'API i les
 * dues rutes responen 404, com qualsevol path desconegut.
 *
 * Totes les rutes declaren esquema, així que el document cobreix tota l'API.
 */
export async function registerOpenApi(app: FastifyInstance): Promise<void> {
  if (!config.OPENAPI_ENABLED) {
    app.log
      .child({ module: "openapi", operation: "disabled" })
      .info("Documentació OpenAPI desactivada: /api/docs i /api/openapi.json responen 404");
    return;
  }

  // Fora de desenvolupament (i dels tests) la doc oberta és una fuita: un
  // desplegament manual sense `NODE_ENV` agafaria el valor per defecte.
  const nodeEnv = process.env.NODE_ENV;
  if (nodeEnv !== "development" && nodeEnv !== "test") {
    app.log
      .child({ module: "openapi", operation: "enabled", nodeEnv: nodeEnv ?? null })
      .warn(
        "Documentació OpenAPI oberta fora de desenvolupament: /api/docs i /api/openapi.json són públics. Posa OPENAPI_ENABLED=false o NODE_ENV=production per tancar-los.",
      );
  }

  await app.register(fastifySwagger, {
    openapi: {
      openapi: "3.1.0",
      info: {
        title: `${APP_NAME} API`,
        description:
          "API d'hidrants, incidències, OSM i tracking. Totes les rutes declaren esquema Zod.",
        version: "1.0.0",
      },
      tags: [
        { name: "health", description: "Salut i preparació del servei" },
        { name: "config", description: "Configuració pública del client" },
        { name: "auth", description: "Sessió, contrasenya i enllaços d'accés" },
        { name: "adfs", description: "ADFs, fronteres i seguiment compartit" },
        { name: "hidrants", description: "Hidrants (lectura pública, mutacions amb permís)" },
        { name: "incidencies", description: "Incidències i el seu historial d'esdeveniments" },
        { name: "agenda", description: "Agenda i activitats planificades de cada ADF" },
        { name: "users", description: "Gestió d'usuaris" },
        { name: "tracking", description: "OwnTracks: estat, posicions i stream SSE" },
        { name: "osm", description: "Sincronització bidireccional amb OpenStreetMap" },
        { name: "overpass", description: "Consultes a l'API Overpass" },
        { name: "routing", description: "Càlcul de rutes (GraphHopper)" },
        { name: "telegram", description: "Bots i notificacions de Telegram" },
      ],
      // La sessió viatja a la cookie httpOnly; el document la declara un cop i
      // cada operació la requereix per defecte, excepte les públiques, que
      // porten `security: []` al seu esquema.
      components: {
        securitySchemes: {
          cookieAuth: {
            type: "apiKey",
            in: "cookie",
            name: "auth_token",
            description: "Cookie de sessió httpOnly que deixa `POST /api/auth/login` (30 dies).",
          },
        },
      },
      security: [{ cookieAuth: [] }],
    },
    transform: jsonSchemaTransform,
  });

  await app.register(fastifySwaggerUi, {
    routePrefix: "/api/docs",
    uiConfig: { docExpansion: "list", deepLinking: true },
  });

  // Document en una ruta estable (la UI el serveix a /api/docs/json): així el
  // client del front, els agents i qualsevol eina poden consumir-lo sense
  // dependre de la UI.
  app.get("/api/openapi.json", { schema: { hide: true } }, async () => app.swagger());
}
