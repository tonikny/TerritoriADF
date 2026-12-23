// @vitest-environment jsdom
//
// Compartició de totes les ADFs: només l'admin amb permís la veu. El valor es
// pinta de seguida (optimista) i, si l'API falla, s'ha de descartar perquè torni
// a manar la dada del servidor.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { SessionUser } from "@territoriadf/contracts/users";
import type { Adf } from "@/contexts/AdfContext";

import { useTrackingShares } from "./useTrackingShares";

const api = vi.hoisted(() => ({ setAdfTrackingSharing: vi.fn(), enableTracking: vi.fn() }));
vi.mock("./api", () => api);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("react-toastify", () => ({ toast }));

const auth = vi.hoisted(() => ({ user: null as SessionUser | null }));
const adfState = vi.hoisted(() => ({ adfs: [] as Adf[], isLoading: false }));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("@/contexts/AdfContext", () => ({ useAdf: () => adfState }));

function makeAdf(id: number, nom: string, tracking_shared: boolean): Adf {
  return {
    id,
    nom,
    osm_relations: [],
    bbox: null,
    center: null,
    tracking_shared,
    federation_id: null,
    created_at: null,
  };
}

function makeUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "u1",
    username: "admin",
    adf_id: null,
    role: "admin",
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
  const { result } = renderHook(() => useTrackingShares(), { wrapper });
  return result;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  auth.user = null;
  adfState.adfs = [];
  adfState.isLoading = false;
});

describe("useTrackingShares", () => {
  it("només l'admin amb permís gestiona totes les ADFs", () => {
    auth.user = makeUser();
    expect(setup().current.canManageAll).toBe(true);
  });

  it("un coordinador no rep la llista encara que sigui de l'ADF", () => {
    auth.user = makeUser({ role: "coordinador", adf_id: 278 });
    expect(setup().current.canManageAll).toBe(false);
  });

  it("l'admin sense el permís no hi pot tocar", () => {
    auth.user = makeUser({ permissions: [] });
    expect(setup().current.canManageAll).toBe(false);
  });

  it("parteix de l'estat de cada ADF", () => {
    auth.user = makeUser();
    adfState.adfs = [makeAdf(278, "Berguedà", true), makeAdf(279, "Osona", false)];

    const result = setup();

    expect(result.current.isShared(adfState.adfs[0] as Adf)).toBe(true);
    expect(result.current.isShared(adfState.adfs[1] as Adf)).toBe(false);
  });

  it("canviar una ADF la marca de seguida i diu el nom", async () => {
    auth.user = makeUser();
    adfState.adfs = [makeAdf(279, "Osona", false)];
    api.setAdfTrackingSharing.mockResolvedValue({ adf_id: 279, tracking_shared: true });

    const result = setup();

    await act(async () => {
      await result.current.toggle(279, true);
    });

    expect(api.setAdfTrackingSharing).toHaveBeenCalledWith(279, true);
    expect(result.current.isShared(adfState.adfs[0] as Adf)).toBe(true);
    expect(result.current.savingId).toBeNull();
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining("Osona"));
  });

  it("si l'API falla, descarta el valor optimista i avisa", async () => {
    auth.user = makeUser();
    adfState.adfs = [makeAdf(279, "Osona", false)];
    api.setAdfTrackingSharing.mockRejectedValue(new Error("xarxa"));

    const result = setup();

    await act(async () => {
      await result.current.toggle(279, true);
    });

    expect(result.current.isShared(adfState.adfs[0] as Adf)).toBe(false);
    expect(result.current.savingId).toBeNull();
    expect(toast.error).toHaveBeenCalled();
  });
});
