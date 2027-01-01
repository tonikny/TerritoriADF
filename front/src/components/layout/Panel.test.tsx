// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { storageKey } from "@/utils/storageKeys";

import { Panel } from "./Panel";
import type { PanelTab } from "./types";

const media = vi.hoisted(() => ({ wide: true }));

vi.mock("@/shared/hooks/useMediaQuery", () => ({
  useMediaQuery: () => media.wide,
}));
vi.mock("@/hooks/useAdfHintVisible", () => ({ useAdfHintVisible: () => false }));

const TABS: PanelTab[] = [
  { id: "mapa", label: "ADF", content: <p>Contingut mapa</p> },
  { id: "activitat", label: "Activitat", content: <p>Contingut activitat</p> },
  { id: "sistema", label: "Sistema", content: <p>Contingut sistema</p> },
];

function renderPanel(node: Parameters<typeof Panel>[0]["node"] = null) {
  return render(<Panel map={<p>Mapa</p>} tabs={TABS} node={node} />);
}

beforeEach(() => {
  media.wide = true;
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("Panel", () => {
  it("migra la pestanya antiga agenda a Activitat", () => {
    localStorage.setItem(storageKey("active_tab"), JSON.stringify("agenda"));
    renderPanel();

    expect(screen.getByText("Contingut activitat")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Activitat" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("migra les pestanyes antigues de Més a Sistema", () => {
    localStorage.setItem(storageKey("active_tab"), JSON.stringify("mes"));
    renderPanel();

    expect(screen.getByText("Contingut sistema")).toBeTruthy();
  });

  it("si la pestanya desada no existeix, obre la primera", () => {
    localStorage.setItem(storageKey("active_tab"), JSON.stringify("inexistent"));
    renderPanel();

    expect(screen.getByText("Contingut mapa")).toBeTruthy();
  });

  it("amb un node obert mostra la seva capçalera i el seu contingut", () => {
    renderPanel({ title: "Hidrant 278/001", content: <p>Fitxa del node</p>, onClose: vi.fn() });

    expect(screen.getByText("Hidrant 278/001")).toBeTruthy();
    expect(screen.getByText("Fitxa del node")).toBeTruthy();
  });

  it("en pantalla estreta munta el full inferior en lloc del lateral", () => {
    media.wide = false;
    const { container } = renderPanel();

    expect(container.querySelector("[data-bottom-sheet]")).toBeTruthy();
  });
});
