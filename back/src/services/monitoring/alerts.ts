// Persistència de l'estat de les alertes i enviament dels avisos.
import { MonitoringRepository } from "../../db/repositories/monitoringRepository.js";
import { logger } from "../../utils/logger.js";
import { telegramConfigured } from "../../utils/telegram.js";
import { defaultDeps, type ServiceDeps } from "../deps.js";
import { evaluate } from "./rules.js";
import type { AlertMessage, AlertSnapshot, AlertStates } from "./types.js";

export const log = logger.child({ module: "monitoring", operation: "alerts" });

/** Clau de `monitoring_meta` on viu l'estat de totes les regles. */
export const STATE_KEY = "alerts_state";

/** Clau de `monitoring_meta` amb el silenci de desplegament (ISO). */
export const SILENCE_KEY = "silenced_until";

/** Llegir l'estat desat; un JSON trencat no ha de deixar el monitoratge mut. */
export function loadStates(): AlertStates {
  const raw = MonitoringRepository.getMeta(STATE_KEY);
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === "object" && parsed !== null ? (parsed as AlertStates) : {};
  } catch {
    log.warn("L'estat de les alertes no era JSON: es torna a començar");
    return {};
  }
}

/**
 * Minuts des de l'últim tick. Retorna `null` si el tick és anterior a aquesta
 * arrencada: un reinici no és que el monitoratge s'hagi encallat, i el primer
 * tick no ha de disparar cap avís.
 */
export function minutesSinceTick(
  lastTickAt: string | null,
  now: string,
  startedAt: number,
): number | null {
  if (!lastTickAt) {
    return null;
  }
  const last = Date.parse(lastTickAt);
  const end = Date.parse(now);
  if (!Number.isFinite(last) || !Number.isFinite(end) || last < startedAt) {
    return null;
  }
  return Math.max(0, (end - last) / 60_000);
}

let warnedDisabled = false;

/**
 * Avaluar i enviar. Els avisos surten amb notificació (sonen); el digest i el
 * resum setmanal, muts. Si el bot no està configurat no s'envia res i **no es
 * desa l'estat**: el dia que es configuri, la duració torna a comptar.
 */
export function runAlerts(
  snapshot: AlertSnapshot,
  deps: ServiceDeps = defaultDeps,
  options: { enabled?: boolean } = {},
): AlertMessage[] {
  const enabled = options.enabled ?? telegramConfigured();
  if (!enabled) {
    if (!warnedDisabled) {
      log.warn(
        "Alertes del monitoratge desactivades: falten TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID",
      );
      warnedDisabled = true;
    }
    return [];
  }

  const { messages, states } = evaluate(snapshot, loadStates());
  MonitoringRepository.setMeta(STATE_KEY, JSON.stringify(states));

  for (const message of messages) {
    void deps.notifier.notifyAdmins(message.text, { silent: false });
  }
  return messages;
}
