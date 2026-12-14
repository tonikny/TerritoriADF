// @vitest-environment jsdom
//
// Alta d'incidència: és el formulari que crea dades noves a la BD i decideix la
// visibilitat. Es munta amb `useIncidencies` real i la capa d'API mockejada per
// comprovar el cos exacte que s'envia (títol, tipus, prioritat, posició,
// visibilitat i ADF) i les portes de rol de la visibilitat.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { NovaIncidenciaForm } from "./NovaIncidenciaForm";

const api = vi.hoisted(() => ({
  createIncidencia: vi.fn(),
  getIncidencies: vi.fn(),
  getIncidencia: vi.fn(),
  addIncidenciaEvent: vi.fn(),
}));

vi.mock("./api", () => api);

const state = vi.hoisted(() => ({
  user: {
    id: "u1",
    username: "278/GI/001",
    adf_id: 278 as number | null,
    role: "coordinador" as "admin" | "coordinador" | "voluntari",
    mqtt_enabled: false,
    permissions: [] as string[],
  },
  activeAdf: { id: 278, nom: "ADF 278" } as { id: number; nom: string } | null,
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/contexts/AdfContext", () => ({ useAdf: () => ({ activeAdf: state.activeAdf }) }));

vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

function renderForm(onClose = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NovaIncidenciaForm lat={42.1} lon={1.8} onClose={onClose} />
    </QueryClientProvider>,
  );
  return onClose;
}

function submit(): void {
  const button = screen.getByRole("button", { name: /Reportar Incidència/ });
  const form = button.closest("form");
  if (!form) {
    throw new Error("El formulari no s'ha trobat");
  }
  fireEvent.submit(form);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  state.user = {
    id: "u1",
    username: "278/GI/001",
    adf_id: 278,
    role: "coordinador",
    mqtt_enabled: false,
    permissions: [],
  };
  state.activeAdf = { id: 278, nom: "ADF 278" };
});

describe("NovaIncidenciaForm", () => {
  it("el títol buit es marca i el focus hi va", () => {
    renderForm();

    submit();

    const titol = screen.getByLabelText(/Títol de la incidència/);
    expect(titol.getAttribute("aria-invalid")).toBe("true");
    const describedBy = titol.getAttribute("aria-describedby");
    expect(document.getElementById(describedBy ?? "")?.textContent).toContain("Escriu un títol");
    expect(document.activeElement).toBe(titol);
    expect(api.createIncidencia).not.toHaveBeenCalled();
  });

  it("envia la incidència amb el que s'ha omplert i la visibilitat triada", async () => {
    api.createIncidencia.mockResolvedValue({ id: "i1" });
    api.getIncidencies.mockResolvedValue([]);
    const onClose = renderForm();

    fireEvent.change(screen.getByLabelText(/Títol de la incidència/), {
      target: { value: "Fum a prop del bosc" },
    });
    fireEvent.change(screen.getByLabelText(/Tipus d'incidència/), { target: { value: "FUM" } });
    fireEvent.change(screen.getByLabelText(/Prioritat/), { target: { value: "ALTA" } });
    fireEvent.change(screen.getByLabelText(/Visibilitat/), { target: { value: "PUBLICA" } });
    fireEvent.change(screen.getByLabelText(/Observacions inicials/), {
      target: { value: "Es veu des del poble" },
    });

    submit();

    await waitFor(() => expect(api.createIncidencia).toHaveBeenCalledTimes(1));
    expect(api.createIncidencia).toHaveBeenCalledWith(
      expect.objectContaining({
        titol: "Fum a prop del bosc",
        tipus: "FUM",
        prioritat: "ALTA",
        visibilitat: "PUBLICA",
        lat: 42.1,
        lon: 1.8,
        comentari: "Es veu des del poble",
        adf_id: 278,
      }),
    );
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("un voluntari no tria visibilitat i sempre n'envia una de privada", async () => {
    state.user = {
      id: "u3",
      username: "278/002",
      adf_id: 278,
      role: "voluntari",
      mqtt_enabled: false,
      permissions: [],
    };
    api.createIncidencia.mockResolvedValue({ id: "i2" });
    api.getIncidencies.mockResolvedValue([]);
    renderForm();

    expect(screen.queryByLabelText(/Visibilitat/)).toBeNull();
    expect(screen.getByText(/Només la pròpia ADF/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Títol de la incidència/), {
      target: { value: "Hidrant trencat" },
    });
    submit();

    await waitFor(() => expect(api.createIncidencia).toHaveBeenCalledTimes(1));
    expect(api.createIncidencia).toHaveBeenCalledWith(
      expect.objectContaining({ titol: "Hidrant trencat", visibilitat: "ADF_PRIVADA" }),
    );
  });

  it("si l'enviament falla no tanca el formulari", async () => {
    api.createIncidencia.mockRejectedValue(new Error("xarxa"));
    api.getIncidencies.mockResolvedValue([]);
    const onClose = renderForm();

    fireEvent.change(screen.getByLabelText(/Títol de la incidència/), {
      target: { value: "Incidència" },
    });
    submit();

    await waitFor(() => expect(api.createIncidencia).toHaveBeenCalledTimes(1));
    expect(onClose).not.toHaveBeenCalled();
  });
});
