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
 * mai. `src/utils/**` té un terra propi perquè els informes PDF, les rutes, el
 * mapa natiu, l'estat dels hidrants, les constants d'incidències, les dades
 * offline, l'escala de lletra, el temps relatiu, les regles de contrasenya, els
 * límits de l'ADF, el manual i el calendari són codi pur que es pot doblar i
 * provar. `src/map/core/**` i
 * `src/shared/**` són el nucli estable i hi van alts.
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
          statements: 67,
          branches: 61,
          functions: 63,
          lines: 67,
          // Formularis i pantalles: tenen un terra propi, uns punts per sota
          // del global. Si no, el conjunt podria pujar a base de codi pur de
          // `map/core` mentre els formularis continuen sense executar-se mai.
          "src/features/**": {
            statements: 64,
            branches: 58,
            functions: 58,
            lines: 64,
          },
          // Shell del mapa i llistes: el `BottomSheet` i els avisos de la PWA.
          "src/components/**": {
            statements: 42,
            branches: 46,
            functions: 39,
            lines: 42,
          },
          // Utilitats: informes PDF, rutes, mapa natiu, estat d'hidrants,
          // constants d'incidències, dades offline, escala de lletra, temps
          // relatiu, regles de contrasenya, límits de l'ADF, manual i
          // calendari. És codi pur que es dobla i es prova; el terra propi
          // evita que els fitxers sense tests tornin a quedar per sota de la
          // mitjana.
          "src/utils/**": {
            statements: 99,
            branches: 99,
            functions: 99,
            lines: 99,
          },
          // Adaptadors de mapa: el mapa natiu es dobla i es prova el que decideix
          // l'adaptador (càmera, capes, esdeveniments, errors), no el pintat WebGL.
          "src/map/engines/**": {
            statements: 93,
            branches: 89,
            functions: 92,
            lines: 93,
          },
          // Nucli neutral i transversal: ha de ser el més cobert de l'app.
          "src/map/core/**": {
            statements: 90,
            branches: 93,
            functions: 93,
            lines: 90,
          },
          // Client d'API, caché i UI compartida.
          "src/shared/**": {
            statements: 79,
            branches: 69,
            functions: 79,
            lines: 78,
          },
        },
      },
    },
  }),
);
