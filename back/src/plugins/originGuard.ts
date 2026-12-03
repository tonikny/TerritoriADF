import type { FastifyInstance } from "fastify";

/**
 * Guard d'origen per a les mutacions
 *
 * `SameSite=lax` de la cookie de sessió atura la majoria de CSRF, però un
 * `POST` de formulari des d'un altre lloc encara arriba al backend. Aquest hook
 * tanca aquesta escletxa a la petició: si una mutació porta `Origin` (o, si no
 * n'hi ha, `Referer`) d'un host diferent del de la petició, es respon 403 abans
 * d'arribar a cap handler.
 *
 * El perímetre de xarxa (ports a loopback, TLS, HSTS, CSP, `limit_req`) és al
 * Nginx del host; vegeu l'ADR 0017 i `docs/DEV.md` §10.12.
 */

/** Només els mètodes que canvien estat; `GET`/`HEAD`/`OPTIONS` no es comproven. */
const MUTATING_METHODS: ReadonlySet<string> = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Els ports per defecte del protocol no formen part de la comparació: el
 * `Host` que arriba del Nginx del host és `$host` (sense port) i un `Origin`
 * explícit pot portar `:443` o no.
 */
function normalizeHost(host: string): string {
  return host
    .trim()
    .toLowerCase()
    .replace(/:(80|443)$/, "");
}

/** Host d'una URL (`Origin` o `Referer`); `null` si no és una URL vàlida. */
function hostFromUrl(value: string): string | null {
  try {
    const { host } = new URL(value);
    return host ? normalizeHost(host) : null;
  } catch {
    return null;
  }
}

/**
 * Registra el guard a l'arrel de l'aplicació, abans dels hooks d'autenticació:
 * una mutació d'origen aliè es descarta sense desxifrar cap token.
 *
 * Un client que no és un navegador —el webhook de Telegram, `curl`, els
 * scripts— no envia ni `Origin` ni `Referer`: no hi ha res a comparar i passa.
 */
export function registerOriginGuard(app: FastifyInstance): void {
  app.addHook("onRequest", async (request, reply) => {
    if (!MUTATING_METHODS.has(request.method)) {
      return;
    }

    const { origin, referer, host } = request.headers;
    const source =
      typeof origin === "string" ? origin : typeof referer === "string" ? referer : null;
    if (source === null) {
      return;
    }

    const sourceHost = hostFromUrl(source);
    if (sourceHost !== null && host && normalizeHost(host) === sourceHost) {
      return;
    }

    request.log.warn({ origin: source, host }, "Mutació amb origen aliè rebutjada");
    return reply.code(403).send({ error: "Origen no permès", code: "ORIGIN_NOT_ALLOWED" });
  });
}
