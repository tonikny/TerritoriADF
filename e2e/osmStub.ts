// API d'OSM de proves per als tests de navegador.
//
// El backend l'apunta amb `OSM_API_URL` i porta un token fals, així que el push
// d'OSM no surt a la xarxa ni toca dades reals. Cada escriptura de node triga
// `OSM_STUB_DELAY_MS` (2 s per defecte): el push dura prou perquè el test puga
// veure el progrés, els botons desactivats i la represa en recarregar.
import { createServer, type ServerResponse } from "node:http";

import { OSM_STUB_PORT } from "./servers";

const DELAY_MS = Number(process.env.OSM_STUB_DELAY_MS ?? 2000);

let nextNodeId = 9000;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function send(res: ServerResponse, text: string, status = 200): void {
  res.writeHead(status, { "content-type": "text/plain" });
  res.end(text);
}

const server = createServer((req, res) => {
  void (async () => {
    const method = req.method;
    const path = (req.url ?? "/").split("?")[0] ?? "/";

    if (method === "GET" && path === "/healthz") return send(res, "ok");
    if (method === "PUT" && path === "/changeset/create") return send(res, "4242");
    if (method === "PUT" && path.startsWith("/changeset/") && path.endsWith("/close")) {
      return send(res, "");
    }
    // El push mira si el node ja existeix abans de crear-lo.
    if (method === "GET" && path.startsWith("/node/")) return send(res, "{}", 404);

    // Les escriptures són el que fa durar el push.
    if (method === "POST" && path === "/nodes") {
      await delay(DELAY_MS);
      return send(res, String(nextNodeId++));
    }
    if ((method === "PUT" || method === "DELETE") && path.startsWith("/node/")) {
      await delay(DELAY_MS);
      return send(res, method === "PUT" ? "2" : "");
    }

    send(res, "ruta desconeguda", 404);
  })();
});

server.listen(OSM_STUB_PORT, "127.0.0.1", () => {
  process.stdout.write(
    `OSM de proves a http://127.0.0.1:${OSM_STUB_PORT} (${DELAY_MS} ms per node)\n`,
  );
});
