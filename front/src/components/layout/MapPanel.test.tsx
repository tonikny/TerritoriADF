// @vitest-environment jsdom
//
// Composició del mapa en canviar d'ADF: el panell obert pertany a l'ADF
// anterior, així que s'ha de tancar, i el `MapCanvas` ha de rebre les
// especificacions de la nova ADF (cap marcador de l'anterior). És la peça que
// cap test de hook cobria: la unió entre el context, `useMapSheet` i les specs.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";

import { MapPanel } from "./MapPanel";

const adfState = vi.hoisted(() => ({
  activeAdf: { id: 278, nom: "ADF 278" } as { id: number; nom: string } | null,
  features: [] as HidrantFeature[],
}));

const authState = vi.hoisted(() => ({
  user: null as {
    id: string;
    username: string;
    adf_id: number | null;
    role: string;
    permissions: string[];
  } | null,
}));

vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({
    activeAdf: adfState.activeAdf,
    isLoading: false,
    boundaryGeojson: null,
  }),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: authState.user }) }));
vi.mock("@/contexts/AppConfigContext", () => ({
  useAppConfig: () => ({ maxHidrantMoveMeters: 20 }),
}));

vi.mock("@/features/hidrants/useHidrantData", () => ({
  useHidrantData: () => ({
    features: adfState.features,
    loading: false,
    loaded: true,
    error: null,
  }),
}));

vi.mock("@/features/incidencies/useIncidencies", () => ({
  useIncidencies: () => ({ features: [] }),
}));

vi.mock("@/features/punts-interes/usePuntsInteres", () => ({
  usePuntsInteres: () => ({
    features: [],
    getById: vi.fn(() => Promise.resolve(null)),
  }),
}));

vi.mock("@/features/map-view/useMapEngine", () => ({
  useMapEngine: () => ({
    engine: "maplibre",
    choice: "maplibre",
    changeEngine: vi.fn(),
    capabilities: { terrain: true },
    handleFatalError: vi.fn(),
  }),
}));

vi.mock("@/features/map-view/useMapFocus", () => ({
  useMapFocus: () => ({
    view: null,
    initialView: { center: [1.8, 42.1], zoom: 15 },
    focus: null,
    requestFocus: vi.fn(),
    clearFocus: vi.fn(),
    centerOn: vi.fn(),
    centerOnCoordinates: vi.fn(),
    handleViewChange: vi.fn(),
  }),
}));

vi.mock("@/features/map-view/useMapLayers", () => ({
  useMapLayers: () => ({
    hidrantsVisible: true,
    incidenciesVisible: true,
    puntsInteresVisible: true,
    puntsInteresTitols: false,
    incidenciesTitols: false,
    setPuntsInteresVisible: vi.fn(),
    setPuntsInteresTitols: vi.fn(),
    trackingVisible: false,
    activeTechnicalLayer: null,
  }),
}));

vi.mock("@/features/tracking/useMapTracking", () => ({
  useMapTracking: () => ({
    positions: {},
    position: null,
    tracking: false,
    accuracy: null,
    toggleTracking: vi.fn(),
    setTrackingEnabled: vi.fn(() => true),
  }),
}));

vi.mock("@/features/map-view/useMapRoute", () => ({ useMapRoute: () => null }));

// Els marcadors reals els prova `builders.test.ts`; aquí només cal un ganxo per
// obrir un node des del mapa.
vi.mock("@/features/map-view/useMapMarkers", () => ({
  useMapMarkers: ({
    features,
    onSelectNode,
  }: {
    features: readonly HidrantFeature[];
    onSelectNode: (feature: HidrantFeature) => void;
  }) =>
    features.map((feature) => ({
      id: `marker-${feature.id}`,
      onClick: () => onSelectNode(feature),
    })),
}));

const prefetchTabDataMock = vi.hoisted(() => vi.fn());

vi.mock("@/components/panel/tabModules", () => ({ prefetchLazyTabs: () => undefined }));
vi.mock("@/components/panel/prefetchTabData", () => ({ prefetchTabData: prefetchTabDataMock }));
vi.mock("@/components/panel/PanelTabs", () => ({ buildTabs: () => [] }));

vi.mock("@/components/layout/buildNodeSheet", () => ({
  buildNodeSheet: ({
    sheet,
  }: {
    sheet: { selectedNode: { id: string } | null; close: () => void };
  }) =>
    sheet.selectedNode
      ? { id: sheet.selectedNode.id, content: "node", onClose: sheet.close }
      : null,
}));

vi.mock("@/components/layout/Panel", async () => {
  const { createElement } = await import("react");
  return {
    Panel: ({ map, node }: { map: ReactNode; node: { id?: string | undefined } | null }) =>
      createElement(
        "div",
        null,
        createElement("div", { "data-testid": "map" }, map),
        createElement("div", { "data-testid": "node" }, node ? (node.id ?? "node") : "cap"),
      ),
  };
});

vi.mock("@/features/map-view/MapCanvas", async () => {
  const { createElement } = await import("react");
  return {
    MapCanvas: ({ markers }: { markers: readonly { id: string; onClick?: () => void }[] }) =>
      markers[0]?.onClick
        ? createElement("button", { type: "button", onClick: markers[0].onClick }, "obrir-node")
        : null,
  };
});

function feature(id: string): HidrantFeature {
  return {
    type: "Feature",
    id,
    geometry: { type: "Point", coordinates: [1.8, 42.1] },
    properties: { id },
  } as unknown as HidrantFeature;
}

/** Canvi d'ADF o de visor controlat pel test: muta els contexts i força un render nou. */
function Harness() {
  const [, setTick] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          adfState.activeAdf = { id: 279, nom: "ADF 279" };
          adfState.features = [feature("h2")];
          setTick((tick) => tick + 1);
        }}
      >
        canvia-adf
      </button>
      <button
        type="button"
        onClick={() => {
          authState.user = {
            id: "u1",
            username: "u1",
            adf_id: null,
            role: "voluntari",
            permissions: [],
          };
          setTick((tick) => tick + 1);
        }}
      >
        canvia-rol
      </button>
      <MapPanel />
    </>
  );
}

afterEach(() => {
  cleanup();
  prefetchTabDataMock.mockClear();
  adfState.activeAdf = { id: 278, nom: "ADF 278" };
  adfState.features = [];
  authState.user = null;
});

describe("MapPanel i la precàrrega de dades", () => {
  it("avorta la precàrrega en desmuntar el panell", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const { unmount } = render(
      <QueryClientProvider client={client}>
        <MapPanel />
      </QueryClientProvider>,
    );

    const args = prefetchTabDataMock.mock.calls.at(-1)?.[0] as { signal: AbortSignal } | undefined;
    expect(args?.signal.aborted).toBe(false);

    unmount();

    expect(args?.signal.aborted).toBe(true);
  });
});

describe("MapPanel en canviar d'ADF", () => {
  it("tanca el node obert i passa al MapCanvas les especificacions de la nova ADF", () => {
    adfState.features = [feature("h1")];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("node").textContent).toBe("cap");
    fireEvent.click(screen.getByText("obrir-node"));
    expect(screen.getByTestId("node").textContent).toBe("h1");

    fireEvent.click(screen.getByText("canvia-adf"));

    expect(screen.getByTestId("node").textContent).toBe("cap");
    // El marcador que rep el mapa ja és el de la nova ADF.
    fireEvent.click(screen.getByText("obrir-node"));
    expect(screen.getByTestId("node").textContent).toBe("h2");
  });
});

describe("MapPanel en canviar de visor", () => {
  it("tanca el node obert en canviar de rol («veure com»)", () => {
    authState.user = { id: "u1", username: "u1", adf_id: null, role: "admin", permissions: [] };
    adfState.features = [feature("h1")];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByText("obrir-node"));
    expect(screen.getByTestId("node").textContent).toBe("h1");

    fireEvent.click(screen.getByText("canvia-rol"));

    expect(screen.getByTestId("node").textContent).toBe("cap");
  });
});
