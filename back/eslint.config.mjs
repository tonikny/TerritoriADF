import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  {
    ignores: ["dist", "node_modules", "coverage", "eslint.config.mjs", "drizzle.config.ts"],
  },

  js.configs.recommended,

  ...tseslint.configs.recommended,

  prettier,

  {
    files: ["**/*.ts"],

    languageOptions: {
      parserOptions: {
        // Inclou `src`, `tests` i la config de Vitest: si el projecte només
        // apuntés a `src`, ESLint no podria analitzar els fitxers de test.
        project: "./tsconfig.test.json",
        tsconfigRootDir: import.meta.dirname,
      },

      globals: globals.node,
    },

    rules: {
      eqeqeq: "error",
      curly: "error",
      "prefer-const": "error",
      "no-var": "error",
      "no-console": "error",

      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
    },
  },

  // N-17: ni el codi ni els tests poden reintroduir `any` implícits des de
  // `JSON.parse`, `request.body` o respostes d'inject; cada lloc declara la
  // forma que espera abans de fer-la servir.
  {
    files: ["src/**/*.ts", "tests/**/*.ts"],

    rules: {
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
    },
  },
  // V6-05: el creixement té fre. Es compten les línies de codi (sense buides
  // ni comentaris), i el límit és el dels mòduls del monitoratge. La llista de
  // sota és el deute que queda: només pot minvar.
  {
    files: ["src/**/*.ts"],

    rules: {
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
    },
  },

  // Deute de mida (V6-05): fitxers que encara no s'han partit, amb les línies
  // de codi que tenien quan es va activar la regla. La llista només pot minvar:
  // en partir-ne un, treu-lo, i no hi afegeixis res de nou.
  {
    files: [
      "src/db/repositories/hidrantsRepository.ts", // 391
      "src/db/schema.ts", // 307
      "src/routes/osm.ts", // 364
      "src/routes/telegram.ts", // 317
      "src/services/osmPushSync.ts", // 404
    ],

    rules: {
      "max-lines": "off",
    },
  },
);
