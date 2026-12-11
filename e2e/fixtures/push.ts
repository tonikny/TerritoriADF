import { mkdirSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { expect, type APIRequestContext } from "@playwright/test";

/**
 * Dades i torn del recorregut del push d'OSM.
 *
 * L'spec d'escriptori i el de mòbil fan el mateix començament: una ADF amb
 * hidrants pendents creada per l'API, perquè el test comenci amb feina i no
 * depenga del seed. Cada projecte té la seua franja de números i l'spec es
 * queda el primer que estiga lliure, així una execució sobre un servidor
 * reutilitzat no topa amb l'ADF de l'anterior.
 *
 * El backend només fa un push alhora (un push nou respon `409`), i Playwright
 * fa córrer els projectes en paral·lel: `withPushSlot` els torna el torn amb un
 * pany al directori temporal del sistema.
 */
export const HIDRANTS_PER_PUSH = 4;

const DEFAULT_BAND = 330;
const ADF_BAND: Record<string, number> = {
  chromium: DEFAULT_BAND,
  "chromium-maplibre": 350,
  "mobile-chrome": 370,
};

const PUSH_LOCK = path.join(os.tmpdir(), "territoriadf-e2e-osm-push.lock");
/**
 * Un pany més vell que això és d'una execució que ha caigut (un push triga uns
 * deu segons). Ha de ser més curt que l'espera, o un pany mort no es recupera.
 */
const PUSH_LOCK_STALE_MS = 60_000;
const PUSH_LOCK_WAIT_MS = 90_000;

/** Executa `run` amb el torn del push; deixa el pany sempre. */
export async function withPushSlot<T>(run: () => Promise<T>): Promise<T> {
  const deadline = Date.now() + PUSH_LOCK_WAIT_MS;
  for (;;) {
    try {
      mkdirSync(PUSH_LOCK);
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") {
        throw err;
      }
      // El pany pot desaparèixer entre el `mkdir` i el `stat` (el deixa qui el té).
      const held = statSync(PUSH_LOCK, { throwIfNoEntry: false });
      if (!held) {
        continue;
      }
      if (Date.now() - held.mtimeMs > PUSH_LOCK_STALE_MS) {
        rmSync(PUSH_LOCK, { recursive: true, force: true });
        continue;
      }
      if (Date.now() > deadline) {
        throw new Error("Un altre test té el torn del push d'OSM des de fa massa estona", {
          cause: err,
        });
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  try {
    return await run();
  } finally {
    rmSync(PUSH_LOCK, { recursive: true, force: true });
  }
}

/** Crea l'ADF del projecte i hi posa `HIDRANTS_PER_PUSH` hidrants pendents. */
export async function seedPushAdf(
  request: APIRequestContext,
  projectName: string,
  retry: number,
): Promise<number> {
  const band = ADF_BAND[projectName] ?? DEFAULT_BAND;

  for (let attempt = 0; attempt < 10; attempt++) {
    const adfId = band + retry * 10 + attempt;
    const adf = await request.post("/api/adfs", {
      data: { id: adfId, nom: `Proves del push (${projectName})`, osm_relations: "R345699" },
    });
    // `400`: el número ja el té una execució anterior; se'n prova un altre.
    if (adf.status() === 400) {
      continue;
    }
    expect(adf.status()).toBe(201);

    for (let i = 0; i < HIDRANTS_PER_PUSH; i++) {
      const response = await request.post("/api/hidrants", {
        data: { adf_id: adfId, lat: 41.7, lon: 1.7 },
      });
      expect(response.status()).toBe(201);
    }
    return adfId;
  }

  throw new Error(`No hi ha cap número d'ADF lliure a la franja ${band} per a ${projectName}`);
}
