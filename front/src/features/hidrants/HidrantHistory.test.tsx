// @vitest-environment jsdom
//
// L'historial és per a qui té sessió i només es demana en obrir la secció: una
// fitxa oberta no ha de fer una crida per cada hidrant que es mira.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { HidrantHistory } from "./HidrantHistory";

const auth = vi.hoisted(() => ({
  user: { id: "u1", username: "278/001", role: "coordinador" } as {
    id: string;
    username: string;
    role: string;
  } | null,
}));

const adf = vi.hoisted(() => ({
  activeAdf: { id: 278, nom: "ADF 278" } as { id: number; nom: string } | null,
}));

const api = vi.hoisted(() => ({ getHidrantHistory: vi.fn() }));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("@/contexts/AdfContext", () => ({ useAdf: () => ({ activeAdf: adf.activeAdf }) }));
vi.mock("./api", () => ({ getHidrantHistory: api.getHidrantHistory }));

function Wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function renderHistory() {
  return render(
    <Wrapper>
      <HidrantHistory hidrantId="h1" />
    </Wrapper>,
  );
}

afterEach(() => {
  cleanup();
  api.getHidrantHistory.mockReset();
  auth.user = { id: "u1", username: "278/001", role: "coordinador" };
  adf.activeAdf = { id: 278, nom: "ADF 278" };
});

describe("HidrantHistory", () => {
  it("sense sessió no pinta res", () => {
    auth.user = null;
    const { container } = renderHistory();

    expect(container.innerHTML).toBe("");
    expect(api.getHidrantHistory).not.toHaveBeenCalled();
  });

  it("no demana res fins que la secció s'obre", async () => {
    api.getHidrantHistory.mockResolvedValue({ items: [] });
    renderHistory();

    expect(screen.getByText("Historial de revisions")).toBeTruthy();
    expect(api.getHidrantHistory).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Historial de revisions"));

    expect(await screen.findByText("Sense revisions registrades.")).toBeTruthy();
    expect(api.getHidrantHistory).toHaveBeenCalledWith("h1", 278, expect.anything());
  });

  it("pinta l'usuari, la data i els canvis abans i després", async () => {
    api.getHidrantHistory.mockResolvedValue({
      items: [
        {
          id: 7,
          at: "2026-12-10T09:30:00.000Z",
          action: "hidrant.update",
          actor_id: "u1",
          actor_name: "278/001",
          summary: "Hidrant actualitzat: camps del formulari (PENDING_UPDATE)",
          details: {
            changes: [
              { field: "estat", from: "Operatiu", to: "Fora de servei" },
              { field: "sync_status", from: "SYNCED", to: "PENDING_UPDATE" },
            ],
          },
        },
      ],
    });

    renderHistory();
    fireEvent.click(screen.getByText("Historial de revisions"));

    expect(await screen.findByText("Hidrant actualitzat")).toBeTruthy();
    expect(screen.getByText("278/001")).toBeTruthy();
    expect(screen.getByText("Estat: Operatiu → Fora de servei")).toBeTruthy();
    expect(screen.getByText("Sincronització: Sincronitzat → Pendent d'actualitzar")).toBeTruthy();
  });

  it("si la càrrega falla, ho diu", async () => {
    api.getHidrantHistory.mockRejectedValue(new Error("xarxa"));
    renderHistory();

    fireEvent.click(screen.getByText("Historial de revisions"));

    expect(await screen.findByText("No s'ha pogut carregar l'historial.")).toBeTruthy();
  });
});
