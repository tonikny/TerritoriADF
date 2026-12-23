// @vitest-environment jsdom
//
// Compartició de les posicions de l'ADF activa. Aquí viu la porta: només qui té
// el permís i és de l'ADF (o és admin) pot canviar-ho. El test prova la regla i
// el camí optimista: si l'API falla, la casella ha de tornar enrere.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { SessionUser } from "@territoriadf/contracts/users";
import type { Adf } from "@/contexts/AdfContext";

import { useTrackingShare } from "./useTrackingShare";

const api = vi.hoisted(() => ({ setAdfTrackingSharing: vi.fn(), enableTracking: vi.fn() }));
vi.mock("./api", () => api);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("react-toastify", () => ({ toast }));

const auth = vi.hoisted(() => ({ user: null as SessionUser | null }));
const adfState = vi.hoisted(() => ({ activeAdf: null as Adf | null }));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("@/contexts/AdfContext", () => ({ useAdf: () => ({ activeAdf: adfState.activeAdf }) }));

function makeAdf(overrides: Partial<Adf> = {}): Adf {
  return {
    id: 278,
    nom: "Berguedà",
    osm_relations: [],
    bbox: null,
    center: null,
    tracking_shared: false,
    federation_id: null,
    created_at: null,
    ...overrides,
  };
}

function makeUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "u1",
    username: "278/GI/001",
    adf_id: 278,
    role: "coordinador",
    federation_id: null,
    federation_nom: null,
    federation_role: null,
    permissions: ["manage_own_adf_sharing"],
    mqtt_enabled: false,
    ...overrides,
  };
}

function setup() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useTrackingShare(), { wrapper });
  return result;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  auth.user = null;
  adfState.activeAdf = null;
});

describe("useTrackingShare", () => {
  it("el coordinador de la mateixa ADF pot canviar la compartició", () => {
    auth.user = makeUser();
    adfState.activeAdf = makeAdf();

    const result = setup();

    expect(result.current.canToggle).toBe(true);
    expect(result.current.shared).toBe(false);
  });

  it("un coordinador d'una altra ADF no hi pot tocar", () => {
    auth.user = makeUser({ adf_id: 279 });
    adfState.activeAdf = makeAdf();

    expect(setup().current.canToggle).toBe(false);
  });

  it("sense el permís no hi ha porta, ni tan sols per a l'admin", () => {
    auth.user = makeUser({ role: "admin", adf_id: null, permissions: [] });
    adfState.activeAdf = makeAdf();

    expect(setup().current.canToggle).toBe(false);
  });

  it("sense ADF activa no es pot canviar res", () => {
    auth.user = makeUser();
    adfState.activeAdf = null;

    const result = setup();

    expect(result.current.canToggle).toBe(false);
    void act(() => {
      void result.current.toggle(true);
    });
    expect(api.setAdfTrackingSharing).not.toHaveBeenCalled();
  });

  it("en activar-ho crida l'API de l'ADF i ho diu", async () => {
    auth.user = makeUser();
    adfState.activeAdf = makeAdf();
    api.setAdfTrackingSharing.mockResolvedValue({ adf_id: 278, tracking_shared: true });

    const result = setup();

    await act(async () => {
      await result.current.toggle(true);
    });

    expect(api.setAdfTrackingSharing).toHaveBeenCalledWith(278, true);
    expect(result.current.shared).toBe(true);
    expect(result.current.saving).toBe(false);
    expect(toast.success).toHaveBeenCalledWith("Seguiment compartit amb totes les ADFs");
  });

  it("en desactivar-ho també ho diu", async () => {
    auth.user = makeUser();
    adfState.activeAdf = makeAdf({ tracking_shared: true });
    api.setAdfTrackingSharing.mockResolvedValue({ adf_id: 278, tracking_shared: false });

    const result = setup();

    await act(async () => {
      await result.current.toggle(false);
    });

    expect(api.setAdfTrackingSharing).toHaveBeenCalledWith(278, false);
    expect(toast.success).toHaveBeenCalledWith("Seguiment privat de l'ADF");
  });

  it("si l'API falla, la casella torna enrere i avisa", async () => {
    auth.user = makeUser();
    adfState.activeAdf = makeAdf();
    api.setAdfTrackingSharing.mockRejectedValue(new Error("403"));

    const result = setup();

    await act(async () => {
      await result.current.toggle(true);
    });

    expect(result.current.shared).toBe(false);
    expect(result.current.saving).toBe(false);
    expect(toast.error).toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
