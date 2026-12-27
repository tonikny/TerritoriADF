// @vitest-environment node
//
// Log d'errors: només escriu a consola en desenvolupament.
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("logError", () => {
  it("escriu el missatge amb els arguments en desenvolupament", async () => {
    vi.stubEnv("DEV", true);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { logError } = await import("./log");

    logError("falla", 1, { camp: "adf" });

    expect(spy).toHaveBeenCalledWith("[falla]", 1, { camp: "adf" });
  });

  it("no escriu res en producció", async () => {
    vi.stubEnv("DEV", false);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { logError } = await import("./log");

    logError("falla");

    expect(spy).not.toHaveBeenCalled();
  });
});
