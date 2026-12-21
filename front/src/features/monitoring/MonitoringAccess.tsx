import type { AccessEventResult } from "@territoriadf/contracts/monitoring";
import { useState, type FormEvent } from "react";

import { apiErrorMessage } from "@/shared/api/client";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { Glyph } from "@/shared/ui/Glyphs";
import { compactSelectClass, inputClass, secondaryRowClass } from "@/styles/uiStyles";
import { ACCESS_KIND_LABELS, ACCESS_RESULT_LABELS, agoText } from "./format";
import { useMonitoringAccess } from "./useMonitoring";

/**
 * Accessos registrats: qui ha entrat, quan, des d'on i amb quin resultat.
 * És on es mira un atac de força bruta o un canvi de contrasenya.
 */
export function MonitoringAccess() {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<AccessEventResult | "all">("all");
  const [username, setUsername] = useState("");
  const [applied, setApplied] = useState("");

  const events = useMonitoringAccess(
    {
      ...(result === "all" ? {} : { result }),
      ...(applied ? { username: applied } : {}),
    },
    open,
  );

  function apply(event: FormEvent) {
    event.preventDefault();
    setApplied(username.trim());
  }

  return (
    <CollapsibleSection
      title="Accessos"
      icon={<Glyph name="key" />}
      open={open}
      onToggle={() => setOpen(!open)}
      tone="admin"
    >
      <div className="space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={result}
            onChange={(e) => setResult(e.target.value as AccessEventResult | "all")}
            className={`${compactSelectClass} max-w-36`}
            aria-label="Filtra els accessos per resultat"
          >
            <option value="all">Tots els resultats</option>
            <option value="ok">Correcte</option>
            <option value="fail">Fallit</option>
            <option value="blocked">Bloquejat</option>
          </select>
          <form className="flex flex-1 gap-2" onSubmit={apply}>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={inputClass}
              placeholder="Usuari"
              aria-label="Filtra els accessos per usuari"
            />
            <button type="submit" className={secondaryRowClass}>
              Filtra
            </button>
          </form>
        </div>

        {events.isPending && <p className="text-muted m-0">Carregant accessos…</p>}
        {events.error && <p className="text-alert m-0">{apiErrorMessage(events.error)}</p>}
        {events.data?.length === 0 && (
          <p className="text-muted m-0">Cap accés amb aquest filtre.</p>
        )}

        <ul className="space-y-1 list-none p-0 m-0">
          {events.data?.map((event, index) => {
            const outcome = ACCESS_RESULT_LABELS[event.result];
            return (
              <li
                // `access_events` no té id: dues entrades del mateix usuari al
                // mateix mil·lisegon serien la mateixa clau, així que l'índex hi entra.
                key={`${event.at}-${index}`}
                className="flex flex-wrap items-baseline gap-x-2"
              >
                <span className="text-xs text-muted tabular-nums">{agoText(event.at)}</span>
                <span className="text-ink">{ACCESS_KIND_LABELS[event.kind]}</span>
                <span className={`text-xs font-semibold ${outcome.className}`}>
                  {outcome.label}
                </span>
                <span className="text-xs text-muted">
                  {event.username ?? "—"} · {event.ip ?? "—"}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </CollapsibleSection>
  );
}
