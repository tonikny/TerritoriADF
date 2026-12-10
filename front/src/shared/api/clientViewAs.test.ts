// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { storageKey } from "@/utils/storageKeys";
import { createClient, request, viewAsHeadersFromStorage } from "./client";

const VIEW_ROLE_KEY = storageKey("view_role");
// `AdfContext` i el client fan servir aquesta clau literal, sense prefix.
const ACTIVE_ADF_KEY = "active_adf_id";

function stubFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("mode «veure com» al client d'API", () => {
  it("llegeix el rol i l'ADF de la vista de localStorage", () => {
    localStorage.setItem(VIEW_ROLE_KEY, "coordinador");
    localStorage.setItem(ACTIVE_ADF_KEY, "279");

    expect(viewAsHeadersFromStorage()).toEqual({
      "x-view-role": "coordinador",
      "x-view-adf-id": "279",
    });
  });

  it("la vista pública no porta ADF", () => {
    localStorage.setItem(VIEW_ROLE_KEY, "public");
    localStorage.setItem(ACTIVE_ADF_KEY, "278");

    expect(viewAsHeadersFromStorage()).toEqual({ "x-view-role": "public" });
  });

  it("no envia capçaleres si no hi ha una vista que degradi el rol", () => {
    expect(viewAsHeadersFromStorage()).toEqual({});

    localStorage.setItem(VIEW_ROLE_KEY, "admin");
    expect(viewAsHeadersFromStorage()).toEqual({});
  });

  it("omet l'ADF si no és un enter", () => {
    localStorage.setItem(VIEW_ROLE_KEY, "voluntari");
    localStorage.setItem(ACTIVE_ADF_KEY, "278; DROP");

    expect(viewAsHeadersFromStorage()).toEqual({ "x-view-role": "voluntari" });
  });

  it("la instància compartida envia el que llegeix de localStorage", async () => {
    localStorage.setItem(VIEW_ROLE_KEY, "voluntari");
    const fetchMock = stubFetch(new Response(JSON.stringify({ features: [] }), { status: 200 }));

    await request("/api/incidencies", { query: { adf: 278 } });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({ "x-view-role": "voluntari" });
  });

  it("createClient() permet injectar la font de les capçaleres", async () => {
    const fetchMock = stubFetch(new Response(JSON.stringify({ features: [] }), { status: 200 }));
    const client = createClient({
      getViewAsHeaders: () => ({ "x-view-role": "voluntari", "x-view-adf-id": "278" }),
    });

    await client.request("/api/incidencies", { query: { adf: 278 } });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({ "x-view-role": "voluntari", "x-view-adf-id": "278" });
  });

  it("no envia les capçaleres a les rutes d'identitat", async () => {
    // Una `Response` nova per crida: el cos només es pot llegir un cop.
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify({ id: "user-1" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const client = createClient({ getViewAsHeaders: () => ({ "x-view-role": "voluntari" }) });

    await client.request("/api/auth/me");
    await client.request("/api/config");

    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.headers).not.toHaveProperty("x-view-role");
    }
  });
});
