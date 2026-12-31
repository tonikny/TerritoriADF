// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { AgendaTask } from "@territoriadf/contracts/agenda";

const state = vi.hoisted(() => ({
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
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/contexts/AdfContext", () => ({ useAdf: () => ({ activeAdf: state.activeAdf }) }));
vi.mock("./useAgendaTasks", () => ({
  useAgendaTasks: () => ({ tasks: state.tasks, loading: false, error: null }),
  useAgendaTaskMutations: () => ({
    create: state.createTask,
    update: vi.fn(),
    toggle: state.toggleTask,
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
});

describe("TasquesTab", () => {
  it("un voluntari veu les tasques i les pot marcar fetes sense poder-ne crear", async () => {
    state.user = {
      ...state.user,
      role: "voluntari",
      permissions: ["view_agenda"],
    };
    state.tasks = [task()];
    state.toggleTask.mockResolvedValue(task({ feta: true }));
    render(<TasquesTab />);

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

  it("un coordinador no pot crear ni editar tasques en una altra ADF", () => {
    state.activeAdf = { id: 279, nom: "ADF 279", federation_id: 1 };
    state.tasks = [task({ adf_id: 279 })];
    render(<TasquesTab />);

    expect(screen.queryByRole("button", { name: /Nova tasca/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Edita «/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Esborra «/ })).toBeNull();
  });
});
