import { defineConfig } from "vitest/config";

import { testEnv } from "./tests/env.js";

/**
 * Configuració de la suite del backend.
 *
 * - `app.inject()` sobre `buildApp()`: no s'obre cap port.
 * - BD SQLite temporal **per fitxer** (`tests/setupDb.ts`): cada fitxer de test
 *   crea la seva, hi aplica `drizzle/` i l'esborra en acabar. Mai la BD de
 *   desenvolupament, i mai compartida amb cap altre fitxer ni execució.
 * - Per això els fitxers poden córrer en paral·lel (`fileParallelism`), amb un
 *   procés aïllat per fitxer (`pool: "forks"`). Dins d'un fitxer, els tests són
 *   en sèrie i cada un reinicia el món al `beforeEach`
 *   (vegeu `tests/helpers/db.ts`).
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["./tests/setupDb.ts"],
    env: testEnv,
    fileParallelism: true,
    sequence: { concurrent: false },
    pool: "forks",
    testTimeout: 15_000,
    hookTimeout: 30_000,
    coverage: {
      provider: "v8",
      reporter: ["text"],
      include: ["src/**/*.ts"],
      // Scripts d'operació i el punt d'entrada no formen part de la superfície
      // que es prova; `types.ts` només té tipus (0 % executable).
      exclude: ["src/scripts/**", "src/server.ts", "src/types.ts"],
      // Ratchet per sota de la mesura actual (~88 % línies; 87,9 % sentències,
      // 78,5 % branques i 90,5 % funcions): pot apujar-se, però no ha de baixar
      // sense justificar-ho. Les zones sense xarxa són el stream SSE de tracking
      // i els scripts d'operació.
      thresholds: {
        statements: 86,
        branches: 77,
        functions: 89,
        lines: 87,
      },
    },
  },
});
