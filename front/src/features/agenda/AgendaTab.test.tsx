// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { AgendaEvent, AgendaTask } from "@territoriadf/contracts/agenda";
import { todayKeyOf } from "@/utils/agenda/calendar";

const state = vi.hoisted(() => ({
  user: {
    id: "u1",
    username: "278/001",
    role: "coordinador",
    adf_id: 278 as number | null,
    permissions: ["view_agenda", "manage_agenda"] as string[],
  },
  activeAdf: { id: 278, nom: "ADF 278" } as { id: number; nom: string } | null,
  adfs: [
    { id: 278, nom: "ADF 278" },
    { id: 279, nom: "ADF 279" },
  ],
  events: [] as AgendaEvent[],
  create: vi.fn(),
  update: vi.fn(),
  tasks: [] as AgendaTask[],
  createTask: vi.fn(),
  updateTask: vi.fn(),
  toggleTask: vi.fn(),
  removeTask: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({ activeAdf: state.activeAdf, adfs: state.adfs }),
}));
vi.mock("./useAgenda", () => ({
  useAgenda: () => ({ events: state.events, loading: false, error: null }),
  useAgendaMutations: () => ({
    create: state.create,
    update: state.update,
    remove: vi.fn(),
  }),
}));
vi.mock("./useAgendaTasks", () => ({
  useAgendaTasks: () => ({ tasks: state.tasks, loading: false, error: null }),
  useAgendaTaskMutations: () => ({
    create: state.createTask,
    update: state.updateTask,
    toggle: state.toggleTask,
    remove: state.removeTask,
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
    titol: "Formació d'hidrants",
    descripcio: "Sessió pràctica",
    tipus: "formacio",
    inici: `${day}T09:00:00.000Z`,
    fi: `${day}T11:00:00.000Z`,
    tot_el_dia: false,
    lloc: "Local de l'ADF",
    visibilitat: "ADF_PRIVADA",
    recordatori_minuts: null,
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
    permissions: ["view_agenda", "manage_agenda"],
  };
  state.activeAdf = { id: 278, nom: "ADF 278" };
  state.events = [];
  state.create.mockReset();
  state.update.mockReset();
  state.tasks = [];
  state.createTask.mockReset();
  state.updateTask.mockReset();
  state.toggleTask.mockReset();
  state.removeTask.mockReset();
});

function task(overrides: Partial<AgendaTask> = {}): AgendaTask {
  return {
    id: "t1",
    adf_id: 278,
    titol: "Canviar clau del local",
    descripcio: null,
    data: "2026-12-20",
    feta: false,
    creat_per: "u1",
    creat_at: "2026-12-01T00:00:00.000Z",
    actualitzat_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("AgendaTab", () => {
  it("un coordinador amb manage_agenda veu el botó de crear", () => {
    render(<AgendaTab />);

    expect(screen.getByRole("button", { name: /Nou esdeveniment/ })).toBeTruthy();
  });

  it("un voluntari només amb view_agenda no veu el botó de crear", () => {
    state.user = {
      ...state.user,
      role: "voluntari",
      permissions: ["view_agenda"],
    };
    render(<AgendaTab />);

    expect(screen.queryByRole("button", { name: /Nou esdeveniment/ })).toBeNull();
  });

  it("obre la fitxa d'un esdeveniment propi i hi permet editar i esborrar", () => {
    state.events = [eventInCurrentMonth()];
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: /Formació d'hidrants/ }));

    expect(screen.getByText("Local de l'ADF")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Edita/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Esborra/ })).toBeTruthy();
  });

  it("després d'editar una activitat, la fitxa mostra les dades noves", async () => {
    const original = eventInCurrentMonth();
    const updated = { ...original, titol: "Formació actualitzada" };
    state.events = [original];
    state.update.mockResolvedValue(updated);
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: /Formació d'hidrants/ }));
    fireEvent.click(screen.getByRole("button", { name: /Edita/ }));
    fireEvent.change(screen.getByLabelText("Títol"), {
      target: { value: "Formació actualitzada" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Desa els canvis/ }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Formació actualitzada" })).toBeTruthy();
    });
  });

  it("mostra la vista de setmana amb la navegació i el botó Avui a la mateixa línia", () => {
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: "Setmana" }));

    expect(screen.getByRole("grid", { name: "Calendari de la setmana" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Setmana anterior" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Setmana següent" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Avui" })).toBeTruthy();
    expect(screen.queryByText("Sense activitats")).toBeNull();
  });

  it("obre els camps nadius de data i hora des de tot el control", async () => {
    state.create.mockResolvedValue(eventInCurrentMonth());
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: /Nou esdeveniment/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.change(screen.getByLabelText("Títol"), {
      target: { value: "Guàrdia" },
    });
    fireEvent.change(screen.getByLabelText("Inici: obrir calendari"), {
      target: { value: "2026-12-16" },
    });
    fireEvent.change(screen.getByLabelText("Inici: hora"), {
      target: { value: "10:15" },
    });
    fireEvent.change(screen.getByLabelText("Fi: obrir calendari"), {
      target: { value: "2026-12-16" },
    });
    fireEvent.change(screen.getByLabelText("Fi: hora"), {
      target: { value: "12:00" },
    });
    expect(screen.getAllByText("16/12/2026", { selector: "span" })).toHaveLength(2);
    const iniciHora = screen.getByLabelText("Inici: hora") as HTMLInputElement;
    expect(iniciHora.type).toBe("time");
    expect(iniciHora.value).toBe("10:15");
    fireEvent.click(screen.getByRole("button", { name: /Crea l'esdeveniment/ }));

    await waitFor(() => {
      expect(state.create).toHaveBeenCalledWith(
        expect.objectContaining({
          inici: "2026-12-16T09:15:00.000Z",
          fi: "2026-12-16T11:00:00.000Z",
        }),
      );
    });
  });

  it("amaga el camp d'hora quan l'esdeveniment és de tot el dia", () => {
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: /Nou esdeveniment/ }));
    expect(screen.getByLabelText("Inici: hora")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Tot el dia"));

    expect(screen.queryByLabelText("Inici: hora")).toBeNull();
    expect(screen.queryByLabelText("Fi: hora")).toBeNull();
  });

  it("mostra el recordatori triat a la fitxa i el camp al formulari", () => {
    state.events = [eventInCurrentMonth({ recordatori_minuts: 60 })];
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: /Formació d'hidrants/ }));
    expect(screen.getByText("1 hora abans · Telegram")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Edita/ }));
    expect(screen.getByLabelText("Recordatori")).toBeTruthy();
  });

  it("un voluntari veu les tasques i les pot marcar fetes sense poder-ne crear", async () => {
    state.user = {
      ...state.user,
      role: "voluntari",
      permissions: ["view_agenda"],
    };
    state.tasks = [task()];
    state.toggleTask.mockResolvedValue(task({ feta: true }));
    render(<AgendaTab />);

    expect(screen.queryByRole("button", { name: /Nova tasca/ })).toBeNull();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Marca «Canviar clau del local» com a feta" }),
    );

    await waitFor(() => {
      expect(state.toggleTask).toHaveBeenCalledWith("t1", true);
    });
  });

  it("un coordinador crea una tasca amb títol i data límit", async () => {
    state.createTask.mockResolvedValue(task());
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: /Nova tasca/ }));
    fireEvent.change(screen.getByLabelText("Títol"), {
      target: { value: "Revisar extintors" },
    });
    fireEvent.change(screen.getByLabelText("Data límit"), {
      target: { value: "2026-12-20" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Crea la tasca/ }));

    await waitFor(() => {
      expect(state.createTask).toHaveBeenCalledWith(
        expect.objectContaining({
          titol: "Revisar extintors",
          data: "2026-12-20",
          descripcio: null,
        }),
      );
    });
  });

  it("una activitat compartida per una altra ADF es veu però no s'hi pot editar", () => {
    state.events = [
      eventInCurrentMonth({
        id: "e2",
        adf_id: 279,
        titol: "Assemblea comarcal",
        visibilitat: "TOTES_ADFS",
      }),
    ];
    render(<AgendaTab />);

    fireEvent.click(screen.getByRole("button", { name: /Assemblea comarcal/ }));

    expect(screen.getByText("ADF 279")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Edita/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Esborra/ })).toBeNull();
  });
});
