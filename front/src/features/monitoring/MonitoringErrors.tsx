import type {
  MonitoringIssueOrigin,
  MonitoringIssueStatus,
} from "@territoriadf/contracts/monitoring";
import { useState } from "react";

import { apiErrorMessage } from "@/shared/api/client";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { Glyph } from "@/shared/ui/Glyphs";
import { secondaryRowClass } from "@/styles/uiStyles";
import { agoText } from "./format";
import { useIssueEvents, useIssueStatusMutation, useMonitoringIssues } from "./useMonitoring";

const STATUS_OPTIONS: { value: MonitoringIssueStatus | "all"; label: string }[] = [
  { value: "open", label: "Oberts" },
  { value: "resolved", label: "Resolts" },
  { value: "ignored", label: "Ignorats" },
  { value: "all", label: "Tots" },
];

/**
 * Les ocurrències d'un error, amb el `requestId` per creuar-lo amb el log. Un
 * error del navegador no té codi de resposta: la pila és el que cal mirar.
 */
function IssueEvents({ issueId, origin }: { issueId: number; origin: MonitoringIssueOrigin }) {
  const events = useIssueEvents(issueId, true);

  if (events.isPending) {
    return <p className="text-sm text-muted m-0 mt-2">Carregant ocurrències…</p>;
  }
  if (events.error) {
    return <p className="text-sm text-alert m-0 mt-2">{apiErrorMessage(events.error)}</p>;
  }
  if (events.data.events.length === 0) {
    return <p className="text-sm text-muted m-0 mt-2">Sense ocurrències desades.</p>;
  }

  return (
    <ul className="mt-2 space-y-1.5 list-none p-0 m-0">
      {events.data.events.map((event) => (
        <li key={event.id} className="text-xs text-muted leading-snug">
          <span className="text-ink font-semibold">
            {origin === "client" ? "navegador" : event.status_code}
          </span>
          {" · "}
          {agoText(event.at)}
          {event.request_id && (
            <>
              {" · ref. "}
              <code className="text-ink">{event.request_id.slice(0, 8)}</code>
            </>
          )}
          {event.stack && (
            <pre className="mt-1 mb-0 max-h-32 overflow-auto whitespace-pre-wrap break-words text-xs">
              {event.stack}
            </pre>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * Errors agrupats pel fingerprint: els ≥ 500 del backend i els que envia el
 * navegador (`origin: client`, que surten amb l'etiqueta «Navegador» i la ruta
 * de la SPA). «Veure» desplega les ocurrències; «Resoldre» les marca i, si el
 * filtre és «Oberts», desapareix de la llista. «Ignorar» és permanent (ADR
 * 0026): un ignorat no es reobre sol, i el que li arribi es veu com a «N noves».
 */
export function MonitoringErrors() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<MonitoringIssueStatus | "all">("open");
  const [expanded, setExpanded] = useState<number | null>(null);

  const issues = useMonitoringIssues(status, open);
  const mutation = useIssueStatusMutation();

  return (
    <CollapsibleSection
      title="Errors"
      icon={<Glyph name="report" />}
      count={issues.data?.open}
      open={open}
      onToggle={() => setOpen(!open)}
      tone="admin"
    >
      <div className="space-y-2 text-sm">
        <label className="flex items-center justify-between gap-2">
          <span>Mostra</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as MonitoringIssueStatus | "all")}
            className="border border-border-strong rounded-md bg-white min-h-8 py-1 px-2 text-sm cursor-pointer"
            aria-label="Filtra els errors per estat"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        {issues.isPending && <p className="text-muted m-0">Carregant errors…</p>}
        {issues.error && <p className="text-alert m-0">{apiErrorMessage(issues.error)}</p>}
        {issues.data && issues.data.issues.length === 0 && (
          <p className="text-muted m-0">Cap error amb aquest filtre.</p>
        )}

        <ul className="space-y-2 list-none p-0 m-0">
          {issues.data?.issues.map((issue) => (
            <li key={issue.id} className="border-t border-border pt-2 first:border-0 first:pt-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-ink font-semibold break-words">
                    {issue.origin === "client" ? issue.route : `${issue.method} ${issue.route}`}
                  </div>
                  <div className="text-xs text-muted">
                    {issue.origin === "client" && "Navegador · "}
                    {issue.code} · {issue.count}× · {agoText(issue.last_seen)}
                  </div>
                  {issue.status === "ignored" && issue.count > issue.dismissed_count && (
                    <div className="text-xs text-alert">
                      {issue.count - issue.dismissed_count} noves des que es va ignorar
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    className={secondaryRowClass}
                    aria-expanded={expanded === issue.id}
                    onClick={() => setExpanded(expanded === issue.id ? null : issue.id)}
                  >
                    {expanded === issue.id ? "Amaga" : "Veure"}
                  </button>
                  {issue.status !== "ignored" && (
                    <button
                      type="button"
                      className={secondaryRowClass}
                      disabled={mutation.isPending}
                      onClick={() =>
                        mutation.mutate({
                          id: issue.id,
                          status: "ignored",
                        })
                      }
                    >
                      Ignorar
                    </button>
                  )}
                  <button
                    type="button"
                    className={secondaryRowClass}
                    disabled={mutation.isPending}
                    onClick={() =>
                      mutation.mutate({
                        id: issue.id,
                        status: issue.status === "open" ? "resolved" : "open",
                      })
                    }
                  >
                    {issue.status === "open" ? "Resoldre" : "Reobrir"}
                  </button>
                </div>
              </div>
              {expanded === issue.id && <IssueEvents issueId={issue.id} origin={issue.origin} />}
            </li>
          ))}
        </ul>

        {mutation.error && <p className="text-alert m-0">{apiErrorMessage(mutation.error)}</p>}
      </div>
    </CollapsibleSection>
  );
}
