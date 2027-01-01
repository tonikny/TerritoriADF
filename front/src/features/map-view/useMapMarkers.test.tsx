// @vitest-environment jsdom
//
// Amb la mesura de rumb activa, el clic sobre un hidrant o una incidència ha
// de marcar el punt de la mesura; no ha d'obrir la fitxa del node.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";

import { useMapMarkers } from "./useMapMarkers";

function hidrant(id: string, coordinates: [number, number]): HidrantFeature {
  return {
    type: "Feature",
    id,
    geometry: { type: "Point", coordinates },
    properties: { ui_fields: {} },
  } as unknown as HidrantFeature;
}

function incidencia(id: string, coordinates: [number, number]): IncidenciaFeature {
  return {
    type: "Feature",
    id,
    geometry: { type: "Point", coordinates },
    properties: { id, titol: `Incidència ${id}`, prioritat: "ALTA", tipus: "altre" },
  } as unknown as IncidenciaFeature;
}

function puntInteres(id: string, coordinates: [number, number]): PuntInteresFeature {
  return {
    type: "Feature",
    id,
    geometry: { type: "Point", coordinates },
    properties: { id, titol: `Punt ${id}`, icona: "💧" },
  } as unknown as PuntInteresFeature;
}

const hidrantFeature = hidrant("h1", [2.31, 41.51]);
const incidenciaFeature = incidencia("i1", [2.32, 41.52]);
const puntInteresFeature = puntInteres("p1", [2.33, 41.53]);

function setup({
  measuring,
  zoom = 15,
  titols = false,
}: {
  measuring: boolean;
  zoom?: number;
  titols?: boolean;
}) {
  const onMeasure = vi.fn();
  const onSelectNode = vi.fn();
  const onSelectIncidencia = vi.fn();
  const onSelectPuntInteres = vi.fn();
  const onDragPuntInteres = vi.fn();

  const view = renderHook(() =>
    useMapMarkers({
      features: [hidrantFeature],
      incidenciaFeatures: [incidenciaFeature],
      puntInteresFeatures: [puntInteresFeature],
      positions: {},
      ownPosition: null,
      accuracy: null,
      maxMoveMeters: null,
      selectedNodeId: null,
      selectedIncidenciaId: null,
      selectedPuntInteresId: null,
      editing: false,
      draftPosition: null,
      incidenciaDraftPosition: null,
      puntInteresDraftPosition: null,
      creationPosition: null,
      measuring,
      onMeasure,
      measureStart: null,
      measureEnd: null,
      showHidrants: true,
      showIncidencies: true,
      showPuntsInteres: true,
      showPuntsInteresTitols: titols,
      showIncidenciesTitols: titols,
      zoom,
      showTracking: false,
      canCreate: false,
      onSelectNode,
      onSelectIncidencia,
      onSelectPuntInteres,
      onDragNode: vi.fn(),
      onDragIncidencia: vi.fn(),
      onDragPuntInteres,
      onOpenCreate: vi.fn(),
      renderTrackingPopup: () => null,
    }),
  );

  const marker = (id: string) => {
    const found = view.result.current.find((spec) => spec.id === id);
    if (!found) {
      throw new Error(`Falta el marcador ${id}`);
    }
    return found;
  };

  return {
    marker,
    onMeasure,
    onSelectNode,
    onSelectIncidencia,
    onSelectPuntInteres,
    onDragPuntInteres,
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("useMapMarkers amb la mesura de rumb activa", () => {
  it("el clic sobre un hidrant marca el punt en lloc de seleccionar-lo", () => {
    const { marker, onMeasure, onSelectNode } = setup({ measuring: true });

    marker("hydrant-h1").onClick?.();

    expect(onMeasure).toHaveBeenCalledWith({ lat: 41.51, lon: 2.31 });
    expect(onSelectNode).not.toHaveBeenCalled();
  });

  it("el clic sobre una incidència marca el punt en lloc de seleccionar-la", () => {
    const { marker, onMeasure, onSelectIncidencia } = setup({ measuring: true });

    marker("incidencia-i1").onClick?.();

    expect(onMeasure).toHaveBeenCalledWith({ lat: 41.52, lon: 2.32 });
    expect(onSelectIncidencia).not.toHaveBeenCalled();
  });
});

describe("useMapMarkers sense la mesura de rumb", () => {
  it("el clic sobre un hidrant selecciona el node", () => {
    const { marker, onMeasure, onSelectNode } = setup({ measuring: false });

    marker("hydrant-h1").onClick?.();

    expect(onSelectNode).toHaveBeenCalledWith(hidrantFeature);
    expect(onMeasure).not.toHaveBeenCalled();
  });

  it("el clic sobre un punt d'interès selecciona el punt", () => {
    const { marker, onSelectPuntInteres } = setup({ measuring: false });

    marker("punt-interes-p1").onClick?.();

    expect(onSelectPuntInteres).toHaveBeenCalledWith(puntInteresFeature);
  });

  it("amb els títols actius, per sota del llindar de zoom surten només en hover", () => {
    const { marker } = setup({ measuring: false, zoom: 13, titols: true });

    const incidencia = marker("incidencia-i1");
    expect(incidencia.icon.kind).toBe("html");
    if (incidencia.icon.kind !== "html") {
      throw new Error("La icona de la incidència ha de ser HTML");
    }
    expect(incidencia.icon.html).toContain("marker-titol--hover");

    const punt = marker("punt-interes-p1");
    if (punt.icon.kind !== "html") {
      throw new Error("La icona del punt ha de ser HTML");
    }
    expect(punt.icon.html).toContain("marker-titol--hover");
  });

  it("amb els títols actius i prou zoom, tots els títols surten alhora", () => {
    const { marker } = setup({ measuring: false, zoom: 14, titols: true });

    const incidencia = marker("incidencia-i1");
    if (incidencia.icon.kind !== "html") {
      throw new Error("La icona de la incidència ha de ser HTML");
    }
    expect(incidencia.icon.html).toContain('class="marker-titol"');
    expect(incidencia.icon.html).not.toContain("marker-titol--hover");
  });

  it("amb els títols apagats no surt cap etiqueta encara que hi hagi zoom", () => {
    const { marker } = setup({ measuring: false, zoom: 18, titols: false });

    const punt = marker("punt-interes-p1");
    if (punt.icon.kind !== "html") {
      throw new Error("La icona del punt ha de ser HTML");
    }
    expect(punt.icon.html).not.toContain("marker-titol");
  });

  it("el punt en edició es pot arrossegar i avisa de la posició nova", () => {
    const onDragPuntInteres = vi.fn();
    const { result: view, unmount } = renderHook(() =>
      useMapMarkers({
        features: [],
        incidenciaFeatures: [],
        puntInteresFeatures: [puntInteresFeature],
        positions: {},
        ownPosition: null,
        accuracy: null,
        maxMoveMeters: null,
        selectedNodeId: null,
        selectedIncidenciaId: null,
        selectedPuntInteresId: "p1",
        editing: true,
        draftPosition: null,
        incidenciaDraftPosition: null,
        puntInteresDraftPosition: null,
        creationPosition: null,
        measuring: false,
        onMeasure: vi.fn(),
        measureStart: null,
        measureEnd: null,
        showHidrants: false,
        showIncidencies: false,
        showPuntsInteres: true,
        showPuntsInteresTitols: false,
        showIncidenciesTitols: false,
        zoom: 15,
        showTracking: false,
        canCreate: false,
        onSelectNode: vi.fn(),
        onSelectIncidencia: vi.fn(),
        onSelectPuntInteres: vi.fn(),
        onDragNode: vi.fn(),
        onDragIncidencia: vi.fn(),
        onDragPuntInteres,
        onOpenCreate: vi.fn(),
        renderTrackingPopup: () => null,
      }),
    );

    const poi = view.current.find((spec) => spec.id === "punt-interes-p1");
    expect(poi?.draggable).toBe(true);
    expect(poi?.onClick).toBeUndefined();
    poi?.onDragEnd?.({ lat: 41.6, lon: 2.4 });
    expect(onDragPuntInteres).toHaveBeenCalledWith({ lat: 41.6, lon: 2.4 });
    unmount();
  });
});
