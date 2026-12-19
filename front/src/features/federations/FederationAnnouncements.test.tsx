// @vitest-environment jsdom
//
// Comunicats de la federació: lectura per a tots els membres, alta, edició i
// esborrat només per al rol de federació, i salt a una altra ADF federada.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { FederationAnnouncement } from "@territoriadf/contracts/federations";

const state = vi.hoisted(() => ({
  announcements: [] as FederationAnnouncement[],
  pending: false,
  error: null as Error | null,
}));

const mutations = vi.hoisted(() => ({
  create: { mutateAsync: vi.fn() },
  update: { mutateAsync: vi.fn() },
  remove: { mutateAsync: vi.fn() },
}));

const setActiveAdf = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));

vi.mock("./useFederations", () => ({
  useAnnouncements: () => ({
    data: state.announcements,
    isPending: state.pending,
    error: state.error,
  }),
  useAnnouncementMutations: () => mutations,
  useMyFederation: () => ({
    data: {
      federation: {
        id: 1,
        nom: "Federació del Berguedà",
        adfs: [
          { id: 278, nom: "Berguedà" },
          { id: 279, nom: "Osona" },
        ],
      },
    },
  }),
}));

vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({
    adfs: [
      { id: 278, nom: "Berguedà" },
      { id: 279, nom: "Osona" },
    ],
    setActiveAdf,
  }),
}));

vi.mock("react-toastify", () => ({ toast }));

import { FederationAnnouncements } from "./FederationAnnouncements";

const ROW: FederationAnnouncement = {
  id: "a1",
  federation_id: 1,
  titol: "Assemblea comarcal",
  cos: "Diumenge a les deu al local de l'ADF.",
  creat_per: "u1",
  autor: "278/001",
  creat_at: "2026-12-19T10:00:00.000Z",
  actualitzat_at: "2026-12-19T10:00:00.000Z",
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  state.announcements = [];
  state.pending = false;
  state.error = null;
});

describe("FederationAnnouncements", () => {
  it("mostra els comunicats sense botons de gestió si l'usuari no pot gestionar", () => {
    state.announcements = [ROW];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    expect(screen.getByText("Comunicats")).toBeTruthy();
    expect(screen.getByText("Federació del Berguedà")).toBeTruthy();
    expect(screen.getByText("Assemblea comarcal")).toBeTruthy();
    expect(screen.getByText("Diumenge a les deu al local de l'ADF.")).toBeTruthy();
    expect(screen.getByText(/278\/001/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nou comunicat" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Editar el comunicat/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Esborrar el comunicat/ })).toBeNull();
  });

  it("el rol de federació valida i crea un comunicat", async () => {
    mutations.create.mutateAsync.mockResolvedValue(ROW);
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Nou comunicat" }));
    expect(screen.getByRole("heading", { name: "Nou comunicat" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));
    expect(screen.getByRole("alert").textContent).toBe(
      "Cal omplir el títol i el text del comunicat.",
    );
    expect(mutations.create.mutateAsync).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Títol"), {
      target: { value: "  Nova convocatòria  " },
    });
    fireEvent.change(screen.getByLabelText("Text"), {
      target: { value: "  Reunió el dissabte.  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));

    await waitFor(() => {
      expect(mutations.create.mutateAsync).toHaveBeenCalledWith({
        titol: "Nova convocatòria",
        cos: "Reunió el dissabte.",
      });
    });
    expect(toast.success).toHaveBeenCalledWith("Comunicat creat.");
    expect(await screen.findByRole("button", { name: "Nou comunicat" })).toBeTruthy();
  });

  it("edita un comunicat amb els valors actuals", async () => {
    state.announcements = [ROW];
    mutations.update.mutateAsync.mockResolvedValue({ ...ROW, titol: "Assemblea ajornada" });
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Editar el comunicat Assemblea comarcal" }));
    expect(screen.getByRole("heading", { name: "Edita el comunicat" })).toBeTruthy();
    expect((screen.getByLabelText("Títol") as HTMLInputElement).value).toBe("Assemblea comarcal");

    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Assemblea ajornada" } });
    fireEvent.click(screen.getByRole("button", { name: "Desa els canvis" }));

    await waitFor(() => {
      expect(mutations.update.mutateAsync).toHaveBeenCalledWith({
        id: "a1",
        input: { titol: "Assemblea ajornada", cos: ROW.cos },
      });
    });
    expect(toast.success).toHaveBeenCalledWith("Comunicat actualitzat.");
  });

  it("esborra un comunicat només després de confirmar", async () => {
    state.announcements = [ROW];
    mutations.remove.mutateAsync.mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Esborrar el comunicat Assemblea comarcal" }),
    );
    expect(mutations.remove.mutateAsync).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Esborrar el comunicat Assemblea comarcal" }),
    );

    await waitFor(() => expect(mutations.remove.mutateAsync).toHaveBeenCalledWith("a1"));
    expect(toast.success).toHaveBeenCalledWith("Comunicat esborrat.");
  });

  it("canvia l'ADF activa en triar una ADF federada", () => {
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    fireEvent.click(screen.getByRole("button", { name: /Osona/ }));

    expect(setActiveAdf).toHaveBeenCalledWith(expect.objectContaining({ id: 279, nom: "Osona" }));
    expect(toast.info).toHaveBeenCalled();
  });

  it("mostra l'error de càrrega i l'estat buit", () => {
    state.error = new Error("xarxa");
    render(<FederationAnnouncements federationId={1} canManage={false} />);
    expect(screen.getByRole("alert").textContent).toBe("No s'han pogut carregar els comunicats.");
    cleanup();

    state.error = null;
    render(<FederationAnnouncements federationId={1} canManage={false} />);
    expect(screen.getByText("Encara no hi ha comunicats.")).toBeTruthy();
  });
});
