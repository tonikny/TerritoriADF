import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Els tests de navegador són codi Node, però els callbacks de
 * `page.evaluate` s'executen al navegador: calen els globals dels dos mons.
 */
export default tseslint.config({
  files: ["**/*.ts"],
  extends: [js.configs.recommended, ...tseslint.configs.recommended, prettier],
  languageOptions: {
    globals: { ...globals.node, ...globals.browser },
    parserOptions: { tsconfigRootDir: import.meta.dirname },
  },
});
