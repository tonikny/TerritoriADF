// @vitest-environment jsdom
//
// Alta, edició i esborrat de l'ADF activa. Aquí viuen les validacions que el
// formulari no fa (nom, relacions, número) i la decisió de recalcular límits
// només quan canvien les relacions. Un error aquí deixa una ADF sense frontera.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { FormEvent } from "react";
import type { Permission } from "@territoriadf/contracts/permissions";
import type { SessionUser } from "@territoriadf/contracts/users";
import type { Adf } from "@/contexts/AdfContext";

import { useAdfDraft } from "./useAdfDraft";

const mutations = vi.hoisted(() => ({
  create: { mutateAsync: vi.fn(), isPending: false },
  update: { mutateAsync: vi.fn(), isPending: false },
  remove: { mutateAsync: vi.fn(), isPending: false },
  recalculate: { mutateAsync: vi.fn(), isPending: false },
}));
vi.mock("./mutations", () => ({ useAdfMutations: () => mutations }));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}));
vi.mock("react-toastify", () => ({ toast }));
vi.mock("@/utils/log", () => ({ logError: vi.fn() }));

const auth = vi.hoisted(() => ({ user: null as SessionUser | null }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));

const adfState = vi.hoisted(() => ({
  adfs: [] as Adf[],
  activeAdf: null as Adf | null,
  setActiveAdf: vi.fn(),
  refreshAdfs: vi.fn(),
  boundaryGeojson: null as string | null,
}));
vi.mock("@/contexts/AdfContext", () => ({ useAdf: () => adfState }));

function makeAdf(overrides: Partial<Adf> = {}): Adf {
  return {
    id: 278,
    nom: "Berguedà",
    osm_relations: ["R345695"],
    bbox: null,
    center: null,
    tracking_shared: false,
    federation_id: null,
    created_at: null,
    ...overrides,
  };
}

function makeUser(permissions: Permission[], role: SessionUser["role"] = "admin"): SessionUser {
  return {
    id: "u1",
    username: "admin",
    adf_id: null,
    role,
    federation_id: null,
    federation_nom: null,
    federation_role: null,
    permissions,
    mqtt_enabled: false,
  };
}

const submitEvent = { preventDefault: vi.fn() } as unknown as FormEvent;

function setup() {
  const { result } = renderHook(() => useAdfDraft());
  return result;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  auth.user = makeUser([]);
  adfState.adfs = [];
  adfState.activeAdf = null;
  adfState.boundaryGeojson = null;
});

describe("useAdfDraft", () => {
  it("obre el formulari buit en mode alta i el plega en cancel·lar", () => {
    const result = setup();

    act(() => result.current.startCreate());
    expect(result.current.draftMode).toBe("create");
    expect(result.current.draft).toEqual({ numero: "", nom: "", relations: "" });

    act(() => result.current.cancelDraft());
    expect(result.current.draft).toBeNull();
  });

  it("en editar omple el número i les relacions de l'ADF", () => {
    const adf = makeAdf({ osm_relations: ["R1", "R2"] });
    const result = setup();

    act(() => result.current.startEdit(adf));

    expect(result.current.draftMode).toBe("edit");
    expect(result.current.draft).toEqual({ numero: "278", nom: "Berguedà", relations: "R1, R2" });
  });

  it("sense nom no crida l'API", async () => {
    const result = setup();
    act(() => result.current.startCreate());

    await act(async () => {
      await result.current.submitDraft(submitEvent);
    });

    expect(toast.error).toHaveBeenCalledWith("El nom de l'ADF és obligatori.");
    expect(mutations.create.mutateAsync).not.toHaveBeenCalled();
  });

  it("sense relacions OSM no crida l'API", async () => {
    const result = setup();
    act(() => result.current.startCreate());
    act(() => result.current.updateDraft({ nom: "Osona", relations: "  " }));

    await act(async () => {
      await result.current.submitDraft(submitEvent);
    });

    expect(toast.error).toHaveBeenCalledWith("Cal almenys una relació OSM (p. ex. R345695).");
    expect(mutations.create.mutateAsync).not.toHaveBeenCalled();
  });

  it("un número fora de 1–999 no es desa mai", async () => {
    const result = setup();
    act(() => result.current.startCreate());
    act(() => result.current.updateDraft({ nom: "Osona", relations: "R1", numero: "0" }));

    await act(async () => {
      await result.current.submitDraft(submitEvent);
    });

    expect(toast.error).toHaveBeenCalledWith("El número d'ADF ha de ser un enter entre 1 i 999.");
    expect(mutations.create.mutateAsync).not.toHaveBeenCalled();
  });

  it("en crear recalcula els límits i activa l'ADF nova", async () => {
    auth.user = makeUser(["sync_osm"]);
    const created = makeAdf();
    const recalculated = makeAdf({ bbox: null, center: null });
    mutations.create.mutateAsync.mockResolvedValue(created);
    mutations.recalculate.mutateAsync.mockResolvedValue(recalculated);
    const result = setup();

    act(() => result.current.startCreate());
    act(() =>
      result.current.updateDraft({
        nom: "  Berguedà  ",
        relations: "345695, R345695",
        numero: "278",
      }),
    );
    await act(async () => {
      await result.current.submitDraft(submitEvent);
    });

    // El text es neteja i la relació repetida (amb i sense R) queda una sola vegada.
    expect(mutations.create.mutateAsync).toHaveBeenCalledWith({
      id: 278,
      nom: "Berguedà",
      osm_relations: ["R345695"],
    });
    expect(toast.success).toHaveBeenCalledWith("ADF 278 creada");
    expect(mutations.recalculate.mutateAsync).toHaveBeenCalledWith(278);
    expect(adfState.setActiveAdf).toHaveBeenCalledWith(recalculated);
    expect(result.current.draft).toBeNull();
  });

  it("editar el nom sense tocar les relacions no recalcula límits", async () => {
    const adf = makeAdf();
    adfState.activeAdf = adf;
    mutations.update.mutateAsync.mockResolvedValue({ ...adf, nom: "Berguedà nou" });
    const result = setup();

    act(() => result.current.startEdit(adf));
    act(() => result.current.updateDraft({ nom: "Berguedà nou" }));
    await act(async () => {
      await result.current.submitDraft(submitEvent);
    });

    expect(mutations.update.mutateAsync).toHaveBeenCalledWith({
      adfId: 278,
      input: { nom: "Berguedà nou", osm_relations: ["R345695"] },
    });
    expect(mutations.recalculate.mutateAsync).not.toHaveBeenCalled();
    expect(adfState.setActiveAdf).toHaveBeenCalledWith({ ...adf, nom: "Berguedà nou" });
    expect(toast.success).toHaveBeenCalledWith("ADF actualitzada");
  });

  it("si canvia una relació, recalcula els límits encara que sigui una edició", async () => {
    const adf = makeAdf();
    adfState.activeAdf = adf;
    mutations.update.mutateAsync.mockResolvedValue(adf);
    mutations.recalculate.mutateAsync.mockResolvedValue(adf);
    const result = setup();

    act(() => result.current.startEdit(adf));
    act(() => result.current.updateDraft({ relations: "R345695, R2" }));
    await act(async () => {
      await result.current.submitDraft(submitEvent);
    });

    expect(mutations.recalculate.mutateAsync).toHaveBeenCalledWith(278);
  });

  it("si l'API falla, deixa l'esborrany obert amb el missatge del servidor", async () => {
    mutations.create.mutateAsync.mockRejectedValue(new Error("Ja existeix"));
    const result = setup();

    act(() => result.current.startCreate());
    act(() => result.current.updateDraft({ nom: "Osona", relations: "R1", numero: "279" }));
    await act(async () => {
      await result.current.submitDraft(submitEvent);
    });

    expect(toast.error).toHaveBeenCalledWith("Ja existeix");
    expect(result.current.draft).not.toBeNull();
  });

  it("esborrar demana confirmació i activa una altra ADF", async () => {
    const first = makeAdf();
    const second = makeAdf({ id: 279, nom: "Osona" });
    adfState.adfs = [first, second];
    adfState.activeAdf = first;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    mutations.remove.mutateAsync.mockResolvedValue(undefined);
    const result = setup();

    await act(async () => {
      await result.current.removeAdf();
    });

    expect(confirm.mock.calls[0]?.[0]).toContain("Aquesta acció no es pot desfer");
    expect(mutations.remove.mutateAsync).toHaveBeenCalledWith(278);
    expect(adfState.setActiveAdf).toHaveBeenCalledWith(second);
    expect(toast.success).toHaveBeenCalledWith("ADF eliminada");
  });

  it("si es cancel·la la confirmació, no s'esborra res", async () => {
    adfState.activeAdf = makeAdf();
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const result = setup();

    await act(async () => {
      await result.current.removeAdf();
    });

    expect(mutations.remove.mutateAsync).not.toHaveBeenCalled();
  });

  it("les portes de rol surten dels permisos, no del rol", () => {
    auth.user = makeUser(["view_osm_link"], "coordinador");
    const result = setup();

    expect(result.current.isAdmin).toBe(false);
    expect(result.current.canSeeOsmRelations).toBe(true);
    expect(result.current.canSeeTrackingSharing).toBe(false);
    expect(result.current.canSyncOsm).toBe(false);
  });

  it("seleccionar una ADF tanca l'esborrany i l'activa", () => {
    const second = makeAdf({ id: 279, nom: "Osona" });
    adfState.adfs = [makeAdf(), second];
    const result = setup();

    act(() => result.current.startCreate());
    act(() => result.current.selectAdf(279));

    expect(result.current.draft).toBeNull();
    expect(adfState.setActiveAdf).toHaveBeenCalledWith(second);
  });
});
