// @vitest-environment jsdom
//
// L'avís de «Sense connexió» no s'ha de refiar només de `navigator.onLine`:
// aquests tests fixen que una sonda al servidor mana i que la marca de frescor
// no s'actualitza quan el servidor no respon.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

function mockFetch(result: "ok" | "error") {
  const fetchMock = vi.fn(() =>
    result === "ok"
      ? Promise.resolve(new Response("{}", { status: 200 }))
      : Promise.reject(new TypeError("Failed to fetch")),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function setNavigatorOnline(value: boolean): void {
  Object.defineProperty(navigator, "onLine", { configurable: true, value });
}

/** Mòduls nous a cada test: l'estat de connexió és compartit dins del mòdul. */
async function loadModules() {
  vi.resetModules();
  const connectivity = await import("./connectivity");
  const { useOnlineStatus } = await import("@/hooks/useOnlineStatus");
  const offlineData = await import("./offlineData");
  return { connectivity, useOnlineStatus, offlineData };
}

beforeEach(() => {
  setNavigatorOnline(true);
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("connectivity", () => {
  it("la sonda fa GET /api/config sense caché i dona en línia si el servidor respon", async () => {
    const fetchMock = mockFetch("ok");
    const { connectivity } = await loadModules();

    await expect(connectivity.verifyConnection()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/config",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("la sonda dona fora de línia si el servidor no respon", async () => {
    mockFetch("error");
    const { connectivity } = await loadModules();

    await expect(connectivity.verifyConnection()).resolves.toBe(false);
  });

  it("amb navigator.onLine fals, la sonda del servidor posa l'estat en línia", async () => {
    setNavigatorOnline(false);
    mockFetch("ok");
    const { connectivity, useOnlineStatus } = await loadModules();

    expect(connectivity.isOnline()).toBe(false);
    const { result } = renderHook(() => useOnlineStatus());
    await waitFor(() => expect(result.current).toBe(true));
  });

  it("un esdeveniment offline del navegador no dona fora de línia si el servidor respon", async () => {
    const fetchMock = mockFetch("ok");
    const { useOnlineStatus } = await loadModules();
    const { result } = renderHook(() => useOnlineStatus());

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(result.current).toBe(true);
  });

  it("si el servidor no respon, va a fora de línia i en recuperar el focus es torna a sondar", async () => {
    mockFetch("error");
    const { useOnlineStatus } = await loadModules();
    const { result } = renderHook(() => useOnlineStatus());

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    await waitFor(() => expect(result.current).toBe(false));

    mockFetch("ok");
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(result.current).toBe(true));
  });

  it("una sonda demanada mentre una altra vola es torna a fer en acabar", async () => {
    let rejectFirst!: (error: Error) => void;
    const fetchMock = vi
      .fn<() => Promise<Response>>()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((_, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { connectivity } = await loadModules();

    const first = connectivity.verifyConnection();
    const second = connectivity.verifyConnection();
    rejectFirst(new TypeError("Failed to fetch"));

    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(connectivity.isOnline()).toBe(true);
  });

  it("sense navigator arrenca en línia", async () => {
    vi.stubGlobal("navigator", undefined);
    vi.resetModules();
    const { isOnline } = await import("./connectivity");

    expect(isOnline()).toBe(true);
  });

  it("markDataSynced no actualitza la marca mentre el servidor no respon i sí quan respon", async () => {
    mockFetch("error");
    const { connectivity, offlineData } = await loadModules();

    await connectivity.verifyConnection();
    offlineData.markDataSynced(278);
    expect(offlineData.getLastSync(278)).toBeNull();

    mockFetch("ok");
    await connectivity.verifyConnection();
    offlineData.markDataSynced(278);
    expect(offlineData.getLastSync(278)).not.toBeNull();
  });
});
