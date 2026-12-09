import { afterEach, describe, expect, it, vi } from "vitest";

import { reportEngineUsage } from "./engineUsage";

/**
 * Només s'envien els casos de Leaflet: els èxits de MapLibre no formen part de
 * la dada, i un avís fals només pot empènyer la decisió a mantenir Leaflet.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubBeacon() {
  const sendBeacon = vi.fn().mockReturnValue(true);
  vi.stubGlobal("navigator", { sendBeacon });
  return sendBeacon;
}

describe("reportEngineUsage", () => {
  it("no envia res quan el motor resolt és MapLibre", () => {
    const sendBeacon = stubBeacon();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    reportEngineUsage({ engine: "maplibre", reason: "webgl2" });
    reportEngineUsage({ engine: "maplibre", reason: "preference" });

    expect(sendBeacon).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("envia un avís per cada motiu de Leaflet, una sola vegada", async () => {
    const sendBeacon = stubBeacon();

    reportEngineUsage({ engine: "leaflet", reason: "no-webgl2" });
    reportEngineUsage({ engine: "leaflet", reason: "no-webgl2" });
    reportEngineUsage({ engine: "leaflet", reason: "failure" });
    reportEngineUsage({ engine: "leaflet", reason: "preference" });

    expect(sendBeacon).toHaveBeenCalledTimes(3);
    const bodies = await Promise.all(
      sendBeacon.mock.calls.map(
        async (call) => JSON.parse(await (call[1] as Blob).text()) as unknown,
      ),
    );
    expect(bodies).toEqual([
      { reason: "no-webgl2" },
      { reason: "failure" },
      { reason: "preference" },
    ]);
  });
});
