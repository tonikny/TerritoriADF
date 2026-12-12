// @vitest-environment jsdom
//
// Cronologia d'una incidència: el component ordena els esdeveniments i tria el
// text de cada tipus. És lectura, però és el que l'usuari fa servir per
// entendre què ha passat; un tipus nou que caigui al `default` s'ha de veure.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { IncidenciaEvent, TipusEvent } from "@territoriadf/contracts/incidencies";

import { Timeline } from "./Timeline";

function event(
  id: string,
  tipus_event: TipusEvent,
  creat_at: string,
  dades: IncidenciaEvent["dades"] = {},
  nom_usuari: string | null = "278/001",
): IncidenciaEvent {
  return {
    id,
    incidencia_id: "i1",
    usuari_id: nom_usuari ? "u1" : null,
    ...(nom_usuari ? { nom_usuari } : {}),
    tipus_event,
    dades,
    creat_at,
  };
}

afterEach(() => {
  cleanup();
});

describe("Timeline", () => {
  it("ordena del més nou al més antic i posa «Anònim» sense usuari", () => {
    render(
      <Timeline
        events={[
          event("a", "CREACIO", "2026-01-01T09:00:00.000Z", {}, "u-antic"),
          event("c", "OBSERVACIO", "2026-01-03T09:00:00.000Z", { comentari: "Nova" }, "u-nou"),
          event("b", "CANVI_ESTAT", "2026-01-02T09:00:00.000Z", {}, null),
        ]}
      />,
    );

    const antic = screen.getByText(/u-antic/);
    const nou = screen.getByText(/u-nou/);
    const anonim = screen.getByText(/Anònim/);

    // `u-nou` (3 de gener), després el de l'1 amb «Anònim» i al final `u-antic`.
    expect(nou.compareDocumentPosition(anonim)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(anonim.compareDocumentPosition(antic)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // Dia i hora, en el format local que llegeix la gent.
    expect(screen.getByText(/ - u-nou/).textContent).toMatch(/\d{2}\/\d{2}\D+\d{2}:\d{2} - u-nou/);
  });

  it("mostra el text de cada tipus d'esdeveniment", () => {
    render(
      <Timeline
        events={[
          event("1", "CREACIO", "2026-01-01T09:00:00.000Z", { comentari: "Fum espès" }),
          event("2", "CANVI_ESTAT", "2026-01-01T10:00:00.000Z", {
            anterior: "CREAT",
            nou: "RESOLT",
          }),
          event("3", "CANVI_TIPUS", "2026-01-01T11:00:00.000Z", { anterior: "FUM", nou: "FOC" }),
          event("4", "CANVI_PRIORITAT", "2026-01-01T12:00:00.000Z", {
            anterior: "BAIXA",
            nou: "ALTA",
          }),
          event("5", "CANVI_PRECISIO", "2026-01-01T13:00:00.000Z", {
            anterior: "EXACTA",
            nou: "AREA",
          }),
          event("6", "CANVI_VISIBILITAT", "2026-01-01T14:00:00.000Z", {
            anterior: "ADF_PRIVADA",
            nou: "PUBLICA",
          }),
          event("7", "CANVI_UBICACIO", "2026-01-01T15:00:00.000Z"),
          event("8", "OBSERVACIO", "2026-01-01T16:00:00.000Z", { comentari: "Arriba dotació" }),
          event("9", "MULTIMEDIA", "2026-01-01T17:00:00.000Z"),
          event("10", "CANVI_TITOL", "2026-01-01T18:00:00.000Z", {
            anterior: "Fum al bosc",
            nou: "Fum a la riera",
          }),
        ]}
      />,
    );

    expect(screen.getByText(/Creat l'incidència/)).toBeTruthy();
    expect(screen.getByText(/Fum espès/)).toBeTruthy();
    // La cronologia mostra el codi en majúscules, com la resta de camps.
    expect(screen.getByText(/Estat:/).textContent).toContain("CREAT");
    expect(screen.getByText(/Estat:/).textContent).toContain("RESOLT");
    expect(screen.getByText(/Tipus:/).textContent).toContain("FOC");
    expect(screen.getByText(/Prioritat:/).textContent).toContain("ALTA");
    expect(screen.getByText(/Precissió de l'ubicació:/).textContent).toContain("AREA");
    expect(screen.getByText(/Visibilitat:/).textContent).toContain("PUBLICA");
    expect(screen.getByText("Ubicació actualitzada")).toBeTruthy();
    expect(screen.getByText(/Observació:/)).toBeTruthy();
    expect(screen.getByText("Arriba dotació")).toBeTruthy();
    expect(screen.getByText(/Títol:/).textContent).toContain("Fum a la riera");
    // Sense text propi, el tipus desconegut es mostra tal qual.
    expect(screen.getByText("MULTIMEDIA")).toBeTruthy();
  });
});
