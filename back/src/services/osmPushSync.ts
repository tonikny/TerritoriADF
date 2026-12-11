import type { OsmPushResult, SyncJobProgress } from "@territoriadf/contracts/sync";

import { HidrantsRepository, type HidrantData } from "../db/repositories/hidrantsRepository.js";
import * as osmApi from "./osmApi.js";
import { defaultDeps, type ServiceDeps } from "./deps.js";
import type { ConflictDetail } from "./osmConflictResolver.js";
import { logger } from "../utils/logger.js";
import { AdfsRepository } from "../db/repositories/adfsRepository.js";
import { processCreate, processDelete, processUpdate } from "./osmPush/items.js";
import { notifyConflicts } from "./osmPush/notify.js";

const log = logger.child({ module: "osm", operation: "push" });

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Noms de les ADF afectades pel push, per identificar l'origen de les dades.
 */
function affectedAdfNames(pending: HidrantData[]): string[] {
  const ids = [
    ...new Set(pending.map((h) => h.adf_id).filter((id): id is number => typeof id === "number")),
  ];
  if (ids.length === 0) {
    return [];
  }
  return AdfsRepository.findNamesByIds(ids);
}

/**
 * Comentari del changeset. OSM el mostra com el registre públic de l'edició,
 * així que hi indiquem què s'ha fet i per a quines ADF.
 */
export function buildChangesetComment(pending: HidrantData[]): string {
  let creates = 0;
  let updates = 0;
  let deletes = 0;

  for (const h of pending) {
    if (h.sync_status === "PENDING_DELETE") {
      deletes++;
    } else if (h.sync_status === "PENDING_CREATE" || (h.sync_status === "ERROR" && !h.osm_id)) {
      // Els ERROR sense osm_id es reintenten com a creació.
      creates++;
    } else {
      updates++;
    }
  }

  const actions: string[] = [];
  if (creates > 0) {
    actions.push(plural(creates, "alta", "altes"));
  }
  if (updates > 0) {
    actions.push(plural(updates, "actualització", "actualitzacions"));
  }
  if (deletes > 0) {
    actions.push(plural(deletes, "esborrat", "esborrats"));
  }

  const adfNames = affectedAdfNames(pending);
  const scope = adfNames.length > 0 ? ` (${adfNames.join(", ")})` : "";

  return `TerritoriADF: Hidrants d'incendis${scope}: ${actions.join(", ")}`;
}

/**
 * Sincronitzar els canvis pendents de la BD cap a OSM (push sync).
 *
 * FLUX:
 * 1. Obtenir hidrants PENDING_CREATE / PENDING_UPDATE / PENDING_DELETE
 * 2. Crear un únic changeset
 * 3. Per cada hidrant, intentar publicar amb la seva osm_version
 * 4. Si 200 → SYNCED + actualitzar osm_version
 * 5. Si 409 → CONFLICT (guardar detalls per al .osc)
 * 6. Tancar changeset
 * 7. Notificar a l'admin via Telegram si hi ha conflictes
 *
 * El lot i el changeset són aquí; el processament d'un hidrant (crear,
 * actualitzar, esborrar) viu a `osmPush/items.ts` i l'avís a `osmPush/notify.ts`.
 */
export async function pushSyncToOSM(
  options?: {
    ids?: string[] | undefined;
    adfId?: number | undefined;
    /** Progrés després de cada hidrant (V4-03: el worker el desa a `jobs`). */
    onProgress?: ((progress: SyncJobProgress) => void) | undefined;
  },
  deps: ServiceDeps = defaultDeps,
): Promise<OsmPushResult> {
  const startTime = Date.now();
  log.info({ ...options }, "Iniciant push sync");

  if (!osmApi.isConfigured()) {
    throw new Error("Token OSM no configurat. Afegeix OSM_ACCESS_TOKEN a back/.env");
  }

  let pending: HidrantData[];

  if (options?.ids && options.ids.length > 0) {
    // Push selectiu: només els IDs especificats. S'hi inclouen els ERROR perquè
    // el botó "Reintentar" del panell OSM pugui reintentar hidrants que van
    // quedar bloquejats per una validació (p. ex. pressió no numèrica).
    pending = HidrantsRepository.findByIds(options.ids).filter(
      (h) =>
        h.sync_status === "PENDING_CREATE" ||
        h.sync_status === "PENDING_UPDATE" ||
        h.sync_status === "PENDING_DELETE" ||
        h.sync_status === "ERROR",
    );
  } else {
    // Push global: tots els pending
    pending = HidrantsRepository.findBySyncStatus([
      "PENDING_CREATE",
      "PENDING_UPDATE",
      "PENDING_DELETE",
    ]);
    // Filtrar per ADF si es demana
    if (options?.adfId) {
      pending = pending.filter((h) => h.adf_id === options.adfId);
    }
  }

  if (pending.length === 0) {
    options?.onProgress?.({
      total: 0,
      processed: 0,
      synced: 0,
      conflicts: 0,
      errors: 0,
      reviewed: 0,
    });
    return { synced: 0, conflicts: 0, errors: 0, reviewed: 0, details: [] };
  }

  log.info({ count: pending.length }, "Canvis pendents de pujar a OSM");

  // Crear changeset
  const changesetComment = buildChangesetComment(pending);
  const changesetId = await osmApi.createChangeset(changesetComment);
  log.info({ changesetId, changesetComment }, "Changeset OSM creat");

  const result: OsmPushResult = { synced: 0, conflicts: 0, errors: 0, reviewed: 0, details: [] };
  const conflictDetails: ConflictDetail[] = [];
  const progress: SyncJobProgress = {
    total: pending.length,
    processed: 0,
    synced: 0,
    conflicts: 0,
    errors: 0,
    reviewed: 0,
  };
  options?.onProgress?.({ ...progress });

  for (const h of pending) {
    try {
      if (h.sync_status === "PENDING_CREATE") {
        await processCreate(h, changesetId, result);
      } else if (h.sync_status === "PENDING_UPDATE") {
        await processUpdate(h, changesetId, result, conflictDetails);
      } else if (h.sync_status === "PENDING_DELETE") {
        await processDelete(h, changesetId, result, conflictDetails);
      } else if (h.sync_status === "ERROR") {
        // Reintent d'un hidrant que va quedar bloquejat: si mai s'ha publicat,
        // es crea; si ja existeix a OSM, s'actualitza.
        if (h.osm_id) {
          await processUpdate(h, changesetId, result, conflictDetails);
        } else {
          await processCreate(h, changesetId, result);
        }
      }
    } catch (err) {
      log.error({ err, hydrantId: h.id }, "Error processant hidrant a OSM push");
      HidrantsRepository.markError(h.id, String(err));
      result.errors++;
      result.details.push({
        id: h.id,
        osmId: h.osm_id ?? null,
        status: "error",
        message: String(err),
      });
    }

    // El progrés és best-effort: si el client de la BD ja no hi és (aturada),
    // el push continua i el job queda `running` perquè el pròxim arrencament el
    // repengui.
    progress.processed++;
    progress.synced = result.synced;
    progress.conflicts = result.conflicts;
    progress.errors = result.errors;
    progress.reviewed = result.reviewed;
    try {
      options?.onProgress?.({ ...progress });
    } catch {
      // Es tracta com un avís perdut, no com un error del push.
    }
  }

  // Tancar changeset
  await osmApi.closeChangeset(changesetId);
  log.info({ changesetId }, "Changeset OSM tancat");

  // Notificar conflictes per Telegram
  if (conflictDetails.length > 0) {
    log.info(
      {
        conflictCount: conflictDetails.length,
        firstConflicts: conflictDetails.slice(0, 2).map((c) => ({
          hidrantId: c.hidrant.id,
          osmVersion: c.osmVersion,
        })),
      },
      "Notificant conflictes via Telegram",
    );
    await notifyConflicts(conflictDetails, deps.notifier);
  } else {
    log.info("No hi ha conflictes per notificar");
  }

  log.info(
    {
      duration: Date.now() - startTime,
      synced: result.synced,
      conflicts: result.conflicts,
      reviewed: result.reviewed,
      errors: result.errors,
    },
    "Push completat",
  );

  return result;
}
