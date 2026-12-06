// Piles del navegador: de l'artefacte minificat al fitxer font.
//
// El navegador sempre dona `error.stack` amb les posicions del bundle
// (`/assets/index-abc123.js:1:87344`): els source maps no hi canvien res, perquè
// el navegador només els fa servir per pintar la consola, no per omplir la
// cadena. Per això el backend els llegeix aquí i desa la pila ja traduïda.
//
// El mapa es demana al mateix domini públic de l'aplicació (el build surt amb
// `sourcemap: "hidden"`: el `.map` hi és, però cap fitxer el referencia i el
// navegador no el baixa sol). Només s'accepten URL del nostre host i sota
// `/assets/`, i el resultat s'emmagatzema en memòria: una pila és text del
// client i no pot fer que el backend demani una URL arbitrària (SSRF).
import { originalPositionFor, TraceMap, type SourceMapInput } from "@jridgewell/trace-mapping";

/** Mapes diferents que es resolen per pila: els chunks del bundle. */
const MAX_FILES = 3;

/** Línies que es conserven de la pila traduïda: la capçalera i prou. */
const MAX_LINES = 20;

/** Un mapa que no arriba a temps no ha de fer esperar la resposta. */
const FETCH_TIMEOUT_MS = 2_000;

/**
 * Sostre de la memòria cau; en arribar-hi es buida sencera (canvi de build).
 * Només hi entren els mapes que algun error ha fet servir, i sense
 * `sourcesContent` (vegeu `loadMap`): el que es desa és la taula de posicions.
 */
const CACHE_LIMIT = 32;

/** Marc d'una pila del navegador, amb o sense nom de funció. */
const FRAME_LINE =
  /^\s*at\s+(?:(?<fn>.*?)\s+\()?(?<url>https?:\/\/[^\s()]+):(?<line>\d+):(?<column>\d+)\)?\s*$/;

/** Baixa el text d'una URL; `null` si no hi ha xarxa, 404 o temps esgotat. */
export type MapFetcher = (url: string) => Promise<string | null>;

export interface SymbolicateOptions {
  /** Hosts (amb port, si en porten) dels quals es poden demanar mapes. */
  hosts: readonly string[];
  /** Només per als tests: per defecte, `fetch` amb temps límit. */
  fetchMap?: MapFetcher;
  cache?: Map<string, TraceMap | null>;
}

export interface FrameLocation {
  fn: string | null;
  url: string;
  line: number;
  column: number;
}

/**
 * Hosts acceptats a partir de `BASE_DOMAIN_URL`, que pot portar esquema o camí
 * (com fa `panelUrl`): es queda el host, amb el port si en té.
 */
export function allowedHosts(base: string): string[] {
  const host = base
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    ?.trim();
  return host ? [host] : [];
}

/** Marc de pila amb URL absoluta; `null` per a qualsevol altra línia. */
export function parseFrame(line: string): FrameLocation | null {
  const match = FRAME_LINE.exec(line);
  const groups = match?.groups;
  if (!groups?.url || !groups.line || !groups.column) {
    return null;
  }
  return {
    fn: groups.fn?.trim() || null,
    url: groups.url,
    line: Number(groups.line),
    column: Number(groups.column),
  };
}

/**
 * URL del mapa que correspondria a un marc, o `null` si no és un actiu nostre:
 * només el nostre host, sota `/assets/` i amb extensió `.js`.
 */
export function mapUrlFor(url: string, hosts: readonly string[]): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (!hosts.includes(parsed.host) || !parsed.pathname.startsWith("/assets/")) {
    return null;
  }
  if (!parsed.pathname.endsWith(".js")) {
    return null;
  }
  return `${parsed.origin}${parsed.pathname}.map`;
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

/** Mapa carregat (o `null` si no hi és) una sola vegada per procés. */
async function loadMap(url: string, options: SymbolicateOptions): Promise<TraceMap | null> {
  const cache = options.cache ?? defaultCache;
  if (cache.has(url)) {
    return cache.get(url) ?? null;
  }

  if (cache.size >= CACHE_LIMIT) {
    cache.clear();
  }

  const text = await (options.fetchMap ?? fetchText)(url);
  let map: TraceMap | null = null;
  if (text !== null) {
    try {
      // El codi font sencer de cada fitxer és la part més grossa del mapa i no
      // es fa servir mai: fora de la memòria cau. Sense això, una vintena de
      // chunks desats es mengen desenes de MB en un host petit.
      const parsed = JSON.parse(text) as SourceMapInput & { sourcesContent?: unknown };
      delete parsed.sourcesContent;
      map = new TraceMap(parsed);
    } catch {
      // Un mapa trencat no pot fer caure la captura de l'error.
      map = null;
    }
  }

  cache.set(url, map);
  return map;
}

const defaultCache = new Map<string, TraceMap | null>();

/** Buidar la memòria cau dels mapes (només per als tests). */
export function resetSourceMapCache(): void {
  defaultCache.clear();
}

/**
 * Tradueix els marcs d'una pila del navegador a les línies font. El que no es
 * pot resoldre queda tal com ha arribat: mai no es perd informació.
 */
export async function symbolicateStack(
  stack: string,
  options: SymbolicateOptions,
): Promise<string> {
  const lines = stack.split("\n");
  const resolved = new Map<string, TraceMap | null>();

  for (const [index, line] of lines.entries()) {
    const frame = parseFrame(line);
    const mapUrl = frame ? mapUrlFor(frame.url, options.hosts) : null;
    if (!frame || !mapUrl) {
      continue;
    }

    if (!resolved.has(mapUrl)) {
      if (resolved.size >= MAX_FILES) {
        continue;
      }
      resolved.set(mapUrl, await loadMap(mapUrl, options));
    }

    const map = resolved.get(mapUrl) ?? null;
    const position = map
      ? originalPositionFor(map, { line: frame.line, column: Math.max(0, frame.column - 1) })
      : null;
    if (!position?.source || position.line === null) {
      continue;
    }

    const name = position.name ?? frame.fn;
    const column = position.column === null ? 0 : position.column + 1;
    lines[index] =
      `    at ${name ? `${name} ` : ""}(${position.source}:${position.line}:${column})`;
  }

  return lines.slice(0, MAX_LINES).join("\n");
}
