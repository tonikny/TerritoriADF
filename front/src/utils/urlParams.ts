export function getQueryParam(key: string): string | null {
  return new URLSearchParams(window.location.search).get(key);
}

function setUrlParam(key: string, value: string | null): void {
  const url = new URL(window.location.href);
  if (value) {
    url.searchParams.set(key, value);
  } else {
    url.searchParams.delete(key);
  }
  window.history.replaceState({}, "", url.toString());
}

export function setNodeUrlParam(nodeId: string | null): void {
  setUrlParam("node", nodeId);
}

export function setIncidenciaUrlParam(incidenciaId: string | null): void {
  setUrlParam("incidencia", incidenciaId);
}

export function setPuntInteresUrlParam(puntId: string | null): void {
  setUrlParam("punt", puntId);
}

export function setAdfUrlParam(adfId: number | null): void {
  setUrlParam("adf", adfId ? adfId.toString() : null);
}

/** MapLibre és el motor per defecte: triar-lo treu el paràmetre de la URL. */
export function setEngineUrlParam(engine: "maplibre" | "leaflet" | null): void {
  setUrlParam("engine", engine === "maplibre" ? null : engine);
}

export function getNodeShareUrl(nodeId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("incidencia");
  url.searchParams.delete("punt");
  url.searchParams.set("node", nodeId);
  return url.toString();
}

export function getIncidenciaShareUrl(incidenciaId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("node");
  url.searchParams.delete("punt");
  url.searchParams.set("incidencia", incidenciaId);
  return url.toString();
}

/** Enllaç d'un punt d'interès: `?punt=<id>` sobre la URL actual de l'app (sense `/mapa`). */
export function getPuntInteresShareUrl(puntId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("node");
  url.searchParams.delete("incidencia");
  url.searchParams.set("punt", puntId);
  return url.toString();
}
