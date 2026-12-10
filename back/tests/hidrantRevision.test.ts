import { describe, expect, it } from "vitest";

import type { AuditChange } from "@territoriadf/contracts/audit";

import { hidrantRevision, type HidrantSnapshot } from "../src/services/hidrantRevision.js";

/**
 * Càlcul de canvis d'un hidrant (ADR 0032). És la peça que decideix què veu qui
 * consulta l'historial: ha de sortir només el que ha canviat de debò.
 */

const UI_TAGS: Record<string, string> = {
  "fire_hydrant:type": "pillar",
  "addr:street": "Carrer Vell",
  "addr:housenumber": "5",
  emergency: "fire_hydrant",
};

const BASE: HidrantSnapshot = {
  osm_tags: UI_TAGS,
  service_tags: { observacions: "Clau al veí" },
  sync_status: "SYNCED",
  lat: 41.6,
  lon: 1.6,
};

function changeOf(changes: AuditChange[], field: string): AuditChange | undefined {
  return changes.find((change) => change.field === field);
}

describe("hidrantRevision", () => {
  it("sense diferències no retorna cap canvi", () => {
    expect(hidrantRevision(BASE, BASE)).toEqual([]);
  });

  it("detecta l'estat operatiu i el de sincronització", () => {
    const outOfService: Record<string, string> = { ...UI_TAGS };
    delete outOfService["emergency"];
    outOfService["disused:emergency"] = "fire_hydrant";

    const changes = hidrantRevision(BASE, {
      ...BASE,
      osm_tags: outOfService,
      sync_status: "PENDING_UPDATE",
    });

    expect(changeOf(changes, "estat")).toEqual({
      field: "estat",
      from: "Operatiu",
      to: "Fora de servei",
    });
    expect(changeOf(changes, "sync_status")).toEqual({
      field: "sync_status",
      from: "SYNCED",
      to: "PENDING_UPDATE",
    });
    expect(changes).toHaveLength(2);
  });

  it("desa la posició amb cinc decimals", () => {
    const changes = hidrantRevision(BASE, { ...BASE, lat: 41.61234, lon: 1.61234 });

    expect(changeOf(changes, "coordinates")).toEqual({
      field: "coordinates",
      from: "41.60000, 1.60000",
      to: "41.61234, 1.61234",
    });
  });

  it("compara els camps del formulari i les observacions", () => {
    const changes = hidrantRevision(BASE, {
      ...BASE,
      osm_tags: { ...UI_TAGS, "addr:street": "Carrer Nou" },
      service_tags: {},
    });

    expect(changeOf(changes, "street")).toEqual({
      field: "street",
      from: "Carrer Vell",
      to: "Carrer Nou",
    });
    expect(changeOf(changes, "observacions")).toEqual({
      field: "observacions",
      from: "Clau al veí",
      to: null,
    });
  });

  it("en crear, l'estat i la posició surten de res", () => {
    const changes = hidrantRevision(
      { osm_tags: {}, sync_status: null },
      { osm_tags: UI_TAGS, sync_status: "PENDING_CREATE", lat: 41.6, lon: 1.6 },
    );

    expect(changeOf(changes, "estat")).toEqual({ field: "estat", from: null, to: "Operatiu" });
    expect(changeOf(changes, "sync_status")).toEqual({
      field: "sync_status",
      from: null,
      to: "PENDING_CREATE",
    });
    expect(changeOf(changes, "coordinates")).toEqual({
      field: "coordinates",
      from: null,
      to: "41.60000, 1.60000",
    });
  });
});
