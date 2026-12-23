// @vitest-environment jsdom
//
// Gestió de federacions de l'admin: alta amb ADFs, edició d'ADFs amb el límit
// d'una federació per ADF, alts i baixes de membres amb rol de federació i
// esborrat.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { FederationWithMembers } from "@territoriadf/contracts/federations";
import type { ManagedUser } from "@territoriadf/contracts/users";

const state = vi.hoisted(() => ({
  federations: [] as FederationWithMembers[],
  pending: false,
  error: null as Error | null,
  users: [] as ManagedUser[],
}));

const mutations = vi.hoisted(() => ({
  create: { mutateAsync: vi.fn() },
  update: { mutateAsync: vi.fn() },
  remove: { mutateAsync: vi.fn() },
  addMember: { mutateAsync: vi.fn() },
  removeMember: { mutateAsync: vi.fn() },
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));

vi.mock("./useFederations", () => ({
  useFederationsAdmin: () => ({
    data: state.federations,
    isPending: state.pending,
    error: state.error,
  }),
  useFederationAdminMutations: () => mutations,
}));

vi.mock("@/features/users/useUsers", () => ({
  useUsers: () => ({ data: state.users }),
}));

vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({
    adfs: [
      { id: 278, nom: "Berguedà" },
      { id: 279, nom: "Osona" },
      { id: 280, nom: "Calaf" },
    ],
  }),
}));

vi.mock("react-toastify", () => ({ toast }));

import { FederationsAdmin } from "./FederationsAdmin";

const BERGUEDA: FederationWithMembers = {
  id: 1,
  nom: "Federació del Berguedà",
  created_at: "2026-12-01T00:00:00.000Z",
  adfs: [{ id: 278, nom: "Berguedà" }],
  members: [{ user_id: "u1", username: "278/001", adf_id: 278, role: "federacio" }],
};

const OSONA: FederationWithMembers = {
  id: 2,
  nom: "Federació d'Osona",
  created_at: "2026-12-02T00:00:00.000Z",
  adfs: [{ id: 279, nom: "Osona" }],
  members: [],
};

const USERS: ManagedUser[] = [
  {
    id: "u1",
    username: "278/001",
    adf_id: 278,
    role: "voluntari",
    federation_nom: null,
    created_at: null,
  },
  {
    id: "u3",
    username: "278/002",
    adf_id: 278,
    role: "voluntari",
    federation_nom: null,
    created_at: null,
  },
  {
    id: "u2",
    username: "279/001",
    adf_id: 279,
    role: "voluntari",
    federation_nom: null,
    created_at: null,
  },
  {
    id: "u4",
    username: "280/001",
    adf_id: 280,
    role: "voluntari",
    federation_nom: null,
    created_at: null,
  },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  state.federations = [];
  state.pending = false;
  state.error = null;
  state.users = [];
});

describe("FederationsAdmin", () => {
  it("mostra les federacions i els membres sense la llista d'ADFs", () => {
    state.federations = [BERGUEDA, OSONA];
    state.users = USERS;
    render(<FederationsAdmin />);

    expect(screen.getByRole("heading", { name: "Gestió de federacions" })).toBeTruthy();
    expect(screen.getByText("Federació del Berguedà")).toBeTruthy();
    expect(screen.getByText("278/001")).toBeTruthy();
    expect(screen.getByText("Cap membre.")).toBeTruthy();
    expect(screen.queryByText(/ADFs:/)).toBeNull();
    expect(screen.queryByRole("group", { name: "ADFs de la federació" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Afegir ADFs|Canvia les ADFs/ })).toBeNull();
  });

  it("crea una federació sense ADFs i obre l'edició per afegir-ne", async () => {
    const created: FederationWithMembers = {
      ...BERGUEDA,
      id: 3,
      nom: "Federació del Moianès",
      adfs: [],
      members: [],
    };
    mutations.create.mutateAsync.mockImplementation(async () => {
      state.federations = [created];
      return created;
    });
    render(<FederationsAdmin />);

    fireEvent.click(screen.getByRole("button", { name: "Crea" }));
    expect(toast.error).toHaveBeenCalledWith("Escriu un nom per a la federació.");
    expect(mutations.create.mutateAsync).not.toHaveBeenCalled();

    const input = screen.getByLabelText("Nom de la nova federació") as HTMLInputElement;
    fireEvent.change(input, { target: { value: " Federació del Moianès " } });
    fireEvent.click(screen.getByRole("button", { name: "Crea" }));

    await waitFor(() => {
      expect(mutations.create.mutateAsync).toHaveBeenCalledWith({ nom: "Federació del Moianès" });
    });
    expect(toast.success).toHaveBeenCalledWith("Federació creada.");
    expect(input.value).toBe("");

    fireEvent.click(await screen.findByRole("button", { name: "Afegir ADFs" }));
    expect(screen.queryByRole("group", { name: "ADFs de la federació" })).not.toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: /Calaf/ }));
    expect(
      screen.getByRole("button", { name: "Amaga les ADFs" }).getAttribute("aria-expanded"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Desa" }));

    await waitFor(() => {
      expect(mutations.update.mutateAsync).toHaveBeenCalledWith({
        id: 3,
        input: { nom: "Federació del Moianès", adf_ids: [280] },
      });
    });
    expect(screen.queryByRole("group", { name: "ADFs de la federació" })).toBeNull();
  });

  it("edita les ADFs, marca les d'una altra federació i desa els canvis", async () => {
    state.federations = [BERGUEDA, OSONA];
    state.users = USERS;
    mutations.update.mutateAsync.mockResolvedValue(BERGUEDA);
    render(<FederationsAdmin />);

    fireEvent.click(
      screen.getByRole("button", { name: "Editar la federació Federació del Berguedà" }),
    );
    expect(screen.queryByRole("group", { name: "ADFs de la federació" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Canvia les ADFs" }));

    const editGroup = screen.getByRole("group", { name: "ADFs de la federació" });
    const osona = within(editGroup).getByRole("checkbox", { name: /Osona/ }) as HTMLInputElement;
    expect(osona.disabled).toBe(true);
    expect(within(editGroup).getByText(/Osona.*en una altra federació/)).toBeTruthy();

    fireEvent.click(within(editGroup).getByRole("checkbox", { name: /Calaf/ }));
    fireEvent.change(screen.getByLabelText("Nom"), {
      target: { value: "Federació del Berguedà i el Moianès" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Desa" }));

    await waitFor(() => {
      expect(mutations.update.mutateAsync).toHaveBeenCalledWith({
        id: 1,
        input: {
          nom: "Federació del Berguedà i el Moianès",
          adf_ids: [278, 280],
        },
      });
    });
    expect(toast.success).toHaveBeenCalledWith("Federació actualitzada.");
    expect(
      await screen.findByRole("button", { name: "Editar la federació Federació del Berguedà" }),
    ).toBeTruthy();
    expect(screen.queryByRole("group", { name: "ADFs de la federació" })).toBeNull();
  });

  it("en cancel·lar l'edició no deixa usuaris d'ADFs no desades com a candidats", () => {
    state.federations = [BERGUEDA];
    state.users = USERS;
    render(<FederationsAdmin />);

    fireEvent.click(
      screen.getByRole("button", { name: "Editar la federació Federació del Berguedà" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Canvia les ADFs" }));
    const editGroup = screen.getByRole("group", { name: "ADFs de la federació" });
    fireEvent.click(within(editGroup).getByRole("checkbox", { name: /Calaf/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel·la" }));

    const options = Array.from(
      (screen.getByLabelText("Usuari per afegir a la federació") as HTMLSelectElement).options,
    ).map((option) => option.value);
    expect(options).toEqual(["", "u3"]);
  });

  it("assigna i retira el rol de federació", async () => {
    state.federations = [BERGUEDA];
    state.users = USERS;
    mutations.addMember.mutateAsync.mockResolvedValue(undefined);
    mutations.removeMember.mutateAsync.mockResolvedValue(undefined);
    render(<FederationsAdmin />);

    const select = screen.getByLabelText("Usuari per afegir a la federació") as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.value)).toEqual(["", "u3"]);
    fireEvent.change(select, { target: { value: "u3" } });
    fireEvent.click(screen.getByRole("button", { name: "Afegeix" }));

    await waitFor(() => {
      expect(mutations.addMember.mutateAsync).toHaveBeenCalledWith({ id: 1, userId: "u3" });
    });
    expect(toast.success).toHaveBeenCalledWith("Rol de federació assignat.");

    fireEvent.click(screen.getByRole("button", { name: "Retirar el rol de federació a 278/001" }));

    await waitFor(() => {
      expect(mutations.removeMember.mutateAsync).toHaveBeenCalledWith({ id: 1, userId: "u1" });
    });
    expect(toast.success).toHaveBeenCalledWith("Rol de federació retirat a 278/001.");
  });

  it("esborra una federació només després de confirmar", async () => {
    state.federations = [BERGUEDA];
    state.users = USERS;
    mutations.remove.mutateAsync.mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<FederationsAdmin />);

    fireEvent.click(
      screen.getByRole("button", { name: "Esborrar la federació Federació del Berguedà" }),
    );
    expect(mutations.remove.mutateAsync).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Esborrar la federació Federació del Berguedà" }),
    );

    await waitFor(() => expect(mutations.remove.mutateAsync).toHaveBeenCalledWith(1));
    expect(toast.success).toHaveBeenCalledWith("Federació esborrada.");
  });

  it("mostra l'estat buit i l'error de càrrega", () => {
    render(<FederationsAdmin />);
    expect(screen.getByText("Encara no hi ha cap federació.")).toBeTruthy();
    cleanup();

    state.error = new Error("xarxa");
    render(<FederationsAdmin />);
    expect(screen.getByRole("alert").textContent).toBe("No s'han pogut carregar les federacions.");
  });
});
