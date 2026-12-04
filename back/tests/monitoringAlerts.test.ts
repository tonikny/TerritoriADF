/**
 * Alertes i digest del monitoratge (pas 7).
 *
 * El motor (`evaluate()`) és pur: rep una foto i l'estat, i retorna missatges i
 * estat nou. Els tests li passen rellotges fixos i no toquen la xarxa; el que sí
 * que passa per la BD és la persistència de l'estat (`alerts_state`), que és el
 * que fa que un reinici no rearmi un avís, i el digest (`last_digest_on`).
 */
import { beforeEach, describe, expect, it } from "vitest";

import { db } from "../src/db/index.js";
import { MonitoringRepository } from "../src/db/repositories/monitoringRepository.js";
import { accessEvents, monitoringIssues, monitoringMeta, requestStats } from "../src/db/schema.js";
import type { Notifier } from "../src/ports.js";
import {
  DIGEST_MINUTE_OF_DAY,
  digestText,
  evaluate,
  runAlerts,
  runDigestIfDue,
  type AlertSnapshot,
  type AlertStates,
} from "../src/services/monitoringAlerts.js";
import { p95FromBuckets } from "../src/services/requestWindow.js";

/** 09:30 a Madrid del 4 de desembre (UTC+1). */
const AT = "2026-12-04T08:30:00.000Z";

function snapshot(overrides: Partial<AlertSnapshot> = {}): AlertSnapshot {
  return {
    now: AT,
    requests5m: 1_000,
    errors5m: 0,
    unauthorized5m: 0,
    loginsOk5m: 1,
    p95Ms: 100,
    maxFailedPerIp15m: 0,
    failedIp15m: null,
    blocked1h: 0,
    staleOsmErrors: 0,
    minutesSinceTick: 1,
    mqttDown: false,
    newIssues5m: 0,
    newIssueOccurrences5m: 0,
    silencedUntil: null,
    ...overrides,
  };
}

/** Estat després de disparar la regla de 5xx (cinc ticks a 25 ‰). */
function rateActive(): AlertStates {
  let states: AlertStates = {};
  for (let tick = 0; tick < 5; tick++) {
    states = evaluate(snapshot({ errors5m: 25 }), states).states;
  }
  return states;
}

const sent: { text: string; silent: boolean }[] = [];

const notifier: Notifier = {
  notifyAdmins(text, options) {
    sent.push({ text, silent: options?.silent ?? false });
    return Promise.resolve();
  },
  notifyAdf() {
    return Promise.resolve();
  },
};

let now = AT;
const clock = { nowIso: () => now };

beforeEach(() => {
  db.delete(monitoringMeta).run();
  db.delete(monitoringIssues).run();
  db.delete(accessEvents).run();
  db.delete(requestStats).run();
  sent.length = 0;
  now = AT;
});

describe("regles d'avís", () => {
  it("avisa només quan el llindar es manté i no repeteix mentre dura", () => {
    let states: AlertStates = {};

    for (let tick = 0; tick < 4; tick++) {
      const result = evaluate(snapshot({ errors5m: 25 }), states);
      states = result.states;
      expect(result.messages).toHaveLength(0);
    }

    const fired = evaluate(snapshot({ errors5m: 25 }), states);
    states = fired.states;
    expect(fired.messages.map((message) => message.key)).toEqual(["rate_5xx"]);
    expect(fired.messages[0]?.text).toContain("Errors 5xx en allau");
    expect(fired.messages[0]?.text).toContain("25,0 ‰");

    // Continua per sobre del llindar: no és un avís nou, és el mateix incident.
    const still = evaluate(snapshot({ errors5m: 25 }), states);
    expect(still.messages).toHaveLength(0);
    expect(still.states.rate_5xx?.active).toBe(true);
  });

  it("té histèresi i només els P1 envien recuperació", () => {
    const active = rateActive();

    // 17 ‰ és per sota del llindar però per sobre del de recuperació: segueix actiu.
    const between = evaluate(snapshot({ errors5m: 17 }), active);
    expect(between.messages).toHaveLength(0);
    expect(between.states.rate_5xx?.active).toBe(true);

    const cleared = evaluate(snapshot({ errors5m: 10 }), between.states);
    expect(cleared.messages).toHaveLength(1);
    expect(cleared.messages[0]?.text).toContain("P1 resolt");
    expect(cleared.states.rate_5xx?.active).toBe(false);
  });

  it("ajorna els P2 fora de la finestra horària i no els perd", () => {
    // 03:00 a Madrid: el p95 és dolent però no hi ha qui ho arregli.
    const night = "2026-12-04T02:00:00.000Z";
    let states: AlertStates = {};
    for (let tick = 0; tick < 3; tick++) {
      const result = evaluate(snapshot({ now: night, p95Ms: 400 }), states);
      states = result.states;
      expect(result.messages).toHaveLength(0);
    }
    expect(states.latency_p95?.active).toBe(false);

    // 10:00 a Madrid: la duració ja estava acumulada i surt al primer tick.
    const morning = evaluate(snapshot({ now: "2026-12-04T09:00:00.000Z", p95Ms: 400 }), states);
    expect(morning.messages.map((message) => message.key)).toEqual(["latency_p95"]);
    expect(morning.states.latency_p95?.active).toBe(true);
  });

  it("respecta el silenci de desplegament sense avançar l'estat", () => {
    const silenced = snapshot({
      errors5m: 25,
      silencedUntil: "2026-12-04T09:00:00.000Z",
    });

    let states: AlertStates = {};
    for (let tick = 0; tick < 5; tick++) {
      states = evaluate(silenced, states).states;
    }
    expect(states.rate_5xx?.ticks).toBe(0);

    // Sense silenci, la duració torna a comptar des de zero.
    const after = evaluate(snapshot({ errors5m: 25 }), states);
    expect(after.messages).toHaveLength(0);
    expect(after.states.rate_5xx?.ticks).toBe(1);
  });

  it("agrupa un allau d'errors nous en un sol missatge", () => {
    const result = evaluate(snapshot({ newIssues5m: 5, newIssueOccurrences5m: 132 }), {});

    expect(result.messages.map((message) => message.key)).toEqual(["issues_burst"]);
    expect(result.messages[0]?.text).toContain("5 errors nous");
    expect(result.messages[0]?.text).toContain("132 ocurrències");
  });
});

describe("cooldown a la BD", () => {
  it("sobreviu un reinici: l'estat es recarrega de monitoring_meta", () => {
    for (let tick = 0; tick < 5; tick++) {
      runAlerts(snapshot({ errors5m: 25 }), { notifier, clock }, { enabled: true });
    }
    expect(sent).toHaveLength(1);

    // Cada crida rellegeix l'estat desat: és com un procés nou amb el mateix estat.
    expect(MonitoringRepository.getMeta("alerts_state")).toBeTruthy();
    runAlerts(snapshot({ errors5m: 25 }), { notifier, clock }, { enabled: true });
    expect(sent).toHaveLength(1);
  });

  it("no envia res si el bot no està configurat", () => {
    expect(runAlerts(snapshot({ errors5m: 25 }), { notifier, clock }, { enabled: false })).toEqual(
      [],
    );
    expect(sent).toHaveLength(0);
    expect(MonitoringRepository.getMeta("alerts_state")).toBeNull();
  });
});

describe("digest", () => {
  it("surt a les 09:30, un sol cop al dia i sense so", () => {
    expect(DIGEST_MINUTE_OF_DAY).toBe(9 * 60 + 30);

    now = "2026-12-04T08:29:00.000Z"; // 09:29 a Madrid
    expect(runDigestIfDue({ notifier, clock }, { enabled: true })).toBe(false);

    now = AT;
    expect(runDigestIfDue({ notifier, clock }, { enabled: true })).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.silent).toBe(true);
    expect(sent[0]?.text).toContain("Digest del monitoratge");
    expect(sent[0]?.text).toContain("Panell:");

    // Segona passada del mateix dia: no n'hi ha dos.
    expect(runDigestIfDue({ notifier, clock }, { enabled: true })).toBe(false);
    expect(MonitoringRepository.getMeta("last_digest_on")).toBe("2026-12-04");
  });

  it("amb el bot sense configurar no es marca com enviat", () => {
    expect(runDigestIfDue({ notifier, clock }, { enabled: false })).toBe(false);
    expect(MonitoringRepository.getMeta("last_digest_on")).toBeNull();
    expect(sent).toHaveLength(0);
  });

  it("els dilluns porta el resum setmanal dins del mateix missatge", () => {
    // 7 de desembre de 2026 és dilluns.
    const monday = digestText("2026-12-07T08:30:00.000Z");
    expect(monday).toContain("Resum setmanal");

    const friday = digestText(AT);
    expect(friday).not.toContain("Resum setmanal");
  });
});

describe("p95 per buckets", () => {
  it("retorna el llindar del bucket on arriba al 95 % de les lectures", () => {
    // Buckets acumulats: 50 lectures ≤ 50 ms, 90 ≤ 100, 95 ≤ 300 i 100 ≤ 1000.
    expect(p95FromBuckets([50, 90, 95, 100], 100)).toBe(300);
    expect(p95FromBuckets([10, 20, 20, 20], 20)).toBe(100);
  });

  it("amb menys de 20 lectures no afirma cap percentil", () => {
    expect(p95FromBuckets([5, 0, 0, 0], 5)).toBeNull();
    expect(p95FromBuckets([0, 0, 0, 0], 0)).toBeNull();
  });
});
