/**
 * Error fatal del motor de mapa preparat per a `POST /api/client-errors`.
 *
 * El comptador només diu que hi ha hagut una caiguda; aquest error diu per què.
 * La pila és la de debò (no s'inventa) i el missatge porta un prefix perquè al
 * panell es distingeixi una caiguda del motor d'un error qualsevol de la SPA.
 */

const PREFIX = "Motor de mapa: ";

function messageOf(value: unknown): string {
  if (value instanceof Error) {
    return value.message || "error desconegut";
  }
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  return "error desconegut";
}

/** Embolcalla l'error amb el prefix i conserva el nom i la pila originals. */
export function engineErrorForReport(value: unknown): Error {
  const wrapped = new Error(`${PREFIX}${messageOf(value)}`);

  if (value instanceof Error) {
    wrapped.name = value.name;
    // Sense pila pròpia no s'hi posa la d'aquest fitxer: el panell no ha de
    // veure un marc fals, i agruparia caigudes distintes a la mateixa fila.
    if (value.stack) {
      wrapped.stack = value.stack;
    }
  }

  return wrapped;
}
