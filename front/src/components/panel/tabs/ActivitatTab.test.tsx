// @vitest-environment jsdom
//
// Activitat: Agenda i Federació comparteixen pestanya amb un selector d'àmbit
// que només surt per a qui té federació o és admin. La secció triada es recorda.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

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
  loadAgendaTab: () => Promise.resolve({ AgendaTab: () => <div>Contingut agenda</div> }),
  loadFederacioTab: () => Promise.resolve({ FederacioTab: () => <div>Contingut federació</div> }),
}));

import { ActivitatTab } from "./ActivitatTab";

afterEach(() => {
  cleanup();
  localStorage.clear();
  auth.user = null;
  federationState.unread = 0;
});

describe("ActivitatTab", () => {
  it("sense federació mostra només l'Agenda i cap selector", async () => {
    auth.user = { federation_id: null, permissions: ["view_agenda"] };
    render(<ActivitatTab />);

    expect(await screen.findByText("Contingut agenda")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Activitat" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Federació/ })).toBeNull();
  });

  it("amb federació permet canviar entre Agenda i Federació", async () => {
    auth.user = { federation_id: 1, permissions: ["view_agenda"] };
    render(<ActivitatTab />);

    expect(await screen.findByText("Contingut agenda")).toBeTruthy();
    const agenda = screen.getByRole("button", { name: "Agenda" });
    const federacio = screen.getByRole("button", { name: /^Federació/ });
    expect(agenda.getAttribute("aria-pressed")).toBe("true");
    expect(federacio.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(federacio);
    expect(await screen.findByText("Contingut federació")).toBeTruthy();
    expect(federacio.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("Contingut agenda")).toBeNull();

    fireEvent.click(agenda);
    expect(await screen.findByText("Contingut agenda")).toBeTruthy();
  });

  it("mostra el comptador de comunicats nous al selector Federació", () => {
    federationState.unread = 3;
    auth.user = { federation_id: 1, permissions: [] };
    render(<ActivitatTab />);

    expect(screen.getByLabelText("3 comunicats nous")).toBeTruthy();
  });

  it("l'admin sense federació pròpia també hi veu Federació", async () => {
    auth.user = { federation_id: null, permissions: ["manage_federations"] };
    render(<ActivitatTab />);

    expect(await screen.findByText("Contingut agenda")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Federació/ })).toBeTruthy();
  });

  it("recorda la secció triada en tornar a muntar-se", async () => {
    auth.user = { federation_id: 1, permissions: [] };
    render(<ActivitatTab />);
    fireEvent.click(await screen.findByRole("button", { name: /^Federació/ }));
    expect(await screen.findByText("Contingut federació")).toBeTruthy();

    cleanup();
    render(<ActivitatTab />);

    expect(await screen.findByText("Contingut federació")).toBeTruthy();
  });
});
