// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { AgendaTask } from "@territoriadf/contracts/agenda";

const state = vi.hoisted(() => ({
  users: [
    { id: "u1", username: "278/001", adf_id: 278, role: "coordinador" },
    { id: "u2", username: "278/002", adf_id: 278, role: "voluntari" },
  ] as Array<{ id: string; username: string; adf_id: number | null; role: string }>,
  user: {
    id: "u1",
    username: "278/001",
    role: "coordinador",
    adf_id: 278 as number | null,
    permissions: ["view_agenda", "manage_agenda"] as string[],
  },
  activeAdf: { id: 278, nom: "ADF 278", federation_id: 1 } as {
    id: number;
    nom: string;
    federation_id: number | null;
  } | null,
  tasks: [] as AgendaTask[],
  createTask: vi.fn(),
  toggleTask: vi.fn(),
  assignSelf: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/features/users/useUsers", () => ({ useUsers: () => ({ data: state.users }) }));
vi.mock("@/contexts/AdfContext", () => ({ useAdf: () => ({ activeAdf: state.activeAdf }) }));
vi.mock("./useAgendaTasks", () => ({
  useAgendaTasks: () => ({ tasks: state.tasks, loading: false, error: null }),
  useAgendaTaskMutations: () => ({
    create: state.createTask,
    update: vi.fn(),
    toggle: state.toggleTask,
    assignSelf: state.assignSelf,
    remove: vi.fn(),
  }),
}));
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

import { TasquesTab } from "./TasquesTab";

function task(overrides: Partial<AgendaTask> = {}): AgendaTask {
  return {
    id: "t1",
    adf_id: 278,
    titol: "Canviar clau del local",
    descripcio: null,
    data: "2026-12-20",
    feta: false,
    feta_at: null,
    assignats: [],
    creat_per: "u1",
    creat_at: "2026-12-01T00:00:00.000Z",
    actualitzat_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  state.user = {
    id: "u1",
    username: "278/001",
    role: "coordinador",
    adf_id: 278,
    permissions: ["view_agenda", "manage_agenda"],
  };
  state.activeAdf = { id: 278, nom: "ADF 278", federation_id: 1 };
  state.tasks = [];
  state.createTask.mockReset();
  state.toggleTask.mockReset();
  state.assignSelf.mockReset();
});

describe("TasquesTab", () => {
  it("un voluntari veu les tasques, les pot marcar fetes i s'hi pot afegir amb un botó d'icona", async () => {
    state.user = {
      ...state.user,
      id: "u2",
      username: "278/002",
      role: "voluntari",
      permissions: ["view_agenda"],
    };
    state.tasks = [task()];
    state.toggleTask.mockResolvedValue(task({ feta: true }));
    state.assignSelf.mockResolvedValue(task());
    render(<TasquesTab />);

    expect(screen.queryByRole("button", { name: /Nova tasca/ })).toBeNull();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Marca «Canviar clau del local» com a feta" }),
    );
    await waitFor(() => {
      expect(state.toggleTask).toHaveBeenCalledWith("t1", true);
    });

    const join = screen.getByRole("button", { name: "M'afegeixo a «Canviar clau del local»" });
    expect(join.querySelector("svg")).toBeTruthy();
    expect(join.className).not.toContain("bg-coord-soft");
    expect(join.parentElement?.className).toContain("items-center");
    fireEvent.click(join);
    await waitFor(() => {
      expect(state.assignSelf).toHaveBeenCalledWith("t1", true);
    });
  });

  it("un voluntari es pot treure d'una tasca on ja és assignat", async () => {
    state.user = {
      ...state.user,
      id: "u2",
      username: "278/002",
      role: "voluntari",
      permissions: ["view_agenda"],
    };
    state.tasks = [task({ assignats: [{ id: "u2", username: "278/002" }] })];
    state.assignSelf.mockResolvedValue(task());
    render(<TasquesTab />);

    fireEvent.click(screen.getByRole("button", { name: "Em trec de «Canviar clau del local»" }));
    await waitFor(() => {
      expect(state.assignSelf).toHaveBeenCalledWith("t1", false);
    });
  });

  it("un coordinador crea una tasca amb títol i data límit", async () => {
    state.createTask.mockResolvedValue(task());
    render(<TasquesTab />);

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

  it("assigna diversos membres de la mateixa ADF en crear una tasca", async () => {
    state.createTask.mockResolvedValue(task());
    render(<TasquesTab />);

    fireEvent.click(screen.getByRole("button", { name: /Nova tasca/ }));
    fireEvent.change(screen.getByLabelText("Títol"), {
      target: { value: "Trucar a la companyia" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "278/001" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "278/002" }));
    expect(screen.queryByRole("checkbox", { name: "279/001" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Crea la tasca/ }));

    await waitFor(() => {
      expect(state.createTask).toHaveBeenCalledWith(
        expect.objectContaining({
          titol: "Trucar a la companyia",
          assignats: ["u1", "u2"],
        }),
      );
    });
  });

  it("mostra els assignats, la data de fet i el filtre de les meves tasques", () => {
    state.tasks = [
      task({
        id: "t1",
        titol: "Meva",
        feta: true,
        feta_at: "2026-12-20T09:30:00.000Z",
        assignats: [
          { id: "u1", username: "278/001" },
          { id: "u2", username: "278/002" },
        ],
      }),
      task({ id: "t2", titol: "Altra", assignats: [{ id: "u2", username: "278/002" }] }),
    ];
    render(<TasquesTab />);

    expect(screen.getByText("Assignada a 278/001, 278/002")).toBeTruthy();
    expect(screen.getByText(/Feta el/)).toBeTruthy();
    expect(screen.getByText(/10:30/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filtre de tasques"), {
      target: { value: "mine" },
    });
    expect(screen.getByText("Meva")).toBeTruthy();
    expect(screen.queryByText("Altra")).toBeNull();
  });

  it("amb el filtre de les meves tasques avisa quan no n'hi ha cap", () => {
    state.tasks = [task({ assignats: [{ id: "u2", username: "278/002" }] })];
    render(<TasquesTab />);

    fireEvent.change(screen.getByLabelText("Filtre de tasques"), {
      target: { value: "mine" },
    });
    expect(screen.getByText("No tens cap tasca assignada.")).toBeTruthy();
  });

  it("posa el fons de rol només a les accions de gestió", () => {
    state.tasks = [task()];
    render(<TasquesTab />);

    const section = screen.getByRole("region", { name: "Tasques" });
    expect(section.className).not.toContain("bg-coord-soft");
    expect(screen.getByRole("button", { name: /Nova tasca/ }).parentElement?.className).toContain(
      "bg-coord-soft",
    );
    expect(screen.getByRole("button", { name: /Edita «/ }).parentElement?.className).toContain(
      "bg-coord-soft",
    );
    expect(screen.getByRole("button", { name: /Esborra «/ }).parentElement?.className).toContain(
      "bg-coord-soft",
    );
    expect(screen.getByRole("button", { name: /M'afegeixo a/ }).className).not.toContain(
      "bg-coord-soft",
    );
  });

  it("l'admin rep el fons vermell a les accions de gestió", () => {
    state.user = { ...state.user, role: "admin", permissions: ["view_agenda", "manage_agenda"] };
    state.tasks = [task()];
    render(<TasquesTab />);

    expect(screen.getByRole("button", { name: /Nova tasca/ }).parentElement?.className).toContain(
      "bg-admin-soft",
    );
    expect(screen.getByRole("button", { name: /Edita «/ }).parentElement?.className).toContain(
      "bg-admin-soft",
    );
  });

  it("un coordinador no pot crear ni editar tasques en una altra ADF", () => {
    state.activeAdf = { id: 279, nom: "ADF 279", federation_id: 1 };
    state.tasks = [task({ adf_id: 279 })];

    render(<TasquesTab />);

    expect(screen.queryByRole("button", { name: /Nova tasca/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Edita «/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Esborra «/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /M'afegeixo/ })).toBeNull();
  });
});
