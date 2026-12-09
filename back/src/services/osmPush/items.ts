import type { HidrantOsmTags } from "@territoriadf/contracts/hidrants";
import type { OsmPushResult } from "@territoriadf/contracts/sync";

import { HidrantsRepository, type HidrantData } from "../../db/repositories/hidrantsRepository.js";
import * as osmApi from "../osmApi.js";
import { tryAutoResolve, type ConflictDetail } from "../osmConflictResolver.js";
import { validateHydrantTags } from "../osmDataValidator.js";
import { computeDiffStrings } from "../osmDiff.js";
import { logger } from "../../utils/logger.js";

const log = logger.child({ module: "osm", operation: "push" });

/**
 * Un hidrant del lot, amb l'ordre de revisió del flux del push: creació,
 * actualització i esborrat, cadascun amb el seu resultat parcial. El lot i el
 * changeset els porta `osmPushSync.ts`.
 */

/**
 * `osm_tags` ha de ser un objecte: publicar un node sense tags seria pitjor que
 * deixar-lo en ERROR. Retorna `null` (i anota el detall) si la columna no és
 * vàlida, perquè el cridador només hagi de sortir.
 */
function requireOsmTags(h: HidrantData, result: OsmPushResult): HidrantOsmTags | null {
  if (h.osm_tags) {
    return h.osm_tags;
  }
  log.error({ hydrantId: h.id }, "Push fallit: osm_tags no és un objecte JSON vàlid");
  HidrantsRepository.markError(h.id, "Les etiquetes OSM de l'hidrant no són vàlides");
  result.errors++;
  result.details.push({
    id: h.id,
    osmId: h.osm_id ?? null,
    status: "error",
    message: "Tags OSM invàlids",
  });
  return null;
}

export async function processCreate(h: HidrantData, changesetId: number, result: OsmPushResult) {
  const tags = requireOsmTags(h, result);
  if (!tags) {
    return;
  }
  log.info(
    { hydrantId: h.id, tagsCount: Object.keys(tags).length, changesetId },
    "Processant creació",
  );

  // Validar dades abans de pujar
  const validation = validateHydrantTags(tags);
  if (!validation.valid) {
    const errorMessages = validation.issues
      .filter((i) => i.level === "error")
      .map((i) => i.message)
      .join("; ");
    log.error("Creació fallida: dades invàlides");
    HidrantsRepository.markError(h.id, `Dades invàlides: ${errorMessages}`);
    result.errors++;
    result.details.push({ id: h.id, osmId: null, status: "error", message: "Dades invàlides" });
    return;
  }
  if (validation.issues.length > 0) {
    log.warn(
      {
        hydrantId: h.id,
        warnings: validation.issues.length,
        issues: validation.issues.slice(0, 2),
      },
      "Creació amb warnings",
    );
    HidrantsRepository.markReview(h.id, validation.issues);
    result.reviewed++;
    result.details.push({
      id: h.id,
      osmId: null,
      status: "review",
      message: `Warnings: ${validation.issues.map((i) => i.message).join("; ")}`,
    });
    return;
  }

  try {
    log.info(
      { hydrantId: h.id, lat: h.lat, lon: h.lon, tags: Object.keys(tags) },
      "Pujant nou node a OSM",
    );
    const { osmId, newVersion } = await osmApi.createNode(h.lat, h.lon, tags, changesetId);
    HidrantsRepository.markSynced(h.id, newVersion, osmId);
    // Guardar les dades que hem pujat com a remote (per al futur diff)
    HidrantsRepository.saveRemoteData(h.id, h.lat, h.lon, tags);
    log.info({ hydrantId: h.id, osmId, newVersion }, "Creació exitosa");
    result.synced++;
    result.details.push({ id: h.id, osmId, status: "synced" });
  } catch (err) {
    log.error("Creació fallida");
    HidrantsRepository.markError(h.id, String(err));
    result.errors++;
    result.details.push({ id: h.id, osmId: null, status: "error", message: String(err) });
  }
}

export async function processUpdate(
  h: HidrantData,
  changesetId: number,
  result: OsmPushResult,
  conflictDetails: ConflictDetail[],
) {
  const osmId = h.osm_id;
  const osmVersion = h.osm_version;
  log.info({ hydrantId: h.id, osmId, osmVersion, changesetId }, "Processant actualització");

  if (!osmId || !osmVersion) {
    log.error("Actualització fallida: osm_id o osm_version no definits");
    HidrantsRepository.markError(h.id, "osm_id o osm_version no definits");
    result.errors++;
    result.details.push({
      id: h.id,
      osmId: osmId ?? null,
      status: "error",
      message: "Sense osm_id o osm_version",
    });
    return;
  }

  const tags = requireOsmTags(h, result);
  if (!tags) {
    return;
  }

  // Validar dades abans de pujar
  const validation = validateHydrantTags(tags);
  if (!validation.valid) {
    const errorMessages = validation.issues
      .filter((i) => i.level === "error")
      .map((i) => i.message)
      .join("; ");
    log.error("Actualització fallida: dades invàlides");
    HidrantsRepository.markError(h.id, `Dades invàlides: ${errorMessages}`);
    result.errors++;
    result.details.push({ id: h.id, osmId, status: "error", message: "Dades invàlides" });
    return;
  }
  if (validation.issues.length > 0) {
    log.warn({ hydrantId: h.id, warnings: validation.issues.length }, "Actualització amb warnings");
    HidrantsRepository.markReview(h.id, validation.issues);
    result.reviewed++;
    result.details.push({
      id: h.id,
      osmId,
      status: "review",
      message: `Warnings: ${validation.issues.map((i) => i.message).join("; ")}`,
    });
    return;
  }

  log.info(
    { hydrantId: h.id, osmId, osmVersion, lat: h.lat, lon: h.lon, tags: Object.keys(tags) },
    "Pujant actualització a OSM",
  );

  const r = await osmApi.updateNode(osmId, osmVersion, h.lat, h.lon, tags, changesetId);

  if (r.ok) {
    const newVersion = Number(r.data) || osmVersion + 1;
    HidrantsRepository.markSynced(h.id, newVersion);
    // Guardar les dades que hem pujat com a remote (per al futur diff)
    HidrantsRepository.saveRemoteData(h.id, h.lat, h.lon, tags);
    log.info({ hydrantId: h.id, osmId, newVersion }, "Actualització exitosa");
    result.synced++;
    result.details.push({ id: h.id, osmId, status: "synced" });
  } else if (r.status === 400) {
    log.error("Actualització fallida (400)");
    HidrantsRepository.markError(h.id, r.error);
    result.errors++;
    result.details.push({ id: h.id, osmId, status: "error", message: r.error });
  } else if ("osmVersion" in r) {
    // 409 — Conflicte de versió
    const diffFields = computeDiffStrings(h.lat, h.lon, tags, r.osmLat, r.osmLon, r.osmTags);
    log.warn("Conflicte de versió detectat");

    const errorDetails = {
      localVersion: osmVersion,
      osmVersion: r.osmVersion,
      osmLat: r.osmLat,
      osmLon: r.osmLon,
      osmTags: r.osmTags,
      localLat: h.lat,
      localLon: h.lon,
      localTags: tags,
      diffFields,
    };

    // Guardar les dades remotes per al diff
    HidrantsRepository.saveRemoteData(h.id, r.osmLat, r.osmLon, r.osmTags);

    // Intentar merge automàtic
    const autoMerged = await tryAutoResolve(h);

    if (autoMerged) {
      log.info({ hydrantId: h.id, osmId }, "Conflicte resolt automàticament");
      result.synced++;
      result.details.push({ id: h.id, osmId, status: "synced", message: "Resolt automàticament" });
    } else {
      log.error("Conflicte no resolt");
      HidrantsRepository.markConflict(h.id, errorDetails);
      conflictDetails.push({
        hidrant: h,
        osmVersion: r.osmVersion,
        osmLat: r.osmLat,
        osmLon: r.osmLon,
        osmTags: r.osmTags,
        diffFields,
      });
      result.conflicts++;
      result.details.push({
        id: h.id,
        osmId: h.osm_id ?? null,
        status: "conflict",
        message: `Diferències: ${diffFields.join(", ")}`,
      });
    }
  } else {
    log.error("Actualització fallida");
    HidrantsRepository.markError(h.id, r.error);
    result.errors++;
    result.details.push({ id: h.id, osmId: h.osm_id ?? null, status: "error", message: r.error });
  }
}

export async function processDelete(
  h: HidrantData,
  changesetId: number,
  result: OsmPushResult,
  conflictDetails: ConflictDetail[],
) {
  if (!h.osm_id || !h.osm_version) {
    // Node mai publicat a OSM — esborrar directament de la BD
    HidrantsRepository.delete(h.id);
    result.synced++;
    result.details.push({
      id: h.id,
      osmId: null,
      status: "synced",
      message: "Esborrat localment (mai publicat)",
    });
    return;
  }

  const osmId = h.osm_id;
  const osmVersion = h.osm_version;
  const r = await osmApi.deleteNode(osmId, osmVersion, changesetId);

  if (r.ok) {
    HidrantsRepository.delete(h.id);
    result.synced++;
    result.details.push({ id: h.id, osmId, status: "synced", message: "Esborrat d'OSM" });
  } else if ("osmVersion" in r) {
    // 409 — algú ha canviat el node abans d'esborrar-lo
    const localTags = h.osm_tags ?? {};
    const diffFields = computeDiffStrings(h.lat, h.lon, localTags, r.osmLat, r.osmLon, r.osmTags);

    // Guardar les dades remotes per al diff
    HidrantsRepository.saveRemoteData(h.id, r.osmLat, r.osmLon, r.osmTags);

    HidrantsRepository.markConflict(h.id, {
      localVersion: osmVersion,
      osmVersion: r.osmVersion,
      osmLat: r.osmLat,
      osmLon: r.osmLon,
      osmTags: r.osmTags,
      localLat: h.lat,
      localLon: h.lon,
      localTags,
      diffFields,
    });
    conflictDetails.push({
      hidrant: h,
      osmVersion: r.osmVersion,
      osmLat: r.osmLat,
      osmLon: r.osmLon,
      osmTags: r.osmTags,
      diffFields,
    });
    result.conflicts++;
    result.details.push({
      id: h.id,
      osmId,
      status: "conflict",
      message: `Diferències: ${diffFields.join(", ")}`,
    });
  } else {
    HidrantsRepository.markError(h.id, r.error);
    result.errors++;
    result.details.push({ id: h.id, osmId, status: "error", message: r.error });
  }
}
