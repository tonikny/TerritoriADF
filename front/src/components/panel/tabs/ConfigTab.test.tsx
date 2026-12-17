// @vitest-environment jsdom
//
// El selector de motor de mapa només surt amb `choose_map_engine` (admin) i
// canvia el motor escrivint `?engine=` a la URL a través de `onEngineChange`.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { permissionsFor } from "@territoriadf/contracts/permissions";

const state = vi.hoisted(() => ({
  permissions: [] as string[],
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "u1",
      username: "admin",
      adf_id: null,
      role: "admin",
      permissions: state.permissions,
    },
  }),
}));

vi.mock("@/features/monitoring/MonitoringPanel", () => ({ MonitoringPanel: () => null }));
vi.mock("@/features/telegram/TelegramConfigPanel", () => ({ TelegramConfigPanel: () => null }));

vi.mock("@/map/core/engineSelection", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  detectWebgl2: () => true,
}));

import { ConfigTab } from "./ConfigTab";

afterEach(() => {
  cleanup();
  state.permissions = [];
});

describe("ConfigTab i el selector de motor", () => {
  it("l'admin veu la secció i pot triar Leaflet", () => {
    state.permissions = permissionsFor("admin");
    const onEngineChange = vi.fn();
    render(<ConfigTab engine="maplibre" engineChoice="maplibre" onEngineChange={onEngineChange} />);

    fireEvent.click(screen.getByRole("button", { name: /Motor de mapa/ }));
    const select = screen.getByRole("combobox", { name: "Motor" });
    fireEvent.change(select, { target: { value: "leaflet" } });

    expect(onEngineChange).toHaveBeenCalledWith("leaflet");
  });

  it("sense `choose_map_engine` no hi ha secció de motor", () => {
    state.permissions = permissionsFor("voluntari");
    render(<ConfigTab engine="maplibre" engineChoice="maplibre" onEngineChange={vi.fn()} />);

    expect(screen.queryByRole("button", { name: /Motor de mapa/ })).toBeNull();
  });
});
