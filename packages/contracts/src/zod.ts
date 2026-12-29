import { config } from "zod";
import * as z from "zod";

/**
 * Zod prova `eval` per detectar si pot compilar els esquemes amb JIT. Amb una
 * CSP estricta (`script-src 'self'`), el navegador bloqueja la prova i emet un
 * avís de seguretat encara que el `try` el capturi. Al navegador es desactiva
 * el JIT abans de construir cap esquema; al backend es manté.
 *
 * El fitxer està marcat amb efectes secundaris a `package.json` perquè el
 * bundler no elimini aquesta crida en importar només `z`.
 */
if ("window" in globalThis) {
  config({ jitless: true });
}

export { z };
