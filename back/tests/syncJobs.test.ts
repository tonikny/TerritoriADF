import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { SyncJob, SyncJobResponse } from "@territoriadf/contracts/sync";

import { sqlite } from "../src/db/index.js";
import { JobsRepository } from "../src/db/repositories/jobsRepository.js";
import { runRetentionIfDue } from "../src/services/monitoringRetention.js";
import * as osmApi from "../src/services/osmApi.js";
import { resumeSyncJobs } from "../src/services/syncJobs.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import { ADF_278, ADMIN_ID, createHydrant, FULL_OSM_TAGS, resetWorld } from "./helpers/db.js";

/**
 * Jobs del push d'OSM (V4-03): `202` amb `jobId`, progrés, idempotència i
 * represa després d'un reinici. La capa HTTP d'OSM se substitueix sencera,
 * com a `osmPush.test.ts`: cap test no surt a la xarxa.
 */
vi.mock("../src/services/osmApi.js", () => ({
  isConfigured: vi.fn(() => true),
  createChangeset: vi.fn(async () => 4242),
  closeChangeset: vi.fn(async () => undefined),
  createNode: vi.fn(async () => ({ osmId: 9001, newVersion: 1 })),
  updateNode: vi.fn(),
  deleteNode: vi.fn(),
  getNode: vi.fn(async () => null),
}));

let app: FastifyInstance;
let adminCookie: string;
let coord278Cookie: string;

beforeAll(async () => {
  app = await createTestApp();
  resetWorld();
  adminCookie = await loginCookie(app, "admin");
  coord278Cookie = await loginCookie(app, "278/001");
});

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  resetWorld();
  vi.clearAllMocks();
  vi.mocked(osmApi.isConfigured).mockReturnValue(true);
  vi.mocked(osmApi.createChangeset).mockResolvedValue(4242);
  vi.mocked(osmApi.closeChangeset).mockResolvedValue(undefined);
  vi.mocked(osmApi.createNode).mockResolvedValue({ osmId: 9001, newVersion: 1 });
  vi.mocked(osmApi.updateNode).mockReset();
  vi.mocked(osmApi.deleteNode).mockReset();
});

async function waitForJob(
  jobId: string,
  statuses: Array<SyncJob["status"]> = ["done", "failed"],
): Promise<SyncJob> {
  const deadline = Date.now() + 5000;
  for (;;) {
    const job = JobsRepository.findById(jobId);
    if (job && statuses.includes(job.status)) {
      return job;
    }
    if (Date.now() > deadline) {
      throw new Error(`El job ${jobId} no ha arribat a ${statuses.join("/")}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe("POST de push: 202 amb job", () => {
  it("encua la feina i deixa el resultat al job", async () => {
    createHydrant({
      id: "job-create",
      sync_status: "PENDING_CREATE",
      lat: 41.61,
      lon: 1.61,
      osm_tags: FULL_OSM_TAGS,
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/osm/push-selected",
      headers: { cookie: adminCookie },
      payload: { ids: ["job-create"] },
    });

    expect(response.statusCode).toBe(202);
    const { job } = response.json<SyncJobResponse>();
    expect(job.status).not.toBe("failed");
    expect(job.requestedBy).toBe(ADMIN_ID);

    const finished = await waitForJob(job.id);
    expect(finished.status).toBe("done");
    expect(finished.result?.synced).toBe(1);
    expect(finished.progress).toMatchObject({ total: 1, processed: 1, synced: 1 });
    expect(osmApi.createNode).toHaveBeenCalledTimes(1);
  });

  it("un job que no pot arrencar acaba `failed` amb el motiu", async () => {
    vi.mocked(osmApi.isConfigured).mockReturnValue(false);

    const response = await app.inject({
      method: "POST",
      url: "/api/osm/push-selected",
      headers: { cookie: adminCookie },
      payload: { ids: ["qualsevol"] },
    });

    const finished = await waitForJob(response.json<SyncJobResponse>().job.id);
    expect(finished.status).toBe("failed");
    expect(finished.error).toContain("Token OSM no configurat");
  });

  it("rebutja una Idempotency-Key amb un format invàlid", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/osm/push-sync",
      headers: { cookie: adminCookie, "idempotency-key": "curta" },
      payload: {},
    });

    expect(response.statusCode).toBe(400);
    expect(osmApi.createChangeset).not.toHaveBeenCalled();
  });
});

describe("idempotència", () => {
  it("la mateixa clau retorna el mateix job i no duplica el push", async () => {
    createHydrant({ id: "idem", sync_status: "PENDING_CREATE", osm_tags: FULL_OSM_TAGS });

    const first = await app.inject({
      method: "POST",
      url: "/api/osm/push-sync",
      headers: { cookie: adminCookie, "idempotency-key": "prova-idempotencia-1" },
      payload: { adf_id: ADF_278 },
    });
    expect(first.statusCode).toBe(202);
    const jobId = first.json<SyncJobResponse>().job.id;
    await waitForJob(jobId);

    const retry = await app.inject({
      method: "POST",
      url: "/api/osm/push-sync",
      headers: { cookie: adminCookie, "idempotency-key": "prova-idempotencia-1" },
      payload: { adf_id: ADF_278 },
    });

    expect(retry.statusCode).toBe(202);
    expect(retry.json<SyncJobResponse>().job.id).toBe(jobId);
    expect(osmApi.createChangeset).toHaveBeenCalledTimes(1);
    expect(osmApi.createNode).toHaveBeenCalledTimes(1);
  });

  it("la mateixa clau amb els mateixos ids en un altre ordre retorna el mateix job", async () => {
    createHydrant({ id: "ordre-a", sync_status: "PENDING_CREATE", osm_tags: FULL_OSM_TAGS });
    createHydrant({ id: "ordre-b", sync_status: "PENDING_CREATE", osm_tags: FULL_OSM_TAGS });

    const first = await app.inject({
      method: "POST",
      url: "/api/osm/push-selected",
      headers: { cookie: adminCookie, "idempotency-key": "prova-ordre-ids-1" },
      payload: { ids: ["ordre-a", "ordre-b"] },
    });
    const jobId = first.json<SyncJobResponse>().job.id;
    await waitForJob(jobId);

    const retry = await app.inject({
      method: "POST",
      url: "/api/osm/push-selected",
      headers: { cookie: adminCookie, "idempotency-key": "prova-ordre-ids-1" },
      payload: { ids: ["ordre-b", "ordre-a"] },
    });

    expect(retry.statusCode).toBe(202);
    expect(retry.json<SyncJobResponse>().job.id).toBe(jobId);
  });

  it("la mateixa clau amb uns altres ids respon 409 en lloc de retornar el job antic", async () => {
    createHydrant({ id: "idem-ids", sync_status: "PENDING_CREATE", osm_tags: FULL_OSM_TAGS });

    const first = await app.inject({
      method: "POST",
      url: "/api/osm/push-selected",
      headers: { cookie: adminCookie, "idempotency-key": "prova-canvi-ids-1" },
      payload: { ids: ["idem-ids"] },
    });
    expect(first.statusCode).toBe(202);
    await waitForJob(first.json<SyncJobResponse>().job.id);

    const second = await app.inject({
      method: "POST",
      url: "/api/osm/push-selected",
      headers: { cookie: adminCookie, "idempotency-key": "prova-canvi-ids-1" },
      payload: { ids: ["idem-ids", "altre-hidrant"] },
    });

    expect(second.statusCode).toBe(409);
    expect(second.json<{ code: string }>().code).toBe("CONFLICT");
    expect(second.json<{ error: string }>().error).toContain("Idempotency-Key");
    expect(osmApi.createChangeset).toHaveBeenCalledTimes(1);
  });

  it("la mateixa clau d'un altre usuari respon 409", async () => {
    // Un job d'algú altre amb la mateixa clau: no s'ha de poder reutilitzar.
    JobsRepository.create({
      kind: "osm_push",
      requestedBy: "un-altre-usuari",
      adfId: ADF_278,
      idempotencyKey: "prova-canvi-autor-1",
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/osm/push-sync",
      headers: { cookie: adminCookie, "idempotency-key": "prova-canvi-autor-1" },
      payload: { adf_id: ADF_278 },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json<{ error: string }>().error).toContain("Idempotency-Key");
  });

  it("un segon push amb una altra clau mentre n'hi ha un de viu respon 409", async () => {
    createHydrant({ id: "gate-a", sync_status: "PENDING_CREATE", osm_tags: FULL_OSM_TAGS });
    createHydrant({ id: "gate-b", sync_status: "PENDING_CREATE", osm_tags: FULL_OSM_TAGS });

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.mocked(osmApi.createNode).mockImplementation(async () => {
      await gate;
      return { osmId: 9001, newVersion: 1 };
    });

    const first = await app.inject({
      method: "POST",
      url: "/api/osm/push-selected",
      headers: { cookie: adminCookie, "idempotency-key": "prova-gate-0001" },
      payload: { ids: ["gate-a"] },
    });
    expect(first.statusCode).toBe(202);
    const jobId = first.json<SyncJobResponse>().job.id;

    const running = await waitForJob(jobId, ["running"]);
    expect(running.progress.total).toBe(1);
    expect(running.progress.processed).toBe(0);

    // El panell troba aquest job en obrir-se (represa després de recarregar).
    const active = await app.inject({
      method: "GET",
      url: "/api/osm/push-jobs/active",
      headers: { cookie: adminCookie },
    });
    expect(active.statusCode).toBe(200);
    expect(active.json<{ job: SyncJob | null }>().job?.id).toBe(jobId);

    const second = await app.inject({
      method: "POST",
      url: "/api/osm/push-selected",
      headers: { cookie: adminCookie, "idempotency-key": "prova-gate-0002" },
      payload: { ids: ["gate-b"] },
    });
    expect(second.statusCode).toBe(409);
    expect(second.json<{ code: string }>().code).toBe("CONFLICT");

    release();
    const finished = await waitForJob(jobId);
    expect(finished.status).toBe("done");
    expect(osmApi.createNode).toHaveBeenCalledTimes(1);
  });
});

describe("represa d'un job interromput", () => {
  it("un job `running` sense senyal de vida torna a la cua i s'acaba", async () => {
    createHydrant({ id: "resume", sync_status: "PENDING_CREATE", osm_tags: FULL_OSM_TAGS });

    const job = JobsRepository.create({
      kind: "osm_push",
      requestedBy: ADMIN_ID,
      adfId: ADF_278,
    });
    // Simula el procés que va morir amb el job en curs.
    const claimed = JobsRepository.claimNext("osm_push");
    expect(claimed?.id).toBe(job.id);
    expect(JobsRepository.findById(job.id)?.status).toBe("running");

    // El procés va morir fa estona: el senyal de vida és vell.
    sqlite
      .prepare("UPDATE jobs SET heartbeat_at = '2020-01-01T00:00:00.000Z' WHERE id = ?")
      .run(job.id);

    resumeSyncJobs();

    const finished = await waitForJob(job.id);
    expect(finished.status).toBe("done");
    expect(finished.result?.synced).toBe(1);
  });

  it("no es pren el job d'un altre procés que encara respira", () => {
    const job = JobsRepository.create({
      kind: "osm_push",
      requestedBy: ADMIN_ID,
      adfId: ADF_278,
    });
    // Un worker d'un altre procés l'acaba d'agafar: `heartbeat_at` és d'ara.
    JobsRepository.claimNext("osm_push");
    const claimed = sqlite.prepare("SELECT heartbeat_at FROM jobs WHERE id = ?").get(job.id) as
      { heartbeat_at: string | null } | undefined;
    expect(claimed?.heartbeat_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    resumeSyncJobs();

    expect(JobsRepository.findById(job.id)?.status).toBe("running");
    expect(JobsRepository.findActive("osm_push")?.id).toBe(job.id);
  });
});

describe("retenció dels jobs acabats", () => {
  const ZERO_PROGRESS = { total: 0, processed: 0, synced: 0, conflicts: 0, errors: 0, reviewed: 0 };
  const EMPTY_RESULT = { synced: 0, conflicts: 0, errors: 0, reviewed: 0, details: [] };

  it("el passi diari esborra els acabats de fa més de 30 dies i conserva els vius", () => {
    const old = JobsRepository.create({ kind: "osm_push", requestedBy: ADMIN_ID });
    JobsRepository.finish(old.id, EMPTY_RESULT, ZERO_PROGRESS);
    sqlite
      .prepare("UPDATE jobs SET finished_at = '2026-01-01T00:00:00.000Z' WHERE id = ?")
      .run(old.id);

    // Va esperar a la cua des de gener, però s'ha acabat avui: compta des d'avui.
    const slow = JobsRepository.create({ kind: "osm_push", requestedBy: ADMIN_ID });
    JobsRepository.finish(slow.id, EMPTY_RESULT, ZERO_PROGRESS);
    sqlite.prepare("UPDATE jobs SET created_at = '2026-01-01 00:00:00' WHERE id = ?").run(slow.id);

    const fresh = JobsRepository.create({ kind: "osm_push", requestedBy: ADMIN_ID });
    JobsRepository.finish(fresh.id, EMPTY_RESULT, ZERO_PROGRESS);
    const queued = JobsRepository.create({ kind: "osm_push", requestedBy: ADMIN_ID });

    // El pas de mètriques de l'aplicació pot haver deixat la marca del dia.
    sqlite.prepare("DELETE FROM monitoring_meta WHERE key = 'last_retention_at'").run();
    const ran = runRetentionIfDue({
      notifier: { notifyAdmins: async () => {}, notifyAdf: async () => {} },
      clock: { nowIso: () => "2026-12-11T05:00:00.000Z" },
    });

    expect(ran).toBe(true);
    expect(JobsRepository.findById(old.id)).toBeNull();
    expect(JobsRepository.findById(slow.id)).not.toBeNull();
    expect(JobsRepository.findById(fresh.id)).not.toBeNull();
    expect(JobsRepository.findById(queued.id)).not.toBeNull();
  });
});

describe("GET dels jobs", () => {
  it("retorna el job, cap job actiu i 404 per un id desconegut", async () => {
    createHydrant({ id: "get-job", sync_status: "PENDING_CREATE", osm_tags: FULL_OSM_TAGS });

    const created = await app.inject({
      method: "POST",
      url: "/api/osm/push-sync",
      headers: { cookie: adminCookie },
      payload: { adf_id: ADF_278 },
    });
    const jobId = created.json<SyncJobResponse>().job.id;
    await waitForJob(jobId);

    const one = await app.inject({
      method: "GET",
      url: `/api/osm/push-jobs/${jobId}`,
      headers: { cookie: adminCookie },
    });
    expect(one.statusCode).toBe(200);
    expect(one.json<SyncJobResponse>().job.status).toBe("done");

    const active = await app.inject({
      method: "GET",
      url: "/api/osm/push-jobs/active",
      headers: { cookie: adminCookie },
    });
    expect(active.statusCode).toBe(200);
    expect(active.json<{ job: SyncJob | null }>().job).toBeNull();

    const unknown = await app.inject({
      method: "GET",
      url: `/api/osm/push-jobs/${randomUUID()}`,
      headers: { cookie: adminCookie },
    });
    expect(unknown.statusCode).toBe(404);
  });

  it("el coordinador no pot llegir els jobs (sync_osm és només d'admin)", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/osm/push-jobs/active",
      headers: { cookie: coord278Cookie },
    });

    expect(response.statusCode).toBe(403);
  });
});
