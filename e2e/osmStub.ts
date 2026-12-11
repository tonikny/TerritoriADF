// API d'OSM de proves per als tests de navegador.
//
// El backend l'apunta amb `OSM_API_URL` i porta un token fals, així que el push
// d'OSM no surt a la xarxa ni toca dades reals. Cada node triga
// `OSM_STUB_DELAY_MS` (2 s per defecte): el push dura prou perquè el test puga
// veure el progrés, els botons desactivats i la represa en recarregar.
import { createServer, type IncomingMessage } from "node:http";

import { OSM_STUB_PORT } from "./servers";

const DELAY_MS = Number(process.env.OSM_STUB_DELAY_MS ?? 2000);
const CHANGESET_ID = 4242;

let nextNodeId = 9000;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function body(req: IncomingMessage): Promise<string> {
  let text = "";
  for await (const chunk of req) {
    text += String(chunk);
  }
  return text;
}

const server = createServer((req, res) => {
  void (async () => {
    const path = (req.url ?? "/").split("?")[0] ?? "/";

    if (req.method === "GET" && path === "/healthz") {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("ok");
      return;
    }

    await body(req);

    if (req.method === "PUT" && path === "/changeset/create") {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end(String(CHANGESET_ID));
      return;
    }

    if (req.method === "PUT" && /^\/changeset\/\d+\/close$/.test(path)) {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("");
      return;
    }

    if (req.method === "POST" && path === "/nodes") {
      await delay(DELAY_MS);
      res.writeHead(200, { "content-type": "text/plain" });
      res.end(String(nextNodeId++));
      return;
    }

    if (req.method === "PUT" && path.startsWith("/node/")) {
      await delay(DELAY_MS);
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("2");
      return;
    }

    if (req.method === "DELETE" && path.startsWith("/node/")) {
      await delay(DELAY_MS);
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("");
      return;
    }

    if (req.method === "GET" && path.startsWith("/node/")) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end("{}");
      return;
    }

    res.writeHead(404, { "content-type": "text/plain" });
    res.end("no");
  })();
});

server.listen(OSM_STUB_PORT, "127.0.0.1", () => {
  process.stdout.write(
    `OSM de proves a http://127.0.0.1:${OSM_STUB_PORT} (${DELAY_MS} ms per node)\n`,
  );
});
