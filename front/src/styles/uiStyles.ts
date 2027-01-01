export const floatingButtonClass =
  "bg-white text-ink border border-border-strong rounded-md w-8.5 h-8.5 cursor-pointer z-990 shadow-control flex items-center justify-center p-0";

export const controlContainerClass = "absolute flex flex-col gap-2.5 z-990 pointer-events-none";

export const controlItemClass = "pointer-events-auto";

/** Botó d'acció només icona: quadrat de 32 px, la mateixa alçada que la resta de controls. */
export const iconButtonClass =
  "inline-flex items-center justify-center min-h-8 min-w-8 p-0 bg-white text-ink border border-border-strong rounded-md cursor-pointer shadow-control hover:bg-soft active:shadow-none disabled:opacity-50";

/* Base comuna dels camps (input i selects): vora, fons, alçada de 32 px i
   padding vertical. Cada camp hi afegeix mida de text, amplada i cursor; el
   padding horitzontal no hi és perquè el select compacte en fa 8 px, no 10. */
const fieldSurface = "border border-border-strong rounded-md bg-white min-h-8 py-1";

export const inputClass = `${fieldSurface} text-base w-full px-2.5`;

/** Alias amb intenció: avui el `select` comparteix estil amb l'`input`. */
export const selectClass = inputClass;

/** Select compacte per a files d'etiqueta + control; l'amplada la posa qui l'usa. */
export const compactSelectClass = `${fieldSurface} text-sm px-2 cursor-pointer`;

/* Un sol padding horitzontal per a tots els botons (10 px, els mateixos que els
   inputs). Les variants només hi afegeixen alçada, gap i color; repetir un
   `px-*` al consumidor no és fiable (guanya l'utilitat que surt més tard al
   CSS, no la que s'escriu més a prop). */
const buttonPx = "px-2.5";

const secondarySurface = `inline-flex items-center justify-center ${buttonPx} bg-white text-ink border border-border-strong rounded-md cursor-pointer shadow-control hover:bg-soft active:shadow-none`;

/** Icona i text a 2 px: «↓ OSM» de les capçaleres i els botons de fila OSM. */
export const secondaryTightClass = `${secondarySurface} gap-0.5 min-h-8 py-1 text-sm`;

/** Versió de fila de `secondaryTightClass`: menys padding vertical i text de 14 px. */
export const secondaryRowClass = `${secondarySurface} gap-0.5 min-h-8 py-0.5 text-xs`;

/** To de rol: blau per a coordinació, vermell per a administració. */
export type RoleTone = "coord" | "admin";

/** To del rol propi per als blocs de gestió; el rol de federació no el tenyeix. */
export function roleToneFor(role: string | null | undefined): RoleTone | undefined {
  if (role === "admin") {
    return "admin";
  }
  if (role === "coordinador") {
    return "coord";
  }
  return undefined;
}

/**
 * Bloc de rol: mateix patró a tot arreu (fons suau, vora del to i cantonada).
 * Tota peça que assenyali coordinació o administració ha de fer-lo servir.
 */
export function roleSurfaceClass(tone: RoleTone): string {
  return tone === "admin"
    ? "rounded-lg border border-admin-border bg-admin-soft"
    : "rounded-lg border border-coord-border bg-coord-soft";
}

/** Botó secundari amb el fons suau de coordinació (accions de coordinació). */
export const coordButtonClass = `inline-flex items-center justify-center gap-1.5 ${buttonPx} min-h-8 py-1 bg-coord-soft text-ink border border-coord-border rounded-md cursor-pointer shadow-control hover:bg-coord-border/40 active:shadow-none text-sm`;

/** Etiqueta de rol: blau per a coordinació, vermell per a admin, neutre per a la resta. */
export function roleTagClass(role: string | null | undefined): string {
  const surface =
    role === "admin"
      ? "border-admin-border bg-admin-soft text-ink"
      : role === "coordinador"
        ? "border-coord-border bg-coord-soft text-ink"
        : "border-border bg-soft text-muted";
  return `inline-block rounded-full border px-2 py-0.5 text-xs capitalize ${surface}`;
}

export const primaryButtonClass = `inline-flex items-center justify-center gap-1.5 min-h-8 bg-primary text-white ${buttonPx} py-1 border-0 rounded-md cursor-pointer text-sm font-semibold leading-tight`;

/** Botó blanc d'acció: 32 px, la mateixa alçada que inputs, selects i acordions. */
export const secondaryButtonClass = `${secondarySurface} gap-1.5 min-h-8 py-1 text-sm`;

export const dangerButtonClass = `inline-flex items-center justify-center gap-1.5 min-h-8 bg-alert text-white ${buttonPx} py-1 border-0 rounded-md cursor-pointer text-sm font-semibold leading-tight w-full`;

/** Contenidor d'un selector segmentat (Mes/Setmana/Properes); barra amb fons suau. */
export const segmentedControlClass =
  "inline-flex items-center gap-0.5 rounded-md bg-soft border border-border p-0.5";

/** Element d'un selector segmentat; l'actiu porta fons blanc i ombra. */
export const segmentedItemClass = `${buttonPx} inline-flex items-center justify-center min-h-8 rounded-md border-0 bg-transparent text-sm text-muted cursor-pointer hover:text-ink`;

export const segmentedItemActiveClass = "bg-white text-ink font-semibold shadow-control";

/**
 * Base de botó ple: 32 px i text blanc, amb el fons que tria el consumidor
 * (`bg-ok` per operatiu, `bg-warn` per revisió…). No porta cap color propi per
 *què no hi pugui haver xoc de `bg-*`.
 */
export const filledButtonClass = `inline-flex items-center justify-center gap-1 min-h-8 border-0 rounded-md ${buttonPx} py-1 text-sm font-semibold text-white cursor-pointer`;
