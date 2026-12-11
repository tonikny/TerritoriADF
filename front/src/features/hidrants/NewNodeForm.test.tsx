// @vitest-environment jsdom
//
// Alta d'hidrant: el formulari que escriu un node nou a la BD des del mapa.
// Es munta amb les mutacions reals i només es mockeja la frontera de xarxa,
// així que els camps del formulari arriben al cos de la petició tal com es
// veuen. També es prova el cas que el test de navegador no pot forçar: la
// notificació de Telegram que falla després de crear el node no ha de fer
// semblar que la creació ha fallit.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import type { HidrantCreateInput } from "./api";
import { NewNodeForm } from "./NewNodeForm";

const api = vi.hoisted(() => ({
  createHidrant: vi.fn<(adfId: number, input: HidrantCreateInput) => Promise<{ id: string }>>(),
}));

vi.mock("./api", () => api);

const notifications = vi.hoisted(() => ({ sendToTelegram: vi.fn() }));
vi.mock("@/shared/api/notifications", () => notifications);

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}));
vi.mock("react-toastify", () => ({ toast }));

const adfState = vi.hoisted(() => ({
  activeAdf: { id: 278, nom: "ADF 278" } as { id: number; nom: string } | null,
}));
vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({ activeAdf: adfState.activeAdf }),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "u1",
      username: "278/GI/001",
      adf_id: 278,
      role: "coordinador",
      mqtt_enabled: false,
      permissions: ["create_hydrant"],
    },
  }),
}));

function renderForm(onClose = vi.fn(), setNewNodePosition = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NewNodeForm lat={42.1} lon={1.8} onClose={onClose} setNewNodePosition={setNewNodePosition} />
    </QueryClientProvider>,
  );
  return { onClose, setNewNodePosition };
}

function submit(): void {
  const button = screen.getByRole("button", { name: /Enviar/ });
  const form = button.closest("form");
  if (!form) {
    throw new Error("El formulari no s'ha trobat");
  }
  fireEvent.submit(form);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  adfState.activeAdf = { id: 278, nom: "ADF 278" };
});

describe("NewNodeForm", () => {
  it("crea l'hidrant amb la posició del mapa, els camps i l'ADF activa", async () => {
    api.createHidrant.mockResolvedValue({ id: "h1" });
    notifications.sendToTelegram.mockResolvedValue(undefined);
    const { onClose, setNewNodePosition } = renderForm();

    fireEvent.change(screen.getByLabelText(/Carrer/), { target: { value: "Carrer Major" } });
    fireEvent.change(screen.getByLabelText(/Núm/), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText(/Barri/), { target: { value: "Centre" } });
    fireEvent.change(screen.getByLabelText(/Observacions/), {
      target: { value: "  Clau al veí  " },
    });

    submit();

    await waitFor(() => expect(api.createHidrant).toHaveBeenCalledTimes(1));

    const [adfId, input] = api.createHidrant.mock.calls[0] ?? [];
    expect(adfId).toBe(278);
    expect(input?.lat).toBe(42.1);
    expect(input?.lon).toBe(1.8);
    expect(input?.ui_fields?.street).toBe("Carrer Major");
    expect(input?.ui_fields?.num).toBe("3");
    expect(input?.ui_fields?.barri).toBe("Centre");
    expect(input?.ui_fields?.estat).toBe("Desconegut");
    expect(input?.service_tags?.observacions).toBe("Clau al veí");

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(setNewNodePosition).toHaveBeenCalledWith(null);
    expect(toast.success).toHaveBeenCalledWith("Hidrant afegit");
  });

  it("marcar «He revisat l'estat» desa Operatiu i la data d'avui", async () => {
    api.createHidrant.mockResolvedValue({ id: "h2" });
    notifications.sendToTelegram.mockResolvedValue(undefined);
    renderForm();

    fireEvent.click(screen.getByLabelText(/He revisat l'estat/));
    submit();

    await waitFor(() => expect(api.createHidrant).toHaveBeenCalledTimes(1));
    const [, input] = api.createHidrant.mock.calls[0] ?? [];
    expect(input?.ui_fields?.estat).toBe("Operatiu");
    expect(input?.ui_fields?.surveyDate).toBe(new Date().toISOString().slice(0, 10));
  });

  it("desmarcar «He revisat l'estat» torna a Desconegut i buida la data", async () => {
    api.createHidrant.mockResolvedValue({ id: "h4" });
    notifications.sendToTelegram.mockResolvedValue(undefined);
    renderForm();

    const inspected = screen.getByLabelText(/He revisat l'estat/);
    // El camp de data només surt mentre la casella és marcada.
    expect(screen.queryByLabelText(/Data revisió/)).toBeNull();
    fireEvent.click(inspected);
    expect(screen.getByLabelText(/Data revisió/)).toBeTruthy();
    fireEvent.click(inspected);
    expect(screen.queryByLabelText(/Data revisió/)).toBeNull();

    submit();

    await waitFor(() => expect(api.createHidrant).toHaveBeenCalledTimes(1));
    const [, input] = api.createHidrant.mock.calls[0] ?? [];
    expect(input?.ui_fields?.estat).toBe("Desconegut");
    expect(input?.ui_fields?.surveyDate).toBe("");
  });

  it("si Telegram falla, l'hidrant ja creat es dona per bo", async () => {
    // `logError` escriu la fallada a consola en mode de desenvolupament.
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    api.createHidrant.mockResolvedValue({ id: "h3" });
    notifications.sendToTelegram.mockRejectedValue(new Error("bot caigut"));
    const { onClose } = renderForm();

    submit();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith("Hidrant afegit");
    expect(toast.error).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("si la creació falla, no tanca el formulari", async () => {
    api.createHidrant.mockRejectedValue(new Error("xarxa"));
    const { onClose, setNewNodePosition } = renderForm();

    submit();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Error en afegir l'hidrant"));
    expect(onClose).not.toHaveBeenCalled();
    expect(setNewNodePosition).not.toHaveBeenCalled();
  });

  it("sense ADF activa no crida l'API i avisa", async () => {
    adfState.activeAdf = null;
    renderForm();

    submit();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Cal seleccionar una ADF"));
    expect(api.createHidrant).not.toHaveBeenCalled();
  });
});
