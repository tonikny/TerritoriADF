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
  minutesSinceTick,
  runAlerts,
  runDigestIfDue,
  type AlertSnapshot,
  type AlertStates,
} from "../src/services/monitoringAlerts.js";
import type { HostSnapshot } from "../src/services/hostSeries.js";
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
    storageBytes: 0,
    mqttDown: false,
    newIssues5m: 0,
    newIssueOccurrences5m: 0,
    newClientIssues5m: 0,
    newClientIssueOccurrences5m: 0,
    silencedUntil: null,
    host: null,
    // Per defecte, una sèrie que acaba de donar senyal: les proves de la resta
    // de regles no han de fer sonar les de la sèrie (M-10).
    hostSampleAgeMs: 10 * 60_000,
    ...overrides,
  };
}

function host(overrides: Partial<HostSnapshot> = {}): HostSnapshot {
  return {
    at: AT,
    samples: 6,
    oomKills: 0,
    psiMemFull: 0,
    swapUsedPct: 0,
    swapActive: false,
    loadPerCore: 0.2,
    disk: null,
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

  it("avisa d'un ERROR d'OSM vell al primer tick, no 24 h més tard", () => {
    const result = evaluate(snapshot({ staleOsmErrors: 1 }), {});

    expect(result.messages.map((message) => message.key)).toEqual(["osm_error"]);
    expect(result.messages[0]?.text).toContain("sense moure's en 24 h");
  });

  it("avisa d'un tick endarrerit amb un sol tick, però no d'un reinici", () => {
    const delayed = evaluate(snapshot({ minutesSinceTick: 12 }), {});
    expect(delayed.messages.map((message) => message.key)).toEqual(["stale_tick"]);

    const restart = evaluate(snapshot({ minutesSinceTick: null }), {});
    expect(restart.messages).toHaveLength(0);
  });

  it("té una regla pròpia per als errors del navegador", () => {
    // Un sol tick no sona: dos minuts seguits amb un error nou sí.
    const first = evaluate(snapshot({ newClientIssues5m: 1, newClientIssueOccurrences5m: 2 }), {});
    expect(first.messages).toHaveLength(0);

    const second = evaluate(
      snapshot({ newClientIssues5m: 1, newClientIssueOccurrences5m: 3 }),
      first.states,
    );
    expect(second.messages.map((message) => message.key)).toEqual(["client_errors"]);
    expect(second.messages[0]?.text).toContain("Errors al navegador");
    expect(second.messages[0]?.text).toContain("3 ocurrències");

    // L'allau del backend no els compta: són dues regles diferents.
    const backend = evaluate(snapshot({ newIssues5m: 5, newIssueOccurrences5m: 9 }), {});
    expect(backend.messages.map((message) => message.key)).toEqual(["issues_burst"]);
  });

  it("agrupa un allau d'errors nous en un sol missatge", () => {
    const result = evaluate(snapshot({ newIssues5m: 5, newIssueOccurrences5m: 132 }), {});

    expect(result.messages.map((message) => message.key)).toEqual(["issues_burst"]);
    expect(result.messages[0]?.text).toContain("5 errors nous");
    expect(result.messages[0]?.text).toContain("132 ocurrències");
  });
});

describe("regles del host", () => {
  it("sense sèrie no avisa de res", () => {
    expect(evaluate(snapshot({ host: null }), {}).messages).toHaveLength(0);
  });

  it("un OOM kill és P1 i surt al primer tick", () => {
    const result = evaluate(snapshot({ host: host({ oomKills: 2 }) }), {});

    expect(result.messages.map((message) => message.key)).toEqual(["host_oom"]);
    expect(result.messages[0]?.text).toContain("2 processos morts");
  });

  it("una sèrie aturada no avisa amb la darrera mostra d'ahir", () => {
    const result = evaluate(
      snapshot({
        host: host({
          at: "2026-12-03T08:30:00.000Z",
          oomKills: 2,
          psiMemFull: 40,
          loadPerCore: 3,
          disk: { daysToFull: 2, usedPct: 95, mount: "/home" },
        }),
      }),
      {},
    );

    expect(result.messages).toHaveLength(0);
    expect(result.states.host_oom?.active).toBe(false);
  });

  it("l'OOM es desactiva en silenci: no envia cap «resolt»", () => {
    const fired = evaluate(snapshot({ host: host({ oomKills: 1 }) }), {});
    expect(fired.messages.map((message) => message.key)).toEqual(["host_oom"]);

    // 45 min després la mort ja no és a la finestra: la regla es tanca sense missatge.
    const cleared = evaluate(
      snapshot({
        now: "2026-12-04T09:15:00.000Z",
        host: host({ at: "2026-12-04T09:15:00.000Z", oomKills: 0 }),
      }),
      fired.states,
    );
    expect(cleared.messages).toHaveLength(0);
    expect(cleared.states.host_oom?.active).toBe(false);
    expect(cleared.states.host_oom?.notified).toBe(false);
  });

  it("el swap només avisa si hi ha si/so", () => {
    const parked = evaluate(snapshot({ host: host({ swapUsedPct: 70, swapActive: false }) }), {});
    expect(parked.messages).toHaveLength(0);

    const real = evaluate(snapshot({ host: host({ swapUsedPct: 62.3, swapActive: true }) }), {});
    expect(real.messages.map((message) => message.key)).toEqual(["host_swap"]);
    expect(real.messages[0]?.text).toContain("62,3 %");
  });

  it("PSI i load exigeixen la finestra sencera: un sol pic no avisa", () => {
    const one = evaluate(
      snapshot({ host: host({ samples: 1, psiMemFull: 40, loadPerCore: 3 }) }),
      {},
    );
    expect(one.messages).toHaveLength(0);

    const five = evaluate(
      snapshot({ host: host({ samples: 5, psiMemFull: 40, loadPerCore: 3 }) }),
      {},
    );
    expect(five.messages).toHaveLength(0);

    const full = evaluate(
      snapshot({ host: host({ samples: 6, psiMemFull: 40, loadPerCore: 3 }) }),
      {},
    );
    expect(full.messages.map((message) => message.key)).toEqual(["host_psi_mem", "host_load"]);
  });

  it("avisa de PSI de memòria i de load per nucli", () => {
    const psi = evaluate(snapshot({ host: host({ psiMemFull: 15 }) }), {});
    expect(psi.messages.map((message) => message.key)).toEqual(["host_psi_mem"]);

    const load = evaluate(snapshot({ host: host({ loadPerCore: 1.8 }) }), {});
    expect(load.messages.map((message) => message.key)).toEqual(["host_load"]);
  });

  it("projecta el disc: avisa per sota de 30 dies i calla amb marge", () => {
    const close = evaluate(
      snapshot({ host: host({ disk: { daysToFull: 12, usedPct: 95, mount: "/home" } }) }),
      {},
    );
    expect(close.messages.map((message) => message.key)).toEqual(["host_disk"]);
    expect(close.messages[0]?.text).toContain("12 dies");
    expect(close.messages[0]?.text).toContain("/home al 95,0 %");

    expect(
      evaluate(snapshot({ host: host({ disk: { daysToFull: 120, usedPct: 40, mount: "/" } }) }), {})
        .messages,
    ).toHaveLength(0);
    expect(evaluate(snapshot({ host: host({ disk: null }) }), {}).messages).toHaveLength(0);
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

describe("sèrie del host (M-10)", () => {
  const HOUR = 60 * 60_000;

  it("avisa quan l'última mostra té més de sis hores", () => {
    const { messages } = evaluate(snapshot({ hostSampleAgeMs: 7 * HOUR }), {});

    expect(messages.map((message) => message.key)).toEqual(["host_series_stale"]);
    expect(messages[0]?.level).toBe("P2");
    expect(messages[0]?.text).toContain("7 h");
  });

  it("amb més de 24 h passa a dir que la sèrie no hi és", () => {
    const { messages } = evaluate(snapshot({ hostSampleAgeMs: 25 * HOUR }), {});

    expect(messages.map((message) => message.key)).toEqual(["host_series_missing"]);
  });

  it("amb una mostra de fa deu minuts no diu res", () => {
    expect(evaluate(snapshot({ hostSampleAgeMs: 10 * 60_000 }), {}).messages).toEqual([]);
  });

  it("un cop avisada, la regla no torna a sonar mentre la sèrie no es recupera", () => {
    const first = evaluate(snapshot({ hostSampleAgeMs: 7 * HOUR }), {});
    const second = evaluate(snapshot({ hostSampleAgeMs: 8 * HOUR }), first.states);

    expect(first.messages).toHaveLength(1);
    expect(second.messages).toEqual([]);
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

  it("compta els ignorats que han rebut ocurrències", () => {
    const { issue } = MonitoringRepository.recordIssue({
      fingerprint: "CONFLICT|POST|/api/x",
      origin: "server",
      code: "CONFLICT",
      method: "POST",
      route: "/api/x",
      message: null,
      top_frame: null,
      at: AT,
    });
    MonitoringRepository.setIssueStatus(issue.id, "ignored", { at: AT, resolvedBy: null });
    // Una ocurrència després d'ignorar: no canvia d'estat però no s'amaga.
    MonitoringRepository.recordIssue({
      fingerprint: "CONFLICT|POST|/api/x",
      origin: "server",
      code: "CONFLICT",
      method: "POST",
      route: "/api/x",
      message: null,
      top_frame: null,
      at: AT,
    });

    expect(digestText(AT)).toContain("1 nous en ignorats");
  });

  it("diu «sense dades» quan no hi ha cap fila del dia", () => {
    const text = digestText(AT);

    expect(text).toContain("sense dades de peticions");
    expect(text).not.toContain("Ahir: 0 peticions");
  });

  it("inclou la mida dels adjunts i el total de dades al digest", () => {
    expect(digestText(AT)).toContain("Adjunts: 0 fitxers");
  });

  it("avisa quan les dades s'acosten al límit de Telegram", () => {
    const result = evaluate(snapshot({ storageBytes: 45 * 1024 * 1024 }), {});
    expect(result.messages.map((message) => message.key)).toEqual(["storage_near_limit"]);
    expect(result.messages[0]?.text).toContain("45,0 MB");
  });

  it("el p95 és el de les rutes de lectura, sense <unmatched> ni <other>", () => {
    MonitoringRepository.upsertStats([
      {
        day: "2026-12-03",
        method: "GET",
        route: "/api/hidrants",
        count: 100,
        errors: 0,
        total_ms: 12_000,
        max_ms: 800,
        slow_count: 2,
        ms_le_50: 60,
        ms_le_100: 80,
        ms_le_300: 96,
        ms_le_1000: 98,
      },
      {
        day: "2026-12-03",
        method: "GET",
        route: "<unmatched>",
        count: 5_000,
        errors: 0,
        total_ms: 5_000,
        max_ms: 5,
        slow_count: 0,
        ms_le_50: 5_000,
        ms_le_100: 5_000,
        ms_le_300: 5_000,
        ms_le_1000: 5_000,
      },
      {
        day: "2026-12-03",
        method: "GET",
        route: "<other>",
        count: 100,
        errors: 0,
        total_ms: 100,
        max_ms: 5,
        slow_count: 0,
        ms_le_50: 100,
        ms_le_100: 100,
        ms_le_300: 100,
        ms_le_1000: 100,
      },
    ]);

    expect(MonitoringRepository.readingStats("2026-12-03", "2026-12-03")).toMatchObject({
      count: 100,
      ms_le_300: 96,
    });
    expect(digestText(AT)).toContain("p95 300 ms");
  });

  it("els dilluns porta el resum setmanal dins del mateix missatge", () => {
    // 7 de desembre de 2026 és dilluns.
    const monday = digestText("2026-12-07T08:30:00.000Z");
    expect(monday).toContain("Resum setmanal");

    const friday = digestText(AT);
    expect(friday).not.toContain("Resum setmanal");
  });
});

describe("tick anterior", () => {
  it("ignora un tick anterior a l'arrencada i mesura un endarreriment", () => {
    const started = Date.parse("2026-12-04T08:00:00.000Z");

    expect(minutesSinceTick("2026-12-04T07:59:00.000Z", AT, started)).toBeNull();
    expect(minutesSinceTick("2026-12-04T08:20:00.000Z", AT, started)).toBe(10);
    expect(minutesSinceTick(null, AT, started)).toBeNull();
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
