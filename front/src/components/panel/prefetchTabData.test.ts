// @vitest-environment jsdom
//
// La precàrrega de pestanyes es programa per al temps ociós del navegador. El que
// prova aquest fitxer és el cicle de vida: si qui la programa l'avorta abans que
// arribi el temps ociós no s'ha de fer cap petició, i si una consulta falla no
// s'ha d'amagar l'error.
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getOsmPending } from "@/features/osm/api";
import { getTrackingStatus } from "@/features/tracking/api";
import { getUsers } from "@/features/users/api";
import { logError } from "@/utils/log";

import { prefetchTabData } from "./prefetchTabData";

vi.mock("@/features/tracking/api", () => ({ getTrackingStatus: vi.fn() }));
vi.mock("@/features/users/api", () => ({ getUsers: vi.fn() }));
vi.mock("@/features/osm/api", () => ({ getOsmPending: vi.fn() }));
vi.mock("@/utils/log", () => ({ logError: vi.fn(), logInfo: vi.fn() }));

let idle: ReturnType<typeof vi.fn>;
let cancelIdle: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  idle = vi.fn();
  cancelIdle = vi.fn();
  // jsdom no implementa `requestIdleCallback`: es controla des del test.
  Object.assign(window, { requestIdleCallback: idle, cancelIdleCallback: cancelIdle });
  vi.mocked(getTrackingStatus).mockResolvedValue({ available: true, enabled: false });
  vi.mocked(getUsers).mockResolvedValue([]);
});

afterEach(() => {
  Reflect.deleteProperty(window, "requestIdleCallback");
  Reflect.deleteProperty(window, "cancelIdleCallback");
});

/** Programa la precàrrega i retorna el senyal i el callback que ha rebut el navegador. */
function schedule({ role = "admin" }: { role?: string } = {}) {
  const controller = new AbortController();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  prefetchTabData({
    queryClient,
    viewer: "u1:admin",
    role,
    canSyncOsm: false,
    adfId: 278,
    signal: controller.signal,
  });
  const run = idle.mock.calls[0]?.[0] as (() => void) | undefined;
  return { controller, run };
}

describe("prefetchTabData amb AbortSignal", () => {
  it("no demana res si s'avorta abans del temps ociós", () => {
    const { controller, run } = schedule();

    expect(idle).toHaveBeenCalledTimes(1);
    controller.abort();
    expect(cancelIdle).toHaveBeenCalledTimes(1);

    // Encara que el navegador arribés a executar el callback, no ha de llançar res.
    run?.();
    expect(getTrackingStatus).not.toHaveBeenCalled();
    expect(getUsers).not.toHaveBeenCalled();
  });

  it("cancel·la també el temporitzador quan el navegador no té temps ociós", () => {
    // Navegadors sense `requestIdleCallback`: es cau a `setTimeout`, que també s'ha d'anul·lar.
    Reflect.deleteProperty(window, "requestIdleCallback");
    Reflect.deleteProperty(window, "cancelIdleCallback");
    vi.useFakeTimers();
    try {
      const controller = new AbortController();
      prefetchTabData({
        queryClient: new QueryClient(),
        viewer: "u1:admin",
        role: "voluntari",
        canSyncOsm: false,
        adfId: 278,
        signal: controller.signal,
      });

      controller.abort();
      vi.advanceTimersByTime(5000);

      expect(getTrackingStatus).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("demana les dades que li toquen si no s'avorta", async () => {
    const { run } = schedule();

    expect(cancelIdle).not.toHaveBeenCalled();
    run?.();

    await vi.waitFor(() => expect(getTrackingStatus).toHaveBeenCalledTimes(1));
    expect(getUsers).toHaveBeenCalledTimes(1);
    expect(getOsmPending).not.toHaveBeenCalled();
    expect(logError).not.toHaveBeenCalled();
  });

  it("registra l'error de la consulta en lloc d'engolir-lo", async () => {
    const error = new Error("401");
    vi.mocked(getTrackingStatus).mockRejectedValue(error);
    const { run } = schedule({ role: "voluntari" });

    run?.();

    await vi.waitFor(() =>
      expect(logError).toHaveBeenCalledWith(expect.stringContaining("precarregant"), error),
    );
  });
});
