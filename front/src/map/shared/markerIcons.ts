import type { TitolMode } from "@/map/core/zoomThresholds";
import type { MarkerIcon } from "@/map/core/types";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type {
  IncidenciaFeature,
  IncidenciaPrecisio,
  IncidenciaPrioritat,
} from "@territoriadf/contracts/incidencies";
import { getHidrantIconUrl, getHidrantStatus, hidrant_shadow } from "@/utils/hidrantIcons";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";

export const USER_ICON_URL = "/images/icons/marker-icon-green.png";

/**
 * Pin amb una mica de transparència (posició pròpia i mesura). És HTML i no una
 * imatge del contracte perquè `MarkerIcon` no té opacitat i així no cal tocar
 * els dos adaptadors.
 */
function translucentPin(url: string): MarkerIcon {
  return {
    kind: "html",
    html: `<img src="${url}" width="25" height="41" alt="" style="display:block;opacity:0.7">`,
    size: [25, 41],
    anchor: [12, 41],
  };
}

export const USER_ICON = translucentPin(USER_ICON_URL);

/** Inici de la mesura marcat al mapa: blau, diferent del final. */
export const MEASURE_START_ICON_URL = "/images/icons/marker-icon-blue.png";
export const MEASURE_START_ICON = translucentPin(MEASURE_START_ICON_URL);

/** Punt de mesura: vermell, per no confondre'l amb la posició pròpia ni amb un node. */
export const MEASURE_TARGET_ICON_URL = "/images/icons/marker-icon-red.png";
export const MEASURE_TARGET_ICON = translucentPin(MEASURE_TARGET_ICON_URL);

export const CREATE_ICON: MarkerIcon = {
  kind: "image",
  url: "/images/icons/marker-icon-gold.png",
  size: [25, 41],
  anchor: [12, 41],
};

export function hidrantIcon(feature: HidrantFeature): MarkerIcon {
  return {
    kind: "image",
    url: getHidrantIconUrl(getHidrantStatus(feature.properties.ui_fields)),
    size: [25, 41],
    anchor: [12, 41],
    shadowUrl: hidrant_shadow,
    shadowSize: [41, 41],
  };
}

/** Amplada màxima de l'etiqueta d'un marcador, en píxels CSS. */
const TITOL_MAX_WIDTH = 180;

/** Amplada estimada del text d'un títol i el seu farciment. */
function titolLabelWidth(titol: string): number {
  return Math.ceil(titol.length * 7) + 14;
}

/** Etiqueta de títol que es pinta per damunt d'un marcador. */
function titolLabelHtml(titol: string, width: number, mode: TitolMode): string {
  const hoverClass = mode === "hover" ? " marker-titol--hover" : "";
  return `<span class="marker-titol${hoverClass}" style="display:block;max-width:${width}px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-bottom:2px;padding:1px 5px;border-radius:6px;background:rgba(255,255,255,0.92);color:#0f172a;font-size:11px;font-weight:600;line-height:1.3;box-shadow:0 1px 2px rgba(15,23,42,0.3)">${escapeXml(titol)}</span>`;
}

/**
 * Etiqueta amb el títol sencer, amagada fins que es prem el marcador. Només es
 * posa si el títol curt quedarà retallat amb punts suspensius.
 */
function titolFullHtml(titol: string): string {
  return `<span class="marker-titol-full">${escapeXml(titol)}</span>`;
}

/** Alçada que ocupa l'etiqueta de títol per damunt del marcador. */
const TITOL_LABEL_HEIGHT = 20;

/**
 * Marcador HTML amb una etiqueta de títol per damunt si el mode ho permet.
 * La mida s'amplia per encabir el text i l'ancoratge es desplaça el mateix que
 * l'etiqueta, perquè el punt geogràfic no es mogui. El contenidor no captura el
 * ratolí: només la icona i el títol visible són clicables, i així l'espai buit
 * de l'etiqueta no tapa el mapa.
 */
function withTitol(
  className: string,
  parts: { html: string; size: [number, number]; anchor: [number, number] },
  titol: string,
  mode: TitolMode,
): MarkerIcon {
  if (mode === "none" || !titol) {
    return { kind: "html", className, ...parts };
  }
  const estimated = titolLabelWidth(titol);
  const labelWidth = Math.min(TITOL_MAX_WIDTH, Math.max(28, estimated));
  const width = Math.max(labelWidth, parts.size[0]);
  const height = parts.size[1] + TITOL_LABEL_HEIGHT;
  const full = estimated > TITOL_MAX_WIDTH ? titolFullHtml(titol) : "";
  return {
    kind: "html",
    className,
    html: `<div style="position:relative;width:${width}px;height:${height}px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;pointer-events:none">${full}${titolLabelHtml(titol, labelWidth, mode)}<div style="flex:none;pointer-events:auto;cursor:pointer">${parts.html}</div></div>`,
    size: [width, height],
    anchor: [(width - parts.size[0]) / 2 + parts.anchor[0], TITOL_LABEL_HEIGHT + parts.anchor[1]],
  };
}

/**
 * Punt d'interès: rodona blanca amb la vora blau-verd, la icona triada a dins
 * i una petita punta a les 7h. Amb un mode de títol actiu, el nom surt en una
 * etiqueta per damunt de la rodona.
 */
export function puntInteresIcon(feature: PuntInteresFeature, mode: TitolMode = "none"): MarkerIcon {
  const emoji = feature.properties.icona;
  return withTitol(
    "punt-interes-marker",
    {
      html: `<div style="position:relative;width:28px;height:34px"><svg width="28" height="34" viewBox="0 0 28 34" style="display:block;overflow:visible;filter:drop-shadow(0 1px 2px rgba(15,23,42,0.45))"><path d="M10.86 26.61 L4 31.32 L4.65 23.03 A13 13 0 1 1 10.86 26.61 Z" fill="#ffffff" stroke="#0e7490" stroke-width="2" stroke-linejoin="round"/></svg><span style="position:absolute;left:0;top:0;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:15px;line-height:1">${emoji}</span></div>`,
      size: [28, 34],
      anchor: [14, 14],
    },
    feature.properties.titol,
    mode,
  );
}

/**
 * Pin d'incidència amb la mateixa silueta i ancoratge que els hidrants (25×41,
 * la punta a baix), però amb el dibuix del tipus a dins i el color de la
 * prioritat. És SVG en línia perquè el pin pugui canviar de color i de dibuix
 * sense fitxers d'imatge per cada combinació.
 *
 * Només les incidències de precisió `EXACTA` porten punta. Les d'àrea, de
 * municipi o de precisió desconeguda es pinten com una rodona centrada al
 * punt, perquè no assenyalen un punt exacte.
 */
const INCIDENCIA_PIN_PATH =
  "M12.5 1.4 C5.7 1.4 0.8 6.7 0.8 13.2 C0.8 19.5 9.8 31.5 12.5 40.6 C15.2 31.5 24.2 19.5 24.2 13.2 C24.2 6.7 19.3 1.4 12.5 1.4 Z";
const INCIDENCIA_PIN_GLYPH_TRANSFORM = "translate(5.5 5.2) scale(0.5833)";
const INCIDENCIA_POINT_GLYPH_TRANSFORM = "translate(6 6) scale(0.7083)";

// Font única del color per prioritat: el pin i els punts de la llegenda el
// llegeixen tots dos d'aquí.
export const INCIDENCIA_PRIORITY_COLORS: Record<IncidenciaPrioritat, string> = {
  BAIXA: "#15803d",
  MITJANA: "#f59e0b",
  ALTA: "#dc2626",
};

// El degradat de volum és el mateix al pin (SVG) i als punts de la llegenda
// (CSS), perquè el color es vegi igual als dos llocs.
const INCIDENCIA_GLOSS_STOPS = [
  { offset: 0, rgb: "255, 255, 255", opacity: 0.42 },
  { offset: 0.5, rgb: "255, 255, 255", opacity: 0 },
  { offset: 1, rgb: "0, 0, 0", opacity: 0.16 },
] as const;

export const INCIDENCIA_PIN_GLOSS = `linear-gradient(180deg, ${INCIDENCIA_GLOSS_STOPS.map(
  (stop) => `rgba(${stop.rgb}, ${stop.opacity}) ${stop.offset * 100}%`,
).join(", ")})`;

const INCIDENCIA_GLOSS_SVG_STOPS = INCIDENCIA_GLOSS_STOPS.map(
  (stop) =>
    `<stop offset="${stop.offset}" stop-color="rgb(${stop.rgb})" stop-opacity="${stop.opacity}"/>`,
).join("");

// Dibuixos en un quadre de 24×24; el pin els escala i els posa al centre del
// cercle. `fill-rule="evenodd"` al grup fa els forats de les subformes.
const INCIDENCIA_GLYPH_GENERICA =
  '<path d="M12 2.5 L22.5 21 H1.5 Z M10.9 9 H13.1 V15 H10.9 Z M10.9 16.5 H13.1 V18.7 H10.9 Z"/>';

const INCIDENCIA_GLYPHS: Record<string, string> = {
  FOC: '<path d="M12.5 1.8 C11.8 5.2 10.9 6.7 9.6 7.6 C7.9 9.5 5.5 11.2 5.5 14.6 A7 7 0 0 0 19.5 14.6 C19.5 12.4 18.4 10.4 17.3 8.8 C17 10.7 16 11.8 14.9 12.3 C15.2 8.8 14.2 5 12.5 1.8 Z M12.2 12.6 C10.9 14.2 9.7 15.6 9.7 17.4 A2.6 2.6 0 0 0 14.9 17.4 C14.9 15.6 13.6 14.1 12.2 12.6 Z"/>',
  FUM: '<circle cx="8" cy="8.5" r="4"/><circle cx="13" cy="6.5" r="4.2"/><circle cx="16.5" cy="9.8" r="3.5"/><rect x="5" y="8.8" width="13" height="4.8" rx="2.2"/><rect x="10" y="13" width="4" height="8.5" rx="1.2"/>',
};

// El cotxe necessita les rodes del color del pin amb contorn blanc.
function accidentGlyph(background: string): string {
  return `<path d="M3.5 12.2 L5.7 7 H18.3 L20.5 12.2 V16 H3.5 Z M7.2 9 H11.2 V12 H6.2 Z M12.8 9 H16.8 L18.3 12 H12.8 Z"/><circle cx="7.5" cy="17.6" r="2.4" fill="${background}" stroke="#ffffff" stroke-width="1.6"/><circle cx="16.5" cy="17.6" r="2.4" fill="${background}" stroke="#ffffff" stroke-width="1.6"/>`;
}

function incidenciaGlyph(tipus: string, background: string): string {
  const key = tipus.toUpperCase();
  if (key === "ACCIDENT") {
    return accidentGlyph(background);
  }
  return INCIDENCIA_GLYPHS[key] ?? INCIDENCIA_GLYPH_GENERICA;
}

interface IncidenciaMarkerOptions {
  tipus: string;
  precisio: IncidenciaPrecisio;
  fill: string;
  /** Nom accessible; si falta, el dibuix queda decoratiu. */
  label?: string;
}

interface IncidenciaMarkerSvg {
  html: string;
  size: [number, number];
  anchor: [number, number];
}

function incidenciaMarkerParts({
  tipus,
  precisio,
  fill,
  label,
}: IncidenciaMarkerOptions): IncidenciaMarkerSvg {
  const glyph = incidenciaGlyph(tipus, fill);
  const gradientId = `incidencia-pin-${fill.replace(/[^a-zA-Z0-9]/g, "")}`;
  const accessibility = label
    ? ` role="img" aria-label="${escapeXml(label)}"`
    : ' aria-hidden="true"';
  const style =
    'style="display:block;overflow:visible;filter:drop-shadow(0 1px 1.5px rgba(15,23,42,0.45))"';
  // El segon traç és un gloss blanc a dalt i una ombra a baix: dona volum al
  // pin sense un fitxer d'imatge per color, com el degradat dels hidrants.
  const defs = `<defs><linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1">${INCIDENCIA_GLOSS_SVG_STOPS}</linearGradient></defs>`;

  if (precisio === "EXACTA") {
    return {
      html: `<svg width="25" height="41" viewBox="0 0 25 41"${accessibility} ${style}>${defs}<path d="${INCIDENCIA_PIN_PATH}" fill="${fill}" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/><path d="${INCIDENCIA_PIN_PATH}" fill="url(#${gradientId})"/><g transform="${INCIDENCIA_PIN_GLYPH_TRANSFORM}" fill="#ffffff" fill-rule="evenodd">${glyph}</g></svg>`,
      size: [25, 41],
      anchor: [12.5, 41],
    };
  }

  return {
    html: `<svg width="29" height="29" viewBox="0 0 29 29"${accessibility} ${style}>${defs}<circle cx="14.5" cy="14.5" r="13.2" fill="${fill}" stroke="#ffffff" stroke-width="1.5"/><circle cx="14.5" cy="14.5" r="13.2" fill="url(#${gradientId})"/><g transform="${INCIDENCIA_POINT_GLYPH_TRANSFORM}" fill="#ffffff" fill-rule="evenodd">${glyph}</g></svg>`,
    size: [29, 29],
    anchor: [14.5, 14.5],
  };
}

/** Dibuix SVG del marcador d'incidència, per pintar-lo també a la llegenda. */
export function incidenciaMarkerSvg(
  tipus: string,
  precisio: IncidenciaPrecisio,
  color: string,
): string {
  return incidenciaMarkerParts({ tipus, precisio, fill: color }).html;
}

/**
 * Incidència amb títol opcional per damunt, com els punts d'interès.
 */
export function incidenciaIcon(feature: IncidenciaFeature, mode: TitolMode = "none"): MarkerIcon {
  const { properties } = feature;
  // Leaflet no posa `alt` a les icones HTML (només a les imatges), així que el
  // nom accessible del marcador surt d'aquí.
  const parts = incidenciaMarkerParts({
    tipus: properties.tipus,
    precisio: properties.precisio,
    fill: INCIDENCIA_PRIORITY_COLORS[properties.prioritat],
    label: `Incidència ${properties.titol}`,
  });
  return withTitol("incidencia-marker", parts, properties.titol, mode);
}

export function ageColor(receivedAt: number): string {
  const age = Date.now() - receivedAt;
  if (age < 120_000) {
    return "#15803d";
  }
  if (age < 300_000) {
    return "#ca8a04";
  }
  if (age < 600_000) {
    return "#ea580c";
  }
  return "#dc2626";
}

const TRACKING_FONT_SIZE = 12;
const TRACKING_FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
// --- Ajustos de l'etiqueta (tot en píxels CSS) ---------------------------------
/** Alçada de la píndola. Menys = més estilitzada. */
const TRACKING_PILL_HEIGHT = 18;
/** Farciment horitzontal a cada costat del text. */
const TRACKING_PAD_X = 5;
/** Gruix del contorn blanc (es dibuixa centrat sobre la vora). */
const TRACKING_STROKE = 1.5;
/** Amplada mínima perquè els noms molt curts no quedin raquítics. */
const TRACKING_MIN_WIDTH = 38;
/** Inclinació de tota l'etiqueta (graus; negatiu = cap amunt a la dreta). */
const TRACKING_ANGLE_DEG = -40;
/** Direcció de la punta girada (graus; 90 = vertical cap avall). */
const TRACKING_TAIL_ANGLE_DEG = 78;
/** Longitud de la punta des de la cantonada inferior esquerra. */
const TRACKING_TAIL_LENGTH = 13;
/** On enllaça la punta amb la vora inferior, des del final de la corba esquerra. */
const TRACKING_TAIL_JOIN_X = 1.5;
/** Punt de la corba esquerra on arrenca la punta (graus del cercle). */
const TRACKING_TAIL_JOIN_ANGLE_DEG = 132;
/** Marge del llenç perquè el contorn i l'ombra no quedin tallats. */
const TRACKING_MARGIN = Math.ceil(TRACKING_STROKE / 2) + 2;

const px = (value: number): number => Math.round(value * 10) / 10;

let measureContext: CanvasRenderingContext2D | null = null;

/** Amplada del nom amb la mateixa font que el text de l'etiqueta. */
function measureTrackingLabel(label: string): number {
  if (typeof document === "undefined") {
    return label.length * 7.5;
  }
  if (!measureContext) {
    measureContext = document.createElement("canvas").getContext("2d");
  }
  if (!measureContext) {
    return label.length * 7.5;
  }
  measureContext.font = `700 ${TRACKING_FONT_SIZE}px ${TRACKING_FONT_FAMILY}`;
  return measureContext.measureText(label).width;
}

function escapeXml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  };
  return value.replace(/[&<>"']/g, (char) => entities[char] ?? char);
}

/**
 * Etiqueta d'OwnTracks: píndola girada amb la punta a la cantonada inferior
 * esquerra i el nom de l'usuari. La punta queda exactament a la posició real
 * (`anchor`), `size` cobreix tota l'etiqueta girada perquè sigui clicable
 * sencera, i `popupAnchor` posa el popup just a sobre del text.
 */
export function trackingPin(label: string, backgroundColor: string): MarkerIcon {
  const labelWidth = Math.ceil(measureTrackingLabel(label));
  const pillWidth = Math.max(TRACKING_MIN_WIDTH, labelWidth + TRACKING_PAD_X * 2);
  const radius = TRACKING_PILL_HEIGHT / 2;

  // La punta penja vertical a la pantalla. En coordenades de la píndola va
  // girada amb l'etiqueta: així el contorn surt de la mateixa cantonada i es
  // pot enllaçar amb la vora sense trencar-lo.
  const tailRadians = ((TRACKING_TAIL_ANGLE_DEG - TRACKING_ANGLE_DEG) * Math.PI) / 180;
  const tailDir = { x: Math.cos(tailRadians), y: Math.sin(tailRadians) };
  const corner = { x: radius - radius * Math.SQRT1_2, y: radius + radius * Math.SQRT1_2 };
  const tip = {
    x: corner.x + tailDir.x * TRACKING_TAIL_LENGTH,
    y: corner.y + tailDir.y * TRACKING_TAIL_LENGTH,
  };

  // Punts on el contorn de la píndola s'obre cap a la punta: la vora inferior i
  // la corba esquerra. El traç és un sol camí, perquè la punta quedi cosida a
  // la píndola (amb dues figures separades es veia el contorn blanc entremig).
  const joinAngle = (TRACKING_TAIL_JOIN_ANGLE_DEG * Math.PI) / 180;
  const joinLeft = {
    x: radius + radius * Math.cos(joinAngle),
    y: radius + radius * Math.sin(joinAngle),
  };
  const joinRight = { x: radius + TRACKING_TAIL_JOIN_X, y: TRACKING_PILL_HEIGHT };
  // Costats de la cua: rectes. Qualsevol bulb els fa agafar aspecte d'ou.
  const rightControl = {
    x: (joinRight.x + tip.x) / 2,
    y: (joinRight.y + tip.y) / 2,
  };
  const leftControl = {
    x: (joinLeft.x + tip.x) / 2,
    y: (joinLeft.y + tip.y) / 2,
  };

  const shape = [
    `M ${px(joinLeft.x)} ${px(joinLeft.y)}`,
    `A ${px(radius)} ${px(radius)} 0 0 1 ${px(radius)} 0`,
    `L ${px(pillWidth - radius)} 0`,
    `A ${px(radius)} ${px(radius)} 0 0 1 ${px(pillWidth - radius)} ${px(TRACKING_PILL_HEIGHT)}`,
    `L ${px(joinRight.x)} ${px(TRACKING_PILL_HEIGHT)}`,
    `Q ${px(rightControl.x)} ${px(rightControl.y)} ${px(tip.x)} ${px(tip.y)}`,
    `Q ${px(leftControl.x)} ${px(leftControl.y)} ${px(joinLeft.x)} ${px(joinLeft.y)}`,
    "Z",
  ].join(" ");

  // Girem tota l'etiqueta al voltant de la punta, que és l'ancoratge.
  const radians = (TRACKING_ANGLE_DEG * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const rotate = (point: { x: number; y: number }) => {
    const dx = point.x - tip.x;
    const dy = point.y - tip.y;
    return {
      x: tip.x + dx * cos - dy * sin,
      y: tip.y + dx * sin + dy * cos,
    };
  };

  const outline = [
    { x: 0, y: 0 },
    { x: pillWidth, y: 0 },
    { x: pillWidth, y: TRACKING_PILL_HEIGHT },
    { x: 0, y: TRACKING_PILL_HEIGHT },
    tip,
    joinLeft,
    joinRight,
    rightControl,
    leftControl,
  ].map(rotate);

  const minX = Math.min(...outline.map((point) => point.x)) - TRACKING_MARGIN;
  const maxX = Math.max(...outline.map((point) => point.x)) + TRACKING_MARGIN;
  const minY = Math.min(...outline.map((point) => point.y)) - TRACKING_MARGIN;
  const maxY = Math.max(...outline.map((point) => point.y)) + TRACKING_MARGIN;
  const width = Math.ceil(maxX - minX);
  const height = Math.ceil(maxY - minY);
  const anchorX = tip.x - minX;
  const anchorY = tip.y - minY;

  // El popup s'ancora sobre la vora superior del text, no damunt de l'extrem
  // que queda més amunt amb l'etiqueta girada.
  const popup = rotate({ x: pillWidth / 2, y: 0 });

  return {
    kind: "html",
    className: "",
    size: [width, height],
    anchor: [anchorX, anchorY],
    popupAnchor: [px(popup.x - tip.x), px(popup.y - tip.y - 2)],
    html: `<svg width="${width}" height="${height}" viewBox="${px(minX)} ${px(minY)} ${width} ${height}" style="display:block;overflow:visible">
      <g transform="rotate(${TRACKING_ANGLE_DEG} ${px(tip.x)} ${px(tip.y)})" style="filter:drop-shadow(0 1px 1.5px rgba(15,23,42,0.45))">
        <path d="${shape}" fill="${backgroundColor}" stroke="#ffffff" stroke-width="${TRACKING_STROKE}" stroke-linejoin="round"/>
        <text x="${px(pillWidth / 2)}" y="${px(TRACKING_PILL_HEIGHT / 2)}" text-anchor="middle" dominant-baseline="central" font-family='${TRACKING_FONT_FAMILY}' font-size="${TRACKING_FONT_SIZE}" font-weight="700" letter-spacing="0.15" fill="#ffffff">${escapeXml(label)}</text>
      </g>
    </svg>`,
  };
}
