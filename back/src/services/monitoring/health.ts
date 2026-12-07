// Salut del propi monitoratge per al panell i per a `/readyz`.
import { MonitoringRepository } from "../../db/repositories/monitoringRepository.js";
import { config } from "../../utils/config.js";
import { telegramConfigured } from "../../utils/telegram.js";
import { defaultDeps, type ServiceDeps } from "../deps.js";
import { hostSeriesState, type HostSeriesState } from "../hostSeries.js";
import { SILENCE_KEY } from "./alerts.js";
import { dayOf, daysBefore } from "./text.js";

/** Estat llegible per al panell (el que no és a la BD, no s'inventa). */
export function monitorHealth(deps: ServiceDeps = defaultDeps): {
  last_tick_at: string | null;
  last_digest_on: string | null;
  last_retention_at: string | null;
  alerts_enabled: boolean;
  silenced_until: string | null;
  host_series: HostSeriesState;
  proxy_trusted: boolean;
} {
  const now = deps.clock.nowIso();
  const today = dayOf(now);
  return {
    last_tick_at: MonitoringRepository.getMeta("last_tick_at"),
    last_digest_on: MonitoringRepository.getMeta("last_digest_on"),
    last_retention_at: MonitoringRepository.getMeta("last_retention_at"),
    alerts_enabled: telegramConfigured(),
    silenced_until: MonitoringRepository.getMeta(SILENCE_KEY),
    // Amb el dia anterior n'hi ha prou per distingir «no muntada» d'«aturada».
    host_series: hostSeriesState(config.MONITOR_STATE_DIR, [today, daysBefore(today, 1)], now),
    // Sense `TRUST_PROXY` darrere d'un proxy, `request.ip` és la del proxy: el
    // registre d'accessos desa una IP que no és del client i els frens per IP
    // (login, Telegram i errors del navegador) compten per a tota la instal·lació.
    proxy_trusted: config.TRUST_PROXY,
  };
}
