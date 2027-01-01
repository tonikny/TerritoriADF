// @vitest-environment jsdom
//
// Sistema: Usuaris, Ajustos i Ajuda són seccions plegables dins la mateixa
// pàgina (no subpanells amb tornada) i el contingut es carrega en obrir-les.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/components/panel/tabModules", () => ({
  loadUsuarisTab: () => Promise.resolve({ UsuarisTab: () => <div>Contingut usuaris</div> }),
  loadConfigTab: () => Promise.resolve({ ConfigTab: () => <div>Contingut ajustos</div> }),
  loadAjudaTab: () => Promise.resolve({ AjudaTab: () => <div>Contingut ajuda</div> }),
}));

import { SistemaTab } from "./SistemaTab";

afterEach(() => {
  cleanup();
});

describe("SistemaTab", () => {
  it("mostra Usuaris, Ajustos i Ajuda plegats i sense pàgines independents", () => {
    render(<SistemaTab />);

    for (const title of ["Usuaris", "Ajustos", "Ajuda"]) {
      const header = screen.getByRole("button", { name: new RegExp(`^${title}`) });
      expect(header.getAttribute("aria-expanded")).toBe("false");
    }
    expect(screen.queryByText("Contingut usuaris")).toBeNull();
    expect(screen.queryByRole("button", { name: /Torna/ })).toBeNull();
  });

  it("plega i desplega cada secció de manera independent", async () => {
    render(<SistemaTab />);
    const usuaris = screen.getByRole("button", { name: /^Usuaris/ });
    const ajustos = screen.getByRole("button", { name: /^Ajustos/ });

    fireEvent.click(usuaris);
    expect(await screen.findByText("Contingut usuaris")).toBeTruthy();
    expect(usuaris.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(ajustos);
    expect(await screen.findByText("Contingut ajustos")).toBeTruthy();
    expect(screen.getByText("Contingut usuaris")).toBeTruthy();

    fireEvent.click(usuaris);
    expect(screen.queryByText("Contingut usuaris")).toBeNull();
    expect(usuaris.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("Contingut ajustos")).toBeTruthy();
  });
});
