// @vitest-environment jsdom
//
// Portes del subpanell Federació: els membres hi veuen els comunicats, l'admin
// hi veu la gestió i pot triar els comunicats d'una federació, i qui no pertany
// a cap federació rep un avís.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const auth = vi.hoisted(() => ({
  user: null as {
    federation_id: number | null;
    permissions: string[];
    role?: string;
  } | null,
}));

const state = vi.hoisted(() => ({
  federations: [] as Array<{ id: number; nom: string }>,
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("./useFederations", () => ({
  useFederationsAdmin: () => ({ data: state.federations }),
}));
vi.mock("./FederationAnnouncements", () => ({
  FederationAnnouncements: ({
    federationId,
    canManage,
    tone,
  }: {
    federationId: number;
    canManage: boolean;
    tone?: string;
  }) => (
    <div>
      <div>
        Comunicats {federationId} {String(canManage)}
      </div>
      <span data-testid="tone">{tone ?? "cap"}</span>
    </div>
  ),
}));
vi.mock("./FederationsAdmin", () => ({
  FederationsAdmin: () => <div>Gestió de federacions</div>,
}));

import { FederacioTab } from "./FederacioTab";

afterEach(() => {
  cleanup();
  auth.user = null;
  state.federations = [];
});

describe("FederacioTab", () => {
  it("un membre amb rol de federació veu els comunicats i pot gestionar-los", () => {
    auth.user = { federation_id: 1, permissions: ["manage_federation_announcements"] };
    render(<FederacioTab />);

    expect(screen.getByText("Comunicats 1 true")).toBeTruthy();
    expect(screen.queryByText("Gestió de federacions")).toBeNull();
    expect(screen.queryByLabelText("Federació dels comunicats")).toBeNull();
  });

  it("un membre sense rol de federació veu els comunicats només en lectura", () => {
    auth.user = { federation_id: 1, permissions: [] };
    render(<FederacioTab />);

    expect(screen.getByText("Comunicats 1 false")).toBeTruthy();
  });

  it("l'admin hi veu la gestió de federacions i pot triar els comunicats d'una federació", () => {
    state.federations = [
      { id: 1, nom: "Federació del Berguedà" },
      { id: 2, nom: "Federació d'Osona" },
    ];
    auth.user = {
      federation_id: null,
      permissions: ["manage_federations", "manage_federation_announcements"],
    };
    render(<FederacioTab />);

    expect(screen.getByText("Gestió de federacions")).toBeTruthy();
    const select = screen.getByLabelText("Federació dels comunicats") as HTMLSelectElement;
    expect(select.value).toBe("1");
    expect(screen.getByText("Comunicats 1 true")).toBeTruthy();

    fireEvent.change(select, { target: { value: "2" } });
    expect(screen.getByText("Comunicats 2 true")).toBeTruthy();
  });

  it("l'admin que ja és en una federació també pot triar els comunicats", () => {
    state.federations = [
      { id: 1, nom: "Federació del Berguedà" },
      { id: 2, nom: "Federació d'Osona" },
    ];
    auth.user = {
      federation_id: 2,
      permissions: ["manage_federations", "manage_federation_announcements"],
    };
    render(<FederacioTab />);

    const select = screen.getByLabelText("Federació dels comunicats") as HTMLSelectElement;
    expect(select.value).toBe("1");
    expect(screen.getByText("Comunicats 1 true")).toBeTruthy();
  });

  it("l'admin sense federacions no veu la secció de comunicats", () => {
    auth.user = {
      federation_id: null,
      permissions: ["manage_federations", "manage_federation_announcements"],
    };
    render(<FederacioTab />);

    expect(screen.getByText("Gestió de federacions")).toBeTruthy();
    expect(screen.queryByLabelText("Federació dels comunicats")).toBeNull();
    expect(screen.queryByText(/Comunicats/)).toBeNull();
  });

  it("el to de les accions de comunicats segueix el rol propi i no el rol de federació", () => {
    auth.user = {
      federation_id: 1,
      role: "voluntari",
      permissions: ["manage_federation_announcements"],
    };
    render(<FederacioTab />);
    expect(screen.getByTestId("tone").textContent).toBe("cap");
    cleanup();

    auth.user = {
      federation_id: 1,
      role: "coordinador",
      permissions: ["manage_federation_announcements"],
    };
    render(<FederacioTab />);
    expect(screen.getByTestId("tone").textContent).toBe("coord");
    cleanup();

    state.federations = [{ id: 1, nom: "Federació del Berguedà" }];
    auth.user = {
      federation_id: null,
      role: "admin",
      permissions: ["manage_federations", "manage_federation_announcements"],
    };
    render(<FederacioTab />);
    expect(screen.getByTestId("tone").textContent).toBe("admin");
  });

  it("qui no pertany a cap federació i no és admin rep un avís", () => {
    auth.user = { federation_id: null, permissions: [] };
    render(<FederacioTab />);

    expect(screen.getByText("No pertanys a cap federació.")).toBeTruthy();
    expect(screen.queryByText(/Comunicats/)).toBeNull();
    expect(screen.queryByText("Gestió de federacions")).toBeNull();
  });
});
