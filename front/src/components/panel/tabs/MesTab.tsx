import { lazy, Suspense, useEffect, useRef } from "react";
import { can } from "@territoriadf/contracts/permissions";

import {
  loadAjudaTab,
  loadConfigTab,
  loadFederacioTab,
  loadUsuarisTab,
} from "@/components/panel/tabModules";
import { useAuth } from "@/contexts/AuthContext";
import { useMyFederation } from "@/features/federations/useFederations";
import type { EngineId } from "@/map/core/types";
import type { EngineChoice } from "@/map/core/engineSelection";
import { useLocalStorage } from "@/shared/hooks/useLocalStorage";
import { Glyph, type GlyphName } from "@/shared/ui/Glyphs";
import { iconButtonClass } from "@/styles/uiStyles";
import { storageKey } from "@/utils/storageKeys";

const UsuarisTab = lazy(() => loadUsuarisTab().then((m) => ({ default: m.UsuarisTab })));
const FederacioTab = lazy(() => loadFederacioTab().then((m) => ({ default: m.FederacioTab })));
const ConfigTab = lazy(() => loadConfigTab().then((m) => ({ default: m.ConfigTab })));
const AjudaTab = lazy(() => loadAjudaTab().then((m) => ({ default: m.AjudaTab })));

type SubId = "usuaris" | "federacio" | "config" | "ajuda";

const ITEMS: { id: SubId; label: string; description: string; glyph: GlyphName }[] = [
  {
    id: "usuaris",
    label: "Usuaris",
    description: "Sessió, compte i gestió d'usuaris",
    glyph: "users",
  },
  {
    id: "federacio",
    label: "Federació",
    description: "Comunicats de la federació",
    glyph: "megaphone",
  },
  {
    id: "config",
    label: "Ajustos",
    description: "Aparença, motor de mapa, Telegram i monitoratge",
    glyph: "settings",
  },
  {
    id: "ajuda",
    label: "Ajuda",
    description: "Manual d'ús i llegenda",
    glyph: "help",
  },
];

/**
 * Pestanya «Més»: agrupa Usuaris, Ajustos i Ajuda perquè la barra del mòbil
 * tingui cinc pestanyes i les etiquetes hi cabin amb la lletra gran. Cada
 * subpanell s'obre dins el mateix panell amb una capçalera i una tornada; Escape
 * també torna enrere i el focus va al botó que l'havia obert. El subpanell obert
 * es desa a `localStorage`, i tornar a la llista el neteja.
 */
export function MesTab({
  engine,
  engineChoice,
  onEngineChange,
}: {
  engine?: EngineId | undefined;
  engineChoice?: EngineChoice | undefined;
  onEngineChange?: ((choice: EngineChoice) => void) | undefined;
} = {}) {
  const { user } = useAuth();
  const isAdmin = user !== null && can(user.permissions, "manage_federations");
  const unreadAnnouncements = useMyFederation().data?.unread_announcements ?? 0;
  const items = ITEMS.filter(
    (item) =>
      item.id !== "federacio" || (user !== null && (user.federation_id !== null || isAdmin)),
  );
  const [storedOpen, setOpen] = useLocalStorage<SubId | null>(storageKey("mes_subtab"), null);
  const open = items.some((item) => item.id === storedOpen) ? storedOpen : null;
  const containerRef = useRef<HTMLDivElement>(null);
  /** Subpanell que ha d'endur-se el focus en tornar a la llista. */
  const returnFocusRef = useRef<SubId | null>(null);

  const goBack = () => {
    returnFocusRef.current = open;
    setOpen(null);
  };

  useEffect(() => {
    const subtab = returnFocusRef.current;
    if (open !== null || subtab === null) {
      return;
    }
    returnFocusRef.current = null;
    containerRef.current?.querySelector<HTMLButtonElement>(`[data-subtab="${subtab}"]`)?.focus();
  }, [open]);

  useEffect(() => {
    if (open === null) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      returnFocusRef.current = open;
      setOpen(null);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open, setOpen]);

  const activeItem = items.find((item) => item.id === open);

  return (
    <div className="p-4" ref={containerRef}>
      {activeItem ? (
        <>
          <div className="flex items-center gap-2 mb-3">
            <button
              type="button"
              onClick={goBack}
              aria-label="Torna a Més"
              title="Torna a Més"
              className={iconButtonClass}
            >
              <Glyph name="chevron" size={16} className="rotate-180" />
            </button>
            <h3 className="panel-title m-0">{activeItem.label}</h3>
          </div>
          <Suspense fallback={<p className="text-sm text-muted">Carregant…</p>}>
            {open === "usuaris" && <UsuarisTab />}
            {open === "federacio" && <FederacioTab />}
            {open === "config" && (
              <ConfigTab
                engine={engine}
                engineChoice={engineChoice}
                onEngineChange={onEngineChange}
              />
            )}
            {open === "ajuda" && <AjudaTab />}
          </Suspense>
        </>
      ) : (
        <>
          <h3 className="panel-title mb-3">Més</h3>
          <div className="flex flex-col gap-2">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                data-subtab={item.id}
                onClick={() => setOpen(item.id)}
                className="flex items-center gap-3 w-full text-left border border-border rounded-xl p-3 bg-white hover:border-primary hover:bg-soft cursor-pointer"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Glyph name={item.glyph} size={22} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-base font-bold text-ink">{item.label}</span>
                  <span className="block text-xs text-muted">
                    {item.id === "federacio" && isAdmin
                      ? "Comunicats i gestió de federacions"
                      : item.description}
                  </span>
                </span>
                {item.id === "federacio" && unreadAnnouncements > 0 && (
                  <span
                    aria-label={`${unreadAnnouncements} comunicats nous`}
                    className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-white"
                  >
                    {unreadAnnouncements}
                  </span>
                )}
                <Glyph name="chevron" size={16} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
