// @vitest-environment jsdom
//
// Gestió d'usuaris: l'`username` que rep la persona, el rol, la contrasenya
// pròpia i l'esborrat. Els formularis ja estan provats; aquí es prova el hook
// que decideix què s'envia i què es diu quan falla.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { FormEvent } from "react";
import type { ManagedUser, SessionUser } from "@territoriadf/contracts/users";

import { useUserManagement } from "./useUserManagement";

const mutations = vi.hoisted(() => ({
  create: { mutateAsync: vi.fn(), isPending: false },
  update: { mutateAsync: vi.fn(), isPending: false },
  remove: { mutateAsync: vi.fn(), isPending: false },
}));

const rows = vi.hoisted(() => ({ value: [] as ManagedUser[] }));
vi.mock("./useUsers", () => ({
  useUsers: () => ({ data: rows.value }),
  useUserMutations: () => mutations,
}));

const api = vi.hoisted(() => ({ createAccessLink: vi.fn() }));
vi.mock("./api", () => api);

const authApi = vi.hoisted(() => ({ changePassword: vi.fn() }));
vi.mock("@/shared/api/auth", () => authApi);

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}));
vi.mock("react-toastify", () => ({ toast }));

const auth = vi.hoisted(() => ({ user: null as SessionUser | null }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: auth.user,
    actualUser: auth.user,
    actualRole: auth.user?.role ?? null,
    viewRole: null,
    setViewRole: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({
    adfs: [
      { id: 278, nom: "Berguedà" },
      { id: 279, nom: "Osona" },
      // ADF nova sense cap usuari: ha de sortir igualment a la gestió.
      { id: 280, nom: "Calaf" },
    ],
    isLoading: false,
  }),
}));
vi.mock("@/contexts/AppConfigContext", () => ({ useAppConfig: () => ({ minPasswordLength: 12 }) }));

function makeUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "u1",
    username: "278/GI/001",
    adf_id: 278,
    role: "coordinador",
    federation_id: null,
    federation_nom: null,
    federation_role: null,
    permissions: [],
    mqtt_enabled: false,
    ...overrides,
  };
}

const submitEvent = { preventDefault: vi.fn() } as unknown as FormEvent;

function setup() {
  const { result } = renderHook(() => useUserManagement());
  return result;
}

const ROW: ManagedUser = {
  id: "a",
  username: "278/001",
  adf_id: 278,
  role: "voluntari",
  federation_nom: null,
  created_at: null,
};

const ROW_279: ManagedUser = {
  id: "b",
  username: "279/001",
  adf_id: 279,
  role: "voluntari",
  federation_nom: null,
  created_at: null,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  auth.user = null;
  rows.value = [];
});

describe("useUserManagement", () => {
  it("el voluntari no pot gestionar usuaris i el coordinador sí", () => {
    auth.user = makeUser({ role: "voluntari" });
    expect(setup().current.canManage).toBe(false);
    cleanup();

    auth.user = makeUser();
    expect(setup().current.canManage).toBe(true);
  });

  it("en crear un usuari construeix l'usuari amb el GI i el rol triat", async () => {
    auth.user = makeUser();
    mutations.create.mutateAsync.mockResolvedValue({});
    const result = setup();

    act(() => result.current.startCreate(279));
    act(() => result.current.updateCreateDraft({ numero: "1", gi: true, role: "voluntari" }));
    await act(async () => {
      await result.current.submitCreate(submitEvent);
    });

    expect(mutations.create.mutateAsync).toHaveBeenCalledWith({
      username: "279/GI/001",
      role: "voluntari",
    });
    expect(toast.success).toHaveBeenCalledWith("Usuari 279/GI/001 creat");
    expect(result.current.createAdf).toBeNull();
  });

  it("si el servidor retorna l'enllaç d'accés, es queda a la vista", async () => {
    auth.user = makeUser();
    mutations.create.mutateAsync.mockResolvedValue({
      access_url: "https://exemple/acces",
      access_expires_at: "2026-01-02T00:00:00.000Z",
    });
    const result = setup();

    act(() => result.current.startCreate(278));
    act(() => result.current.updateCreateDraft({ numero: "2" }));
    await act(async () => {
      await result.current.submitCreate(submitEvent);
    });

    expect(result.current.accessLink).toEqual({
      username: "278/002",
      url: "https://exemple/acces",
      expires_at: "2026-01-02T00:00:00.000Z",
    });
  });

  it("si l'alta falla, diu el motiu del servidor i no tanca el formulari", async () => {
    auth.user = makeUser();
    mutations.create.mutateAsync.mockRejectedValue(new Error("L'usuari ja existeix"));
    const result = setup();

    act(() => result.current.startCreate(278));
    act(() => result.current.updateCreateDraft({ numero: "1" }));
    await act(async () => {
      await result.current.submitCreate(submitEvent);
    });

    expect(toast.error).toHaveBeenCalledWith("L'usuari ja existeix");
    expect(result.current.createAdf).toBe(278);
  });

  it("l'edició desa el número i el rol de la fila triada", async () => {
    auth.user = makeUser();
    rows.value = [ROW];
    mutations.update.mutateAsync.mockResolvedValue({});
    const result = setup();

    act(() => result.current.startEdit(ROW));
    expect(result.current.editDraft?.numero).toBe("001");
    act(() => result.current.updateEditDraft({ role: "coordinador" }));
    await act(async () => {
      await result.current.submitEdit(submitEvent);
    });

    expect(mutations.update.mutateAsync).toHaveBeenCalledWith({
      id: "a",
      input: { username: "278/001", role: "coordinador" },
    });
    expect(toast.success).toHaveBeenCalledWith("Usuari actualitzat");
  });

  it("si la fila ja no és a la llista, no envia una edició a cegues", async () => {
    auth.user = makeUser();
    rows.value = [];
    const result = setup();

    act(() => result.current.startEdit(ROW));
    await act(async () => {
      await result.current.submitEdit(submitEvent);
    });

    expect(mutations.update.mutateAsync).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Usuari no trobat a la llista");
  });

  it("no canvia la contrasenya si les dues noves no coincideixen", async () => {
    auth.user = makeUser();
    const result = setup();

    act(() => result.current.startSelfEdit());
    act(() =>
      result.current.updatePasswordDraft({
        current: "vella",
        next: "nova-segura-1",
        repeat: "nova-segura-2",
      }),
    );
    await act(async () => {
      await result.current.submitPassword(submitEvent);
    });

    expect(authApi.changePassword).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Les contrasenyes noves no coincideixen.");
  });

  it("canvia la contrasenya amb els noms que espera l'API", async () => {
    auth.user = makeUser();
    authApi.changePassword.mockResolvedValue(undefined);
    const result = setup();

    act(() => result.current.startSelfEdit());
    act(() =>
      result.current.updatePasswordDraft({
        current: "vella",
        next: "nova-segura-1",
        repeat: "nova-segura-1",
      }),
    );
    await act(async () => {
      await result.current.submitPassword(submitEvent);
    });

    expect(authApi.changePassword).toHaveBeenCalledWith({
      currentPassword: "vella",
      newPassword: "nova-segura-1",
    });
    expect(toast.success).toHaveBeenCalledWith("Contrasenya actualitzada");
    expect(result.current.pwDraft).toBeNull();
    expect(result.current.pwSubmitting).toBe(false);
  });

  it("genera l'enllaç d'un sol ús d'un usuari", async () => {
    auth.user = makeUser();
    api.createAccessLink.mockResolvedValue({
      username: "278/001",
      access_url: "https://exemple/acces",
      access_expires_at: "2026-01-02T00:00:00.000Z",
    });
    const result = setup();

    await act(async () => {
      await result.current.generateAccessLink(ROW);
    });

    expect(api.createAccessLink).toHaveBeenCalledWith("a");
    expect(result.current.accessLink?.url).toBe("https://exemple/acces");
  });

  it("copiar l'enllaç avisa si el navegador no deixa fer-ho", async () => {
    auth.user = makeUser();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error("permís")) },
    });
    const result = setup();

    await act(async () => {
      await result.current.copyLink("https://exemple/acces");
    });

    expect(toast.error).toHaveBeenCalledWith("No s'ha pogut copiar; selecciona'l a mà");
  });

  it("esborrar demana confirmació i només crida l'API si s'accepta", async () => {
    auth.user = makeUser();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    mutations.remove.mutateAsync.mockResolvedValue(undefined);
    const result = setup();

    await act(async () => {
      await result.current.del(ROW);
    });
    expect(mutations.remove.mutateAsync).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    await act(async () => {
      await result.current.del(ROW);
    });

    expect(mutations.remove.mutateAsync).toHaveBeenCalledWith("a");
    expect(toast.success).toHaveBeenCalledWith("Usuari eliminat");
  });

  // En canviar de visor («veure com»), els esborranys oberts són d'una altra
  // vista: un formulari obert a l'ADF que veia l'admin no pot quedar-se a la
  // pantalla del rol nou.
  it("en canviar de visor descarta els esborranys i només veu l'ADF del rol nou", () => {
    auth.user = makeUser({ role: "admin", adf_id: null, permissions: [] });
    rows.value = [ROW, ROW_279];
    const { result, rerender } = renderHook(() => useUserManagement());

    act(() => result.current.startCreate(279));
    act(() => result.current.startEdit(ROW_279));
    expect(result.current.createAdf).toBeNull();

    act(() => result.current.startCreate(279));
    expect(result.current.createAdf).toBe(279);
    expect(result.current.editDraft).toBeNull();

    auth.user = makeUser({ role: "coordinador", adf_id: 278, permissions: [] });
    rerender();

    expect(result.current.createAdf).toBeNull();
    expect(result.current.editDraft).toBeNull();
    expect(result.current.accessLink).toBeNull();
    expect(result.current.pwDraft).toBeNull();
    expect(result.current.expanded).toEqual([]);
    expect(result.current.visibleGroups.map(([adfId]) => adfId)).toEqual([278]);
  });

  it("en passar a la vista pública tanca els esborranys oberts", () => {
    auth.user = makeUser({ role: "admin", adf_id: null, permissions: [] });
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
    auth.user = makeUser({ role: "admin", adf_id: null, permissions: [] });
    const { result } = renderHook(() => useUserManagement());

    const empty = result.current.visibleGroups.find(([adfId]) => adfId === 280);
    expect(empty).toBeDefined();
    expect(empty?.[1]).toEqual([]);
  });
});
