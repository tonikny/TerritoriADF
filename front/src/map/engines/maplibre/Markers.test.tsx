// @vitest-environment jsdom
//
// Marcadors de l'adaptador MapLibre: icona imatge o HTML, popup, anell de
// selecció, cercle i arrossegament. Són DOM dins del mapa, així que es poden
// provar amb els components de react-maplibre doblats.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { forwardRef, useImperativeHandle, useRef, type ReactNode } from "react";
import type { MapMarkerSpec } from "@/map/core/types";

import { MaplibreMarker } from "./Markers";

type MarkerProps = {
  children?: ReactNode;
  offset?: [number, number];
  draggable?: boolean;
  onClick?: () => void;
  onDragEnd?: (event: { lngLat: { lat: number; lng: number } }) => void;
  style?: { zIndex?: number };
};

const captured = vi.hoisted(() => ({ marker: null as MarkerProps | null }));

vi.mock("@turf/circle", () => ({
  default: () => ({
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [] },
  }),
}));

vi.mock("@vis.gl/react-maplibre", () => ({
  Marker: forwardRef<HTMLDivElement, MarkerProps>((props, ref) => {
    captured.marker = props;
    const el = useRef<HTMLDivElement>(null);
    useImperativeHandle(
      ref,
      () =>
        ({
          getElement: () => el.current,
        }) as unknown as HTMLDivElement,
    );
    return (
      <div data-testid="marker" ref={el} onClick={() => props.onClick?.()}>
        {props.children}
      </div>
    );
  }),
  Popup: forwardRef<HTMLDivElement, { children?: ReactNode }>((props, ref) => {
    const el = useRef<HTMLDivElement>(null);
    useImperativeHandle(
      ref,
      () =>
        ({
          getElement: () => el.current,
        }) as unknown as HTMLDivElement,
    );
    return (
      <div data-testid="popup" ref={el}>
        {props.children}
      </div>
    );
  }),
  Source: ({ children }: { children?: ReactNode }) => <div data-testid="source">{children}</div>,
  Layer: ({ id }: { id: string }) => <div data-testid="layer" data-layer={id} />,
}));

const ICON_IMAGE = {
  kind: "image" as const,
  url: "/icons/hidrant.png",
  size: [24, 32] as [number, number],
  anchor: [12, 32] as [number, number],
  shadowUrl: "/icons/hidrant-shadow.png",
};

const ICON_HTML = {
  kind: "html" as const,
  html: "<b>GI</b>",
  size: [20, 20] as [number, number],
  anchor: [10, 10] as [number, number],
  className: "marker-gi",
};

function spec(overrides: Partial<MapMarkerSpec> = {}): MapMarkerSpec {
  return {
    id: "m1",
    position: { lat: 42.1, lon: 1.8 },
    icon: ICON_IMAGE,
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  captured.marker = null;
});

describe("MaplibreMarker", () => {
  it("una icona d'imatge porta la imatge i la seva ombra", () => {
    const { container } = render(<MaplibreMarker spec={spec()} />);

    const images = [...container.querySelectorAll("img")];
    expect(images.map((img) => img.getAttribute("src"))).toEqual([
      "/icons/hidrant-shadow.png",
      "/icons/hidrant.png",
    ]);
  });

  it("una icona HTML s'insereix tal qual amb la seva classe", () => {
    const { container } = render(<MaplibreMarker spec={spec({ icon: ICON_HTML })} />);

    const html = container.querySelector(".marker-gi");
    expect(html?.querySelector("b")?.textContent).toBe("GI");
  });

  it("en seleccionar una icona HTML el contingut clicat no es substitueix", () => {
    const { container, rerender } = render(<MaplibreMarker spec={spec({ icon: ICON_HTML })} />);
    const content = container.querySelector(".marker-gi b");

    rerender(
      <MaplibreMarker
        spec={spec({ icon: ICON_HTML, selected: true, ringClassName: "ring-selected" })}
      />,
    );

    expect(container.querySelector(".marker-gi b")).toBe(content);
    expect(container.querySelector(".ring-selected")).toBeTruthy();
  });

  it("desplaça el marcador perquè l'àncora quedi al punt", () => {
    render(<MaplibreMarker spec={spec()} />);

    // La meitat de la mida menys l'àncora: (12−12, 16−32).
    expect(captured.marker?.offset).toEqual([0, -16]);
  });

  it("posa el label del spec com a nom accessible del marcador", () => {
    render(<MaplibreMarker spec={spec({ label: "Hidrant Major 3" })} />);

    const element = screen.getByTestId("marker");
    expect(element.getAttribute("role")).toBe("img");
    expect(element.getAttribute("aria-label")).toBe("Hidrant Major 3");
  });

  it("treu el nom si el spec no en porta", () => {
    const { rerender } = render(<MaplibreMarker spec={spec({ label: "Hidrant Major 3" })} />);
    rerender(<MaplibreMarker spec={spec()} />);

    const element = screen.getByTestId("marker");
    expect(element.hasAttribute("role")).toBe(false);
    expect(element.hasAttribute("aria-label")).toBe(false);
  });

  it("un clic sobre el títol del marcador també obre la fitxa", () => {
    const onClick = vi.fn();
    render(
      <MaplibreMarker
        spec={spec({
          onClick,
          icon: {
            ...ICON_HTML,
            html: '<span class="marker-titol">Títol del punt</span><b>GI</b>',
          },
        })}
      />,
    );

    fireEvent.click(screen.getByText("Títol del punt"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("els marcadors amb acció són botons que s'activen amb Enter i Espai", () => {
    const onClick = vi.fn();
    render(<MaplibreMarker spec={spec({ label: "Hidrant Major 3", onClick })} />);

    const element = screen.getByTestId("marker");
    expect(element.getAttribute("role")).toBe("button");
    expect(element.getAttribute("tabindex")).toBe("0");
    fireEvent.keyDown(element, { key: "Enter" });
    fireEvent.keyDown(element, { key: " " });
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("el títol complet es mostra mentre es prem el marcador", () => {
    render(
      <MaplibreMarker
        spec={spec({
          icon: {
            ...ICON_HTML,
            html: '<span class="marker-titol-full">Títol llarg</span><b>GI</b>',
          },
        })}
      />,
    );

    const element = screen.getByTestId("marker");
    fireEvent.pointerDown(element);
    expect(element.classList.contains("marker-titol-open")).toBe(true);
  });

  it("un clic crida el clic del spec i obre el popup", () => {
    const onClick = vi.fn();
    render(<MaplibreMarker spec={spec({ onClick, popup: <p>Fitxa</p> })} />);

    expect(screen.queryByText("Fitxa")).toBeNull();
    fireEvent.click(screen.getByTestId("marker"));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Fitxa")).toBeTruthy();
  });

  it("un marcador decoratiu no respon al clic", () => {
    const onClick = vi.fn();
    render(<MaplibreMarker spec={spec({ onClick, interactive: false, popup: <p>Fitxa</p> })} />);

    fireEvent.click(screen.getByTestId("marker"));

    expect(onClick).not.toHaveBeenCalled();
    expect(screen.queryByText("Fitxa")).toBeNull();
  });

  it("un clic fora del popup el tanca, i un de dins no", () => {
    render(<MaplibreMarker spec={spec({ popup: <p>Fitxa</p> })} />);
    fireEvent.click(screen.getByTestId("marker"));

    fireEvent.pointerDown(screen.getByTestId("marker"));
    expect(screen.getByText("Fitxa")).toBeTruthy();

    fireEvent.pointerDown(document.body);
    expect(screen.queryByText("Fitxa")).toBeNull();
  });

  it("en arrossegar informa de la posició nova", () => {
    const onDragEnd = vi.fn();
    render(<MaplibreMarker spec={spec({ draggable: true, onDragEnd })} />);

    expect(captured.marker?.draggable).toBe(true);
    // MapLibre dona `lng`; l'aplicació treballa amb `lon`.
    captured.marker?.onDragEnd?.({ lngLat: { lat: 42.2, lng: 1.9 } });

    expect(onDragEnd).toHaveBeenCalledWith({ lat: 42.2, lon: 1.9 });
  });

  it("un cercle dibuixa l'àrea amb dues capes", () => {
    render(
      <MaplibreMarker
        spec={spec({
          id: "c1",
          circle: { radiusMeters: 100, color: "#f00", weight: 2, fillOpacity: 0.2 },
        })}
      />,
    );

    const layers = screen.getAllByTestId("layer").map((el) => el.dataset.layer);
    expect(layers).toEqual(["circle-c1-fill", "circle-c1-line"]);
  });

  it("posa z-index 0 si el spec no en porta i el conserva si en porta", () => {
    render(<MaplibreMarker spec={spec()} />);
    expect(captured.marker?.style).toEqual({ zIndex: 0 });
    cleanup();

    render(<MaplibreMarker spec={spec({ zIndex: 2 })} />);
    expect(captured.marker?.style).toEqual({ zIndex: 2 });
  });

  it("la selecció dibuixa un anell dins del mateix marcador, centrat a l'àncora", () => {
    const { container } = render(
      <MaplibreMarker spec={spec({ selected: true, ringClassName: "ring-selected" })} />,
    );

    const ring = container.querySelector<HTMLElement>(".ring-selected");
    expect(ring).toBeTruthy();
    expect(ring?.style.left).toBe("-10px");
    expect(ring?.style.top).toBe("10px");
    expect(container.querySelectorAll("[data-testid='marker']")).toHaveLength(1);
  });
});
