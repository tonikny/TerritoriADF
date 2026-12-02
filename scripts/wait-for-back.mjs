#!/usr/bin/env node
/**
 * wait-for-back — espera que el backend contesti abans d'arrencar el frontend.
 *
 * `npm run dev` engega el back (`tsx watch`, que primer migra la BD) i el front
 * alhora. El front no ha d'esperar un temps fix —`sleep 3` no existeix a
 * `cmd.exe` ni a PowerShell i endevina—, sinó que l'API estigui llesta. Es
 * consulta `GET /readyz`, que només respon 200 quan la BD és oberta i les
 * migracions són aplicades (vegeu `back/src/routes/health.ts`); mentre respon
 * 503 es continua esperant.
 *
 * Variables:
 *   - `BACKEND_URL` (per defecte `http://127.0.0.1:3033/readyz`): canvia-la si
 *     el backend no escolta al port 3033.
 *   - `WAIT_FOR_BACK_TIMEOUT_MS` (per defecte 60 s).
 *
 * Ús: `node scripts/wait-for-back.mjs` (el crida `npm run dev`; no cal res més).
 */
const target = process.env.BACKEND_URL ?? "http://127.0.0.1:3033/readyz";
const timeoutMs = Number(process.env.WAIT_FOR_BACK_TIMEOUT_MS ?? 60_000);
const pollMs = 250;

const startedAt = Date.now();

/** Una consulta; retorna el motiu si encara no està llest. */
async function attempt() {
  try {
    const response = await fetch(target, { signal: AbortSignal.timeout(2_000) });
    if (response.ok) {
      return { ready: true, reason: "" };
    }
    return { ready: false, reason: `HTTP ${response.status}` };
  } catch (error) {
    return { ready: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

let last = { ready: false, reason: "sense resposta" };

while (Date.now() - startedAt < timeoutMs) {
  last = await attempt();
  if (last.ready) {
    console.log(`wait-for-back: ${target} llest (${Date.now() - startedAt} ms).`);
    process.exit(0);
  }
  await new Promise((resolve) => setTimeout(resolve, pollMs));
}

console.error(
  `wait-for-back: ${target} no ha contestat en ${timeoutMs} ms (${last.reason}).\n` +
    "Comprova que `npm run dev -w back` arrenca: cal `back/.env` complet i la BD migrada.\n" +
    "Si el backend escolta en un altre port, passa'l amb BACKEND_URL=http://127.0.0.1:<port>/readyz.",
);
process.exit(1);
