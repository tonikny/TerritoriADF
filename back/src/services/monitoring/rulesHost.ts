// Regles de la sèrie de capacitat del host (`services/hostSeries.ts`). Només
// s'avaluen amb la sèrie al dia; amb `host: null` no diuen res.
import { HOST_WINDOW_SAMPLES } from "../hostSeries.js";
import { panelUrl } from "../monitoring.js";
import { escapeHtml, intText } from "./text.js";
import type { Rule } from "./types.js";

export const HOST_RULES: readonly Rule[] = [
  {
    key: "host_oom",
    level: "P1",
    // Excepció documentada a la recuperació dels P1: un OOM és un esdeveniment,
    // no un estat. Quan la mort surt de la finestra de 30 min la regla es
    // desactiva en silenci; un «resolt» només afirmaria que no n'hi ha hagut cap
    // més, i la propera mort torna a avisar (amb el cooldown de 30 min).
    ticks: 1,
    high: 0.5,
    low: 0.5,
    value: (s) => (s.host ? s.host.oomKills : null),
    fire: (count) =>
      [
        "🔴 P1 · OOM kill al host",
        `Valor: ${intText(count)} processos morts pel kernel en 30 min`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: la memòria dels contenidors (docker stats) i el swap del host",
      ].join("\n"),
  },
  {
    key: "host_psi_mem",
    level: "P2",
    ticks: 1,
    high: 10,
    low: 5,
    // El text diu «màxim de 30 min»: amb menys de sis mostres encara no ho és, i
    // un sol pic de 5 min no ha de sonar.
    value: (s) => (s.host && s.host.samples >= HOST_WINDOW_SAMPLES ? s.host.psiMemFull : null),
    fire: (psi) =>
      [
        "🟠 P2 · Memòria del host sota pressió",
        `Valor: PSI full ${psi.toFixed(1).replace(".", ",")} % (màxim de 30 min; llindar 10 %)`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: docker stats i el swap; si no baixa, cal més RAM",
      ].join("\n"),
  },
  {
    key: "host_swap",
    level: "P2",
    ticks: 1,
    high: 50,
    low: 45,
    // Sense si/so, el swap ocupat és memòria parada i no pressió (el mateix criteri
    // que el veredicte de `capacity-report.sh`).
    value: (s) => (s.host ? (s.host.swapActive ? s.host.swapUsedPct : 0) : null),
    fire: (pct) =>
      [
        "🟠 P2 · El host fa servir swap de debò",
        `Valor: swap al ${pct.toFixed(1).replace(".", ",")} % amb si/so actius (llindar 50 %)`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: la memòria dels contenidors; el swap sol no és pressió",
      ].join("\n"),
  },
  {
    key: "host_load",
    level: "P2",
    ticks: 1,
    high: 1.5,
    low: 1,
    // Mateixa finestra que el PSI: mitjana de 30 min o res.
    value: (s) => (s.host && s.host.samples >= HOST_WINDOW_SAMPLES ? s.host.loadPerCore : null),
    fire: (load) =>
      [
        "🟠 P2 · CPU del host curta",
        `Valor: load1 ${load.toFixed(1).replace(".", ",")} per nucli (màxim de 30 min; llindar 1,5)`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: docker stats i el push d'OSM; si es manté, cal més vCPU",
      ].join("\n"),
  },
  {
    key: "host_disk",
    level: "P2",
    ticks: 1,
    // El valor és el marge: positiu vol dir que s'omple en menys de 30 dies.
    high: 0.5,
    low: 0.5,
    value: (s) => (s.host?.disk ? 30 - s.host.disk.daysToFull : null),
    fire: (_margin, s) =>
      [
        "🟠 P2 · El disc s'omple",
        `Valor: quedarien ${intText(s.host?.disk?.daysToFull ?? 0)} dies al 90 % (llindar 30 dies)`,
        `Muntatge: ${escapeHtml(s.host?.disk?.mount ?? "—")} al ${(s.host?.disk?.usedPct ?? 0).toFixed(1).replace(".", ",")} %`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: el docker system df i els logs; abans de comprar disc, poda",
      ].join("\n"),
  },
];
