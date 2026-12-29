import type { HostSnapshot } from "../hostSeries.js";

type AlertLevel = "P1" | "P2";

/** Foto de les mètriques que avalua el motor. Tot el que no hi és, no s'alerta. */
export interface AlertSnapshot {
  /** ISO de l'instant de la passada. */
  now: string;
  /** Peticions i errors ≥ 500 dels últims 5 min (finestra en memòria). */
  requests5m: number;
  errors5m: number;
  /** 401 dels últims 5 min i logins correctes de la mateixa finestra. */
  unauthorized5m: number;
  loginsOk5m: number;
  /** p95 aproximat de les rutes de lectura; `null` si no hi ha prou mostra. */
  p95Ms: number | null;
  /** Màxim de logins fallits des d'una sola IP en 15 min. */
  maxFailedPerIp15m: number;
  failedIp15m: string | null;
  blocked1h: number;
  /** Hidrants en `ERROR` que no s'han tocat en 24 h. */
  staleOsmErrors: number;
  /** Minuts des de l'últim tick del buffer; `null` si encara no n'hi ha hagut. */
  minutesSinceTick: number | null;
  /** Bytes de `back/data/` (BD, WAL i adjunts); `null` si no es pot mesurar. */
  storageBytes: number | null;
  mqttDown: boolean;
  /** Fingerprints nous dels últims 5 min i les seves ocurrències. */
  newIssues5m: number;
  newIssueOccurrences5m: number;
  /** El mateix, però dels errors del navegador (origen `client`). */
  newClientIssues5m: number;
  newClientIssueOccurrences5m: number;
  /** Silenci de desplegament: cap avís fins a aquest ISO. */
  silencedUntil: string | null;
  /** Sèrie de capacitat del host; `null` si no hi és (per exemple en desenvolupament). */
  host: HostSnapshot | null;
  /**
   * Edat de l'última mostra del host (qualsevol dia llegit); `null` si no n'hi ha
   * cap. És el senyal de si el cron de capacitat s'ha aturat o no ha existit mai.
   */
  hostSampleAgeMs: number | null;
}

/** Estat d'una regla. Es desa a `monitoring_meta` perquè sobrevisqui un reinici. */
export interface RuleState {
  active: boolean;
  above_since: string | null;
  ticks: number;
  last_sent_at: string | null;
  /** Si l'activació actual ha enviat missatge (una recuperació sense avís no envia res). */
  notified: boolean;
}

export type AlertStates = Record<string, RuleState>;

export interface AlertMessage {
  key: string;
  level: AlertLevel;
  text: string;
}

/** Una regla de conducta: valor, llindar, duració i com s'escriu l'avís. */
export interface Rule {
  key: string;
  level: AlertLevel;
  /** Ticks seguits per sobre del llindar abans d'avisar. */
  ticks: number;
  high: number;
  /** Per sota d'aquest valor es considera resolt (histèresi). */
  low: number;
  /** Finestra horària pròpia; sense, la dels P2. */
  window?: { from: number; to: number };
  value: (snapshot: AlertSnapshot) => number | null;
  fire: (value: number, snapshot: AlertSnapshot, since: string | null) => string;
  recover?: (value: number, snapshot: AlertSnapshot) => string;
}
