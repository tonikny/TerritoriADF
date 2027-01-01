// @vitest-environment jsdom
//
// Etiqueta del nom al mapa: surt centrada a dalt només amb sessió i el fons
// translúcid és blanc, blau o vermell segons el rol.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import type { MeasureState } from "./useMapBearing";
import { MapUIOverlays } from "./MapUIOverlays";

vi.mock("./OfflineNotice", () => ({ OfflineNotice: () => null }));

function measure(): MeasureState {
  return {
    active: false,
    startMode: "point",
    endMode: "point",
    start: null,
    end: null,
    from: null,
    to: null,
    toggle: vi.fn(),
    close: vi.fn(),
    mark: vi.fn(),
    useOwnPosition: vi.fn(),
    clearPoints: vi.fn(),
  };
}

function renderOverlays({ username, role }: { username: string | null; role: string | null }) {
  return render(
    <MapUIOverlays
      username={username}
      role={role}
      center={{ lat: 41.9, lon: 2.2 }}
      zoom={12}
      tracking={false}
      onToggleTracking={vi.fn()}
      measure={measure()}
      loadingHidrants={false}
      hidrantsError={null}
    />,
  );
}

afterEach(() => {
  cleanup();
});

describe("MapUIOverlays i l'etiqueta del nom", () => {
  it("no mostra cap nom sense sessió", () => {
    renderOverlays({ username: null, role: null });

    expect(screen.queryByText("278/001")).toBeNull();
  });

  it.each([
    ["voluntari", "bg-white/30", "text-ink"],
    ["coordinador", "bg-blue-600/30", "text-white/75"],
    ["admin", "bg-red-600/40", "text-white/75"],
  ])("mostra el nom amb el color de %s", (role, background, text) => {
    renderOverlays({ username: "278/001", role });

    const label = screen.getByText("278/001");
    expect(label.className).toContain(background);
    expect(label.className).toContain(text);
  });
});
