// @vitest-environment jsdom
//
// Única peça del front que llegeix i escriu l'URL: paràmetres de navegació i
// enllaços per compartir un node o una incidència.
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  getIncidenciaShareUrl,
  getNodeShareUrl,
  getPuntInteresShareUrl,
  getQueryParam,
  setAdfUrlParam,
  setEngineUrlParam,
  setIncidenciaUrlParam,
  setNodeUrlParam,
  setPuntInteresUrlParam,
} from "./urlParams";

function params(): URLSearchParams {
  return new URLSearchParams(window.location.search);
}

beforeEach(() => {
  window.history.replaceState({}, "", "/");
});

afterEach(() => {
  window.history.replaceState({}, "", "/");
});

describe("getQueryParam", () => {
  it("llegeix un paràmetre, retorna buit si no té valor i null si no hi és", () => {
    window.history.replaceState({}, "", "/?adf=278&buit=");

    expect(getQueryParam("adf")).toBe("278");
    expect(getQueryParam("buit")).toBe("");
    expect(getQueryParam("incidencia")).toBeNull();
  });
});

describe("setters de paràmetres", () => {
  it("posa i treu el node conservant els altres paràmetres", () => {
    window.history.replaceState({}, "", "/?adf=278&incidencia=i1");

    setNodeUrlParam("h1");
    expect(params().get("adf")).toBe("278");
    expect(params().get("node")).toBe("h1");
    expect(params().get("incidencia")).toBe("i1");

    setNodeUrlParam(null);
    expect(params().has("node")).toBe(false);
  });

  it("posa i treu la incidència", () => {
    setIncidenciaUrlParam("i2");
    expect(params().get("incidencia")).toBe("i2");

    setIncidenciaUrlParam(null);
    expect(params().has("incidencia")).toBe(false);
  });

  it("posa i treu el punt d'interès", () => {
    setPuntInteresUrlParam("p1");
    expect(params().get("punt")).toBe("p1");

    setPuntInteresUrlParam(null);
    expect(params().has("punt")).toBe(false);
  });

  it("posa l'ADF i la treu amb null o zero", () => {
    setAdfUrlParam(279);
    expect(params().get("adf")).toBe("279");

    setAdfUrlParam(null);
    expect(params().has("adf")).toBe(false);

    window.history.replaceState({}, "", "/?adf=278");
    setAdfUrlParam(0);
    expect(params().has("adf")).toBe(false);
  });

  it("només desa el motor a la URL quan no és el per defecte", () => {
    setEngineUrlParam("leaflet");
    expect(params().get("engine")).toBe("leaflet");

    setEngineUrlParam("maplibre");
    expect(params().has("engine")).toBe(false);

    setEngineUrlParam("leaflet");
    setEngineUrlParam(null);
    expect(params().has("engine")).toBe(false);
  });
});

describe("enllaços per compartir", () => {
  it("l'enllaç del node treu la incidència i conserva l'ADF", () => {
    window.history.replaceState({}, "", "/mapa?adf=278&incidencia=i1");

    const url = new URL(getNodeShareUrl("h1"));

    expect(url.pathname).toBe("/mapa");
    expect(url.searchParams.get("adf")).toBe("278");
    expect(url.searchParams.get("node")).toBe("h1");
    expect(url.searchParams.has("incidencia")).toBe(false);
  });

  it("l'enllaç de la incidència treu el node i conserva l'ADF", () => {
    window.history.replaceState({}, "", "/mapa?adf=278&node=h1");

    const url = new URL(getIncidenciaShareUrl("i2"));

    expect(url.pathname).toBe("/mapa");
    expect(url.searchParams.get("adf")).toBe("278");
    expect(url.searchParams.get("incidencia")).toBe("i2");
    expect(url.searchParams.has("node")).toBe(false);
  });

  it("l'enllaç del punt d'interès treu node i incidència i conserva l'ADF", () => {
    window.history.replaceState({}, "", "/mapa?adf=278&node=h1&incidencia=i1");

    const url = new URL(getPuntInteresShareUrl("p1"));

    expect(url.pathname).toBe("/mapa");
    expect(url.searchParams.get("adf")).toBe("278");
    expect(url.searchParams.get("punt")).toBe("p1");
    expect(url.searchParams.has("node")).toBe(false);
    expect(url.searchParams.has("incidencia")).toBe(false);
  });
});
