// @vitest-environment jsdom
//
// Panell de capes: les files de nodes comparteixen component, la casella de
// títols es desactiva quan la capa està apagada i l'estat obert es recorda
// entre recàrregues.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { storageKey } from "@/utils/storageKeys";

import { LayersPanel } from "./LayersPanel";

function props(overrides: Partial<Parameters<typeof LayersPanel>[0]> = {}) {
  return {
    buttonIcon: <span>icona</span>,
    baseLayerId: "osm",
    onBaseLayerChange: vi.fn(),
    technicalLayers: [],
    activeTechnicalLayer: null,
    onTechnicalLayerChange: vi.fn(),
    hidrantsVisible: true,
    onHidrantsVisibleChange: vi.fn(),
    incidenciesVisible: true,
    onIncidenciesVisibleChange: vi.fn(),
    puntsInteresVisible: true,
    onPuntsInteresVisibleChange: vi.fn(),
    puntsInteresTitols: false,
    onPuntsInteresTitolsChange: vi.fn(),
    incidenciesTitols: false,
    onIncidenciesTitolsChange: vi.fn(),
    trackingVisible: false,
    onTrackingVisibleChange: vi.fn(),
    canTrack: true,
    terrainEnabled: false,
    onTerrainEnabledChange: vi.fn(),
    terrainX2: false,
    onTerrainX2Change: vi.fn(),
    canTerrain: false,
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("LayersPanel", () => {
  it("comença tancat i en obrir-lo desa l'estat per a la propera recàrrega", async () => {
    render(<LayersPanel {...props()} />);
    expect(screen.queryByText("Mapa base")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Capes del mapa" }));
    await screen.findByText("Mapa base");
    expect(localStorage.getItem(storageKey("layers_panel_open"))).toBe("1");

    cleanup();
    render(<LayersPanel {...props()} />);
    await screen.findByText("Mapa base");
  });

  it("en tancar-lo amb Escape també desa que queda tancat", async () => {
    render(<LayersPanel {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: "Capes del mapa" }));
    await screen.findByText("Mapa base");

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByText("Mapa base")).toBeNull());
    expect(localStorage.getItem(storageKey("layers_panel_open"))).toBe("0");
  });

  it("totes les capes de nodes fan servir la mateixa fila", async () => {
    render(<LayersPanel {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: "Capes del mapa" }));
    await screen.findByText("Mapa base");

    for (const label of ["Hidrants", "Incidències", "Punts d'interès", "Posicions OwnTracks"]) {
      expect(screen.getByRole("checkbox", { name: label })).toBeTruthy();
    }
  });

  it("desactiva la casella de títols quan la capa està apagada", async () => {
    render(
      <LayersPanel
        {...props({
          incidenciesVisible: false,
          incidenciesTitols: true,
          puntsInteresVisible: true,
        })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Capes del mapa" }));
    await screen.findByText("Mapa base");

    const incidencies = screen.getByLabelText("Títols de les incidències");
    const punts = screen.getByLabelText("Títols dels punts d'interès");
    expect(incidencies).toHaveProperty("disabled", true);
    expect(incidencies).toHaveProperty("checked", true);
    expect(punts).toHaveProperty("disabled", false);

    cleanup();
    localStorage.clear();
    const onChange = vi.fn();
    render(
      <LayersPanel
        {...props({
          incidenciesVisible: true,
          onIncidenciesTitolsChange: onChange,
        })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Capes del mapa" }));
    await screen.findByText("Mapa base");

    fireEvent.click(screen.getByLabelText("Títols de les incidències"));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
