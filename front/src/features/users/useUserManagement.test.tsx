// @vitest-environment jsdom
//
// Estat de pantalla d'usuaris quan canvia el visor («veure com»): els
// esborranys oberts (alta, edició, contrasenya, enllaç d'accés) són d'una altra
// vista i no poden quedar-se a la pantalla del rol nou.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { SessionUser } from "@territoriadf/contracts/users";

import { useUserManagement } from "./useUserManagement";

const auth = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: auth.user,
    actualRole: "admin",
    viewRole: null,
    setViewRole: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({
    adfs: [
      { id: 278, nom: "ADF 278" },
      { id: 279, nom: "ADF 279" },
      // ADF nova sense cap usuari: ha de sortir igualment a la gestió.
      { id: 280, nom: "ADF 280" },
    ],
  }),
}));

vi.mock("@/contexts/AppConfigContext", () => ({
  useAppConfig: () => ({ minPasswordLength: 8 }),
}));

vi.mock("./api", () => ({ createAccessLink: vi.fn() }));
vi.mock("@/shared/api/auth", () => ({ changePassword: vi.fn() }));
vi.mock("react-toastify", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const users = vi.hoisted(() => ({
  rows: [
    { id: "a", username: "278/001", adf_id: 278, role: "voluntari", created_at: null },
    { id: "b", username: "279/001", adf_id: 279, role: "voluntari", created_at: null },
  ],
}));

vi.mock("./useUsers", () => ({
  useUsers: () => ({ data: users.rows }),
  useUserMutations: () => ({
    create: { isPending: false },
    update: { isPending: false },
    remove: { isPending: false },
  }),
}));

const ADMIN: SessionUser = {
  id: "u1",
  username: "u1",
  adf_id: null,
  role: "admin",
  permissions: [],
  mqtt_enabled: false,
};

const COORDINADOR: SessionUser = {
  id: "u2",
  username: "278/007",
  adf_id: 278,
  role: "coordinador",
  permissions: [],
  mqtt_enabled: false,
};

afterEach(() => {
  cleanup();
  auth.user = null;
});

describe("useUserManagement en canviar de visor", () => {
  it("descarta els esborranys oberts i només veu l'ADF del rol nou", () => {
    auth.user = ADMIN;
    const { result, rerender } = renderHook(() => useUserManagement());

    const second = users.rows[1];
    if (!second) {
      throw new Error("Cal una segona fila de mostra");
    }

    act(() => result.current.startCreate(279));
    act(() => result.current.startEdit(second));
    expect(result.current.createAdf).toBeNull();

    act(() => result.current.startCreate(279));
    expect(result.current.createAdf).toBe(279);
    expect(result.current.editDraft).toBeNull();

    auth.user = COORDINADOR;
    rerender();

    expect(result.current.createAdf).toBeNull();
    expect(result.current.editDraft).toBeNull();
    expect(result.current.accessLink).toBeNull();
    expect(result.current.pwDraft).toBeNull();
    expect(result.current.expanded).toEqual([]);
    expect(result.current.visibleGroups.map(([adfId]) => adfId)).toEqual([278]);
  });

  it("en passar a la vista pública tanca els esborranys oberts", () => {
    auth.user = ADMIN;
    const { result, rerender } = renderHook(() => useUserManagement());

    act(() => result.current.startCreate(279));
    expect(result.current.createAdf).toBe(279);

    // La vista pública no té usuari efectiu: el visor passa a «anon».
    auth.user = null;
    rerender();

    expect(result.current.createAdf).toBeNull();
    expect(result.current.editDraft).toBeNull();
    expect(result.current.pwDraft).toBeNull();
  });

  it("mostra una ADF nova encara que no tingui cap usuari", () => {
    auth.user = ADMIN;
    const { result } = renderHook(() => useUserManagement());

    const empty = result.current.visibleGroups.find(([adfId]) => adfId === 280);
    expect(empty).toBeDefined();
    expect(empty?.[1]).toEqual([]);
  });
});
