// @vitest-environment node
//
// MapLibre 6 no troba el worker tot sol dins d'un bundler: en carregar-se el
// mòdul de setup s'ha de registrar la URL que Vite genera per al worker.
import { describe, expect, it, vi } from "vitest";

const setWorkerUrl = vi.hoisted(() => vi.fn());

vi.mock("maplibre-gl", () => ({ setWorkerUrl }));
vi.mock("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url", () => ({
  default: "https://example.test/maplibre-gl-worker.js",
}));

describe("setup de MapLibre", () => {
  it("registra la URL del worker en carregar-se", async () => {
    vi.resetModules();

    await import("./setup");

    expect(setWorkerUrl).toHaveBeenCalledTimes(1);
    expect(setWorkerUrl).toHaveBeenCalledWith("https://example.test/maplibre-gl-worker.js");
  });
});
