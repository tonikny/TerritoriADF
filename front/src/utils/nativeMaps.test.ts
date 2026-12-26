// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { openInNativeMaps } from "./nativeMaps";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("openInNativeMaps", () => {
  it("obre l'enllaç geo amb la latitud i la longitud", () => {
    const location = { href: "https://example.test/" };
    vi.stubGlobal("location", location);

    openInNativeMaps(42.123, 1.789);

    expect(location.href).toBe("geo:42.123,1.789");
  });
});
