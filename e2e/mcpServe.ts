// Arrenca el backend i el front de les proves E2E per a una sessió del MCP de
// Playwright. Fa servir el mateix entorn que `playwright.config.ts` (portat a
// `e2e/servers.ts`) perquè el navegador del MCP trobi l'aplicació a 3103 amb el
// proxy `/api` cap al backend de 3105. Playwright atura els seus servidors en
// acabar cada execució; aquest script els deixa en marxa fins a Ctrl+C.
import { spawn, type ChildProcess } from "node:child_process";

import { BACK_PORT, DEV_FRONT_PORT, backendEnv, frontEnv } from "./servers";

const servers: ChildProcess[] = [
  spawn("npm", ["run", "e2e:serve", "-w", "back"], {
    stdio: "inherit",
    env: backendEnv(DEV_FRONT_PORT),
  }),
  spawn("npm", ["run", "e2e:serve", "-w", "front"], {
    stdio: "inherit",
    env: frontEnv(),
  }),
];

process.stdout.write(
  `MCP: backend a 127.0.0.1:${BACK_PORT} i front a 127.0.0.1:${DEV_FRONT_PORT} (Ctrl+C per aturar)\n`,
);

let closing = false;
const stop = (code: number): void => {
  if (closing) {
    return;
  }
  closing = true;
  for (const child of servers) {
    child.kill("SIGTERM");
  }
  process.exitCode = code;
};

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => stop(0));
}

for (const child of servers) {
  child.on("exit", (code) => stop(code ?? 1));
}
