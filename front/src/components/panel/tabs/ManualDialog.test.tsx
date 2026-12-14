// @vitest-environment jsdom
//
// El diàleg del manual: les seccions es filtren pel rol, les de gestió surten
// en un quadre amb indicació del rol, la part pública es separa de la de
// voluntari i els enllaços interns obren la secció de destí.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import type { Manual } from "@/utils/manuals";
import { ManualDialog } from "./ManualDialog";

const CONTENT = `# Manual d'ús

Text d'introducció.

---

## 1. Públic {#public}
Text públic.

---

## 2. Voluntari {#voluntari}
<!-- min: voluntari -->
Text voluntari.

---

## 3. Coordinació {#coordinacio}
<!-- min: coordinador -->
Text coordinació amb [enllaç a públic](#public).

---

## 4. Administració {#admin}
<!-- min: admin -->
Text administració.

---
`;

function manual(role: Manual["role"]): Manual {
  return {
    label: "Manual d'ús",
    role,
    loadContent: () => Promise.resolve(CONTENT),
  };
}

const scrollIntoView = vi.fn();

beforeAll(() => {
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    value: scrollIntoView,
  });
});

afterAll(() => {
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
});

afterEach(() => {
  cleanup();
  scrollIntoView.mockClear();
});

describe("ManualDialog", () => {
  it("el públic només veu la part pública i cap etiqueta de rol", async () => {
    render(<ManualDialog manual={manual("public")} onClose={() => {}} />);

    expect(await screen.findByRole("button", { name: /1\. Públic/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /2\. Voluntari/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /3\. Coordinació/ })).toBeNull();
    expect(screen.getByText("Consulta")).toBeTruthy();
    expect(screen.queryByText("Treball de camp")).toBeNull();
    expect(screen.queryByText("Coordinadors")).toBeNull();
    expect(screen.queryByText("Administradors")).toBeNull();
  });

  it("separa la part pública de la de voluntari sense posar-hi cap rol", async () => {
    render(<ManualDialog manual={manual("voluntari")} onClose={() => {}} />);

    expect(await screen.findByRole("button", { name: /2\. Voluntari/ })).toBeTruthy();
    expect(screen.getByText("Consulta")).toBeTruthy();
    expect(screen.getByText("Treball de camp")).toBeTruthy();
    expect(screen.queryByText("Coordinadors")).toBeNull();
    expect(screen.queryByText("Administradors")).toBeNull();
  });

  it("marca les seccions de coordinació amb el rol", async () => {
    render(<ManualDialog manual={manual("coordinador")} onClose={() => {}} />);

    expect(await screen.findByRole("button", { name: /3\. Coordinació/ })).toBeTruthy();
    expect(screen.getByText("Consulta")).toBeTruthy();
    expect(screen.getByText("Treball de camp")).toBeTruthy();
    expect(screen.getByText("Coordinadors")).toBeTruthy();
    expect(screen.queryByText("Administradors")).toBeNull();
  });

  it("marca les seccions d'administració amb el rol", async () => {
    render(<ManualDialog manual={manual("admin")} onClose={() => {}} />);

    expect(await screen.findByRole("button", { name: /4\. Administració/ })).toBeTruthy();
    expect(screen.getByText("Consulta")).toBeTruthy();
    expect(screen.getByText("Treball de camp")).toBeTruthy();
    expect(screen.getByText("Coordinadors")).toBeTruthy();
    expect(screen.getByText("Administradors")).toBeTruthy();
  });

  it("un enllaç intern obre la secció de destí", async () => {
    render(<ManualDialog manual={manual("coordinador")} onClose={() => {}} />);

    fireEvent.click(await screen.findByRole("button", { name: /3\. Coordinació/ }));
    fireEvent.click(await screen.findByRole("link", { name: "enllaç a públic" }));

    await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(screen.getByText("Text públic.")).toBeTruthy();
  });

  it("tanca en clicar el fons", async () => {
    const onClose = vi.fn();
    render(<ManualDialog manual={manual("public")} onClose={onClose} />);

    await screen.findByRole("button", { name: /1\. Públic/ });
    fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("atrapa el focus dins del diàleg i el torna en tancar", async () => {
    const opener = document.createElement("button");
    opener.textContent = "Obre el manual";
    document.body.append(opener);
    opener.focus();

    const { unmount } = render(<ManualDialog manual={manual("public")} onClose={() => {}} />);
    await screen.findByRole("button", { name: /1\. Públic/ });

    const close = screen.getByRole("button", { name: "Tanca el manual" });
    expect(document.activeElement).toBe(close);

    const dialog = screen.getByRole("dialog");
    const focusables = dialog.querySelectorAll<HTMLElement>("button");
    const last = focusables[focusables.length - 1]!;
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it("tanca amb Escape", async () => {
    const onClose = vi.fn();
    render(<ManualDialog manual={manual("public")} onClose={onClose} />);

    await screen.findByRole("button", { name: /1\. Públic/ });
    fireEvent.keyDown(document, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
