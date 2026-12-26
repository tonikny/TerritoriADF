// @vitest-environment node
//
// L'enllaç d'accés és l'única ruta pròpia del front: /acces/<token>. Aquests
// tests fixen què es considera token vàlid i que entrar a l'app neteja la URL.
import { afterEach, describe, expect, it, vi } from "vitest";

import { accessToken, enterApp } from "./urlRoute";

const TOKEN = "A".repeat(20);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("accessToken", () => {
  it("llegeix el token d'un enllaç /acces/<token>", () => {
    expect(accessToken(`/acces/${TOKEN}`)).toBe(TOKEN);
    expect(accessToken(`/acces/${TOKEN}/`)).toBe(TOKEN);
    expect(accessToken("/acces/abcDEF0123_-xyzABCd9")).toBe("abcDEF0123_-xyzABCd9");
  });

  it("retorna null si la ruta no és un enllaç d'accés o el token no és vàlid", () => {
    expect(accessToken("/")).toBeNull();
    expect(accessToken("/acces/")).toBeNull();
    expect(accessToken("/acces/curt")).toBeNull();
    expect(accessToken(`/acces/${"A".repeat(19)}`)).toBeNull();
    expect(accessToken(`/acces/${TOKEN}!/`)).toBeNull();
    expect(accessToken(`/altres/acces/${TOKEN}`)).toBeNull();
    expect(accessToken(`/acces/${TOKEN}/extra`)).toBeNull();
  });

  it("sense argument llegeix la ruta actual del navegador", () => {
    vi.stubGlobal("window", { location: { pathname: `/acces/${TOKEN}` } });

    expect(accessToken()).toBe(TOKEN);
  });
});

describe("enterApp", () => {
  it("torna a l'arrel i recarrega per renovar la sessió", () => {
    const replaceState = vi.fn();
    const reload = vi.fn();
    vi.stubGlobal("window", {
      history: { replaceState },
      location: { pathname: `/acces/${TOKEN}`, reload },
    });

    enterApp();

    expect(replaceState).toHaveBeenCalledWith({}, "", "/");
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
