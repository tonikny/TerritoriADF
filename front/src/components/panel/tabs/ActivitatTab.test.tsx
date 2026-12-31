// @vitest-environment jsdom
//
// Activitat: Agenda, Tasques i Comunicats federació són tres apartats plegables
// de la mateixa jerarquia dins la mateixa pàgina, sense selector d'àmbit.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { storageKey } from "@/utils/storageKeys";

const auth = vi.hoisted(() => ({
  user: null as { federation_id: number | null; permissions: string[] } | null,
}));

const federationState = vi.hoisted(() => ({ unread: 0 }));
const agendaState = vi.hoisted(() => ({ upcoming: 0, tasks: 0 }));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("@/contexts/AdfContext", () => ({ useAdf: () => ({ activeAdf: { id: 278 } }) }));
vi.mock("@/features/agenda/useAgenda", () => ({
  useAgenda: () => ({
    events: Array.from({ length: agendaState.upcoming }),
    loading: false,
    error: null,
  }),
}));
vi.mock("@/features/agenda/useAgendaTasks", () => ({
  useAgendaTasks: () => ({
    tasks: Array.from({ length: agendaState.tasks }),
    loading: false,
    error: null,
  }),
}));
vi.mock("@/features/federations/useFederations", () => ({
  useMyFederation: () => ({
    data: { federation: null, unread_announcements: federationState.unread },
  }),
}));
vi.mock("@/components/panel/tabModules", () => ({
  loadAgendaTab: () => Promise.resolve({ AgendaTab: () => <div>Contingut agenda</div> }),
  loadTasquesTab: () => Promise.resolve({ TasquesTab: () => <div>Contingut tasques</div> }),
  loadFederacioTab: () => Promise.resolve({ FederacioTab: () => <div>Contingut federació</div> }),
}));

import { ActivitatTab } from "./ActivitatTab";

afterEach(() => {
  cleanup();
  localStorage.clear();
  auth.user = null;
  federationState.unread = 0;
  agendaState.upcoming = 0;
  agendaState.tasks = 0;
});

describe("ActivitatTab", () => {
  it("sense federació mostra Agenda i Tasques, sense Comunicats federació", async () => {
    auth.user = { federation_id: null, permissions: ["view_agenda"] };
    render(<ActivitatTab />);

    expect(screen.getByRole("heading", { name: "Activitat" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Agenda/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Tasques/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Comunicats federació/ })).toBeNull();
    expect(screen.queryByText("Contingut agenda")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^Agenda/ }));
    expect(await screen.findByText("Contingut agenda")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Tasques/ }));
    expect(await screen.findByText("Contingut tasques")).toBeTruthy();
  });

  it("amb federació mostra els tres apartats i carrega cada contingut en obrir-lo", async () => {
    auth.user = { federation_id: 1, permissions: ["view_agenda"] };
    render(<ActivitatTab />);

    const agenda = screen.getByRole("button", { name: /^Agenda/ });
    const tasques = screen.getByRole("button", { name: /^Tasques/ });
    const comunicats = screen.getByRole("button", { name: /^Comunicats federació/ });
    expect(agenda.getAttribute("aria-expanded")).toBe("false");
    expect(tasques.getAttribute("aria-expanded")).toBe("false");
    expect(comunicats.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(comunicats);
    expect(await screen.findByText("Contingut federació")).toBeTruthy();
    expect(screen.queryByText("Contingut agenda")).toBeNull();
  });

  it("mostra els comptadors d'activitats properes, tasques i comunicats no llegits", () => {
    agendaState.upcoming = 2;
    agendaState.tasks = 4;
    federationState.unread = 3;
    auth.user = { federation_id: 1, permissions: [] };
    render(<ActivitatTab />);

    expect(screen.getByRole("button", { name: /^Agenda\s*2/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Tasques\s*4/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Comunicats federació.*3/ })).toBeTruthy();
  });

  it("amaga els comptadors quan no hi ha res", () => {
    auth.user = { federation_id: 1, permissions: [] };
    render(<ActivitatTab />);

    expect(screen.getByRole("button", { name: "Agenda" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tasques" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Comunicats federació" })).toBeTruthy();
  });

  it("l'admin sense federació pròpia també veu Comunicats federació", async () => {
    auth.user = { federation_id: null, permissions: ["manage_federations"] };
    render(<ActivitatTab />);

    fireEvent.click(screen.getByRole("button", { name: /^Comunicats federació/ }));
    expect(await screen.findByText("Contingut federació")).toBeTruthy();
  });

  it("obre Comunicats federació quan hi ha un comunicat enllaçat des de Telegram", async () => {
    localStorage.setItem(storageKey("activitat_seccio"), JSON.stringify("federacio"));
    auth.user = { federation_id: 1, permissions: [] };
    render(<ActivitatTab />);

    expect(await screen.findByText("Contingut federació")).toBeTruthy();
  });
});
