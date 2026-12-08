import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Configuració dels fitxers de l'arrel, com `playwright.config.ts`.
 *
 * `front/`, `back/`, `packages/` i `e2e/` tenen la seva pròpia: ESLint usa la
 * configuració més propera a cada fitxer i aquesta no s'hi barreja.
 */
export default tseslint.config(
  {
    ignores: [
      "front/**",
      "back/**",
      "packages/**",
      "e2e/**",
      "scripts/**",
      "node_modules/**",
      "dist/**",
      "test-results/**",
      "playwright-report/**",
    ],
  },
  {
    files: ["*.ts"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, prettier],
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
);
