// @vitest-environment jsdom
//
// Frescor de les dades offline i neteja de la caché d'API en tancar sessió:
// només es marca la lectura quan el servidor respon i la neteja no toca ni el
// precache de l'app ni les tessel·les.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isOnline } from "@/utils/connectivity";

import { clearOfflineData, formatAge, getLastSync, markDataSynced } from "./offlineData";

vi.mock("@/utils/connectivity", () => ({ isOnline: vi.fn() }));

const onlineMock = vi.mocked(isOnline);
const NOW = new Date("2026-12-26T10:00:00.000Z").getTime();

beforeEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  onlineMock.mockReturnValue(true);
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

describe("markDataSynced i getLastSync", () => {
  it("marca la frescor amb l'hora actual quan el servidor respon", () => {
    markDataSynced(278);

    expect(localStorage.getItem("territoriadf-last-sync:278")).toBe(String(NOW));
    expect(getLastSync(278)).toBe(NOW);
  });

  it("no marca la frescor mentre el servidor no respon", () => {
    onlineMock.mockReturnValue(false);

    markDataSynced(278);

    expect(getLastSync(278)).toBeNull();
  });

  it("sense espai a localStorage no falla en marcar", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    expect(() => markDataSynced(278)).not.toThrow();
  });

  it("retorna null si no hi ha marca, si no és un número o si localStorage falla", () => {
    expect(getLastSync(278)).toBeNull();

    localStorage.setItem("territoriadf-last-sync:278", "no-és-un-número");
    expect(getLastSync(278)).toBeNull();

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloquejat");
    });
    expect(getLastSync(278)).toBeNull();
  });
});

describe("clearOfflineData", () => {
  it("esborra les marques de frescor i només les cachés api-*, no la resta", async () => {
    localStorage.setItem("territoriadf-last-sync:278", "1");
    localStorage.setItem("territoriadf-last-sync:279", "2");
    localStorage.setItem("altra-clau", "es queda");
    const cacheDelete = vi.fn(() => Promise.resolve(true));
    vi.stubGlobal("caches", {
      keys: () => Promise.resolve(["api-data", "api-incidencies", "workbox-precache", "tiles-osm"]),
      delete: cacheDelete,
    });

    await clearOfflineData();

    expect(cacheDelete).toHaveBeenCalledTimes(2);
    expect(cacheDelete).toHaveBeenCalledWith("api-data");
    expect(cacheDelete).toHaveBeenCalledWith("api-incidencies");
    expect(localStorage.getItem("territoriadf-last-sync:278")).toBeNull();
    expect(localStorage.getItem("territoriadf-last-sync:279")).toBeNull();
    expect(localStorage.getItem("altra-clau")).toBe("es queda");
  });

  it("sense Cache API esborra igualment les marques de frescor", async () => {
    localStorage.setItem("territoriadf-last-sync:278", "1");

    await expect(clearOfflineData()).resolves.toBeUndefined();

    expect(localStorage.getItem("territoriadf-last-sync:278")).toBeNull();
  });

  it("si localStorage no es pot llegir continua sense fallar", async () => {
    vi.stubGlobal(
      "localStorage",
      new Proxy(
        {},
        {
          ownKeys() {
            throw new Error("bloquejat");
          },
        },
      ),
    );

    await expect(clearOfflineData()).resolves.toBeUndefined();
  });
});

describe("formatAge", () => {
  it("mostra menys d'un minut, minuts, hores i dies amb singular i plural", () => {
    expect(formatAge(NOW - 30_000, NOW)).toBe("fa menys d'un minut");
    expect(formatAge(NOW - 5 * 60_000, NOW)).toBe("fa 5 min");
    expect(formatAge(NOW - 2 * 3_600_000, NOW)).toBe("fa 2 h");
    expect(formatAge(NOW - 24 * 3_600_000, NOW)).toBe("fa 1 dia");
    expect(formatAge(NOW - 3 * 24 * 3_600_000, NOW)).toBe("fa 3 dies");
  });

  it("per defecte fa servir el rellotge actual", () => {
    expect(formatAge(NOW - 2 * 60_000)).toBe("fa 2 min");
  });
});
