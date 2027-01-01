import { describe, expect, it } from "vitest";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";

import { incidenciaIcon, puntInteresIcon } from "./markerIcons";

const LLARG = "Títol molt llarg que hauria de quedar retallat dins del marcador";

function html(icon: ReturnType<typeof puntInteresIcon>): string {
  if (icon.kind !== "html") {
    throw new Error("La icona ha de ser HTML");
  }
  return icon.html;
}

describe("títols llargs dels marcadors", () => {
  it("talla el títol d'un punt d'interès a l'amplada màxima amb punts suspensius", () => {
    const icon = puntInteresIcon(
      {
        type: "Feature",
        id: "p1",
        geometry: { type: "Point", coordinates: [2.3, 41.5] },
        properties: { id: "p1", titol: LLARG, icona: "💧" },
      } as unknown as PuntInteresFeature,
      "always",
    );

    expect(icon.size[0]).toBe(180);
    expect(html(icon)).toContain("max-width:180px");
    expect(html(icon)).toContain("text-overflow:ellipsis");
    expect(html(icon)).toContain("overflow:hidden");
    expect(html(icon)).toContain("white-space:nowrap");
    // El títol sencer també hi és per poder-lo ensenyar en prémer el marcador.
    expect(html(icon)).toContain('class="marker-titol-full"');
    expect(html(icon)).toContain(LLARG);
  });

  it("no afegeix el títol complet si el títol cap a l'etiqueta", () => {
    const icon = puntInteresIcon(
      {
        type: "Feature",
        id: "p1",
        geometry: { type: "Point", coordinates: [2.3, 41.5] },
        properties: { id: "p1", titol: "Pou", icona: "💧" },
      } as unknown as PuntInteresFeature,
      "always",
    );

    expect(html(icon)).not.toContain("marker-titol-full");
  });

  it("talla el títol d'una incidència a l'amplada màxima amb punts suspensius", () => {
    const icon = incidenciaIcon(
      {
        type: "Feature",
        id: "i1",
        geometry: { type: "Point", coordinates: [2.3, 41.5] },
        properties: {
          id: "i1",
          titol: LLARG,
          tipus: "altre",
          prioritat: "ALTA",
          precisio: "EXACTA",
        },
      } as unknown as IncidenciaFeature,
      "always",
    );

    expect(icon.size[0]).toBe(180);
    expect(html(icon)).toContain("max-width:180px");
    expect(html(icon)).toContain("text-overflow:ellipsis");
  });
});
