// @vitest-environment jsdom
//
// Comunicats de la federació: lectura, alta, edició, esborrat i adjunts.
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
  markRead: { mutateAsync: vi.fn() },
  markAllRead: { mutateAsync: vi.fn() },
  removeAttachment: { mutateAsync: vi.fn() },
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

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

vi.mock("react-toastify", () => ({ toast }));

import { FederationAnnouncements } from "./FederationAnnouncements";

const ROW: FederationAnnouncement = {
  id: "a1",
  federation_id: 1,
  adfs: [{ id: 278, nom: "Berguedà" }],
  titol: "Assemblea comarcal",
  cos: "Diumenge a les deu al local de l'ADF.",
  creat_per: "u1",
  autor: "278/001",
  creat_at: "2026-12-19T10:00:00.000Z",
  actualitzat_at: "2026-12-19T10:00:00.000Z",
  read_at: null,
  read_count: 1,
  attachment: null,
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
    expect(screen.getByText("Diumenge a les deu al local de l'ADF.").className).toContain(
      "line-clamp-3",
    );
    expect(screen.getByText(/278\/001/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nou comunicat" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Editar el comunicat/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Esborrar el comunicat/ })).toBeNull();
    // La pestanya no té cap llista d'ADFs per canviar d'ADF activa.
    expect(screen.queryByText("ADFs federades")).toBeNull();
  });

  it("desplega i plega el text llarg amb Més i Menys", () => {
    state.announcements = [ROW];
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(120);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(60);
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    const body = screen.getByText(ROW.cos);
    expect(body.className).toContain("line-clamp-3");
    fireEvent.click(screen.getByRole("button", { name: "Més…" }));
    expect(body.className).not.toContain("line-clamp-3");

    fireEvent.click(screen.getByRole("button", { name: "Menys" }));
    expect(body.className).toContain("line-clamp-3");
    expect(screen.queryByRole("button", { name: "Menys" })).toBeNull();
  });

  it("marca un comunicat com a llegit i mostra el comptador de llegits a qui gestiona", async () => {
    state.announcements = [{ ...ROW, read_count: 3 }];
    mutations.markRead.mutateAsync.mockResolvedValue(undefined);
    render(<FederationAnnouncements federationId={1} canManage />);

    expect(screen.getByText("Nou")).toBeTruthy();
    expect(screen.getByText(/Llegit per 3/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Marca com a llegit" }));
    await waitFor(() => expect(mutations.markRead.mutateAsync).toHaveBeenCalledWith("a1"));
  });

  it("un comunicat ja llegit no surt com a nou ni es pot marcar", () => {
    state.announcements = [{ ...ROW, read_at: "2026-12-19T11:00:00.000Z", read_count: 3 }];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    expect(screen.queryByText("Nou")).toBeNull();
    expect(screen.queryByRole("button", { name: "Marca com a llegit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Marca-ho tot com a llegit" })).toBeNull();
    expect(screen.queryByText(/Llegit per/)).toBeNull();
  });

  it("marca un comunicat com a llegit en desplegar-ne el text", async () => {
    state.announcements = [ROW];
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(120);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(60);
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Més…" }));

    await waitFor(() => expect(mutations.markRead.mutateAsync).toHaveBeenCalledWith("a1"));
  });

  it("amb el filtre de no llegits no es marca sol en desplegar", () => {
    state.announcements = [ROW];
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(120);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(60);
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    fireEvent.change(screen.getByLabelText("Filtre de comunicats"), {
      target: { value: "unread" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Més…" }));

    expect(mutations.markRead.mutateAsync).not.toHaveBeenCalled();
  });

  it("marca tots els comunicats com a llegits amb un sol botó", async () => {
    state.announcements = [ROW, { ...ROW, id: "a2" }];
    mutations.markAllRead.mutateAsync.mockResolvedValue(undefined);
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Marca-ho tot com a llegit" }));

    await waitFor(() => expect(mutations.markAllRead.mutateAsync).toHaveBeenCalledTimes(1));
  });

  it("filtra els no llegits i cerca per títol o text sense accents", () => {
    state.announcements = [
      { ...ROW, id: "a1", titol: "Reunió comarcal", cos: "Diumenge al matí" },
      {
        ...ROW,
        id: "a2",
        titol: "Cartell",
        cos: "Ja el teniu penjat",
        read_at: "2026-12-19T11:00:00.000Z",
      },
    ];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    const filter = screen.getByLabelText("Filtre de comunicats") as HTMLSelectElement;
    fireEvent.change(filter, { target: { value: "unread" } });
    expect(screen.getByText("Reunió comarcal")).toBeTruthy();
    expect(screen.queryByText("Cartell")).toBeNull();

    fireEvent.change(filter, { target: { value: "all" } });
    fireEvent.change(screen.getByLabelText("Cerca comunicats"), {
      target: { value: "reunio" },
    });
    expect(screen.getByText("Reunió comarcal")).toBeTruthy();
    expect(screen.queryByText("Cartell")).toBeNull();

    fireEvent.change(screen.getByLabelText("Cerca comunicats"), {
      target: { value: "penjat" },
    });
    expect(screen.queryByText("Reunió comarcal")).toBeNull();
    expect(screen.getByText("Cartell")).toBeTruthy();
  });

  it("mostra deu comunicats i en carrega més amb el botó", () => {
    state.announcements = Array.from({ length: 12 }, (_, index) => ({
      ...ROW,
      id: `a${index + 1}`,
      titol: `Comunicat ${index + 1}`,
    }));
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    expect(screen.getAllByRole("article")).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Carrega'n més" }));
    expect(screen.getAllByRole("article")).toHaveLength(12);
    expect(screen.queryByRole("button", { name: "Carrega'n més" })).toBeNull();
  });

  it("mostra un avís quan cap comunicat coincideix amb el filtre", () => {
    state.announcements = [ROW];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    fireEvent.change(screen.getByLabelText("Cerca comunicats"), {
      target: { value: "inexistent" },
    });
    expect(screen.getByText("Cap comunicat coincideix amb el filtre.")).toBeTruthy();
  });

  it("mostra la data d'actualització només quan el comunicat s'ha editat", () => {
    state.announcements = [{ ...ROW, actualitzat_at: "2026-12-20T09:30:00.000Z" }];
    render(<FederationAnnouncements federationId={1} canManage={false} />);
    expect(screen.getByRole("article").textContent).toMatch(/Actualitzat/);
    cleanup();

    state.announcements = [ROW];
    render(<FederationAnnouncements federationId={1} canManage={false} />);
    expect(screen.getByRole("article").textContent).not.toMatch(/Actualitzat/);
  });

  it("mostra les ADFs destinatàries del comunicat", () => {
    state.announcements = [
      {
        ...ROW,
        adfs: [
          { id: 278, nom: "Berguedà" },
          { id: 279, nom: "Osona" },
        ],
      },
    ];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    expect(screen.getByText(/Per a ADF 278 Berguedà, ADF 279 Osona/)).toBeTruthy();
  });

  it("valida les ADFs destinatàries i crea el comunicat", async () => {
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

  it("fa servir la federació rebuda per prop quan l'admin en tria una altra", () => {
    render(
      <FederationAnnouncements
        federationId={2}
        canManage
        federation={{ nom: "Federació d'Osona", adfs: [{ id: 279, nom: "Osona" }] }}
      />,
    );

    expect(screen.getByText("Federació d'Osona")).toBeTruthy();
    expect(screen.queryByText("Federació del Berguedà")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Nou comunicat" }));
    expect(screen.getByRole("checkbox", { name: /Osona/ })).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: /Berguedà/ })).toBeNull();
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
