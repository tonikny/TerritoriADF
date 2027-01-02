// @vitest-environment jsdom
//
// Marcadors de l'adaptador Leaflet i les icones que genera: imatge, HTML i
// anell de selecció. El clic d'un marcador no ha de comptar com a clic del mapa
// i un marcador decoratiu no ha de respondre; aquí es mira la costura que ho
// decideix.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { MapMarkerSpec } from "@/map/core/types";

import { LeafletMarker } from "./Markers";

type MarkerProps = {
  position: [number, number];
  icon: unknown;
  draggable?: boolean;
  interactive?: boolean;
  keyboard?: boolean;
  alt?: string;
  title?: string;
  zIndexOffset?: number;
  eventHandlers?: {
    click?: () => void;
    dragend?: (event: unknown) => void;
  };
  children?: ReactNode;
};

const captured = vi.hoisted(() => ({
  markers: [] as MarkerProps[],
  circles: [] as Record<string, unknown>[],
  icons: [] as Record<string, unknown>[],
  divIcons: [] as Record<string, unknown>[],
}));

vi.mock("leaflet", () => ({
  default: {
    icon: (options: Record<string, unknown>) => {
      captured.icons.push(options);
      return { kind: "icon" };
    },
    divIcon: (options: Record<string, unknown>) => {
      captured.divIcons.push(options);
      return { kind: "div" };
    },
  },
}));

vi.mock("react-leaflet", () => ({
  Circle: (props: Record<string, unknown>) => {
    captured.circles.push(props);
    return <div data-testid="circle" />;
  },
  Marker: (props: MarkerProps) => {
    captured.markers.push(props);
    return <div data-testid="marker">{props.children}</div>;
  },
  Popup: ({ children }: { children?: ReactNode }) => <div data-testid="popup">{children}</div>,
}));

function spec(overrides: Partial<MapMarkerSpec> = {}): MapMarkerSpec {
  return {
    id: "m1",
    position: { lat: 42.1, lon: 1.8 },
    icon: {
      kind: "image",
      url: "/icons/hidrant.png",
      size: [24, 32],
      anchor: [12, 32],
    },
    ...overrides,
  };
}

function mainMarker(): MarkerProps {
  const marker = captured.markers.at(-1);
  if (!marker) {
    throw new Error("No s'ha renderitzat cap marcador");
  }
  return marker;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  captured.markers = [];
  captured.circles = [];
  captured.icons = [];
  captured.divIcons = [];
});

describe("LeafletMarker", () => {
  it("una icona d'imatge arriba a Leaflet amb l'àncora del popup per defecte", () => {
    render(<LeafletMarker spec={spec()} />);

    // Les claus d'ombra hi han de ser sempre, encara que el spec no en porti.
    expect(captured.icons[0]).toStrictEqual({
      iconUrl: "/icons/hidrant.png",
      iconSize: [24, 32],
      iconAnchor: [12, 32],
      shadowUrl: undefined,
      shadowSize: undefined,
      popupAnchor: [0, -34],
    });
    expect(mainMarker().position).toEqual([42.1, 1.8]);
  });

  it("una icona HTML passa la classe i el contingut tal qual", () => {
    render(
      <LeafletMarker
        spec={spec({
          icon: {
            kind: "html",
            html: "<b>GI</b>",
            size: [20, 20],
            anchor: [10, 10],
            className: "marker-gi",
            popupAnchor: [0, -30],
          },
        })}
      />,
    );

    expect(captured.divIcons[0]).toMatchObject({
      className: "marker-gi",
      html: "<b>GI</b>",
      iconSize: [20, 20],
      popupAnchor: [0, -30],
    });
  });

  it("el cercle de precisió usa el radi i els colors per defecte", () => {
    render(
      <LeafletMarker
        spec={spec({ circle: { radiusMeters: 120, color: "#f00", fillOpacity: 0.2 } })}
      />,
    );

    expect(captured.circles[0]).toMatchObject({
      center: [42.1, 1.8],
      radius: 120,
      interactive: false,
      pathOptions: {
        color: "#f00",
        weight: 1,
        fillColor: "#f00",
        fillOpacity: 0.2,
      },
    });
  });

  it("un marcador seleccionat dibuixa l'anell dins del mateix marcador, centrat a l'àncora", () => {
    render(<LeafletMarker spec={spec({ selected: true, ringClassName: "ring-selected" })} />);

    expect(captured.markers).toHaveLength(1);
    expect(mainMarker().interactive).toBe(true);
    expect(captured.divIcons[0]).toMatchObject({ iconAnchor: [12, 32] });
    const html = String(captured.divIcons[0]?.html);
    expect(html).toContain('class="ring-selected"');
    expect(html).toContain("left:-10px;top:10px");
    expect(html).toContain('src="/icons/hidrant.png"');
  });

  it("el nom del spec arriba com a alt i un marcador decoratiu no entra al Tab", () => {
    render(<LeafletMarker spec={spec({ label: "Hidrant Major 3" })} />);
    expect(mainMarker().alt).toBe("Hidrant Major 3");
    expect(mainMarker().keyboard).toBe(true);
    cleanup();

    render(<LeafletMarker spec={spec({ interactive: false })} />);
    expect(mainMarker().keyboard).toBe(false);
  });

  it("una icona HTML porta el nom al title, que és el que Leaflet aplica", () => {
    render(
      <LeafletMarker
        spec={spec({
          label: "La meva posició",
          icon: { kind: "html", html: "<img>", size: [25, 41], anchor: [12, 41] },
        })}
      />,
    );
    expect(mainMarker().title).toBe("La meva posició");
    cleanup();

    // Amb una imatge el nom ja arriba per `alt`: el `title` no cal.
    render(<LeafletMarker spec={spec({ label: "Hidrant Major 3" })} />);
    expect(mainMarker().title).toBeUndefined();
    cleanup();

    // Amb l'anell, la imatge passa a un divIcon i el nom ha d'anar al `title`.
    render(
      <LeafletMarker
        spec={spec({ label: "Hidrant Major 3", selected: true, ringClassName: "ring-selected" })}
      />,
    );
    expect(mainMarker().title).toBe("Hidrant Major 3");
  });

  it("el clic del marcador només informa si és interactiu", () => {
    const onClick = vi.fn();
    render(<LeafletMarker spec={spec({ onClick })} />);

    mainMarker().eventHandlers?.click?.();
    expect(onClick).toHaveBeenCalledTimes(1);
    cleanup();

    render(<LeafletMarker spec={spec({ onClick, interactive: false })} />);
    mainMarker().eventHandlers?.click?.();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("en arrossegar dona la posició com a lat/lon", () => {
    const onDragEnd = vi.fn();
    render(<LeafletMarker spec={spec({ draggable: true, onDragEnd })} />);

    expect(mainMarker().draggable).toBe(true);
    mainMarker().eventHandlers?.dragend?.({
      target: { getLatLng: () => ({ lat: 42.2, lng: 1.9 }) },
    });

    expect(onDragEnd).toHaveBeenCalledWith({ lat: 42.2, lon: 1.9 });
  });

  it("el popup només surt si el spec en porta", () => {
    render(<LeafletMarker spec={spec({ popup: <p>Fitxa</p> })} />);
    expect(screen.getByText("Fitxa")).toBeTruthy();
    cleanup();

    render(<LeafletMarker spec={spec()} />);
    expect(screen.queryByTestId("popup")).toBeNull();
  });

  it("l'ordre entre marcadors arriba com a zIndexOffset", () => {
    render(<LeafletMarker spec={spec({ zIndex: 7 })} />);

    expect(mainMarker().zIndexOffset).toBe(7);
  });
});
