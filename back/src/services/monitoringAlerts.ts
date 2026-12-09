// Motor d'alertes i digest del monitoratge: aquest fitxer només reexporta.
//
// El cos viu a `services/monitoring/`: `types.ts` (foto, estat i regla),
// `rules.ts` (motor pur) amb `rulesCore.ts` i `rulesHost.ts` (les regles),
// `snapshot.ts` (recollida de mètriques), `alerts.ts` (persistència i enviament),
// `digest.ts` (digest diari i mida de la BD), `health.ts` (salut per al panell) i
// `text.ts` (formats). Els cridadors importen d'ací; no es reexporta res que
// només faci servir el motor.
export type { AlertSnapshot, AlertStates } from "./monitoring/types.js";
export { evaluate } from "./monitoring/rules.js";
export { minutesSinceTick, runAlerts } from "./monitoring/alerts.js";
export { buildSnapshot } from "./monitoring/snapshot.js";
export {
  DIGEST_MINUTE_OF_DAY,
  digestText,
  recordDatabaseSize,
  runDigestIfDue,
} from "./monitoring/digest.js";
export { monitorHealth } from "./monitoring/health.js";
