// @vitest-environment jsdom
//
// Accions del panell d'OSM: són les úniques que publiquen o desfan dades reals.
// El test comprova els dos costats de cada acció destructiva: la confirmació
// prèvia (si es diu que no, no es crida res) i el missatge que es dedueix de la
// resposta del servidor, no de l'estat local.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { OsmSyncStats } from "@territoriadf/contracts/osm";
import type { SyncJob } from "@territoriadf/contracts/sync";

import { useOsmActions } from "./useOsmActions";

const mutations = vi.hoisted(() => ({
  push: { mutateAsync: vi.fn(), isPending: false },
  discard: { mutateAsync: vi.fn(), isPending: false },
  pull: { mutateAsync: vi.fn(), isPending: false },
  purge: { mutateAsync: vi.fn(), isPending: false },
  pullSync: { mutateAsync: vi.fn(), isPending: false },
  refresh: vi.fn(),
  isPending: false,
}));

vi.mock("./mutations", () => ({ useOsmMutations: () => mutations }));

const api = vi.hoisted(() => ({
  getActiveOsmPush: vi.fn(),
  followOsmPush: vi.fn(),
}));
vi.mock("./api", () => api);
vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({ activeAdf: { id: 278, nom: "Berguedà" } }),
}));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}));
vi.mock("react-toastify", () => ({ toast }));

function stats(overrides: Partial<OsmSyncStats> = {}): OsmSyncStats {
  return {
    total_pending: 0,
    PENDING_CREATE: 0,
    PENDING_UPDATE: 0,
    PENDING_DELETE: 0,
    CONFLICT: 0,
    ...overrides,
  } as OsmSyncStats;
}

function setup() {
  const { result } = renderHook(() => useOsmActions());
  return result;
}

beforeEach(() => {
  // Per defecte no hi ha cap push en curs en obrir el panell.
  api.getActiveOsmPush.mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("useOsmActions", () => {
  it("sense selecció no puja res", async () => {
    const result = setup();

    await act(async () => {
      await result.current.pushSelected([]);
    });

    expect(mutations.push.mutateAsync).not.toHaveBeenCalled();
  });

  it("puja la selecció i tradueix la resposta a missatges", async () => {
    mutations.push.mutateAsync.mockResolvedValue({
      synced: 2,
      conflicts: 1,
      errors: 1,
      reviewed: 3,
    });
    const onDone = vi.fn();
    const result = setup();

    await act(async () => {
      await result.current.pushSelected(["h1", "h2"], onDone);
    });

    expect(mutations.push.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ ids: ["h1", "h2"] }),
    );
    expect(toast.success).toHaveBeenCalledWith("2 hidrants pujats");
    expect(toast.warning).toHaveBeenCalledWith("1 conflictes");
    expect(toast.error).toHaveBeenCalledWith("1 errors");
    expect(toast.info).toHaveBeenCalledWith("3 per revisar");
    expect(onDone).toHaveBeenCalled();
  });

  it("en obrir amb un push en curs en reprèn el seguiment i en diu el resultat", async () => {
    const job: SyncJob = {
      id: "job-1",
      kind: "osm_push",
      status: "running",
      adfId: 278,
      ids: ["h1", "h2"],
      requestedBy: "u1",
      progress: { total: 2, processed: 1, synced: 1, conflicts: 0, errors: 0, reviewed: 0 },
      result: null,
      error: null,
      createdAt: "2026-12-11T10:00:00.000Z",
      startedAt: "2026-12-11T10:00:01.000Z",
      finishedAt: null,
    };
    api.getActiveOsmPush.mockResolvedValue(job);
    api.followOsmPush.mockResolvedValue({ synced: 2, conflicts: 0, errors: 0, reviewed: 0 });

    const result = setup();
    await act(async () => {
      await Promise.resolve();
    });

    expect(api.followOsmPush).toHaveBeenCalledWith(
      "job-1",
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(toast.success).toHaveBeenCalledWith("2 hidrants pujats");
    expect(mutations.refresh).toHaveBeenCalled();
    expect(result.current.pushProgress).toBeNull();
  });

  it("en desmuntar el panell avorta el seguiment del push", async () => {
    const job: SyncJob = {
      id: "job-1",
      kind: "osm_push",
      status: "running",
      adfId: 278,
      ids: ["h1"],
      requestedBy: "u1",
      progress: { total: 1, processed: 0, synced: 0, conflicts: 0, errors: 0, reviewed: 0 },
      result: null,
      error: null,
      createdAt: "2026-12-11T10:00:00.000Z",
      startedAt: "2026-12-11T10:00:01.000Z",
      finishedAt: null,
    };
    api.getActiveOsmPush.mockResolvedValue(job);
    // El seguiment només s'acaba quan el senyal s'avorta, com al codi real.
    api.followOsmPush.mockImplementation(
      (_id: string, _onProgress: unknown, signal: AbortSignal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new DOMException("aturat", "AbortError")));
        }),
    );

    const { unmount } = renderHook(() => useOsmActions());
    await act(async () => {
      await Promise.resolve();
    });

    const signal = api.followOsmPush.mock.calls[0]?.[2] as AbortSignal;
    expect(signal.aborted).toBe(false);

    await act(async () => {
      unmount();
      await Promise.resolve();
    });

    expect(signal.aborted).toBe(true);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("si el push falla, avisa i no dona la feina per feta", async () => {
    mutations.push.mutateAsync.mockRejectedValue(new Error("502"));
    const onDone = vi.fn();
    const result = setup();

    await act(async () => {
      await result.current.pushSelected(["h1"], onDone);
    });

    expect(toast.error).toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("descartar demana confirmació i no crida res si es diu que no", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const result = setup();

    await act(async () => {
      await result.current.discardSelected(["h1"]);
    });

    expect(confirm).toHaveBeenCalledWith("Descartar 1 canvis seleccionats?");
    expect(mutations.discard.mutateAsync).not.toHaveBeenCalled();
  });

  it("descartar diu quants s'han descartat i quants s'han esborrat", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mutations.discard.mutateAsync.mockResolvedValue({ discarded: 1, deleted: 2 });
    const result = setup();

    await act(async () => {
      await result.current.discardSelected(["h1", "h2", "h3"]);
    });

    expect(toast.success).toHaveBeenCalledWith("1 descartats, 2 esborrats");
  });

  it("baixar d'OSM sense canvis locals no demana confirmació", async () => {
    const confirm = vi.spyOn(window, "confirm");
    mutations.pullSync.mutateAsync.mockResolvedValue({ success: true, message: "Baixat" });
    const result = setup();

    await act(async () => {
      await result.current.pullSync(stats());
    });

    expect(confirm).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Baixat");
  });

  it("amb canvis locals avisa de què es mantindrà i deixa cancel·lar", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const result = setup();

    await act(async () => {
      await result.current.pullSync(
        stats({ total_pending: 3, PENDING_CREATE: 1, PENDING_UPDATE: 1, CONFLICT: 1 }),
      );
    });

    const message = confirm.mock.calls[0]?.[0] ?? "";
    expect(message).toContain("1 nous locals (es mantindran)");
    expect(message).toContain("1 edicions pendents (es mantindran)");
    expect(message).toContain("1 conflictes (es mantindran)");
    expect(mutations.pullSync.mutateAsync).not.toHaveBeenCalled();
  });

  it("baixar d'OSM amb error del servidor ensenya el missatge del servidor", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mutations.pullSync.mutateAsync.mockResolvedValue({ success: false, message: "Timeout d'OSM" });
    const result = setup();

    await act(async () => {
      await result.current.pullSync(stats());
    });

    expect(toast.error).toHaveBeenCalledWith("Timeout d'OSM");
  });

  it("pujar un sol hidrant diu el resultat concret", async () => {
    mutations.push.mutateAsync.mockResolvedValue({
      synced: 1,
      conflicts: 0,
      errors: 0,
      reviewed: 0,
    });
    const result = setup();

    await act(async () => {
      await result.current.pushOne("h1");
    });

    expect(mutations.push.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ ids: ["h1"] }),
    );
    expect(toast.success).toHaveBeenCalledWith("Pujat a OSM");
  });

  it("descartar un hidrant nou avisa que s'esborra de la BD", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    mutations.discard.mutateAsync.mockResolvedValue({ discarded: 1, deleted: 0 });
    const result = setup();

    await act(async () => {
      await result.current.discardOne("h1", "PENDING_CREATE", "Carrer Major, 3");
    });

    expect(confirm).toHaveBeenCalledWith('Esborrar "Carrer Major, 3" de la base de dades?');
    expect(toast.success).toHaveBeenCalledWith("Descartat");
  });

  it("descartar una edició avisa que es perd el canvi local", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const result = setup();

    await act(async () => {
      await result.current.discardOne("h1", "PENDING_UPDATE", "Carrer Major, 3");
    });

    expect(confirm.mock.calls[0]?.[0]).toContain("Es perdràn els canvis locals");
    expect(mutations.discard.mutateAsync).not.toHaveBeenCalled();
  });

  it("la purga demana confirmació i diu quants hidrants ha esborrat", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    mutations.purge.mutateAsync.mockResolvedValue({ deleted: 4 });
    const onDone = vi.fn();
    const result = setup();

    await act(async () => {
      await result.current.purgeMissing(undefined, onDone);
    });

    expect(confirm.mock.calls[0]?.[0]).toContain("ja no són a OSM");
    expect(mutations.purge.mutateAsync).toHaveBeenCalledWith(undefined);
    expect(toast.success).toHaveBeenCalledWith("4 hidrants esborrats");
    expect(onDone).toHaveBeenCalled();
  });

  it("aplicar la versió d'OSM a un hidrant sobreescriu i ho diu", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    mutations.pull.mutateAsync.mockResolvedValue(undefined);
    const result = setup();

    await act(async () => {
      await result.current.pullFromOsm("h1", "Carrer Major, 3");
    });

    expect(confirm.mock.calls[0]?.[0]).toContain("Les dades locals es sobreescriuran");
    expect(mutations.pull.mutateAsync).toHaveBeenCalledWith("h1");
    expect(toast.success).toHaveBeenCalledWith("Dades d'OSM aplicades");
  });
});
