// @vitest-environment jsdom
// Assistència als esdeveniments i estil dels botons de la fitxa (com les tasques).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { AgendaEvent } from "@territoriadf/contracts/agenda";
import { todayKeyOf } from "@/utils/agenda/calendar";

const state = vi.hoisted(() => ({
  user: {
    id: "u1",
    username: "278/001",
    role: "coordinador",
    adf_id: 278 as number | null,
    federation_id: null as number | null,
    federation_role: null as string | null,
    permissions: ["view_agenda", "manage_agenda"] as string[],
  },
  events: [] as AgendaEvent[],
  attendSelf: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({
    activeAdf: { id: 278, nom: "ADF 278", federation_id: 1 },
    adfs: [{ id: 278, nom: "ADF 278", federation_id: 1 }],
  }),
}));
vi.mock("./useAgenda", () => ({
  useAgenda: () => ({ events: state.events, loading: false, error: null }),
  useAgendaMutations: () => ({
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    attendSelf: state.attendSelf,
  }),
}));
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

import { AgendaTab } from "./AgendaTab";

function eventInCurrentMonth(overrides: Partial<AgendaEvent> = {}): AgendaEvent {
  const day = `${todayKeyOf().slice(0, 8)}15`;
  return {
    id: "e1",
    adf_id: 278,
    federation_id: null,
    titol: "Formació d'hidrants",
    descripcio: "Sessió pràctica",
    tipus: "formacio",
    inici: `${day}T09:00:00.000Z`,
    fi: `${day}T11:00:00.000Z`,
    tot_el_dia: false,
    lloc: "Local de l'ADF",
    visibilitat: "ADF_PRIVADA",
    recordatori_minuts: null,
    assistents: [],
    creat_per: "u1",
    creat_at: "2026-01-01T00:00:00.000Z",
    actualitzat_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  state.user = {
    id: "u1",
    username: "278/001",
    role: "coordinador",
    adf_id: 278,
    federation_id: null,
    federation_role: null,
    permissions: ["view_agenda", "manage_agenda"],
  };
  state.events = [];
  state.attendSelf.mockReset();
});

describe("assistència i botons de l'esdeveniment", () => {
  it("posa el fons de rol a editar i esborrar, amb botons d'icona, i deixa neutre el d'afegir-s'hi", () => {
    state.events = [eventInCurrentMonth()];
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: /Formació d'hidrants/ }));

    const edit = screen.getByRole("button", { name: /Edita/ });
    const remove = screen.getByRole("button", { name: /Esborra/ });
    expect(edit.querySelector("svg")).toBeTruthy();
    expect(remove.querySelector("svg")).toBeTruthy();
    expect(edit.parentElement?.className).toContain("bg-coord-soft");
    expect(remove.parentElement?.className).toContain("bg-coord-soft");
    const join = screen.getByRole("button", { name: "M'afegeixo a «Formació d'hidrants»" });
    expect(join.querySelector("svg")).toBeTruthy();
    expect(join.className).not.toContain("bg-coord-soft");
    expect(join.parentElement?.className).toContain("items-center");
  });

  it("l'admin rep el fons vermell a les accions de gestió de la fitxa", () => {
    state.user = {
      ...state.user,
      role: "admin",
      adf_id: null,
      permissions: ["view_agenda", "manage_agenda"],
    };
    state.events = [eventInCurrentMonth()];
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: /Formació d'hidrants/ }));

    expect(screen.getByRole("button", { name: /Edita/ }).parentElement?.className).toContain(
      "bg-admin-soft",
    );
  });

  it("un voluntari es pot afegir i treure d'un esdeveniment amb un botó d'icona", async () => {
    state.user = {
      ...state.user,
      id: "u2",
      username: "278/002",
      role: "voluntari",
      permissions: ["view_agenda"],
    };
    const original = eventInCurrentMonth();
    state.events = [original];
    state.attendSelf.mockResolvedValueOnce({
      ...original,
      assistents: [{ id: "u2", username: "278/002" }],
    });
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: /Formació d'hidrants/ }));
    const join = screen.getByRole("button", { name: "M'afegeixo a «Formació d'hidrants»" });
    expect(join.querySelector("svg")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Edita/ })).toBeNull();
    fireEvent.click(join);

    await waitFor(() => {
      expect(state.attendSelf).toHaveBeenCalledWith("e1", true);
    });
    expect(await screen.findByText("Assistents")).toBeTruthy();
    expect(screen.getByText("278/002")).toBeTruthy();

    state.attendSelf.mockResolvedValueOnce({ ...original, assistents: [] });
    fireEvent.click(screen.getByRole("button", { name: "Em trec de «Formació d'hidrants»" }));
    await waitFor(() => {
      expect(state.attendSelf).toHaveBeenCalledWith("e1", false);
    });
  });
});
