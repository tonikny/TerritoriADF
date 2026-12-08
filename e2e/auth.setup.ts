import fs from "node:fs/promises";
import path from "node:path";
import { test as setup, expect } from "@playwright/test";

import { ACCOUNTS, E2E_PASSWORD } from "./fixtures/accounts";

/**
 * Sessió dels comptes e2e: es fa el login per l'API (la mateixa ruta que el
 * formulari) i es desa la cookie `httpOnly` a `storageState`.
 *
 * Així els recorreguts comencen ja autenticats i el formulari de login només
 * es prova on és el subjecte (recorregut 1). Un `storageState` per compte evita
 * que una sessió es filtre d'un test a un altre.
 */
for (const [name, account] of Object.entries(ACCOUNTS)) {
  setup(`inicia sessió com a ${name}`, async ({ request }) => {
    const response = await request.post("/api/auth/login", {
      data: { username: account.username, password: E2E_PASSWORD },
    });
    expect(response.status()).toBe(200);

    await fs.mkdir(path.dirname(account.storageState), { recursive: true });
    await request.storageState({ path: account.storageState });
  });
}
