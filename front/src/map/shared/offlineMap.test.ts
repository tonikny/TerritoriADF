// @vitest-environment jsdom
//
// Mapa sense cobertura: el pla de tessel·les, la comprovació del service worker,
// la descàrrega amb aturada i la marca de «desat». Un error aquí deixa l'usuari
// sense mapa al camp, que és quan més el necessita.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdfBbox } from "@territoriadf/contracts/adfs";

import {
  buildOfflineMapPlan,
  downloadOfflineMap,
  ensureTileCacheReady,
  getOfflineMapInfo,
  saveOfflineMapInfo,
} from "./offlineMap";

/** Bbox petit al Montseny: [minLat, minLon, maxLat, maxLon]. */
const SMALL: AdfBbox = [41.7, 2.3, 41.75, 2.35];
/** Mitja Catalunya: supera el límit de 3.000 tessel·les. */
const HUGE: AdfBbox = [40.5, 0.2, 42.9, 3.4];

function response(ok: boolean): Response {
  return { ok, blob: () => Promise.resolve(new Blob()) } as unknown as Response;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("buildOfflineMapPlan", () => {
  it("sense límits no hi ha res a baixar", () => {
    expect(buildOfflineMapPlan(null)).toEqual({
      urls: [],
      tiles: 0,
      bytes: 0,
      exceedsLimit: false,
    });
  });

  it("planifica les tessel·les de tots els mapes base i del relleu", () => {
    const plan = buildOfflineMapPlan(SMALL);

    expect(plan.exceedsLimit).toBe(false);
    expect(plan.tiles).toBe(plan.urls.length);
    expect(plan.bytes).toBeGreaterThan(0);
    // Cap plantilla queda amb {z}, {x} o {y} sense substituir.
    expect(plan.urls.every((url) => !url.includes("{"))).toBe(true);
    // Els quatre mapes base i el relleu hi són.
    expect(plan.urls.some((url) => url.includes("/tiles/osm/"))).toBe(true);
    expect(plan.urls.some((url) => url.includes("/tiles/icgc-terrain/"))).toBe(true);
  });

  it("els mapes TMS inverteixen la y", () => {
    const plan = buildOfflineMapPlan(SMALL);

    // "/tiles/osm/10/512/341.png" → z 10, x 512, y 341.
    const parse = (url: string) => {
      const parts = url.split("/");
      return {
        z: Number(parts[3]),
        x: Number(parts[4]),
        y: Number(parts[5]?.split(".")[0]),
      };
    };
    const ysFor = (prefix: string, z: number) =>
      plan.urls
        .filter((url) => url.includes(prefix))
        .map(parse)
        .filter((tile) => tile.z === z)
        .map((tile) => tile.y)
        .sort((a, b) => a - b);

    const osmYs = ysFor("/tiles/osm/", 10);
    const ignYs = ysFor("/tiles/ign-raster/", 10);
    expect(osmYs.length).toBeGreaterThan(0);
    // A z10 hi ha 1.024 files: la mateixa àrea queda a la y invertida.
    expect(ignYs).toEqual(osmYs.map((y) => 1023 - y));
  });

  it("una ADF massa gran no es descarrega a mitges", () => {
    const plan = buildOfflineMapPlan(HUGE);

    expect(plan.exceedsLimit).toBe(true);
    expect(plan.urls).toEqual([]);
    expect(plan.tiles).toBeGreaterThan(3000);
  });
});

describe("ensureTileCacheReady", () => {
  it("sense service worker no es pot desar el mapa", async () => {
    Reflect.deleteProperty(navigator, "serviceWorker");

    await expect(ensureTileCacheReady()).rejects.toThrow(/no suporta service workers/);
  });

  it("si el service worker ja controla la pàgina, endavant", async () => {
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { controller: {}, ready: Promise.resolve() },
    });

    await expect(ensureTileCacheReady()).resolves.toBeUndefined();
  });

  it("si s'activa però encara no controla, demana recarregar", async () => {
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { controller: null, ready: Promise.resolve() },
    });

    await expect(ensureTileCacheReady()).rejects.toThrow(/Recarrega-la/);
  });

  it("si no s'activa mai, falla per temps d'espera", async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { controller: null, ready: new Promise(() => undefined) },
    });

    const ready = expect(ensureTileCacheReady()).rejects.toThrow(/timeout/);
    await vi.advanceTimersByTimeAsync(5000);
    await ready;
  });
});

describe("downloadOfflineMap", () => {
  const progress = vi.fn();

  beforeEach(() => {
    progress.mockClear();
  });

  it("baixa totes les tessel·les i compta les que fallen", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(true))
      .mockResolvedValueOnce(response(false))
      .mockResolvedValueOnce(response(true));
    vi.stubGlobal("fetch", fetchMock);

    const result = await downloadOfflineMap(["a", "b", "c"], {
      signal: new AbortController().signal,
      onProgress: progress,
    });

    expect(result.failed).toBe(1);
    expect(progress).toHaveBeenCalledWith(1, 3);
    expect(progress).toHaveBeenLastCalledWith(3, 3);
  });

  it("una xarxa caiguda compta com a tessel·la fallida", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("xarxa")));

    const result = await downloadOfflineMap(["a"], {
      signal: new AbortController().signal,
      onProgress: progress,
    });

    expect(result.failed).toBe(1);
  });

  it("si s'atura, no continua baixant", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await downloadOfflineMap(["a", "b", "c"], {
      signal: controller.signal,
      onProgress: progress,
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.failed).toBe(0);
    expect(progress).not.toHaveBeenCalled();
  });
});

describe("marca de mapa desat", () => {
  it("desa i recupera la data i el nombre de tessel·les", () => {
    saveOfflineMapInfo(278, { at: 1_700_000_000_000, tiles: 1200 });

    expect(getOfflineMapInfo(278)).toEqual({ at: 1_700_000_000_000, tiles: 1200 });
    expect(getOfflineMapInfo(279)).toBeNull();
  });

  /** Clau real que ha escrit el mòdul, per no endevinar-ne el format. */
  function keyFor(adfId: number): string {
    saveOfflineMapInfo(adfId, { at: 1, tiles: 2 });
    const key = Object.keys(localStorage).find((k) => k.endsWith(`:${adfId}`));
    if (!key) {
      throw new Error("La marca de mapa desat no ha escrit cap clau");
    }
    return key;
  }

  it("una marca trencada es tracta com si no hi fos", () => {
    const key = keyFor(278);
    localStorage.setItem(key, "no-json");

    expect(getOfflineMapInfo(278)).toBeNull();
  });

  it("una marca amb camps que no toquen també es descarta", () => {
    const key = keyFor(278);
    localStorage.setItem(key, JSON.stringify({ at: "ahir", tiles: 2 }));

    expect(getOfflineMapInfo(278)).toBeNull();
  });
});
