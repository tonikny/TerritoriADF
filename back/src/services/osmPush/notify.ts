import type { Notifier } from "../../ports.js";
import type { ConflictDetail } from "../osmConflictResolver.js";

/**
 * Avís de Telegram amb els conflictes que el merge automàtic no ha pogut
 * resoldre. Els conflictes són de l'administració global, no d'una ADF.
 */
export async function notifyConflicts(conflicts: ConflictDetail[], notifier: Notifier) {
  let msg = `⚠️ <b>Conflictes OSM detectats</b> (${conflicts.length})\n\n`;

  for (const c of conflicts) {
    const h = c.hidrant;
    const label = h.osm_id ? `OSM ${h.osm_id}` : h.id;
    msg += `• <b>Hidrant ${label}</b>\n`;
    msg += `  Diferències: ${c.diffFields.join(", ")}\n`;
    msg += `  Versió local: ${h.osm_version}, Versió OSM: ${c.osmVersion}\n\n`;
  }

  msg += `Resol-los a l'administració o descarrega el fitxer .osc`;

  // Els conflictes són de l'administració global, no d'una ADF concreta.
  await notifier.notifyAdmins(msg);
}
