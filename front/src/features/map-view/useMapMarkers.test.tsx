// @vitest-environment jsdom
//
// Amb la mesura de rumb activa, el clic sobre un hidrant o una incidència ha
// de marcar el punt de la mesura; no ha d'obrir la fitxa del node.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";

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

const hidrantFeature = hidrant("h1", [2.31, 41.51]);
const incidenciaFeature = incidencia("i1", [2.32, 41.52]);

function setup({ measuring }: { measuring: boolean }) {
  const onMeasure = vi.fn();
  const onSelectNode = vi.fn();
  const onSelectIncidencia = vi.fn();

  const view = renderHook(() =>
    useMapMarkers({
      features: [hidrantFeature],
      incidenciaFeatures: [incidenciaFeature],
      positions: {},
      ownPosition: null,
      accuracy: null,
      maxMoveMeters: null,
      selectedNodeId: null,
      selectedIncidenciaId: null,
      editing: false,
      draftPosition: null,
      incidenciaDraftPosition: null,
      creationPosition: null,
      measuring,
      onMeasure,
      measureStart: null,
      measureEnd: null,
      showHidrants: true,
      showIncidencies: true,
      showTracking: false,
      canCreate: false,
      onSelectNode,
      onSelectIncidencia,
      onDragNode: vi.fn(),
      onDragIncidencia: vi.fn(),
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

  return { marker, onMeasure, onSelectNode, onSelectIncidencia };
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
});
