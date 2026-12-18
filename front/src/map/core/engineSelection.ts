import type { LeafletCaseReason } from "@territoriadf/contracts/monitoring";

import { getQueryParam } from "@/utils/urlParams";
import { storageKey } from "@/utils/storageKeys";
import type { EngineId } from "./types";

export type EngineChoice = "maplibre" | "leaflet";

const FALLBACK_KEY = storageKey("map_engine_fallback");

let webgl2Cache: boolean | null = null;

/** Comprovació barata i memoïtzada: MapLibre 6 requereix WebGL2. */
export function detectWebgl2(): boolean {
  if (webgl2Cache !== null) {
    return webgl2Cache;
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    webgl2Cache = canvas.getContext("webgl2") !== null;
  } catch {
    webgl2Cache = false;
  }
  return webgl2Cache;
}

/** Neteja la preferència de motor antiga de `localStorage`, que ja no es llegeix. */
export function clearLegacyEnginePreference(): void {
  try {
    localStorage.removeItem(storageKey("map_engine"));
  } catch {
    /* ignorem */
  }
}

/** Motor forçat a la URL (`?engine=`), o `null` si no n'hi ha cap. */
function getEngineUrlChoice(): EngineChoice | null {
  const fromUrl = getQueryParam("engine");
  return fromUrl === "leaflet" || fromUrl === "maplibre" ? fromUrl : null;
}

/** Un error fatal del motor no es reintenta durant la resta de la sessió. */
export function markEngineFailure(): void {
  try {
    sessionStorage.setItem(FALLBACK_KEY, "1");
  } catch {
    /* ignorem */
  }
}

export function clearEngineFailure(): void {
  try {
    sessionStorage.removeItem(FALLBACK_KEY);
  } catch {
    /* ignorem */
  }
}

function hasSessionFallback(): boolean {
  try {
    return sessionStorage.getItem(FALLBACK_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Ordre: override d'URL > fallback de sessió > WebGL2 > Leaflet.
 * No hi ha preferència desada: el motor per defecte és sempre MapLibre.
 */
export function resolveEngine(webgl2: boolean = detectWebgl2()): EngineId {
  return resolveEngineDecision(webgl2).engine;
}

/**
 * La decisió amb el motiu: el que es compta al backend (V4-20). Unió
 * discriminada perquè un motor Leaflet només pugui portar un motiu que el
 * comptador accepta, i MapLibre no porti cap motiu enviat.
 */
export type EngineDecision =
  | { engine: "leaflet"; reason: LeafletCaseReason }
  | { engine: "maplibre"; reason: "url" | "webgl2" };

/**
 * La mateixa decisió que `resolveEngine`, amb el motiu. El motiu viatja a
 * `POST /api/map-engine` per poder dir quants navegadors cauen a Leaflet i per
 * què, sense haver de deduir-ho de la versió ni del navegador.
 */
export function resolveEngineDecision(webgl2: boolean = detectWebgl2()): EngineDecision {
  const urlChoice = getEngineUrlChoice();
  // Un `?engine=` explícit ha de poder forçar el motor encara que la sessió
  // hagi caigut abans a Leaflet per un error fatal.
  if (urlChoice === "maplibre") {
    return webgl2
      ? { engine: "maplibre", reason: "url" }
      : { engine: "leaflet", reason: "no-webgl2" };
  }
  if (urlChoice === "leaflet") {
    return { engine: "leaflet", reason: "url" };
  }
  if (hasSessionFallback()) {
    return { engine: "leaflet", reason: "session_fallback" };
  }
  return webgl2
    ? { engine: "maplibre", reason: "webgl2" }
    : { engine: "leaflet", reason: "no-webgl2" };
}
