import { errorTextId, type FieldErrors } from "./fieldErrors";

/**
 * Missatge d'error d'un camp, amb `role="alert"` perquè s'anuncie en aparéixer.
 * Va fora del `<label>`: si anés a dins, el text passaria a formar part del nom
 * del camp i el lector el diria dos cops.
 */
export function FieldError({ field, errors }: { field: string; errors: FieldErrors }) {
  const message = errors[field];
  if (!message) {
    return null;
  }
  return (
    <p id={errorTextId(field)} role="alert" className="m-0 mt-1 text-sm text-alert">
      {message}
    </p>
  );
}
