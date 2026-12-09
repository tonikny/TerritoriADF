import { useState } from "react";

import { apiErrorMessage } from "@/shared/api/client";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { Glyph } from "@/shared/ui/Glyphs";
import { compactSelectClass } from "@/styles/uiStyles";
import {
  agoText,
  barWidth,
  clockText,
  ENGINE_LABELS,
  ENGINE_REASON_LABELS,
  engineTotals,
  msText,
  rateText,
  shareText,
} from "./format";
import { useMonitoringOverview } from "./useMonitoring";

/** Número gran amb la seva etiqueta. */
function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="border border-border rounded-md bg-soft px-2 py-1.5">
      <div className="text-lg font-semibold text-ink tabular-nums leading-tight">{value}</div>
      <div className="text-xs text-muted leading-tight">{label}</div>
    </div>
  );
}

/**
 * Resum del servei: peticions, errors, latència i usuaris actius del període,
 * amb el rànquing de rutes. Tot surt de la BD del backend; no hi ha gràfics ni
 * llibreries: la barra és un `div` amb l'amplada proporcional.
 */
export function MonitoringSummary() {
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState<7 | 30>(7);

  const overview = useMonitoringOverview(days, open);
  const data = overview.data;
  const maxRequests = Math.max(1, ...(data?.routes.map((route) => route.requests) ?? []));
  const engines = engineTotals(data?.engines ?? []);
  const engineTotal = engines.reduce((sum, engine) => sum + engine.count, 0);

  return (
    <CollapsibleSection
      title="Resum"
      icon={<Glyph name="layers" />}
      open={open}
      onToggle={() => setOpen(!open)}
    >
      <div className="space-y-2 text-sm">
        <label className="flex items-center justify-between gap-2">
          <span>Període</span>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value) === 30 ? 30 : 7)}
            className={`${compactSelectClass} max-w-28`}
            aria-label="Període del resum"
          >
            <option value={7}>7 dies</option>
            <option value={30}>30 dies</option>
          </select>
        </label>

        {overview.isPending && <p className="text-muted m-0">Carregant el resum…</p>}
        {overview.error && <p className="text-alert m-0">{apiErrorMessage(overview.error)}</p>}

        {data && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Metric label="Peticions" value={data.counters.requests} />
              <Metric label="Errors 5xx" value={data.counters.errors} />
              <Metric label="Taxa d'errors" value={rateText(data.counters.error_rate)} />
              <Metric
                label="p95 de lectura"
                value={data.counters.p95_ms === null ? "—" : msText(data.counters.p95_ms)}
              />
              <Metric label="Peticions lentes" value={data.counters.slow} />
              <Metric label="Usuaris actius" value={data.counters.active_users} />
              <Metric label="Errors oberts" value={data.counters.open_issues} />
              <Metric label="Logins fallits" value={data.counters.failed_logins} />
              <Metric label="Bloquejos" value={data.counters.blocked_logins} />
            </div>

            <div className="text-xs text-muted leading-snug">
              La taxa d'errors és sobre {data.counters.api_requests} peticions d'API (
              {data.counters.api_errors} errors 5xx); les {data.counters.unmatched} a rutes
              inexistents queden fora.
            </div>

            {engines.length > 0 && (
              <div className="space-y-1 text-xs">
                <div className="text-muted leading-snug">
                  Motors de mapa: {engineTotal} casos de Leaflet al període. Només es compten els
                  navegadors que acaben a Leaflet (mai els de MapLibre); és un comptador anònim, ni
                  IP ni usuari. Compara'l amb els usuaris actius del període.
                </div>
                {engines.map((engine) => (
                  <div key={engine.engine} className="border-t border-border pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink">
                        {ENGINE_LABELS[engine.engine]} ({engine.count})
                      </span>
                      <span className="tabular-nums text-muted">
                        {shareText(engine.count, engineTotal)}
                      </span>
                    </div>
                    <div className="text-muted leading-snug">
                      {engine.reasons
                        .map((reason) => `${ENGINE_REASON_LABELS[reason.reason]}: ${reason.count}`)
                        .join(" · ")}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="text-xs text-muted leading-snug">
              Últim tick: {agoText(data.monitor.last_tick_at)} · Últim digest:{" "}
              {data.monitor.last_digest_on ?? "encara no"}
              {data.monitor.silenced_until &&
                ` · Silenci fins a les ${clockText(data.monitor.silenced_until)}`}
            </div>

            {!data.monitor.alerts_enabled && (
              <p className="text-xs text-warn m-0">
                Alertes desactivades: falten <code>TELEGRAM_BOT_TOKEN</code> o{" "}
                <code>TELEGRAM_CHAT_ID</code>. El digest no s'envia.
              </p>
            )}

            {!data.monitor.proxy_trusted && (
              <p className="text-xs text-warn m-0">
                IP del proxy: sense <code>TRUST_PROXY</code>, els accessos apunten a la IP del proxy
                i no a la del client, i els frens per IP (login, Telegram i errors del navegador)
                compten per a tota la instal·lació.
              </p>
            )}

            {data.monitor.host_series === "stale" && (
              <p className="text-xs text-warn m-0">
                Sèrie del host aturada: l'última mostra fa més de 15 min, i les alertes de capacitat
                (OOM, swap, disc) no s'avaluen fins que el cron torni a escriure.
              </p>
            )}

            {data.monitor.host_series === "missing" && (
              <p className="text-xs text-muted m-0">
                Sèrie del host no muntada: les alertes de capacitat (OOM, swap, disc) queden
                inactives.
              </p>
            )}

            {data.routes.length > 0 && (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="text-muted text-left">
                    <th className="font-normal py-1">Ruta</th>
                    <th className="font-normal py-1 text-right">Peticions</th>
                    <th className="font-normal py-1 text-right">Errors</th>
                    <th className="font-normal py-1 text-right">Mitjana</th>
                    <th className="font-normal py-1 text-right">Màxim</th>
                  </tr>
                </thead>
                <tbody>
                  {data.routes.map((route) => (
                    <tr
                      key={`${route.method} ${route.route}`}
                      className="border-t border-border align-top"
                    >
                      <td className="py-1 pr-2">
                        <div className="text-ink break-words">
                          {route.method} {route.route}
                        </div>
                        <div
                          aria-hidden
                          className="mt-0.5 h-1 rounded bg-primary"
                          style={{ width: barWidth(route.requests, maxRequests) }}
                        />
                      </td>
                      <td className="py-1 text-right tabular-nums">{route.requests}</td>
                      <td className="py-1 text-right tabular-nums">{route.errors}</td>
                      <td className="py-1 text-right tabular-nums">{msText(route.avg_ms)}</td>
                      <td className="py-1 text-right tabular-nums">{msText(route.max_ms)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>
    </CollapsibleSection>
  );
}
