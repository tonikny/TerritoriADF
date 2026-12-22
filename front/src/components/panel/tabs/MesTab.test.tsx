// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const auth = vi.hoisted(() => ({
  user: null as { federation_id: number | null; permissions: string[] } | null,
}));

const federationState = vi.hoisted(() => ({ unread: 0 }));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("@/features/federations/useFederations", () => ({
  useMyFederation: () => ({
    data: { federation: null, unread_announcements: federationState.unread },
  }),
}));
vi.mock("@/components/panel/tabModules", () => ({
  loadUsuarisTab: () => Promise.resolve({ UsuarisTab: () => <div>Contingut usuaris</div> }),
  loadFederacioTab: () => Promise.resolve({ FederacioTab: () => <div>Contingut federació</div> }),
  loadConfigTab: () => Promise.resolve({ ConfigTab: () => <div>Contingut ajustos</div> }),
  loadAjudaTab: () => Promise.resolve({ AjudaTab: () => <div>Contingut ajuda</div> }),
}));

import { MesTab } from "./MesTab";

afterEach(() => {
  cleanup();
  localStorage.clear();
  auth.user = null;
  federationState.unread = 0;
});

describe("MesTab", () => {
  it("mostra Usuaris, Ajustos i Ajuda", () => {
    render(<MesTab />);

    expect(screen.getByRole("button", { name: /Usuaris/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Ajustos/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Ajuda/ })).toBeTruthy();
  });

  it("mostra Federació si l'usuari hi pertany, sense esmentar la gestió", async () => {
    auth.user = { federation_id: 1, permissions: ["manage_federation_announcements"] };
    render(<MesTab />);

    const button = screen.getByRole("button", { name: /Federació/ });
    expect(button.textContent).toContain("Comunicats de la federació");
    expect(button.textContent).not.toContain("gestió de federacions");
    fireEvent.click(button);
    expect(await screen.findByText("Contingut federació")).toBeTruthy();
  });

  it("mostra el comptador de comunicats nous a la targeta Federació", () => {
    federationState.unread = 3;
    auth.user = { federation_id: 1, permissions: [] };
    render(<MesTab />);

    expect(screen.getByLabelText("3 comunicats nous")).toBeTruthy();
  });

  it("mostra Federació a l'admin encara que no tingui federació pròpia", () => {
    auth.user = { federation_id: null, permissions: ["manage_federations"] };
    render(<MesTab />);

    const button = screen.getByRole("button", { name: /Federació/ });
    expect(button.textContent).toContain("Comunicats i gestió de federacions");
  });

  it("amaga Federació si l'usuari no té federació ni pot gestionar-ne", () => {
    auth.user = { federation_id: null, permissions: ["view_agenda"] };
    render(<MesTab />);

    expect(screen.queryByRole("button", { name: /Federació/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Usuaris/ })).toBeTruthy();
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
