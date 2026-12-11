// @vitest-environment jsdom
//
// Full inferior del mòbil: tres ancoratges (tancat, mig i gairebé sencer) i dos
// modes, pestanyes i node. El que es prova és el que decideix la pantalla: un
// toc a una pestanya l'obre, un toc al mànec la plega, i en mode node baixar el
// full el tanca en lloc d'abaixar-lo. El càlcul de distàncies és el que fa que
// un gest curt no obri res.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { act, createRef } from "react";

import { BottomSheet } from "./BottomSheet";
import type { BottomSheetHandle, PanelNode, PanelTab } from "./types";

vi.mock("@/hooks/useAdfHintVisible", () => ({ useAdfHintVisible: () => false }));

const TABS: PanelTab[] = [
  { id: "mapa", label: "Mapa", content: <p>Contingut del mapa</p> },
  { id: "informes", label: "Informes", content: <p>Contingut d'informes</p> },
];

function sheet(container: HTMLElement): HTMLElement {
  const el = container.querySelector("[data-bottom-sheet]");
  if (!el) {
    throw new Error("No s'ha trobat el full");
  }
  return el as HTMLElement;
}

function handle(container: HTMLElement): HTMLElement {
  const el = container.querySelector("[data-handle]");
  if (!el) {
    throw new Error("No s'ha trobat el mànec");
  }
  return el as HTMLElement;
}

function drag(container: HTMLElement, fromY: number, toY: number): void {
  const target = handle(container);
  fireEvent.pointerDown(target, { clientY: fromY, pointerType: "mouse" });
  fireEvent.pointerMove(target, { clientY: toY, pointerType: "mouse" });
  fireEvent.pointerUp(target, { clientY: toY, pointerType: "mouse" });
}

function renderSheet(node: PanelNode | null = null) {
  const onSelectTab = vi.fn();
  const ref = createRef<BottomSheetHandle>();
  const view = render(
    <BottomSheet ref={ref} tabs={TABS} node={node} activeTab="mapa" onSelectTab={onSelectTab} />,
  );
  return { ...view, ref, onSelectTab };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("BottomSheet", () => {
  it("neix tancat amb pestanyes i un toc n'obre el contingut", () => {
    const { container, onSelectTab } = renderSheet();

    expect(sheet(container).dataset.bottomSheet).toBe("closed");
    // El contingut ja és al DOM, però plegat: el contenidor porta `hidden`.
    expect(sheet(container).querySelector(".hidden")).toBeTruthy();

    // Tancat, la barra només mostra la icona: el nom és l'`aria-label`.
    fireEvent.click(screen.getByRole("button", { name: "Mapa" }));

    expect(onSelectTab).toHaveBeenCalledWith("mapa");
    expect(sheet(container).dataset.bottomSheet).toBe("open");
    expect(screen.getByText("Contingut del mapa")).toBeTruthy();
    // Ja oberta, les etiquetes surten i es pot canviar de pestanya.
    fireEvent.click(screen.getByRole("button", { name: /Informes/ }));
    expect(onSelectTab).toHaveBeenCalledWith("informes");
  });

  it("un arrossegament cap amunt obre el full", () => {
    const { container } = renderSheet();

    drag(container, 700, 400);
    expect(sheet(container).dataset.bottomSheet).toBe("open");
  });

  it("un moviment de 3 px no és un gest: compta com un toc al mànec", () => {
    const { container } = renderSheet();

    // Per sota de 6 px no s'arrossega; el toc al mànec obre el full.
    drag(container, 700, 697);
    expect(sheet(container).dataset.bottomSheet).toBe("open");
  });

  it("un toc al mànec plega el full obert", () => {
    const { container } = renderSheet();

    drag(container, 700, 400);
    expect(sheet(container).dataset.bottomSheet).toBe("open");

    drag(container, 400, 400);
    expect(sheet(container).dataset.bottomSheet).toBe("closed");
  });

  it("en arrossegar amunt de tot s'atura a l'ancoratge màxim", () => {
    const { container } = renderSheet();

    drag(container, 700, 400);
    drag(container, 600, -2000);

    // 95 % de 768 px: el full no pot tapar la barra del navegador.
    expect(sheet(container).style.height).toBe("730px");
    expect(sheet(container).dataset.bottomSheet).toBe("open");
  });

  it("amb un node, la capçalera porta títol, Editar i Tancar", () => {
    const onClose = vi.fn();
    const onEdit = vi.fn();
    const { container } = renderSheet({
      title: "Hidrant 278/001",
      content: <p>Fitxa del node</p>,
      onClose,
      onEdit,
    });

    // Un node neix obert, amb la seva fitxa.
    expect(sheet(container).dataset.bottomSheet).toBe("open");
    expect(screen.getByText("Hidrant 278/001")).toBeTruthy();
    expect(screen.getByText("Fitxa del node")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Editar/ }));
    expect(onEdit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Tancar/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("baixar el full en mode node tanca el node", () => {
    const onClose = vi.fn();
    const { container } = renderSheet({
      title: "Hidrant",
      content: <p>Fitxa</p>,
      onClose,
    });

    // De 461 px (60 % de 768) a l'ancoratge tancat: guanya el més proper.
    drag(container, 600, 1100);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ref.close() tanca el full amb pestanyes i delega al node", () => {
    const { container, ref } = renderSheet();
    act(() => {
      ref.current?.close();
    });
    expect(sheet(container).dataset.bottomSheet).toBe("closed");
    cleanup();

    const onClose = vi.fn();
    const nodeView = renderSheet({ title: "Hidrant", content: <p>Fitxa</p>, onClose });
    act(() => {
      nodeView.ref.current?.close();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
