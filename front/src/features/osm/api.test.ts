// Bucle real de seguiment d'un job de push (V4-03): consulta el servidor cada
// segon, s'atura quan el job acaba o falla i, si dura massa, ho diu en lloc de
// esperar per sempre. El client HTTP es substitueix; el rellotge és fals per no
// esperar de debò.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SyncJob } from "@territoriadf/contracts/sync";

import { followOsmPush } from "./api";

const requestMock = vi.hoisted(() => vi.fn());
vi.mock("@/shared/api/client", () => ({ request: requestMock }));

const RESULT = { synced: 2, conflicts: 0, errors: 0, reviewed: 0, details: [] };

function job(overrides: Partial<SyncJob> = {}): SyncJob {
  return {
    id: "job-1",
    kind: "osm_push",
    status: "running",
    adfId: 278,
    ids: ["h1"],
    requestedBy: "u1",
    progress: { total: 2, processed: 0, synced: 0, conflicts: 0, errors: 0, reviewed: 0 },
    result: null,
    error: null,
    createdAt: "2026-12-11T10:00:00.000Z",
    startedAt: "2026-12-11T10:00:01.000Z",
    finishedAt: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  requestMock.mockReset();
});

describe("followOsmPush", () => {
  it("consulta cada segon i retorna el resultat quan el job acaba", async () => {
    requestMock
      .mockResolvedValueOnce({
        job: job({
          progress: { total: 2, processed: 1, synced: 1, conflicts: 0, errors: 1, reviewed: 0 },
        }),
      })
      .mockResolvedValueOnce({ job: job({ status: "done", result: RESULT }) });
    const onProgress = vi.fn();

    const promise = followOsmPush("job-1", onProgress);
    await vi.advanceTimersByTimeAsync(0);

    expect(requestMock).toHaveBeenCalledTimes(1);
    expect(requestMock).toHaveBeenCalledWith("/api/osm/push-jobs/job-1", { signal: undefined });
    expect(onProgress).toHaveBeenCalledTimes(1);

    // Encara no ha passat el segon: no es torna a demanar.
    await vi.advanceTimersByTimeAsync(999);
    expect(requestMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await expect(promise).resolves.toEqual(RESULT);
    expect(requestMock).toHaveBeenCalledTimes(2);
    expect(onProgress).toHaveBeenCalledTimes(2);
  });

  it("si el job falla, llança el motiu del servidor i deixa de consultar", async () => {
    requestMock.mockResolvedValueOnce({
      job: job({ status: "failed", error: "Token OSM no configurat" }),
    });

    const promise = followOsmPush("job-1");
    const rejection = expect(promise).rejects.toThrow("Token OSM no configurat");
    await vi.advanceTimersByTimeAsync(0);
    await rejection;

    expect(requestMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(requestMock).toHaveBeenCalledTimes(1);
  });

  it("s'atura quan qui el segueix cancel·la el senyal", async () => {
    requestMock.mockResolvedValue({ job: job() });
    const controller = new AbortController();

    const promise = followOsmPush("job-1", undefined, controller.signal);
    const rejection = expect(promise).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(0);
    expect(requestMock).toHaveBeenCalledTimes(1);

    controller.abort();
    await vi.advanceTimersByTimeAsync(1000);
    await rejection;

    // El job continua al servidor, però la pàgina ja no en demana l'estat.
    expect(requestMock).toHaveBeenCalledTimes(1);
  });

  it("si el job no acaba mai, s'atura als deu minuts i ho diu", async () => {
    requestMock.mockResolvedValue({ job: job() });

    const promise = followOsmPush("job-1");
    const rejection = expect(promise).rejects.toThrow(
      "El push continua al servidor; consulta l'estat més tard",
    );

    // El termini és de 10 minuts: el sondeig que cau al minut 10:01 ja no es
    // fa, perquè el bucle mira el rellotge abans de demanar res.
    await vi.advanceTimersByTimeAsync(601_000);
    await rejection;

    expect(requestMock).toHaveBeenCalledTimes(601);
  });
});
