// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

import { buildTabs } from "./PanelTabs";

const base = {
  features: [],
  puntInteresFeatures: [],
  positions: {},
  hasSession: false,
};

describe("buildTabs", () => {
  it("sense sessió no mostra la pestanya Activitat", () => {
    const tabs = buildTabs(base);

    expect(tabs.map((tab) => tab.id)).toEqual(["mapa", "seguiment", "informes", "sistema"]);
    expect(tabs.map((tab) => tab.label)).toEqual(["ADF", "Seguiment", "Informes", "Sistema"]);
  });

  it("amb sessió afegeix Activitat abans de Seguiment", () => {
    const tabs = buildTabs({
      ...base,
      hasSession: true,
      onSelectNode: vi.fn(),
      onSelectIncidencia: vi.fn(),
      onSelectHidrantById: vi.fn(),
      onCenterCoordinates: vi.fn(),
      onEngineChange: vi.fn(),
    });

    expect(tabs.map((tab) => tab.id)).toEqual([
      "mapa",
      "activitat",
      "seguiment",
      "informes",
      "sistema",
    ]);
    expect(tabs.find((tab) => tab.id === "activitat")?.ownBottomInset).toBe(true);
    expect(tabs.every((tab) => Boolean(tab.content))).toBe(true);
  });
});
