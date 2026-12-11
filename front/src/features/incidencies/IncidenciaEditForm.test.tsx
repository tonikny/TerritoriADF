// @vitest-environment jsdom
//
// Edició d'una incidència: cada camp canviat s'envia com un esdeveniment
// separat, i la visibilitat només la pot canviar qui mana. És un camí
// d'escriptura que el test de navegador només recorre pel camí feliç.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Incidencia } from "@territoriadf/contracts/incidencies";

import { IncidenciaEditForm } from "./IncidenciaEditForm";

const api = vi.hoisted(() => ({
  addIncidenciaEvent:
    vi.fn<(id: string, tipus: string, dades: Record<string, unknown>) => Promise<unknown>>(),
  getIncidencies: vi.fn(),
  getIncidencia: vi.fn(),
  createIncidencia: vi.fn(),
}));

vi.mock("./api", () => api);

const state = vi.hoisted(() => ({
  user: {
    id: "u1",
    username: "278/GI/001",
    adf_id: 278 as number | null,
    role: "coordinador" as "admin" | "coordinador" | "voluntari",
  },
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({ activeAdf: { id: 278, nom: "ADF 278" } }),
}));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}));
vi.mock("react-toastify", () => ({ toast }));

const INCIDENCIA: Incidencia = {
  id: "i1",
  titol: "Fum al bosc",
  tipus: "FUM",
  estat: "OBERT",
  prioritat: "MITJANA",
  adf_id: 278,
  lat: 42.1,
  lon: 1.8,
  precisio: "EXACTA",
  visibilitat: "ADF_PRIVADA",
  creat_at: "2026-12-01T10:00:00.000Z",
  actualitzat_at: "2026-12-01T10:00:00.000Z",
};

function submit(): void {
  const form = screen.getByRole("button", { name: /Guardar/ }).closest("form");
  if (!form) {
    throw new Error("El formulari no s'ha trobat");
  }
  fireEvent.submit(form);
}

function renderForm(
  onDone = vi.fn(),
  onCancel = vi.fn(),
  draftPosition: { lat: number; lon: number } | null = null,
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <IncidenciaEditForm
        incidencia={INCIDENCIA}
        draftPosition={draftPosition}
        onDone={onDone}
        onCancel={onCancel}
      />
    </QueryClientProvider>,
  );
  return { onDone, onCancel };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  state.user = {
    id: "u1",
    username: "278/GI/001",
    adf_id: 278,
    role: "coordinador",
  };
});

describe("IncidenciaEditForm", () => {
  it("desa cada canvi com un esdeveniment i tanca el formulari", async () => {
    api.getIncidencies.mockResolvedValue([]);
    api.addIncidenciaEvent.mockResolvedValue({});
    const { onDone } = renderForm();

    fireEvent.change(screen.getByLabelText(/Estat/), { target: { value: "EN_PROGRES" } });
    fireEvent.change(screen.getByLabelText(/Prioritat/), { target: { value: "ALTA" } });
    fireEvent.change(screen.getByLabelText(/Comentari/), {
      target: { value: "Arriba una dotació" },
    });

    submit();

    await waitFor(() => expect(onDone).toHaveBeenCalled());

    const tipus = api.addIncidenciaEvent.mock.calls.map((call) => call[1]);
    expect(tipus).toEqual(["CANVI_ESTAT", "CANVI_PRIORITAT", "OBSERVACIO"]);
    expect(api.addIncidenciaEvent).toHaveBeenCalledWith("i1", "CANVI_ESTAT", {
      anterior: "OBERT",
      nou: "EN_PROGRES",
    });
    expect(api.addIncidenciaEvent).toHaveBeenCalledWith("i1", "OBSERVACIO", {
      comentari: "Arriba una dotació",
    });
  });

  it("tipus i precisió també es desen com a esdeveniments", async () => {
    api.getIncidencies.mockResolvedValue([]);
    api.addIncidenciaEvent.mockResolvedValue({});
    const { onDone } = renderForm();

    fireEvent.change(screen.getByLabelText(/Tipus d'incidència/), { target: { value: "FOC" } });
    fireEvent.change(screen.getByLabelText(/Precissió de l'ubicació/), {
      target: { value: "AREA" },
    });

    submit();

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(api.addIncidenciaEvent).toHaveBeenCalledWith("i1", "CANVI_TIPUS", {
      anterior: "FUM",
      nou: "FOC",
    });
    expect(api.addIncidenciaEvent).toHaveBeenCalledWith("i1", "CANVI_PRECISIO", {
      anterior: "EXACTA",
      nou: "AREA",
    });
  });

  it("el títol es pot editar i es desa com a esdeveniment", async () => {
    api.getIncidencies.mockResolvedValue([]);
    api.addIncidenciaEvent.mockResolvedValue({});
    const { onDone } = renderForm();

    fireEvent.change(screen.getByLabelText(/Títol/), {
      target: { value: "Fum a la riera" },
    });
    submit();

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(api.addIncidenciaEvent).toHaveBeenCalledWith("i1", "CANVI_TITOL", {
      anterior: "Fum al bosc",
      nou: "Fum a la riera",
    });
  });

  it("una posició arrossegada es desa com a canvi d'ubicació", async () => {
    api.getIncidencies.mockResolvedValue([]);
    api.addIncidenciaEvent.mockResolvedValue({});
    const { onDone } = renderForm(vi.fn(), vi.fn(), { lat: 42.2, lon: 1.9 });

    submit();

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const tipus = api.addIncidenciaEvent.mock.calls.map((call) => call[1]);
    expect(tipus).toEqual(["CANVI_UBICACIO"]);
    expect(api.addIncidenciaEvent).toHaveBeenCalledWith("i1", "CANVI_UBICACIO", {
      nova: { lat: 42.2, lon: 1.9, precisio: "EXACTA" },
    });
  });

  it("mentre desa, bloqueja el botó", async () => {
    api.getIncidencies.mockResolvedValue([]);
    let release!: () => void;
    api.addIncidenciaEvent.mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          release = () => resolve({});
        }),
    );
    const { onDone } = renderForm();

    fireEvent.change(screen.getByLabelText(/Comentari/), { target: { value: "Prova" } });
    submit();

    const button = screen.getByRole("button", { name: "Guardant..." }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    await act(async () => {
      release();
    });

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(button.disabled).toBe(false);
  });

  it("el coordinador pot canviar la visibilitat de la seva ADF", async () => {
    api.getIncidencies.mockResolvedValue([]);
    api.addIncidenciaEvent.mockResolvedValue({});
    renderForm();

    fireEvent.change(screen.getByLabelText(/Visibilitat/), { target: { value: "TOTES_ADFS" } });
    submit();

    await waitFor(() =>
      expect(api.addIncidenciaEvent).toHaveBeenCalledWith("i1", "CANVI_VISIBILITAT", {
        anterior: "ADF_PRIVADA",
        nou: "TOTES_ADFS",
      }),
    );
  });

  it("el voluntari veu la visibilitat en només lectura i no l'envia", async () => {
    state.user = { id: "u3", username: "278/002", adf_id: 278, role: "voluntari" };
    api.getIncidencies.mockResolvedValue([]);
    api.addIncidenciaEvent.mockResolvedValue({});
    renderForm();

    const visibility = screen.getByLabelText(/Visibilitat/) as HTMLInputElement;
    expect(visibility.readOnly).toBe(true);
    expect(visibility.value).toContain("ADF");

    fireEvent.change(screen.getByLabelText(/Estat/), { target: { value: "RESOLT" } });
    submit();

    await waitFor(() => expect(api.addIncidenciaEvent).toHaveBeenCalledTimes(1));
    expect(api.addIncidenciaEvent).toHaveBeenCalledWith("i1", "CANVI_ESTAT", {
      anterior: "OBERT",
      nou: "RESOLT",
    });
  });

  it("sense canvis no crida l'API ni tanca", async () => {
    api.getIncidencies.mockResolvedValue([]);
    const { onDone } = renderForm();

    submit();

    expect(api.addIncidenciaEvent).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("si l'API falla, es queda obert per tornar-ho a provar", async () => {
    api.getIncidencies.mockResolvedValue([]);
    api.addIncidenciaEvent.mockRejectedValue(new Error("xarxa"));
    const { onDone } = renderForm();

    fireEvent.change(screen.getByLabelText(/Comentari/), { target: { value: "Prova" } });
    submit();

    await waitFor(() => expect(api.addIncidenciaEvent).toHaveBeenCalledTimes(1));
    expect(onDone).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Error al actualitzar la incidència");
  });
});
