import { defineConfig, mergeConfig } from "vitest/config";
import type { ConfigEnv } from "vite";

import viteConfigFactory from "./vite.config.ts";

/**
 * Configuració de la suite del front.
 *
 * S'estén `vite.config.ts` perquè els tests heretin l'àlies `@/` i la resta de
 * resolució del build: duplicar-ho aquí faria que tests i aplicació resolguessin
 * coses diferents.
 *
 * `coverage.include` fixa la superfície a `src/**`: sense això, el percentatge
 * només comptaria els mòduls que algun test ha carregat i un fitxer gran sense
 * tests no baixaria el número. Només queden fora el punt d'entrada, els tipus
 * d'entorn i els propis tests. El llindar és un ratchet: pot pujar-se, però no
 * ha de baixar sense justificar-ho; cada PR que afegeixi tests el puja.
 *
 * Els llindars globals diuen quant es cobreix; els de carpeta diuen **on** és
 * el forat. `src/features/**` (pantalles i formularis que escriuen dades) té un
 * objectiu propi lluny del global perquè, si no, el conjunt podria pujar a base
 * de codi pur de `map/core` mentre els formularis continuen sense executar-se
 * mai. `src/map/core/**` i `src/shared/**` són el nucli estable i hi van alts.
 *
 * `reporter: ["text"]` com al back: el CI llegeix el resum del log i no es
 * generen artefactes (`coverage/`) al disc.
 *
 * `vite.config.ts` és una funció de `ConfigEnv` i `mergeConfig` no la sabria
 * combinar, així que es resol abans amb l'entorn de Vitest (`mode: "test"`):
 * és el que fa que `vite-plugin-mkcert`, que només va al servidor de dev, no es
 * carregui aquí ni intenti baixar res de GitHub.
 */
const configEnv: ConfigEnv = {
  command: "serve",
  mode: "test",
  isSsrBuild: false,
  isPreview: false,
};

const viteConfig =
  typeof viteConfigFactory === "function" ? viteConfigFactory(configEnv) : viteConfigFactory;

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      coverage: {
        provider: "v8",
        reporter: ["text"],
        include: ["src/**/*.{ts,tsx}"],
        // El punt d'entrada només munta l'arrel i importa CSS; `vite-env.d.ts`
        // i els tests no són codi de l'aplicació.
        exclude: ["src/main.tsx", "src/vite-env.d.ts", "src/**/*.test.{ts,tsx}"],
        thresholds: {
          statements: 59,
          branches: 52,
          functions: 55,
          lines: 59,
          // Formularis i pantalles: tenen un terra propi, uns punts per sota
          // del global. Si no, el conjunt podria pujar a base de codi pur de
          // `map/core` mentre els formularis continuen sense executar-se mai.
          "src/features/**": {
            statements: 57,
            branches: 48,
            functions: 52,
            lines: 57,
          },
          // Shell del mapa i llistes: el `BottomSheet` i els avisos de la PWA.
          "src/components/**": {
            statements: 36,
            branches: 40,
            functions: 32,
            lines: 37,
          },
          // Adaptadors de mapa: el mapa natiu es dobla i es prova el que decideix
          // l'adaptador (càmera, capes, esdeveniments, errors), no el pintat WebGL.
          "src/map/engines/**": {
            statements: 91,
            branches: 87,
            functions: 89,
            lines: 91,
          },
          // Nucli neutral i transversal: ha de ser el més cobert de l'app.
          "src/map/core/**": {
            statements: 85,
            branches: 88,
            functions: 87,
            lines: 84,
          },
          // Client d'API, caché i UI compartida.
          "src/shared/**": {
            statements: 75,
            branches: 65,
            functions: 73,
            lines: 75,
          },
        },
      },
    },
  }),
);
