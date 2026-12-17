// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/components/panel/tabModules", () => ({
  loadUsuarisTab: () => Promise.resolve({ UsuarisTab: () => <div>Contingut usuaris</div> }),
  loadConfigTab: () => Promise.resolve({ ConfigTab: () => <div>Contingut ajustos</div> }),
  loadAjudaTab: () => Promise.resolve({ AjudaTab: () => <div>Contingut ajuda</div> }),
}));

import { MesTab } from "./MesTab";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("MesTab", () => {
  it("mostra Usuaris, Ajustos i Ajuda", () => {
    render(<MesTab />);

    expect(screen.getByRole("button", { name: /Usuaris/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Ajustos/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Ajuda/ })).toBeTruthy();
  });

  it("obre un subpanell i torna enrere amb el botó, deixant el focus al botó d'origen", async () => {
    render(<MesTab />);

    const ajustos = screen.getByRole("button", { name: /Ajustos/ });
    fireEvent.click(ajustos);

    expect(await screen.findByText("Contingut ajustos")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Torna a Més" }));

    await waitFor(() => expect(screen.getByRole("button", { name: /Ajustos/ })).toBeTruthy());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Ajustos/ }));
  });

  it("Escape torna a la llista i deixa el focus al botó que havia obert el subpanell", async () => {
    render(<MesTab />);

    const usuaris = screen.getByRole("button", { name: /Usuaris/ });
    fireEvent.click(usuaris);
    expect(await screen.findByText("Contingut usuaris")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => expect(screen.getByRole("button", { name: /Usuaris/ })).toBeTruthy());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Usuaris/ }));
  });

  it("recorda el subpanell obert en tornar a muntar-se", async () => {
    render(<MesTab />);
    fireEvent.click(screen.getByRole("button", { name: /Ajustos/ }));
    expect(await screen.findByText("Contingut ajustos")).toBeTruthy();

    cleanup();
    render(<MesTab />);

    expect(await screen.findByText("Contingut ajustos")).toBeTruthy();
  });
});
