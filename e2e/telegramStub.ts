// Servidor local de proves de l'API de Telegram per als tests de navegador.
//
// El backend apunta ací amb `TELEGRAM_API_URL`: així l'estat de Telegram, els
// enviaments i els webhooks es proven de debò sense sortir a la xarxa ni
// dependre d'un bot real. Respon el mateix JSON que Telegram, amb un enllaç
// d'invitació fix.
import { createServer } from "node:http";

import { TELEGRAM_STUB_PORT } from "./servers";

export const INVITE_LINK = "https://t.me/+e2e";

const server = createServer((req, res) => {
  const url = req.url ?? "/";

  if (req.method === "GET" && url === "/healthz") {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("ok");
    return;
  }

  res.setHeader("content-type", "application/json");

  // `getChat` és l'únic que ha de tornar dades: la resta de mètodes només han
  // de dir que han anat bé.
  if (url.endsWith("/getChat")) {
    res.end(
      JSON.stringify({
        ok: true,
        result: {
          id: 777,
          type: "supergroup",
          title: "Grup ADF",
          invite_link: INVITE_LINK,
        },
      }),
    );
    return;
  }

  res.end(JSON.stringify({ ok: true, result: true }));
});

server.listen(TELEGRAM_STUB_PORT, "127.0.0.1", () => {
  process.stdout.write(`Telegram de proves a http://127.0.0.1:${TELEGRAM_STUB_PORT}\n`);
});
