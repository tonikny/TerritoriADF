import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AgendaEvent } from "@territoriadf/contracts/agenda";
import { db } from "../src/db/index.js";
import { adfs, agendaEvents, federations, telegramBots } from "../src/db/schema.js";
import { buildAgendaReminderText, runAgendaReminders } from "../src/services/agendaReminders.js";
import type { ServiceDeps } from "../src/services/deps.js";
import { ADF_278, ADF_279, createAdf, resetWorld } from "./helpers/db.js";

function seedEvent(overrides: Partial<AgendaEvent> & { id: string; adf_id: number }): void {
  db.insert(agendaEvents)
    .values({
      federation_id: null,
      titol: "Formació d'hidrants",
      descripcio: null,
      tipus: "formacio",
      inici: "2026-12-16T09:00:00.000Z",
      fi: "2026-12-16T11:00:00.000Z",
      tot_el_dia: false,
      lloc: "Local de l'ADF",
      visibilitat: "ADF_PRIVADA",
      recordatori_minuts: 60,
      recordatori_enviat_at: null,
      creat_per: null,
      creat_at: "2026-12-01T00:00:00.000Z",
      actualitzat_at: "2026-12-01T00:00:00.000Z",
      ...overrides,
    })
    .run();
}

function seedBot(adfId: number, botId: number) {
  db.insert(telegramBots)
    .values({
      id: `bot-${adfId}`,
      adf_id: adfId,
      bot_id: botId,
      bot_username: `bot_${adfId}`,
      token_enc: "xifrat",
      webhook_secret: `secret-${adfId}`,
      chat_id: -100000 - adfId,
      estat: "CONFIGURAT",
    })
    .run();
}

function fakeDeps(now: string) {
  const notifyAdf = vi.fn<(adfId: number, text: string) => Promise<void>>(async () => {});
  const deps: ServiceDeps = {
    clock: { nowIso: () => now },
    notifier: { notifyAdmins: async () => {}, notifyAdf },
  };
  return { deps, notifyAdf };
}

beforeEach(() => {
  resetWorld();
});

describe("recordatoris de l'agenda", () => {
  it("envia el recordatori al grup de l'ADF quan toca i no el repeteix", async () => {
    seedBot(ADF_278, 1001);
    seedEvent({ id: "e1", adf_id: ADF_278 });
    const { deps, notifyAdf } = fakeDeps("2026-12-16T08:00:00.000Z");

    expect(await runAgendaReminders(deps)).toBe(1);
    expect(notifyAdf).toHaveBeenCalledTimes(1);
    expect(notifyAdf).toHaveBeenCalledWith(
      ADF_278,
      expect.stringContaining("Recordatori d'agenda"),
    );
    expect(notifyAdf.mock.calls[0]?.[1]).toContain("Formació d&#039;hidrants");

    expect(await runAgendaReminders(deps)).toBe(0);
    expect(notifyAdf).toHaveBeenCalledTimes(1);
  });

  it("no envia res abans d'hora ni quan l'activitat ja ha començat", async () => {
    seedEvent({ id: "e1", adf_id: ADF_278 });

    const early = fakeDeps("2026-12-16T07:59:00.000Z");
    expect(await runAgendaReminders(early.deps)).toBe(0);
    expect(early.notifyAdf).not.toHaveBeenCalled();

    const late = fakeDeps("2026-12-16T09:01:00.000Z");
    expect(await runAgendaReminders(late.deps)).toBe(0);
    expect(late.notifyAdf).not.toHaveBeenCalled();
  });

  it("els esdeveniments de tot el dia recorden a les 09:00 de Madrid, no a mitjanit", async () => {
    seedEvent({
      id: "e1",
      adf_id: ADF_278,
      tot_el_dia: true,
      inici: "2026-12-15T23:00:00.000Z",
      fi: "2026-12-16T22:59:59.999Z",
      recordatori_minuts: 10,
    });

    const midnight = fakeDeps("2026-12-15T23:00:00.000Z");
    expect(await runAgendaReminders(midnight.deps)).toBe(0);

    const early = fakeDeps("2026-12-16T07:49:00.000Z");
    expect(await runAgendaReminders(early.deps)).toBe(0);

    const due = fakeDeps("2026-12-16T07:50:00.000Z");
    expect(await runAgendaReminders(due.deps)).toBe(1);
    expect(due.notifyAdf).toHaveBeenCalledTimes(1);
  });

  it("un recordatori d'un dia abans d'una activitat de tot el dia surt a les 09:00 del dia anterior", async () => {
    seedEvent({
      id: "e1",
      adf_id: ADF_278,
      tot_el_dia: true,
      inici: "2026-12-15T23:00:00.000Z",
      fi: "2026-12-16T22:59:59.999Z",
      recordatori_minuts: 1440,
    });

    const early = fakeDeps("2026-12-15T07:59:00.000Z");
    expect(await runAgendaReminders(early.deps)).toBe(0);

    const due = fakeDeps("2026-12-15T08:00:00.000Z");
    expect(await runAgendaReminders(due.deps)).toBe(1);
    expect(due.notifyAdf).toHaveBeenCalledTimes(1);
  });

  it("un esdeveniment TOTES_ADFS arriba a tots els grups configurats", async () => {
    seedBot(ADF_278, 1001);
    seedBot(ADF_279, 1002);
    seedEvent({
      id: "e1",
      adf_id: ADF_278,
      visibilitat: "TOTES_ADFS",
    });
    const { deps, notifyAdf } = fakeDeps("2026-12-16T08:00:00.000Z");

    expect(await runAgendaReminders(deps)).toBe(1);
    expect(notifyAdf.mock.calls.map(([adfId]) => adfId).sort()).toEqual([ADF_278, ADF_279]);
  });

  it("un esdeveniment FEDERACIO arriba només als grups de les ADFs de la federació", async () => {
    const federation = db.insert(federations).values({ nom: "Comarcal" }).returning().get();
    db.update(adfs).set({ federation_id: federation.id }).where(eq(adfs.id, ADF_278)).run();
    db.update(adfs).set({ federation_id: federation.id }).where(eq(adfs.id, ADF_279)).run();
    createAdf(280);
    seedBot(ADF_278, 1001);
    seedBot(ADF_279, 1002);
    seedBot(280, 1003);
    seedEvent({
      id: "e1",
      adf_id: ADF_278,
      federation_id: federation.id,
      visibilitat: "FEDERACIO",
    });
    const { deps, notifyAdf } = fakeDeps("2026-12-16T08:00:00.000Z");

    expect(await runAgendaReminders(deps)).toBe(1);
    expect(notifyAdf.mock.calls.map(([adfId]) => adfId).sort()).toEqual([ADF_278, ADF_279]);
  });

  it("un esdeveniment privat no arriba als grups d'altres ADFs", async () => {
    seedBot(ADF_278, 1001);
    seedBot(ADF_279, 1002);
    seedEvent({ id: "e1", adf_id: ADF_278 });
    const { deps, notifyAdf } = fakeDeps("2026-12-16T08:00:00.000Z");

    await runAgendaReminders(deps);
    expect(notifyAdf).toHaveBeenCalledTimes(1);
    expect(notifyAdf.mock.calls[0]?.[0]).toBe(ADF_278);
  });

  it("escapa l'HTML i inclou el lloc i la descripció", () => {
    const text = buildAgendaReminderText({
      id: "e1",
      adf_id: ADF_278,
      federation_id: null,
      titol: "<b>Perill</b>",
      descripcio: "Porta <corda>",
      tipus: "formacio",
      inici: "2026-12-16T09:00:00.000Z",
      fi: "2026-12-16T11:00:00.000Z",
      tot_el_dia: false,
      lloc: "Local de l'ADF",
      visibilitat: "ADF_PRIVADA",
      recordatori_minuts: 60,
      assistents: [],
      creat_per: null,
      creat_at: "2026-12-01T00:00:00.000Z",
      actualitzat_at: "2026-12-01T00:00:00.000Z",
    });

    expect(text).toContain("&lt;b&gt;Perill&lt;/b&gt;");
    expect(text).toContain("Porta &lt;corda&gt;");
    expect(text).toContain("Local de l&#039;ADF");
  });
});
