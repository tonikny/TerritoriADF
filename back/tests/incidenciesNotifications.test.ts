import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "../src/db/index.js";
import { incidencies } from "../src/db/schema.js";
import type { Clock, Notifier } from "../src/ports.js";
import { IncidenciesService } from "../src/services/incidenciesService.js";
import { ADF_278, resetWorld } from "./helpers/db.js";

/**
 * Les notificacions i el rellotge entren pels ports (`src/ports.ts`): el test
 * comprova el domini sense mockejar cap mòdul i sense sortir a la xarxa.
 */
const CLOCK_ISO = "2026-11-27T10:00:00.000Z";

function fakeNotifier() {
  return {
    notifyAdmins: vi.fn<(text: string) => Promise<void>>(async () => {}),
    notifyAdf: vi.fn<(adfId: number, text: string) => Promise<void>>(async () => {}),
  };
}

function fakeDeps(notifier: Notifier) {
  const clock: Clock = { nowIso: () => CLOCK_ISO };
  return { notifier, clock };
}

const VOLUNTARI = { id: "user-vol-278", username: "278/002", adf_id: ADF_278, role: "voluntari" };

beforeEach(() => {
  resetWorld();
});

describe("IncidenciesService: notificacions fora de la transacció", () => {
  it("notifica l'admin i el grup de l'ADF quan la incidència ja és a la BD", () => {
    const notifier = fakeNotifier();
    // Quantes incidències hi ha a la BD en el moment de notificar: si la
    // notificació sortís abans del commit, en veuria zero.
    let rowsWhenNotified = -1;
    notifier.notifyAdmins.mockImplementation(async () => {
      rowsWhenNotified = db.select().from(incidencies).all().length;
    });

    const incidencia = IncidenciesService.createIncidencia(
      {
        titol: "Foc al bosc",
        tipus: "FOC",
        lat: 41.6,
        lon: 1.6,
        comentari: "Fum",
        adf_id: ADF_278,
        usuari_id: VOLUNTARI.id,
        nom_usuari: VOLUNTARI.username,
        rol_usuari: VOLUNTARI.role,
        clientBaseUrl: "http://localhost",
      },
      fakeDeps(notifier),
    );

    expect(incidencia.creat_at).toBe(CLOCK_ISO);
    expect(rowsWhenNotified).toBe(1);
    expect(
      db.select().from(incidencies).where(eq(incidencies.id, incidencia.id)).get(),
    ).toBeDefined();
    expect(notifier.notifyAdmins).toHaveBeenCalledTimes(1);
    expect(notifier.notifyAdmins).toHaveBeenCalledWith(expect.stringContaining("Foc al bosc"));
    expect(notifier.notifyAdf).toHaveBeenCalledWith(
      ADF_278,
      expect.stringContaining("Foc al bosc"),
    );
  });

  it("no notifica res si l'escriptura falla", () => {
    const notifier = fakeNotifier();

    expect(() =>
      IncidenciesService.createIncidencia(
        {
          titol: "ADF inexistent",
          tipus: "ALTRE",
          lat: 41.6,
          lon: 1.6,
          // cap ADF amb aquest id: la clau forana de `incidencies.adf_id` falla.
          adf_id: 9999,
          usuari_id: VOLUNTARI.id,
          rol_usuari: VOLUNTARI.role,
        },
        fakeDeps(notifier),
      ),
    ).toThrow();

    expect(notifier.notifyAdmins).not.toHaveBeenCalled();
    expect(notifier.notifyAdf).not.toHaveBeenCalled();
  });

  it("un esdeveniment nou desa el rellotge injectat i notifica el grup de l'ADF", () => {
    const notifier = fakeNotifier();
    const deps = fakeDeps(notifier);

    const incidencia = IncidenciesService.createIncidencia(
      {
        titol: "Foc al bosc",
        tipus: "FOC",
        lat: 41.6,
        lon: 1.6,
        adf_id: ADF_278,
        usuari_id: VOLUNTARI.id,
        rol_usuari: VOLUNTARI.role,
      },
      deps,
    );
    notifier.notifyAdmins.mockClear();
    notifier.notifyAdf.mockClear();

    const event = IncidenciesService.addEvent(
      incidencia.id,
      VOLUNTARI,
      "OBSERVACIO",
      { comentari: "Hi ha una mànega" },
      undefined,
      deps,
    );

    expect(event.creat_at).toBe(CLOCK_ISO);
    expect(notifier.notifyAdmins).toHaveBeenCalledWith(expect.stringContaining("OBSERVACIÓ"));
    expect(notifier.notifyAdf).toHaveBeenCalledWith(ADF_278, expect.stringContaining("OBSERVACIÓ"));
  });
});
