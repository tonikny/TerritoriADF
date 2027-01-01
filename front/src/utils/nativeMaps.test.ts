// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { openInNativeMaps } from "./nativeMaps";

afterEach(() => {
  vi.unstubAllGlobals();
});

function openWith(userAgent: string): string {
  const location = { href: "https://example.test/" };
  vi.stubGlobal("location", location);
  vi.stubGlobal("navigator", { userAgent });
  openInNativeMaps(42.123, 1.789);
  return location.href;
}

describe("openInNativeMaps", () => {
  it("a Android obre el selector geo amb el destí", () => {
    expect(openWith("Mozilla/5.0 (Linux; Android 14)")).toBe("geo:42.123,1.789?q=42.123,1.789");
  });

  it("a iOS obre Apple Maps amb la destinació a peu", () => {
    expect(openWith("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe(
      "https://maps.apple.com/?daddr=42.123,1.789&dirflg=w",
    );
  });

  it("a la resta obre Google Maps amb la destinació", () => {
    expect(openWith("Mozilla/5.0 (X11; Linux x86_64)")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=42.123,1.789&travelmode=walking",
    );
  });

  it("sense navigator obre Google Maps com a opció general", () => {
    const location = { href: "https://example.test/" };
    vi.stubGlobal("location", location);
    vi.stubGlobal("navigator", undefined);

    openInNativeMaps(42.123, 1.789);

    expect(location.href).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=42.123,1.789&travelmode=walking",
    );
  });
});
