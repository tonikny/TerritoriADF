// @vitest-environment jsdom
//
// Portes de rol de la pantalla d'usuaris: un voluntari no veu la gestió, un
// coordinador només veu la seva ADF i la vista «Veure com» és exclusiva de
// l'admin. Són les tres condicions que decideixen què pot fer cada rol i que
// fins ara només vivien dins del JSX.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ManagedUser } from "@territoriadf/contracts/users";

import { UsuarisTab } from "./UsuarisTab";

type MockUser = {
  id: string;
  username: string;
  adf_id: number | null;
  role: "admin" | "coordinador" | "voluntari";
  federation_nom?: string | null;
};

const state = vi.hoisted(() => ({
  user: {
    id: "u1",
    username: "278/GI/001",
    adf_id: 278,
    role: "admin",
  } as MockUser | null,
  // Sessió real: no és null quan l'admin previsualitza un rol (o el públic).
  actualUser: null as MockUser | null,
  viewRole: null as "public" | "coordinador" | "voluntari" | null,
  rows: [] as ManagedUser[],
}));

const usersApi = vi.hoisted(() => ({ createAccessLink: vi.fn() }));
const viewRoleSpy = vi.hoisted(() => vi.fn());
vi.mock("./api", () => usersApi);

vi.mock("./useUsers", () => ({
  useUsers: () => ({ data: state.rows }),
  useUserMutations: () => ({
    create: { mutateAsync: vi.fn(), isPending: false },
    update: { mutateAsync: vi.fn(), isPending: false },
    remove: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

vi.mock("@/shared/api/auth", () => ({ changePassword: vi.fn() }));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: state.user,
    actualUser: state.actualUser,
    logout: vi.fn(),
    actualRole: state.user?.role ?? "admin",
    viewRole: state.viewRole,
    setViewRole: viewRoleSpy,
  }),
}));

vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({
    adfs: [
      { id: 278, nom: "Berguedà" },
      { id: 279, nom: "Osona" },
    ],
  }),
}));

vi.mock("@/contexts/AppConfigContext", () => ({ useAppConfig: () => ({ minPasswordLength: 12 }) }));

vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const ROWS: ManagedUser[] = [
  {
    id: "a",
    username: "278/001",
    adf_id: 278,
    role: "voluntari",
    federation_nom: null,
    created_at: null,
  },
  {
    id: "b",
    username: "279/001",
    adf_id: 279,
    role: "voluntari",
    federation_nom: null,
    created_at: null,
  },
];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  state.user = {
    id: "u1",
    username: "278/GI/001",
    adf_id: 278,
    role: "admin",
  };
  state.actualUser = null;
  state.viewRole = null;
  state.rows = [];
  viewRoleSpy.mockClear();
});

describe("UsuarisTab", () => {
  it("l'admin veu la gestió d'usuaris de totes les ADFs i pot veure com un altre rol", () => {
    state.rows = ROWS;
    render(<UsuarisTab />);

    expect(screen.getByText("Gestió d'usuaris")).toBeTruthy();
    expect(screen.getByText("Veure com:")).toBeTruthy();
    expect(screen.queryAllByText(/Berguedà/).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(/Osona/).length).toBeGreaterThan(0);
  });

  it("el coordinador només veu els usuaris de la seva ADF i no pot canviar de visor", () => {
    state.user = {
      id: "u2",
      username: "278/001",
      adf_id: 278,
      role: "coordinador",
    };
    state.rows = ROWS;

    render(<UsuarisTab />);

    expect(screen.getByText("Gestió d'usuaris")).toBeTruthy();
    expect(screen.queryAllByText(/Berguedà/).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(/Osona/)).toHaveLength(0);
    expect(screen.queryByText("Veure com:")).toBeNull();
  });

  it("amb «veure com» públic no surt el formulari d'entrada i es pot tornar", () => {
    state.user = null;
    state.actualUser = {
      id: "u1",
      username: "278/GI/001",
      adf_id: 278,
      role: "admin",
    };
    state.viewRole = "public";

    render(<UsuarisTab />);

    expect(screen.getByText("Veure com:")).toBeTruthy();
    expect(screen.queryByText(/Accés a/)).toBeNull();
    expect(screen.queryByText("Inicia sessió")).toBeNull();
    expect(screen.getByText(/formulari d'entrada/)).toBeTruthy();

    // El camí de tornada: triar «Administrador» surt de la vista pública.
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "admin" } });
    expect(viewRoleSpy).toHaveBeenCalledWith(null);
  });

  it("el visitant sense sessió continua veient el formulari d'entrada", () => {
    state.user = null;
    state.actualUser = null;
    state.viewRole = null;

    render(<UsuarisTab />);

    expect(screen.getByText(/Accés a/)).toBeTruthy();
    expect(screen.queryByText("Veure com:")).toBeNull();
  });

  it("mostra la federació pròpia i la dels usuaris de la llista", () => {
    state.user = {
      id: "u1",
      username: "278/GI/001",
      adf_id: 278,
      role: "admin",
      federation_nom: "Federació Comarcal",
    };
    state.rows = [{ ...ROWS[0]!, federation_nom: "Federació Comarcal" }];
    render(<UsuarisTab />);

    fireEvent.click(screen.getByRole("button", { name: /Berguedà/ }));
    expect(screen.getAllByText("Federació Comarcal")).toHaveLength(2);
    expect(screen.queryByText("Rol de federació")).toBeNull();
  });

  it("el voluntari no veu cap gestió d'usuaris", () => {
    state.user = {
      id: "u3",
      username: "278/002",
      adf_id: 278,
      role: "voluntari",
    };
    state.rows = ROWS;

    render(<UsuarisTab />);

    expect(screen.getByText("278/002")).toBeTruthy();
    expect(screen.queryByText("Gestió d'usuaris")).toBeNull();
    expect(screen.queryByText("Veure com:")).toBeNull();
  });
});
