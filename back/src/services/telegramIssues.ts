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
