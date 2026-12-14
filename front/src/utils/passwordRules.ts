import type { FieldErrors } from "@/shared/ui/fieldErrors";

/**
 * Regles de les contrasenyes noves. Les comparteixen el formulari de canvi, la
 * pantalla d'un enllaç d'accés i el hook que envia a l'API: el missatge i la
 * regla es canvien en un sol lloc.
 *
 * Les claus són les dels camps (`current-password`, `new-password` i
 * `repeat-password`), així que el resultat es pot passar directament al
 * `fieldErrorProps` del camp. L'ordre de les claus és l'ordre en què s'han de
 * corregir els errors.
 */
export function passwordErrors(
  draft: { current: string; next: string; repeat: string },
  minLength: number,
  options: { requireCurrent?: boolean } = {},
): FieldErrors {
  const { requireCurrent = true } = options;
  const errors: FieldErrors = {};

  if (requireCurrent && !draft.current) {
    errors["current-password"] = "Escriu la contrasenya actual.";
  }
  if (!draft.next) {
    errors["new-password"] = "Escriu la contrasenya nova.";
  } else if (draft.next.length < minLength) {
    errors["new-password"] = `La contrasenya ha de tenir almenys ${minLength} caràcters.`;
  } else if (!draft.repeat) {
    errors["repeat-password"] = "Repeteix la contrasenya.";
  } else if (draft.next !== draft.repeat) {
    errors["repeat-password"] = "Les contrasenyes noves no coincideixen.";
  }

  return errors;
}
