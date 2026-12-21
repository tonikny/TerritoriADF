// @vitest-environment jsdom
//
// Pestanya de seguiment: decideix qui veu què. L'admin gestiona la compartició
// de totes les ADFs, el coordinador només la seva, i qui encara no ha activat
// OwnTracks veu els passos en lloc de la configuració. Els hooks de dades es
// mockegen: aquí es prova la composició i les portes de rol, no la xarxa.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Adf } from "@/contexts/AdfContext";

import { SeguimentTab } from "./SeguimentTab";

type MockUser = {
  id: string;
  username: string;
  adf_id: number | null;
  role: "admin" | "coordinador" | "voluntari";
  permissions: string[];
  mqtt_enabled: boolean;
};

const ADFS: Adf[] = [
  {
    id: 278,
    nom: "Berguedà",
    osm_relations: [],
    bbox: null,
    center: null,
    tracking_shared: true,
    federation_id: null,
    created_at: null,
  },
  {
    id: 279,
    nom: "Osona",
    osm_relations: [],
    bbox: null,
    center: null,
    tracking_shared: false,
    federation_id: null,
    created_at: null,
  },
];

const state = vi.hoisted(() => ({
  user: null as MockUser | null,
  own: {
    available: true,
    enabled: false,
    loading: false,
    enable: vi.fn(),
    downloadConfig: vi.fn(),
    loadConfig: vi.fn(),
  },
  share: {
    activeAdf: { id: 278, nom: "Berguedà" } as { id: number; nom: string } | null,
    shared: false,
    saving: false,
    canToggle: true,
    toggle: vi.fn(),
  },
  shares: {
    adfs: [] as Adf[],
    isLoading: false,
    canManageAll: false,
    isShared: (adf: Adf) => !!adf.tracking_shared,
    savingId: null as number | null,
    toggle: vi.fn(),
  },
  connected: [] as { username: string; ts: number }[],
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("./useOwnTracks", () => ({ useOwnTracks: () => state.own }));
vi.mock("./useTrackingShare", () => ({ useTrackingShare: () => state.share }));
vi.mock("./useTrackingShares", () => ({ useTrackingShares: () => state.shares }));
vi.mock("./useConnectedUsers", () => ({ useConnectedUsers: () => state.connected }));

const ADMIN: MockUser = {
  id: "u1",
  username: "278/GI/001",
  adf_id: 278,
  role: "admin",
  permissions: ["manage_own_adf_sharing"],
  mqtt_enabled: false,
};

const COORD: MockUser = {
  id: "u2",
  username: "278/001",
  adf_id: 278,
  role: "coordinador",
  permissions: ["manage_own_adf_sharing"],
  mqtt_enabled: false,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  state.user = null;
  state.own = {
    available: true,
    enabled: false,
    loading: false,
    enable: vi.fn(),
    downloadConfig: vi.fn(),
    loadConfig: vi.fn(),
  };
  state.share = {
    activeAdf: { id: 278, nom: "Berguedà" },
    shared: false,
    saving: false,
    canToggle: true,
    toggle: vi.fn(),
  };
  state.shares = {
    adfs: [],
    isLoading: false,
    canManageAll: false,
    isShared: (adf: Adf) => !!adf.tracking_shared,
    savingId: null,
    toggle: vi.fn(),
  };
  state.connected = [];
});

describe("SeguimentTab", () => {
  it("sense sessió demana iniciar-la a la pestanya Usuaris", () => {
    render(<SeguimentTab positions={{}} />);

    expect(screen.getByText(/Inicia sessió a la pestanya/)).toBeTruthy();
    expect(screen.queryByText("Seguiment OwnTracks")).toBeNull();
  });

  it("l'admin gestiona la compartició de totes les ADFs", () => {
    state.user = ADMIN;
    state.shares = { ...state.shares, canManageAll: true, adfs: ADFS };
    render(<SeguimentTab positions={{}} />);

    fireEvent.click(screen.getByRole("button", { name: /Seguiment compartit/ }));

    const checkboxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(checkboxes).toHaveLength(2);
    // La primera ADF ja comparteix; la segona no.
    expect(checkboxes[0]?.checked).toBe(true);
    expect(checkboxes[1]?.checked).toBe(false);

    fireEvent.click(checkboxes[1] as HTMLInputElement);
    expect(state.shares.toggle).toHaveBeenCalledWith(279, true);
  });

  it("el coordinador només pot canviar la compartició de la seva ADF", () => {
    state.user = COORD;
    render(<SeguimentTab positions={{}} />);

    expect(screen.getByText(/Compartir seguiment/).textContent).toContain("Berguedà");
    const checkbox = screen.getByRole("checkbox") as HTMLInputElement;
    expect(checkbox.checked).toBe(false);

    fireEvent.click(checkbox);
    expect(state.share.toggle).toHaveBeenCalledWith(true);
    expect(state.shares.toggle).not.toHaveBeenCalled();
  });

  it("sense OwnTracks activat mostra els passos i el botó per activar", () => {
    state.user = COORD;
    state.own = { ...state.own, available: false };
    render(<SeguimentTab positions={{}} />);

    // L'estat és text amb un punt de color a dins: es llegeix del conjunt.
    expect(document.body.textContent).toContain("no disponible");
    expect(screen.getByText(/Instal·la l'app OwnTracks/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Activar/ }));
    expect(state.own.enable).toHaveBeenCalledTimes(1);
  });

  it("amb OwnTracks activat mostra la configuració i l'estat", () => {
    state.user = COORD;
    state.own = { ...state.own, enabled: true };
    render(<SeguimentTab positions={{}} />);

    expect(document.body.textContent).toContain("disponible");
    expect(document.body.textContent).toContain("usuari activat");
    expect(screen.getByRole("button", { name: /Tornar a configurar l'app/ })).toBeTruthy();
    expect(screen.queryByText(/Instal·la l'app OwnTracks/)).toBeNull();
  });

  it("un toc a un usuari connectat centra el mapa a la seva posició", () => {
    state.user = COORD;
    state.connected = [{ username: "279/001", ts: Date.now() - 60_000 }];
    const onCenter = vi.fn();
    render(
      <SeguimentTab
        positions={{
          "279/001": {
            lat: 42.1,
            lon: 1.8,
            accuracy: 10,
            timestamp: Date.now() - 60_000,
            battery: 80,
            receivedAt: Date.now() - 60_000,
          },
        }}
        onCenterCoordinates={onCenter}
      />,
    );

    fireEvent.click(screen.getByText("279/001"));

    expect(onCenter).toHaveBeenCalledWith([1.8, 42.1]);
  });

  it("un usuari connectat sense posició al mapa no centra res", () => {
    state.user = COORD;
    state.connected = [{ username: "279/001", ts: Date.now() - 60_000 }];
    const onCenter = vi.fn();
    render(<SeguimentTab positions={{}} onCenterCoordinates={onCenter} />);

    fireEvent.click(screen.getByText("279/001"));

    expect(onCenter).not.toHaveBeenCalled();
  });
});
