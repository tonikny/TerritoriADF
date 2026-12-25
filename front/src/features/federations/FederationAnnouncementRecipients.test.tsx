// @vitest-environment jsdom
//
// Destinataris dels comunicats: per defecte tota la federació i, si es
// desmarca, una o més ADFs concretes de la federació.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { FederationAnnouncement } from "@territoriadf/contracts/federations";

const state = vi.hoisted(() => ({
  announcements: [] as FederationAnnouncement[],
}));

const mutations = vi.hoisted(() => ({
  create: { mutateAsync: vi.fn() },
  update: { mutateAsync: vi.fn() },
  remove: { mutateAsync: vi.fn() },
  markRead: { mutateAsync: vi.fn() },
  markAllRead: { mutateAsync: vi.fn() },
  removeAttachment: { mutateAsync: vi.fn() },
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("./useFederations", () => ({
  useAnnouncements: () => ({
    data: state.announcements,
    isPending: false,
    error: null,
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

vi.mock("react-toastify", () => ({ toast }));

import { FederationAnnouncements } from "./FederationAnnouncements";

const ROW: FederationAnnouncement = {
  id: "a1",
  federation_id: 1,
  all_adfs: false,
  adfs: [{ id: 278, nom: "Berguedà" }],
  titol: "Assemblea comarcal",
  cos: "Diumenge a les deu al local de l'ADF.",
  creat_per: "u1",
  autor: "278/001",
  creat_at: "2026-12-19T10:00:00.000Z",
  actualitzat_at: "2026-12-19T10:00:00.000Z",
  read_at: null,
  read_count: 1,
  adf_reads: [{ adf_id: 278, read_count: 0, user_count: 2 }],
  attachment: null,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
  state.announcements = [];
});

describe("FederationAnnouncements (destinataris)", () => {
  it("llista les ADFs de la federació amb el ràtio de lectura", () => {
    state.announcements = [
      {
        ...ROW,
        all_adfs: true,
        adfs: [
          { id: 278, nom: "Berguedà" },
          { id: 279, nom: "Osona" },
        ],
        adf_reads: [
          { adf_id: 278, read_count: 0, user_count: 2 },
          { adf_id: 279, read_count: 1, user_count: 1 },
        ],
      },
    ];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    const details = screen
      .getByText("Destinataris (llegit per 1/2)")
      .closest("details") as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(within(details).getByText("Totes les ADFs de la federació")).toBeTruthy();
    const li278 = within(details).getByText("ADF 278 Berguedà").closest("li") as HTMLElement;
    const li279 = within(details).getByText("ADF 279 Osona").closest("li") as HTMLElement;
    expect(within(li278).getByText("0/2")).toBeTruthy();
    expect(within(li279).getByText("1/1")).toBeTruthy();
    expect(within(details).queryByRole("img", { name: "Llegit" })).toBeNull();
  });

  it("per defecte envia a totes les ADFs de la federació i amaga la llista", async () => {
    mutations.create.mutateAsync.mockResolvedValue({ ...ROW, all_adfs: true });
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Nou comunicat" }));
    const allCheckbox = screen.getByRole("checkbox", {
      name: "Totes les ADFs de la federació",
    }) as HTMLInputElement;
    expect(allCheckbox.checked).toBe(true);
    expect(screen.queryByRole("checkbox", { name: /Berguedà/ })).toBeNull();

    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Per a tothom" } });
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: "Text general." } });
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));

    await waitFor(() => {
      expect(mutations.create.mutateAsync).toHaveBeenCalledWith({
        titol: "Per a tothom",
        cos: "Text general.",
        adf_ids: null,
      });
    });
    expect(toast.success).toHaveBeenCalledWith("Comunicat creat.");
  });

  it("valida les ADFs destinatàries i crea el comunicat destinat a una ADF", async () => {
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
    fireEvent.click(screen.getByRole("checkbox", { name: "Totes les ADFs de la federació" }));
    expect(screen.getByRole("checkbox", { name: /Berguedà/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));
    expect(screen.getByRole("alert").textContent).toBe("Tria com a mínim una ADF destinatària.");
    expect(mutations.create.mutateAsync).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox", { name: /Berguedà/ }));
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));

    await waitFor(() => {
      expect(mutations.create.mutateAsync).toHaveBeenCalledWith({
        titol: "Nova convocatòria",
        cos: "Reunió el dissabte.",
        adf_ids: [278],
      });
    });
    expect(toast.success).toHaveBeenCalledWith("Comunicat creat.");
    expect(await screen.findByRole("button", { name: "Nou comunicat" })).toBeTruthy();
  });

  it("crea un comunicat destinat a diverses ADFs de la federació", async () => {
    mutations.create.mutateAsync.mockResolvedValue({
      ...ROW,
      adfs: [{ id: 279, nom: "Osona" }],
    });
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Nou comunicat" }));
    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Per a Osona" } });
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: "Només per a Osona." } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Totes les ADFs de la federació" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Berguedà/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Osona/ }));
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));

    await waitFor(() => {
      expect(mutations.create.mutateAsync).toHaveBeenCalledWith({
        titol: "Per a Osona",
        cos: "Només per a Osona.",
        adf_ids: [278, 279],
      });
    });
  });

  it("edita un comunicat amb els valors actuals i les ADFs destinatàries", async () => {
    state.announcements = [ROW];
    mutations.update.mutateAsync.mockResolvedValue({
      ...ROW,
      titol: "Assemblea ajornada",
    });
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Editar el comunicat Assemblea comarcal" }));
    expect(screen.getByRole("heading", { name: "Edita el comunicat" })).toBeTruthy();
    expect((screen.getByLabelText("Títol") as HTMLInputElement).value).toBe("Assemblea comarcal");
    expect(
      (
        screen.getByRole("checkbox", {
          name: "Totes les ADFs de la federació",
        }) as HTMLInputElement
      ).checked,
    ).toBe(false);
    expect((screen.getByRole("checkbox", { name: /Berguedà/ }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect((screen.getByRole("checkbox", { name: /Osona/ }) as HTMLInputElement).checked).toBe(
      false,
    );

    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Assemblea ajornada" } });
    fireEvent.click(screen.getByRole("button", { name: "Desa els canvis" }));

    await waitFor(() => {
      expect(mutations.update.mutateAsync).toHaveBeenCalledWith({
        id: "a1",
        input: { titol: "Assemblea ajornada", cos: ROW.cos, adf_ids: [278] },
      });
    });
    expect(toast.success).toHaveBeenCalledWith("Comunicat actualitzat.");
  });
});
