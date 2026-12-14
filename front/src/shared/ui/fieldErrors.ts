import { useEffect, type RefObject } from "react";

/**
 * Errors d'un formulari per camp. La clau és el camp (`titol`, `repeat-password`…)
 * i el valor, el missatge que veu l'usuari.
 */
export type FieldErrors = Partial<Record<string, string>>;

/** Id del paràgraf d'error d'un camp: el fan servir `aria-describedby` i el component. */
export function errorTextId(field: string): string {
  return `${field}-error`;
}

/**
 * Atributs que ha de dur el camp quan té error: `aria-invalid` i el punter al
 * missatge. Sense el segon, el lector anuncia el camp dolent però no diu per què.
 * `hintId` és per als camps que tenen un text d'ajut a davall: així el lector el
 * llig abans de l'error i no es perd.
 */
type FieldErrorProps = { "aria-invalid"?: true; "aria-describedby"?: string };

export function fieldErrorProps(
  field: string,
  errors: FieldErrors,
  hintId?: string,
): FieldErrorProps {
  const ids = [hintId, errors[field] ? errorTextId(field) : null].filter(Boolean);
  return {
    ...(errors[field] ? { "aria-invalid": true as const } : {}),
    ...(ids.length > 0 ? { "aria-describedby": ids.join(" ") } : {}),
  };
}

/**
 * Porta el focus al primer camp amb error quan canvia la llista d'errors: qui
 * navega amb teclat o amb lector no ha de buscar on és el problema. «Primer» és
 * el primer del formulari de dalt a baix, no el de la llista d'errors.
 */
export function useFocusFirstError(
  formRef: RefObject<HTMLFormElement | null>,
  errors: FieldErrors,
): void {
  useEffect(() => {
    if (Object.keys(errors).length === 0) {
      return;
    }
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [formRef, errors]);
}
