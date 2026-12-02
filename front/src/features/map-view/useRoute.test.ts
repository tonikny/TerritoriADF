// @vitest-environment jsdom
//
// `useRoute` (V4-21) demana `/api/route` pel client compartit a través de
// `features/map-view/api.ts`: la mateixa crida que fa tota la resta de l'app,
// amb `ApiError` i `requestId`. Aquí es comprova que la petició porta les
// coordenades i un `AbortSignal` viu, que un error de l'API arriba al toast amb
// la referència de la petició i que desmuntar avorta.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";

import { ApiError } from "@/shared/api/client";

import { getRoute } from "./api";
import { useRoute } from "./useRoute";

const toastError = vi.hoisted(() => vi.fn());

vi.mock("react-toastify", () => ({ toast: { error: toastError } }));
vi.mock("@/utils/log", () => ({ logError: vi.fn(), logInfo: vi.fn() }));
vi.mock("./api", () => ({ getRoute: vi.fn() }));

const FROM = { lat: 41.5, lon: 2.3 };
const TO = { lat: 41.6, lon: 2.4 };

/** Primera crida a `getRoute`; si no n'hi ha, la prova ha de fallar clarament. */
function firstCall() {
  const call = vi.mocked(getRoute).mock.calls[0]?.[0];
  if (!call) {
    throw new Error("no s'ha demanat cap ruta");
  }
  return call;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("useRoute", () => {
  it("demana la ruta pel client compartit i en calcula distància i durada", async () => {
    vi.mocked(getRoute).mockResolvedValue({
      paths: [
        {
          points: {
            coordinates: [
              [2.3, 41.5],
              [2.4, 41.6],
            ],
          },
          distance: 1500,
          time: 120_000,
        },
      ],
    });

    const { result } = renderHook(() => useRoute({ enabled: true, from: FROM, to: TO }));

    await waitFor(() => expect(result.current).not.toBeNull());

    const call = firstCall();
    expect(call.from).toEqual(FROM);
    expect(call.to).toEqual(TO);
    expect(call.signal?.aborted).toBe(false);
    expect(result.current?.distanceKm).toBeCloseTo(1.5);
    expect(result.current?.durationMin).toBeCloseTo(2);
    expect(result.current?.destKey).toBe("41.6,2.4");
  });

  it("torna a demanar la ruta quan canvia el destí encara que no t'hagis mogut", async () => {
    vi.mocked(getRoute).mockResolvedValue({
      paths: [
        {
          points: {
            coordinates: [
              [2.3, 41.5],
              [2.4, 41.6],
            ],
          },
          distance: 1000,
          time: 60_000,
        },
      ],
    });

    const { rerender } = renderHook(
      ({ to }: { to: typeof TO }) => useRoute({ enabled: true, from: FROM, to }),
      {
        initialProps: { to: TO },
      },
    );
    await waitFor(() => expect(getRoute).toHaveBeenCalledTimes(1));

    const other = { lat: 41.65, lon: 2.45 };
    rerender({ to: other });

    await waitFor(() => expect(getRoute).toHaveBeenCalledTimes(2));
    expect(firstCall().to).toEqual(TO);
    expect(vi.mocked(getRoute).mock.calls[1]?.[0]?.to).toEqual(other);
  });

  it("ensenya l'error de l'API amb la referència de la petició", async () => {
    vi.mocked(getRoute).mockRejectedValue(
      new ApiError("No s'ha pogut calcular la ruta", 502, null, "0123456789abcdef"),
    );

    const { result } = renderHook(() => useRoute({ enabled: true, from: FROM, to: TO }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("No s'ha pogut calcular la ruta (ref. 01234567)"),
    );
    expect(result.current).toBeNull();
  });

  it("avorta la petició en desmuntar i no avisa de cap error", async () => {
    vi.mocked(getRoute).mockImplementation(() => new Promise(() => undefined));

    const { unmount } = renderHook(() => useRoute({ enabled: true, from: FROM, to: TO }));
    await waitFor(() => expect(vi.mocked(getRoute)).toHaveBeenCalled());

    const call = firstCall();
    unmount();

    expect(call.signal?.aborted).toBe(true);
    expect(toastError).not.toHaveBeenCalled();
  });
});
