// @vitest-environment jsdom
//
// Adjunts dels comunicats: miniatura, alta i edició amb l'adjunt a la mateixa
// petició, treure'l amb la X i rebuig de fitxers no admesos.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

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
  useAnnouncements: () => ({ data: state.announcements, isPending: false, error: null }),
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

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: () => ({ promise: new Promise(() => {}), destroy: () => Promise.resolve() }),
}));

import { FederationAnnouncements } from "./FederationAnnouncements";

URL.createObjectURL = () => "blob:adjunt";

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

function attachment(filename: string, mime_type: string) {
  return { filename, mime_type, size: 1234, uploaded_at: "v1" };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  state.announcements = [];
});

describe("FederationAnnouncements (adjunts)", () => {
  it("obre l'adjunt amb un botó i no mostra la X a la publicació", () => {
    state.announcements = [{ ...ROW, attachment: attachment("cartell.pdf", "application/pdf") }];
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<FederationAnnouncements federationId={1} canManage />);

    const button = screen.getByRole("button", { name: /Obre l'adjunt cartell\.pdf/ });
    fireEvent.click(button);
    expect(open).toHaveBeenCalledWith(
      "/api/federations/1/announcements/a1/attachment?v=v1",
      "_blank",
      "noopener,noreferrer",
    );
    const thumbnail = screen.getByRole("img", { name: "cartell.pdf" });
    expect(thumbnail.tagName).toBe("CANVAS");
    expect(screen.queryByRole("button", { name: "Treu l'adjunt" })).toBeNull();
  });

  it("mostra una miniatura de la imatge adjunta a la publicació", () => {
    state.announcements = [{ ...ROW, attachment: attachment("cartell.png", "image/png") }];
    render(<FederationAnnouncements federationId={1} canManage={false} />);

    const image = screen.getByRole("img", { name: "cartell.png" });
    expect(image.getAttribute("src")).toBe("/api/federations/1/announcements/a1/attachment?v=v1");
    expect(screen.queryByText(/cartell\.png/)).toBeNull();
  });

  it("envia l'adjunt dins de la mateixa alta del comunicat", async () => {
    mutations.create.mutateAsync.mockResolvedValue({ ...ROW, titol: "Cartell" });
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Nou comunicat" }));
    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Cartell" } });
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: "Adjunt el cartell." } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Berguedà/ }));
    const file = new File(["%PDF-1.4"], "cartell.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/Adjunt/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));

    await waitFor(() => expect(mutations.create.mutateAsync).toHaveBeenCalledTimes(1));
    const body = mutations.create.mutateAsync.mock.calls[0]?.[0] as {
      titol: string;
      attachment: { filename: string; mime_type: string; data_base64: string };
    };
    expect(body.titol).toBe("Cartell");
    expect(body.attachment.filename).toBe("cartell.pdf");
    expect(body.attachment.mime_type).toBe("application/pdf");
    expect(body.attachment.data_base64).toContain("data:application/pdf;base64,");
    expect(toast.success).toHaveBeenCalledWith("Comunicat creat.");
    expect(await screen.findByRole("button", { name: "Nou comunicat" })).toBeTruthy();
  });

  it("envia un adjunt nou dins de l'edició del comunicat", async () => {
    state.announcements = [ROW];
    mutations.update.mutateAsync.mockResolvedValue({ ...ROW, titol: "Cartell nou" });
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Editar el comunicat Assemblea comarcal" }));
    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Cartell nou" } });
    const file = new File(["%PDF-1.4"], "cartell.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/Adjunt/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Desa els canvis" }));

    await waitFor(() => expect(mutations.update.mutateAsync).toHaveBeenCalledTimes(1));
    const call = mutations.update.mutateAsync.mock.calls[0]?.[0] as {
      id: string;
      input: { titol: string; attachment: { filename: string } };
    };
    expect(call.id).toBe("a1");
    expect(call.input.titol).toBe("Cartell nou");
    expect(call.input.attachment.filename).toBe("cartell.pdf");
  });

  it("si l'alta falla, el formulari es queda obert i no envia res més", async () => {
    mutations.create.mutateAsync.mockRejectedValue(
      new Error("El fitxer és massa gran (màxim 2 MB)"),
    );
    render(<FederationAnnouncements federationId={1} canManage />);

    fireEvent.click(screen.getByRole("button", { name: "Nou comunicat" }));
    fireEvent.change(screen.getByLabelText("Títol"), { target: { value: "Cartell" } });
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: "Adjunt el cartell." } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Berguedà/ }));
    const file = new File(["%PDF-1.4"], "cartell.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/Adjunt/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("El fitxer és massa gran (màxim 2 MB)"),
    );
    expect(mutations.create.mutateAsync).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "Nou comunicat" })).toBeTruthy();
  });

  it("en editar, la X treu l'adjunt del comunicat", async () => {
    state.announcements = [{ ...ROW, attachment: attachment("cartell.png", "image/png") }];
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
    fireEvent.click(screen.getByRole("checkbox", { name: /Berguedà/ }));
    const file = new File(["hola"], "notes.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText(/Adjunt/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Publica el comunicat" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "L'adjunt ha de ser un PDF o una imatge (JPG, PNG o WebP).",
    );
    expect(mutations.create.mutateAsync).not.toHaveBeenCalled();
  });
});
