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
 */
type FieldErrorProps = { "aria-invalid"?: true; "aria-describedby"?: string };

export function fieldErrorProps(field: string, errors: FieldErrors): FieldErrorProps {
  return errors[field] ? { "aria-invalid": true, "aria-describedby": errorTextId(field) } : {};
}

/**
 * Porta el focus al primer camp amb error quan canvia la llista d'errors: qui
 * navega amb teclat o amb lector no ha de buscar on és el problema.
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
