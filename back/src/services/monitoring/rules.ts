// El motor d'alertes és **pur**: rep una foto de les mètriques i l'estat desat, i
// retorna els missatges i l'estat nou. Així es pot provar sense xarxa, sense
// rellotge i sense BD, i les regles de conducta viuen en un sol lloc:
// transició (no estat), llindar + duració, histèresi, cooldown per clau a la BD,
// agrupació, recuperació només per als P1 i silenci de desplegament.
import { isHostStale } from "../hostSeries.js";
import { CORE_RULES } from "./rulesCore.js";
import { HOST_RULES } from "./rulesHost.js";
import { minutesOfDay } from "./text.js";
import type { AlertMessage, AlertSnapshot, AlertStates, Rule, RuleState } from "./types.js";

/** Finestra dels P2: fora d'aquestes hores l'avís s'ajorna, no es perd. */
const P2_WINDOW = { from: 8 * 60, to: 22 * 60 };

/** Cooldown per clau: el mateix que el dels errors (`monitoring_issues.last_alert_at`). */
const COOLDOWN_MS = 30 * 60 * 1000;

/** L'ordre de l'array és l'ordre dels avisos d'un mateix tick. */
export const RULES: readonly Rule[] = [...CORE_RULES, ...HOST_RULES];

function emptyState(): RuleState {
  return { active: false, above_since: null, ticks: 0, last_sent_at: null, notified: false };
}

function withinCooldown(lastSentAt: string | null, now: string): boolean {
  if (!lastSentAt) {
    return false;
  }
  const elapsed = Date.parse(now) - Date.parse(lastSentAt);
  return Number.isFinite(elapsed) && elapsed >= 0 && elapsed < COOLDOWN_MS;
}

function isWithinWindow(iso: string, window: { from: number; to: number }): boolean {
  const minutes = minutesOfDay(iso);
  return minutes >= window.from && minutes < window.to;
}

function isSilenced(snapshot: AlertSnapshot): boolean {
  return (
    snapshot.silencedUntil !== null && Date.parse(snapshot.silencedUntil) > Date.parse(snapshot.now)
  );
}

/**
 * Avaluar totes les regles sobre una foto. Retorna només el que s'ha d'enviar i
 * l'estat nou: no toca la BD, no llegeix el rellotge i no envia res.
 */
export function evaluate(
  snapshot: AlertSnapshot,
  states: AlertStates,
): { messages: AlertMessage[]; states: AlertStates } {
  const messages: AlertMessage[] = [];
  const next: AlertStates = {};
  // Una sèrie aturada no és una foto del present: les regles del host no han de
  // sonar amb la darrera mostra d'ahir.
  const current =
    snapshot.host && isHostStale(snapshot.host, snapshot.now)
      ? { ...snapshot, host: null }
      : snapshot;
  const silenced = isSilenced(current);

  for (const rule of RULES) {
    const previous = states[rule.key] ?? emptyState();
    const state: RuleState = { ...previous };

    // Amb silenci (desplegament) no es mou res: quan s'aixequi, la duració
    // torna a comptar-se i no s'avisa d'un reinici previst.
    if (silenced) {
      next[rule.key] = state;
      continue;
    }

    const value = rule.value(current);
    if (value === null) {
      // Sense dada no es pot avaluar; si no estava activa, es reinicia la duració.
      if (!state.active) {
        state.ticks = 0;
        state.above_since = null;
      }
      next[rule.key] = state;
      continue;
    }

    const canSend = rule.level === "P1" || isWithinWindow(current.now, rule.window ?? P2_WINDOW);

    if (!state.active) {
      if (value >= rule.high) {
        state.ticks += 1;
        if (state.above_since === null) {
          state.above_since = current.now;
        }
        if (state.ticks >= rule.ticks && canSend) {
          // El cooldown no impedeix l'activació, només el missatge: la regla
          // queda armada i no reenviarà fins que torni a creuar-se.
          if (!withinCooldown(state.last_sent_at, current.now)) {
            messages.push({
              key: rule.key,
              level: rule.level,
              text: rule.fire(value, current, state.above_since),
            });
            state.last_sent_at = current.now;
            state.notified = true;
          }
          state.active = true;
        }
      } else {
        state.ticks = 0;
        state.above_since = null;
      }
    } else if (value < rule.low) {
      state.active = false;
      state.ticks = 0;
      state.above_since = null;
      if (rule.recover && state.notified && canSend) {
        messages.push({ key: rule.key, level: rule.level, text: rule.recover(value, current) });
      }
      state.notified = false;
    }

    next[rule.key] = state;
  }

  return { messages, states: next };
}
