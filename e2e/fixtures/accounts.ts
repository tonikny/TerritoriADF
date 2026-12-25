import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Comptes i dades del món e2e. Han de coincidir amb
 * `back/src/scripts/seedE2E.ts`: si allà canvia un usuari, ací també.
 *
 * La contrasenya és fixa a propòsit (només per a la BD de `.e2e/`), i es pot
 * canviar amb `E2E_PASSWORD` per a tots dos costats alhora.
 */
export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? "ProvaE2E123";

export const ADF_PRIMARY = 278;
export const ADF_NEIGHBOUR = 279;
export const HIDRANT_PRIMARY = "e2e-hidrant-1";

// Arrel del repositori a partir d'aquest fitxer (`e2e/fixtures/`), no del cwd.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const E2E_DIR = path.join(ROOT, ".e2e");

/** `storageState` absolut: no depèn del directori des d'on s'executa Playwright. */
export function storagePath(name: "admin" | "coordinator" | "volunteer" | "neighbour"): string {
  return path.join(E2E_DIR, "auth", `${name}.json`);
}

export const ACCOUNTS = {
  admin: { username: "admin", storageState: storagePath("admin") },
  coordinator: { username: "278/001", storageState: storagePath("coordinator") },
  // El mateix voluntari del seed (`278/GI/001`): serveix per mirar el que veu
  // algú que no pot configurar res.
  volunteer: { username: "278/GI/001", storageState: storagePath("volunteer") },
  // Coordinador de l'ADF veïna (279): serveix per llegir des d'una altra ADF.
  neighbour: { username: "279/001", storageState: storagePath("neighbour") },
} as const;
