import { describe, expect, it } from "vitest";
import { isMissingTerrainTile } from "./terrainTiles";

const terrainTile = (status: number, url: string) => ({ url, status });

describe("isMissingTerrainTile", () => {
  it("reconeix una tessel·la del terreny amb 404", () => {
    expect(
      isMissingTerrainTile(terrainTile(404, "https://example.test/tiles/icgc-terrain/7/64/46.png")),
    ).toBe(true);
  });

  it("ignora un 404 d'un altre servei", () => {
    expect(
      isMissingTerrainTile(terrainTile(404, "https://example.test/tiles/opentopo/7/64/46.png")),
    ).toBe(false);
  });

  it("no confon un 200 del terreny amb una tessel·la absent", () => {
    expect(
      isMissingTerrainTile(terrainTile(200, "https://example.test/tiles/icgc-terrain/7/64/47.png")),
    ).toBe(false);
  });

  it("tolera errors sense url ni estatus", () => {
    expect(isMissingTerrainTile(new Error("xarxa"))).toBe(false);
    expect(isMissingTerrainTile(undefined)).toBe(false);
    expect(isMissingTerrainTile({ url: 1 })).toBe(false);
  });
});
