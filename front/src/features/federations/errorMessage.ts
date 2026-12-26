/** Missatge d'un error si n'és un; si no, el missatge genèric de l'acció. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
