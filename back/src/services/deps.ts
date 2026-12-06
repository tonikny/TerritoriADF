// Dependències externes dels serveis, amb la implementació de producció per defecte.
//
// Els serveis de mutació les reben com a últim paràmetre (`deps = defaultDeps`),
// així que una ruta no ha de canviar i un test pot injectar un `Notifier` i un
// `Clock` falsos. El dia que `buildApp()` tingui un contenidor de dependències,
// aquest objecte és el que construirà.
import type { Clock, Notifier } from "../ports.js";
import { logger } from "../utils/logger.js";
import { sendTelegramMessage } from "../utils/telegram.js";
import { sendToAdf } from "./telegramService.js";

const log = logger.child({ module: "notifier", operation: "telegram" });

/** Rellotge real. L'única línia del domini que llegeix el rellotge del sistema. */
const systemClock: Clock = {
  nowIso: () => new Date().toISOString(),
};

/**
 * Telegram no ha de poder llançar mai (vegeu `ports.ts`). `sendTelegramMessage` i
 * `sendToAdf` ja empasquen els errors de xarxa; el `try` cobreix el desxifrat del
 * token d'una ADF, que sí que pot fallar.
 */
const telegramNotifier: Notifier = {
  async notifyAdmins(text, options) {
    try {
      await sendTelegramMessage(text, options);
    } catch (err) {
      log.error({ err }, "Error enviant una notificació a l'administració");
    }
  },
  async notifyAdf(adfId, text) {
    try {
      await sendToAdf(adfId, text);
    } catch (err) {
      log.error({ err, adfId }, "Error enviant una notificació a l'ADF");
    }
  },
};

/** Ports que un servei pot necessitar; els tests en passen una versió falsa. */
export interface ServiceDeps {
  notifier: Notifier;
  clock: Clock;
}

export const defaultDeps: ServiceDeps = {
  notifier: telegramNotifier,
  clock: systemClock,
};
