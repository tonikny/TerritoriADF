// @vitest-environment jsdom
//
// Formulari d'adjunts: botó propi en lloc del camp natiu, miniatura en triar un
// fitxer i X per treure un adjunt existent només en edició.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";

import { AnnouncementForm } from "./AnnouncementForm";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderForm(props: Partial<ComponentProps<typeof AnnouncementForm>> = {}) {
  return render(
    <AnnouncementForm
      adfs={[]}
      submitting={false}
      onSubmit={vi.fn()}
      onCancel={vi.fn()}
      {...props}
    />,
  );
}

describe("AnnouncementForm", () => {
  it("substitueix el camp natiu per un botó i mostra la miniatura en triar una imatge", () => {
    const originalCreate = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:imatge"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
    try {
      renderForm();
      expect(screen.queryByText(/No s'ha seleccionat cap fitxer/)).toBeNull();
      expect(screen.getByRole("button", { name: "Tria un fitxer" })).toBeTruthy();

      const file = new File(["x"], "cartell.png", { type: "image/png" });
      fireEvent.change(screen.getByLabelText(/Adjunt/), { target: { files: [file] } });

      expect(screen.getByRole("img", { name: "cartell.png" }).getAttribute("src")).toBe(
        "blob:imatge",
      );
      expect(screen.getByRole("button", { name: "Canviar el fitxer" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Treu l'adjunt" })).toBeNull();
    } finally {
      if (originalCreate) {
        Object.defineProperty(URL, "createObjectURL", originalCreate);
      } else {
        Reflect.deleteProperty(URL, "createObjectURL");
      }
      if (originalRevoke) {
        Object.defineProperty(URL, "revokeObjectURL", originalRevoke);
      } else {
        Reflect.deleteProperty(URL, "revokeObjectURL");
      }
    }
  });

  it("en editar mostra la X per treure l'adjunt existent i la crida", () => {
    const onRemoveAttachment = vi.fn();
    renderForm({
      initial: {
        titol: "Assemblea",
        cos: "Text",
        all_adfs: false,
        adf_ids: [278],
        attachment: { filename: "cartell.png", mime_type: "image/png" },
      },
      attachmentUrl: "/api/federations/1/announcements/a1/attachment?v=v1",
      onRemoveAttachment,
    });

    expect(screen.getByRole("button", { name: "Canviar el fitxer" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Treu l'adjunt" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "cartell.png" }).getAttribute("src")).toBe(
      "/api/federations/1/announcements/a1/attachment?v=v1",
    );
    expect(screen.getByText("cartell.png")).toBeTruthy();
    expect(screen.queryByText(/Adjunt actual/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Treu l'adjunt" }));
    expect(onRemoveAttachment).toHaveBeenCalledTimes(1);
  });

  it("no mostra la X si no s'està editant", () => {
    renderForm({
      initial: {
        titol: "Assemblea",
        cos: "Text",
        all_adfs: false,
        adf_ids: [278],
        attachment: { filename: "cartell.png", mime_type: "image/png" },
      },
    });
    expect(screen.queryByRole("button", { name: "Treu l'adjunt" })).toBeNull();
  });
});
