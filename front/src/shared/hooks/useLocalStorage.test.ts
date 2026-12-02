// @vitest-environment jsdom
//
// `useLocalStorage` és l'únic punt de lectura/escriptura d'estat serialitzat:
// arrenca del que hi ha desat, escriu a cada canvi i no trenca si l'storage té
// brossa.
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

import { useLocalStorage } from "./useLocalStorage";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("useLocalStorage", () => {
  it("arrenca del valor desat i el torna a desar a cada canvi", () => {
    localStorage.setItem("clau", JSON.stringify({ a: 1 }));

    const { result } = renderHook(() => useLocalStorage("clau", { a: 0 }));
    expect(result.current[0]).toEqual({ a: 1 });

    act(() => result.current[1]({ a: 2 }));

    expect(result.current[0]).toEqual({ a: 2 });
    expect(JSON.parse(localStorage.getItem("clau") ?? "null")).toEqual({ a: 2 });
  });

  it("accepta una funció d'actualització i ignora un valor desat no vàlid", () => {
    localStorage.setItem("clau", "{no-json");

    const { result } = renderHook(() => useLocalStorage("clau", 1));
    expect(result.current[0]).toBe(1);

    act(() => result.current[1]((previous) => previous + 41));

    expect(result.current[0]).toBe(42);
    expect(localStorage.getItem("clau")).toBe("42");
  });
});
