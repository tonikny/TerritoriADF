// Comprovació del motor d'alertes sense xarxa ni BD.
//
// Com `telegram:selftest`, serveix per veure en un terminal que les regles fan
// el que diu la fitxa abans de desplegar: transició, duració, histèresi, la
// finestra dels P2, el silenci de desplegament i l'agrupació. No envia res ni
// toca cap taula: `evaluate()` és pura.
import { evaluate, type AlertSnapshot, type AlertStates } from "../services/monitoringAlerts.js";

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
    // Sèrie acabada de mostrejar: el self-test prova les regles, no la sèrie.
    hostSampleAgeMs: 10 * 60_000,
    ...overrides,
  };
}

let failures = 0;

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

function check(name: string, condition: boolean): void {
  say(`${condition ? "✓" : "✗"} ${name}`);
  if (!condition) {
    failures += 1;
  }
}

/** Cinc ticks a 25 ‰ (llindar 20 ‰, cooldown de 30 min). */
let states: AlertStates = {};
let messages = 0;
for (let tick = 0; tick < 5; tick++) {
  const result = evaluate(snapshot({ errors5m: 25 }), states);
  states = result.states;
  messages += result.messages.length;
  if (tick < 4) {
    check(`sense avís al tick ${tick + 1} (duració)`, result.messages.length === 0);
  }
}
check("avisa al cinquè tick", messages === 1);

const between = evaluate(snapshot({ errors5m: 17 }), states);
check("la histèresi manté l'incident obert a 17 ‰", between.messages.length === 0);
const cleared = evaluate(snapshot({ errors5m: 10 }), between.states);
check(
  "la recuperació només surt quan baixa de 15 ‰",
  cleared.messages.length === 1 && cleared.messages[0]?.text.includes("P1 resolt") === true,
);

let night: AlertStates = {};
for (let tick = 0; tick < 3; tick++) {
  night = evaluate(snapshot({ now: "2026-12-04T02:00:00.000Z", p95Ms: 400 }), night).states;
}
check("un P2 a les 03:00 no sona", night.latency_p95?.active === false);
const morning = evaluate(snapshot({ now: "2026-12-04T09:00:00.000Z", p95Ms: 400 }), night);
check("el P2 ajornat surt al primer tick de la finestra", morning.messages.length === 1);

let silenced: AlertStates = {};
for (let tick = 0; tick < 5; tick++) {
  silenced = evaluate(
    snapshot({ errors5m: 25, silencedUntil: "2026-12-04T09:00:00.000Z" }),
    silenced,
  ).states;
}
check("el silenci de desplegament no avança l'estat", silenced.rate_5xx?.ticks === 0);

const burst = evaluate(snapshot({ newIssues5m: 5, newIssueOccurrences5m: 132 }), {});
check(
  "cinc errors nous són un sol missatge",
  burst.messages.length === 1 && burst.messages[0]?.text.includes("132 ocurrències") === true,
);

const clientFirst = evaluate(
  snapshot({ newClientIssues5m: 1, newClientIssueOccurrences5m: 2 }),
  {},
);
const clientSecond = evaluate(
  snapshot({ newClientIssues5m: 1, newClientIssueOccurrences5m: 3 }),
  clientFirst.states,
);
check(
  "els errors del navegador tenen regla pròpia, al segon tick",
  clientFirst.messages.length === 0 && clientSecond.messages[0]?.key === "client_errors",
);

const oom = evaluate(
  snapshot({
    host: {
      at: AT,
      samples: 6,
      oomKills: 1,
      psiMemFull: 0,
      swapUsedPct: 0,
      swapActive: false,
      loadPerCore: 0.2,
      disk: null,
    },
  }),
  {},
);
check("un OOM del host avisa al primer tick", oom.messages[0]?.key === "host_oom");

say(failures === 0 ? "\nTot bé." : `\n${failures} comprovacions fallides.`);
process.exit(failures === 0 ? 0 : 1);
