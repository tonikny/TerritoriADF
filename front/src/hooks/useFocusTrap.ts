import { useEffect, useRef, type RefObject } from "react";

/**
 * Elements que reben el focus dins del contenidor. Els desactivats i els
 * `tabindex="-1"` en queden fora pel selector; el filtre de sota també treu el
 * que està amagat per a lectors de pantalla.
 */
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/**
 * Atrapa el focus dins d'un contenidor modal (V8-06).
 *
 * En muntar-se posa el focus al primer element interactiu, fa que `Tab` i
 * `Maj+Tab` es queden dins del contenidor i que `Escape` cride `onEscape`. En
 * desmuntar-se, torna el focus a qui el tenia: és el que fa que tancar un
 * diàleg no deixe l'usuari de teclat al principi del document.
 *
 * No s'usa al bottomsheet: no és modal, i atrapar-hi el focus impediria
 * arribar al mapa i a la resta de la pàgina.
 */
export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  { onEscape }: { onEscape?: () => void } = {},
): void {
  // El gestor es llig una sola vegada: un `onEscape` nou a cada render no ha de
  // fer tornar a entrar el focus al diàleg.
  const escapeRef = useRef(onEscape);
  useEffect(() => {
    escapeRef.current = onEscape;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusables = (): HTMLElement[] =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.getAttribute("aria-hidden") !== "true" && element.tabIndex !== -1,
      );

    focusables()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!escapeRef.current) {
          return;
        }
        event.preventDefault();
        escapeRef.current();
        return;
      }
      if (event.key !== "Tab") {
        return;
      }
      const items = focusables();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      const current = document.activeElement;
      const outside = !(current instanceof Node) || !container.contains(current);
      if (event.shiftKey && (current === first || outside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (current === last || outside)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      opener?.focus();
    };
  }, [containerRef]);
}
