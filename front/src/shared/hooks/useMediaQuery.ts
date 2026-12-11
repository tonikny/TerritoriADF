import { useEffect, useState } from "react";

/**
 * Si una media query es compleix ara mateix, i s'actualitza quan canvia.
 *
 * Serveix per muntar una sola vegada el contingut que el CSS ensenyava en dos
 * llocs alhora (el panell lateral i el full inferior del mòbil): si tots dos
 * contenidors són al DOM, el contingut es munta dos cops i cada còpia fa les
 * seues consultes.
 *
 * Sense `matchMedia` (jsdom, entorns sense finestra) torna `fallback`, que per
 * defecte és `true`: els tests i qualsevol entorn sense pantalla es queden amb
 * la disposició d'escriptori.
 */
export function useMediaQuery(query: string, fallback = true): boolean {
  const supported = typeof window !== "undefined" && typeof window.matchMedia === "function";
  const [matches, setMatches] = useState(() =>
    supported ? window.matchMedia(query).matches : fallback,
  );

  useEffect(() => {
    if (!supported) {
      return;
    }
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    // El primer render pot haver caigut abans del canvi de mida.
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query, supported]);

  return matches;
}
