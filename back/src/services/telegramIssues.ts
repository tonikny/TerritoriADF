// Un fallo de Telegram no pot quedar només al log: si una notificació no
// arriba al grup, l'admin ho ha de veure al monitoratge. Es desa com un error
// agrupat més (una fila per ADF i tipus), sense avís propi: el digest i el
// panell ja el fan visible.
import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import { logger } from "../utils/logger.js";
import { redactText } from "../utils/privacy.js";

const log = logger.child({ module: "telegram", operation: "issues" });

const MESSAGE_MAX = 500;

export type TelegramIssueCode = "TELEGRAM_SEND_FAILED" | "TELEGRAM_BOT_LEFT";

export interface TelegramFailure {
  code: TelegramIssueCode;
  at: string;
  message: string | null;
}

const FINGERPRINTS: TelegramIssueCode[] = ["TELEGRAM_SEND_FAILED", "TELEGRAM_BOT_LEFT"];

/**
 * Apunta el problema al monitoratge. No pot llançar: el cridador està a mig
 * enviament o dins el webhook, i un error de la BD no hi ha de canviar res.
 */
export function recordTelegramIssue(input: {
  adfId: number;
  code: TelegramIssueCode;
  route: string;
  message: string | null;
}): void {
  try {
    MonitoringRepository.recordIssue({
      // Un fingerprint per ADF: dues ADFs amb el mateix problema són dues files.
      fingerprint: `${input.code}|adf|${input.adfId}`,
      origin: "server",
      code: input.code,
      method: "SEND",
      route: input.route,
      message: input.message ? redactText(input.message, MESSAGE_MAX) : null,
      top_frame: null,
      at: new Date().toISOString(),
    });
  } catch (err) {
    log.error({ err, adfId: input.adfId, code: input.code }, "No s'ha pogut registrar el fallo");
  }
}

/** Fre dels avisos al bot d'administració: un per ADF i tipus cada mitja hora. */
const ALERT_COOLDOWN_MS = 30 * 60_000;

/**
 * Diu si toca avisar el bot d'administració i, si és així, desa l'hora. El fre
 * viu a `last_alert_at` de la mateixa fila del monitoratge: així no cal cap
 * taula nova i el cooldown és per ADF (el fingerprint ja en porta l'ID).
 *
 * L'ha de cridar només qui ha comprovat que el bot global està configurat: si
 * no ho està no s'envia res i el fre no s'ha de gastar.
 */
export function claimTelegramFailureAlert(adfId: number, code: TelegramIssueCode): boolean {
  try {
    const issue = MonitoringRepository.findIssueByFingerprint(`${code}|adf|${adfId}`);
    if (!issue) {
      return false;
    }
    const last = issue.last_alert_at ? Date.parse(issue.last_alert_at) : 0;
    const now = Date.now();
    if (Number.isFinite(last) && now - last < ALERT_COOLDOWN_MS) {
      return false;
    }
    MonitoringRepository.markIssueAlerted(issue.id, new Date(now).toISOString());
    return true;
  } catch (err) {
    log.error({ err, adfId, code }, "No s'ha pogut decidir l'avís de Telegram");
    return false;
  }
}

/**
 * El problema ja no hi és (un enviament ha tornat a sortir bé): es resol la
 * fila oberta perquè el panell de configuració deixi d'avisar.
 */
export function clearTelegramIssue(adfId: number, code: TelegramIssueCode): void {
  try {
    const issue = MonitoringRepository.findIssueByFingerprint(`${code}|adf|${adfId}`);
    if (issue?.status === "open") {
      MonitoringRepository.setIssueStatus(issue.id, "resolved", {
        at: new Date().toISOString(),
        resolvedBy: null,
      });
    }
  } catch (err) {
    log.error({ err, adfId, code }, "No s'ha pogut resoldre el problema de Telegram");
  }
}

/** Últim fallo obert de l'ADF, perquè qui configura Telegram el vegi a la fitxa. */
export function latestTelegramFailure(adfId: number): TelegramFailure | null {
  try {
    const open = FINGERPRINTS.map((code) =>
      MonitoringRepository.findIssueByFingerprint(`${code}|adf|${adfId}`),
    ).filter((issue) => issue?.status === "open");
    const latest = open.sort((a, b) => (a!.last_seen < b!.last_seen ? 1 : -1))[0];
    if (!latest) {
      return null;
    }
    return {
      code: latest.code as TelegramIssueCode,
      at: latest.last_seen,
      message: latest.message,
    };
  } catch (err) {
    log.error({ err, adfId }, "No s'ha pogut llegir l'últim fallo de Telegram");
    return null;
  }
}
