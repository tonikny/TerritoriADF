// @vitest-environment jsdom
//
// Feed de posicions: el stream SSE és el camí preferent i el polling la xarxa
// de seguretat. El test comprova la caiguda quan el stream es tanca, perquè és
// el cas que deixa el mapa sense posicions si falla.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { Position } from "@territoriadf/contracts/tracking";

import { usePositions } from "./usePositions";

const polling = vi.hoisted(() => ({
  value: {} as Record<string, Position>,
  calls: [] as { enabled: boolean; intervalMs?: number }[],
}));

vi.mock("./usePositionPolling", () => ({
  usePositionPolling: (options: { enabled: boolean; intervalMs?: number }) => {
    polling.calls.push(options);
    return polling.value;
  },
}));

const POSITION: Position = {
  lat: 42.1,
  lon: 1.8,
  accuracy: 10,
  timestamp: 1_700_000_000_000,
  battery: 80,
  receivedAt: 1_700_000_000_000,
};

type Listener = (event: Event) => void;

class FakeEventSource {
  static CLOSED = 2;
  static CONNECTING = 0;
  static OPEN = 1;
  static instances: FakeEventSource[] = [];

  readyState = FakeEventSource.OPEN;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  listeners = new Map<string, Listener[]>();

  constructor(public url: string) {
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  emit(type: string, event: Event) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  close() {
    this.closed = true;
  }
}

beforeEach(() => {
  FakeEventSource.instances = [];
  polling.value = {};
  polling.calls = [];
  vi.stubGlobal("EventSource", FakeEventSource);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("usePositions", () => {
  it("amb stream disponible no fa servir el polling", () => {
    const { result } = renderHook(() => usePositions({ enabled: true }));

    expect(FakeEventSource.instances).toHaveLength(1);
    expect(FakeEventSource.instances[0]?.url).toBe("/api/tracking/stream");
    expect(result.current).toEqual({});
    expect(polling.calls.at(-1)?.enabled).toBe(false);
  });

  it("les posicions del stream substitueixen el mapa", () => {
    const { result } = renderHook(() => usePositions({ enabled: true }));
    const source = FakeEventSource.instances[0] as FakeEventSource;

    act(() => {
      source.emit(
        "positions",
        new MessageEvent("positions", {
          data: JSON.stringify({ positions: { "278/001": POSITION } }),
        }),
      );
    });

    expect(result.current).toEqual({ "278/001": POSITION });
  });

  it("un payload trencat no esborra les posicions bones", () => {
    const { result } = renderHook(() => usePositions({ enabled: true }));
    const source = FakeEventSource.instances[0] as FakeEventSource;

    act(() => {
      source.emit(
        "positions",
        new MessageEvent("positions", {
          data: JSON.stringify({ positions: { "278/001": POSITION } }),
        }),
      );
    });
    act(() => {
      source.emit("positions", new MessageEvent("positions", { data: "{trencat" }));
    });

    expect(result.current).toEqual({ "278/001": POSITION });
  });

  it("si el stream es tanca, passa al polling i tanca la connexió", () => {
    polling.value = { "279/001": POSITION };
    const { result } = renderHook(() => usePositions({ enabled: true }));
    const source = FakeEventSource.instances[0] as FakeEventSource;

    act(() => {
      source.readyState = FakeEventSource.CLOSED;
      source.onerror?.();
    });

    expect(source.closed).toBe(true);
    expect(result.current).toEqual({ "279/001": POSITION });
  });

  it("un reintent automàtic no fa caure el stream", () => {
    const { result } = renderHook(() => usePositions({ enabled: true }));
    const source = FakeEventSource.instances[0] as FakeEventSource;

    act(() => {
      source.readyState = FakeEventSource.CONNECTING;
      source.onerror?.();
    });

    expect(source.closed).toBe(false);
    expect(result.current).toEqual({});
  });

  it("en desmuntar tanca la connexió", () => {
    const { unmount } = renderHook(() => usePositions({ enabled: true }));
    const source = FakeEventSource.instances[0] as FakeEventSource;

    unmount();

    expect(source.closed).toBe(true);
  });

  it("sense EventSource al navegador va directe al polling", () => {
    vi.stubGlobal("EventSource", undefined);
    const { result } = renderHook(() => usePositions({ enabled: true }));

    expect(FakeEventSource.instances).toHaveLength(0);
    expect(polling.calls.at(-1)?.enabled).toBe(true);
    expect(result.current).toEqual({});
  });
});
