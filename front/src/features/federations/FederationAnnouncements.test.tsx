// @vitest-environment jsdom
//
// Comunicats de la federació: lectura, alta, edició, esborrat i adjunts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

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

  it("posa el fons de rol només a les accions de gestió, no a tota la llista", () => {
    state.announcements = [ROW];
    render(<FederationAnnouncements federationId={1} canManage tone="coord" />);

    const section = screen.getByText("Comunicats").closest("section") as HTMLElement;
    expect(section.className).not.toContain("bg-coord-soft");
    expect(
      screen.getByRole("button", { name: "Nou comunicat" }).parentElement?.className,
    ).toContain("bg-coord-soft");
    expect(
      screen.getByRole("button", { name: /Editar el comunicat/ }).parentElement?.className,
    ).toContain("bg-coord-soft");
    expect(
      screen.getByRole("button", { name: /Esborrar el comunicat/ }).parentElement?.className,
    ).toContain("bg-coord-soft");
    expect(screen.getByRole("article").className).not.toContain("bg-coord-soft");
    expect(
      screen.getByRole("button", { name: "Marca com a llegit" }).parentElement?.className,
    ).not.toContain("bg-coord-soft");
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

  it("marca un comunicat com a llegit", async () => {
    state.announcements = [ROW];
    mutations.markRead.mutateAsync.mockResolvedValue(undefined);
    render(<FederationAnnouncements federationId={1} canManage />);

    expect(screen.getByText("Nou")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Marca com a llegit" }));
    await waitFor(() => expect(mutations.markRead.mutateAsync).toHaveBeenCalledWith("a1"));
  });

  it("un comunicat ja llegit no surt com a nou ni es pot marcar", () => {
    state.announcements = [{ ...ROW, read_at: "2026-12-19T11:00:00.000Z", read_count: 3 }];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    expect(screen.queryByText("Nou")).toBeNull();
    expect(screen.queryByRole("button", { name: "Marca com a llegit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Marca-ho tot com a llegit" })).toBeNull();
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

  it("recorda el filtre de comunicats triat encara que es torni a muntar", () => {
    state.announcements = [
      ROW,
      { ...ROW, id: "a2", titol: "Cartell", read_at: "2026-12-19T11:00:00.000Z" },
    ];
    const { unmount } = render(<FederationAnnouncements federationId={1} canManage={false} />);

    fireEvent.change(screen.getByLabelText("Filtre de comunicats"), {
      target: { value: "unread" },
    });
    expect(localStorage.getItem("territoriadf_announcements_filter")).toBe(
      JSON.stringify("unread"),
    );
    expect(screen.queryByText("Cartell")).toBeNull();
    unmount();

    render(<FederationAnnouncements federationId={1} canManage={false} />);
    expect((screen.getByLabelText("Filtre de comunicats") as HTMLSelectElement).value).toBe(
      "unread",
    );
    expect(screen.queryByText("Cartell")).toBeNull();
  });

  it("cau a tots els comunicats si el filtre desat no és vàlid", () => {
    localStorage.setItem("territoriadf_announcements_filter", JSON.stringify("inventat"));
    state.announcements = [ROW];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    expect((screen.getByLabelText("Filtre de comunicats") as HTMLSelectElement).value).toBe("all");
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

  it("mostra els destinataris plegats amb el títol i el ràtio de lectura de cada ADF", () => {
    state.announcements = [
      {
        ...ROW,
        adfs: [
          { id: 278, nom: "Berguedà" },
          { id: 279, nom: "Osona" },
        ],
        adf_reads: [
          { adf_id: 278, read_count: 1, user_count: 2 },
          { adf_id: 279, read_count: 0, user_count: 1 },
        ],
      },
    ];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    const details = screen
      .getByText("Destinataris (llegit per 1/2)")
      .closest("details") as HTMLDetailsElement;
    expect(details.open).toBe(false);
    const li278 = within(details).getByText("ADF 278 Berguedà").closest("li") as HTMLElement;
    const li279 = within(details).getByText("ADF 279 Osona").closest("li") as HTMLElement;
    expect(within(li278).getByText("1/2")).toBeTruthy();
    expect(within(li279).getByText("0/1")).toBeTruthy();
    expect(within(details).queryByRole("img", { name: "Llegit" })).toBeNull();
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
    expect(screen.queryByRole("checkbox", { name: /Osona/ })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Totes les ADFs de la federació" }));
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
