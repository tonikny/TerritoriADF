import type { FastifyInstance } from "fastify";

/**
 * Rutes exclusives dels tests de navegador (fase B de l'AUDITv6).
 *
 * Només existeixen quan `E2E_ROUTES=1`, una variable que fixa
 * `playwright.config.ts` al servidor de proves i que no és mai al desplegament.
 * La comprovació de `NODE_ENV` és una segona barrera: encara que algú hi posi
 * la variable en un entorn de producció, la ruta no s'hi registra.
 * Serveixen per provocar un error 500 de veritat i comprovar que la cadena
 * error → captura → panell funciona en una sessió real, sense inventar-se una
 * fallada tocant la BD ni cap servei extern.
 *
 * `hide: true` la deixa fora de l'OpenAPI: no és part del contracte públic i
 * els tests d'`apiDocs` no l'han de veure (allà la variable no hi és).
 */
export function registerE2ERoutes(app: FastifyInstance): void {
  if (process.env.E2E_ROUTES !== "1" || process.env.NODE_ENV === "production") {
    return;
  }

  // Una ruta estática per projecte de Playwright: comparteixen BD i el
  // monitoratge desa la **plantilla** de la ruta, no la URL. Amb un paràmetre,
  // tots dos projectes caurien al mateix fingerprint i un test resoldria o
  // ignoraria l'error de l'altre.
  for (const project of ["chromium", "chromium-maplibre", "mobile-chrome"] as const) {
    app.get(
      `/api/e2e/boom/${project}`,
      {
        schema: {
          hide: true,
          tags: ["e2e"],
          summary: "Provoca un 500 per als tests de navegador",
          security: [],
        },
      },
      async () => {
        throw new Error("Error provocat pel test de navegador (E2E)");
      },
    );
  }
}
