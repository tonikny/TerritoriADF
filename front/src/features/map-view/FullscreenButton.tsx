import { useEffect, useState } from "react";
import { floatingButtonClass } from "@/styles/uiStyles";
import { Glyph } from "@/shared/ui/Glyphs";

/**
 * Pantalla completa de la pàgina sencera, no d'un contenidor intern: el
 * navegador només pinta el subarbre de `document.fullscreenElement`, i amb
 * `#app-shell` els portals a `document.body` (menú de capes, toasts) quedaven
 * fora. Amb l'arrel, `body` sempre hi és dins.
 */
export function FullscreenButton() {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement !== null);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void document.documentElement.requestFullscreen();
    }
  };

  return (
    <button
      onClick={toggleFullscreen}
      className={floatingButtonClass}
      title={isFullscreen ? "Sortir de pantalla completa" : "Pantalla completa"}
    >
      <Glyph name={isFullscreen ? "collapse" : "expand"} size={20} strokeWidth={2.1} />
    </button>
  );
}
