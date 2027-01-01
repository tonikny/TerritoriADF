import { useEffect } from "react";

/** Temps que el títol complet queda visible després de deixar de prémer. */
const REVEAL_MS = 2_500;

/**
 * En prémer un marcador (clic, toc o pulsació llarga) ensenya el títol complet
 * si estava retallat. El títol es manté visible un moment després de deixar de
 * prémer perquè es pugui llegir. El CSS decideix què es veu amb la classe
 * `marker-titol-open`.
 */
export function useMarkerTitleReveal(element: HTMLElement | null): void {
  useEffect(() => {
    if (!element) {
      return;
    }
    let timer: number | null = null;

    const hide = () => {
      element.classList.remove("marker-titol-open");
    };
    const show = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      element.classList.add("marker-titol-open");
    };
    const hideLater = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        timer = null;
        hide();
      }, REVEAL_MS);
    };

    element.addEventListener("pointerdown", show);
    element.addEventListener("pointerup", hideLater);
    element.addEventListener("pointercancel", hideLater);
    element.addEventListener("pointerleave", hideLater);

    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      element.removeEventListener("pointerdown", show);
      element.removeEventListener("pointerup", hideLater);
      element.removeEventListener("pointercancel", hideLater);
      element.removeEventListener("pointerleave", hideLater);
      hide();
    };
  }, [element]);
}
