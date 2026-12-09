/**
 * Error fatal del motor de mapa preparat per a `POST /api/client-errors`.
 *
 * El comptador només diu que hi ha hagut una caiguda; aquest error diu per què.
 * La pila és la de debò (no s'inventa) i el missatge porta un prefix perquè al
 * panell es distingeixi una caiguda del motor d'un error qualsevol de la SPA.
 */

const PREFIX = "Motor de mapa: ";

function describe(value: unknown): string {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  if (value instanceof Error && value.message) {
    return value.message;
  }
  return "error desconegut";
}

/** Embolcalla l'error amb el prefix i conserva el nom i la pila originals. */
export function engineErrorForReport(value: unknown): Error {
  const original = value instanceof Error ? value : null;
  const wrapped = new Error(`${PREFIX}${describe(value)}`);

  if (original) {
    wrapped.name = original.name;
    if (original.stack) {
      wrapped.stack = original.stack;
    }
  }

  return wrapped;
}
