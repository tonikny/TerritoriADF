// @vitest-environment jsdom
//
// Comunicats de la federació: lectura per a tots els membres, alta, edició i
// esborrat només per al rol de federació, i destinatari opcional (una ADF o
// tota la federació).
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
  uploadAttachment: { mutateAsync: vi.fn() },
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
  adf_id: null,
  adf_nom: null,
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
    expect(screen.queryByText(/Llegit per/)).toBeNull();
  });

  it("obre l'adjunt amb un botó i no mostra la X a la publicació", () => {
    state.announcements = [
      {
        ...ROW,
        attachment: {
          filename: "cartell.pdf",
          mime_type: "application/pdf",
          size: 1234,
          uploaded_at: "v1",
        },
      },
    ];
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<FederationAnnouncements federationId={1} canManage />);

    const button = screen.getByRole("button", { name: /Obre l'adjunt cartell\.pdf/ });
    fireEvent.click(button);
    expect(open).toHaveBeenCalledWith(
      "/api/federations/1/announcements/a1/attachment?v=v1",
      "_blank",
      "noopener,noreferrer",
    );
    const frame = screen.getByTitle("cartell.pdf");
    expect(frame.tagName).toBe("IFRAME");
    expect(frame.getAttribute("src")).toBe(
      "/api/federations/1/announcements/a1/attachment?v=v1#toolbar=0&navpanes=0&scrollbar=0&view=FitH",
    );
    expect(screen.queryByRole("button", { name: "Treu l'adjunt" })).toBeNull();
  });

  it("mostra una miniatura de la imatge adjunta a la publicació", () => {
    state.announcements = [
      {
        ...ROW,
        attachment: {
          filename: "cartell.png",
          mime_type: "image/png",
          size: 1234,
          uploaded_at: "v1",
        },
      },
    ];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    const image = screen.getByRole("img", { name: "cartell.png" });
    expect(image.getAttribute("src")).toBe("/api/federations/1/announcements/a1/attachment?v=v1");
    expect(screen.queryByText(/cartell\.png/)).toBeNull();
  });

  it("puja un adjunt en crear un comunicat", async () => {
    mutations.create.mutateAsync.mockResolvedValue(ROW);
    mutations.uploadAttachment.mutateAsync.mockResolvedValue(ROW);
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Nou comunicat" }));
    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Cartell" } });
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: "Adjunt el cartell." } });
    const file = new File(["%PDF-1.4"], "cartell.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/Adjunt/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));

    await waitFor(() => expect(mutations.uploadAttachment.mutateAsync).toHaveBeenCalled());
    const call = mutations.uploadAttachment.mutateAsync.mock.calls[0]?.[0] as {
      id: string;
      input: { filename: string; mime_type: string; data_base64: string };
    };
    expect(call.id).toBe("a1");
    expect(call.input.filename).toBe("cartell.pdf");
    expect(call.input.mime_type).toBe("application/pdf");
    expect(call.input.data_base64).toContain("data:application/pdf;base64,");
  });

  it("en editar, la X treu l'adjunt del comunicat", async () => {
    state.announcements = [
      {
        ...ROW,
        attachment: {
          filename: "cartell.png",
          mime_type: "image/png",
          size: 1234,
          uploaded_at: "v1",
        },
      },
    ];
    mutations.removeAttachment.mutateAsync.mockResolvedValue(undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Editar el comunicat Assemblea comarcal" }));
    fireEvent.click(screen.getByRole("button", { name: "Treu l'adjunt" }));

    await waitFor(() => expect(mutations.removeAttachment.mutateAsync).toHaveBeenCalledWith("a1"));
    await waitFor(() => expect(screen.queryByRole("img", { name: "cartell.png" })).toBeNull());
  });

  it("rebutja un adjunt que no és PDF ni imatge admesa", () => {
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Nou comunicat" }));
    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Títol" } });
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: "Text" } });
    const file = new File(["hola"], "notes.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText(/Adjunt/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "L'adjunt ha de ser un PDF o una imatge (JPG, PNG o WebP).",
    );
    expect(mutations.create.mutateAsync).not.toHaveBeenCalled();
  });

  it("mostra l'ADF destinatària quan el comunicat és per a una ADF concreta", () => {
    state.announcements = [{ ...ROW, adf_id: 279, adf_nom: "Osona" }];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    expect(screen.getByText(/Per a .*Osona/)).toBeTruthy();
  });

  it("el rol de federació valida i crea un comunicat general", async () => {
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
        adf_id: null,
      });
    });
    expect(toast.success).toHaveBeenCalledWith("Comunicat creat.");
    expect(await screen.findByRole("button", { name: "Nou comunicat" })).toBeTruthy();
  });

  it("crea un comunicat destinat a una ADF de la federació", async () => {
    mutations.create.mutateAsync.mockResolvedValue({ ...ROW, adf_id: 279, adf_nom: "Osona" });
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Nou comunicat" }));
    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Per a Osona" } });
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: "Només per a Osona." } });
    fireEvent.change(screen.getByLabelText("ADF destinatària"), { target: { value: "279" } });
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));

    await waitFor(() => {
      expect(mutations.create.mutateAsync).toHaveBeenCalledWith({
        titol: "Per a Osona",
        cos: "Només per a Osona.",
        adf_id: 279,
      });
    });
  });

  it("edita un comunicat amb els valors actuals i el destinatari", async () => {
    state.announcements = [{ ...ROW, adf_id: 278, adf_nom: "Berguedà" }];
    mutations.update.mutateAsync.mockResolvedValue({
      ...ROW,
      adf_id: 278,
      adf_nom: "Berguedà",
      titol: "Assemblea ajornada",
    });
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Editar el comunicat Assemblea comarcal" }));
    expect(screen.getByRole("heading", { name: "Edita el comunicat" })).toBeTruthy();
    expect((screen.getByLabelText("Títol") as HTMLInputElement).value).toBe("Assemblea comarcal");
    expect((screen.getByLabelText("ADF destinatària") as HTMLSelectElement).value).toBe("278");

    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Assemblea ajornada" } });
    fireEvent.click(screen.getByRole("button", { name: "Desa els canvis" }));

    await waitFor(() => {
      expect(mutations.update.mutateAsync).toHaveBeenCalledWith({
        id: "a1",
        input: { titol: "Assemblea ajornada", cos: ROW.cos, adf_id: 278 },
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
        federation={{
          nom: "Federació d'Osona",
          adfs: [{ id: 279, nom: "Osona" }],
        }}
      />,
    );

    expect(screen.getByText("Federació d'Osona")).toBeTruthy();
    expect(screen.queryByText("Federació del Berguedà")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Nou comunicat" }));
    expect(screen.getByRole("option", { name: /Osona/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Berguedà/ })).toBeNull();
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
