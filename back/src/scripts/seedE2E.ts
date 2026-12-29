import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";
import type { AdfBoundaryFeature } from "@territoriadf/contracts/adfs";

import { createDatabase } from "../db/database.js";
import { runMigrations } from "../db/migrate.js";
import { adfs, hidrants, telegramBots, users } from "../db/schema.js";
import { encrypt } from "../utils/crypto.js";

/**
 * BD dels tests de navegador: es crea de zero a `.e2e/` amb un món petit i
 * determinista (dues ADFs, quatre usuaris i un hidrant per ADF).
 *
 * No passa per `db/index.ts` a propòsit: eixe mòdul obre la BD del procés en
 * importar-se, i ací volem crear el fitxer abans que cap connexió el tinga
 * obert. `e2eServe.ts` és qui obri la connexió del servidor després.
 *
 * La contrasenya és fixa perquè `seed.ts` en genera una d'aleatòria i un test
 * no la pot conéixer. Només val per a aquesta BD: el camí ha de contindre
 * `.e2e/` i el procés no pot estar en producció.
 */

/** Contrasenya de tots els usuaris del món e2e (es pot canviar amb `E2E_PASSWORD`). */
export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? "ProvaE2E123";

const DB_SUFFIXES = ["", "-wal", "-shm"];

export const ADF_PRIMARY = 278;
export const ADF_NEIGHBOUR = 279;
export const HIDRANT_PRIMARY = "e2e-hidrant-1";
/** Token del bot de l'ADF de prova: el servidor de proves de Telegram l'accepta. */
export const E2E_TELEGRAM_TOKEN = "123456:e2e-telegram-token";
export const HIDRANT_NEIGHBOUR = "e2e-hidrant-279";

/** Rectangle en graus: suficient perquè `isPointInBoundary` i el mapa coincidisquen. */
function rectangleBoundary(
  adfId: number,
  name: string,
  south: number,
  west: number,
  north: number,
  east: number,
): AdfBoundaryFeature {
  return {
    type: "Feature",
    properties: { adf_id: adfId, name },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [west, south],
          [east, south],
          [east, north],
          [west, north],
          [west, south],
        ],
      ],
    },
  };
}

/**
 * Crea (o recrea) la BD del camí indicat i hi deixa el món de partida.
 * Retorna el camí absolut perquè qui crida el puga registrar.
 */
export function prepareE2EDatabase(dbPath = process.env.DB_PATH): string {
  if (process.env.NODE_ENV === "production") {
    throw new Error("El seed e2e no es pot executar amb NODE_ENV=production");
  }
  if (!dbPath || !/(^|[/\\])\.e2e([/\\]|$)/.test(path.resolve(dbPath))) {
    throw new Error(
      `El seed e2e només pot escriure a una BD dins de .e2e/; valor actual: ${dbPath ?? "(sense DB_PATH)"}`,
    );
  }

  const resolved = path.resolve(dbPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  for (const suffix of DB_SUFFIXES) {
    fs.rmSync(`${resolved}${suffix}`, { force: true });
  }
  // Els adjunts dels comunicats viuen al costat de la BD (ADR 0041).
  fs.rmSync(path.join(path.dirname(resolved), "attachments"), { recursive: true, force: true });

  const handle = createDatabase(resolved);
  try {
    runMigrations(handle);

    // Cost 4: només és una BD de proves i el login es fa unes poques vegades.
    const passwordHash = bcrypt.hashSync(E2E_PASSWORD, 4);

    handle.inTransaction(() => {
      handle.db
        .insert(adfs)
        .values([
          {
            id: ADF_PRIMARY,
            nom: "ADF de prova",
            osm_relations: ["R345695"],
            bbox: [41.58, 1.58, 41.62, 1.62],
            center: [41.6, 1.6],
            boundary_geojson: rectangleBoundary(
              ADF_PRIMARY,
              "ADF de prova",
              41.58,
              1.58,
              41.62,
              1.62,
            ),
          },
          {
            id: ADF_NEIGHBOUR,
            nom: "ADF de prova veïna",
            osm_relations: ["R345699"],
            bbox: [41.68, 1.68, 41.72, 1.72],
            center: [41.7, 1.7],
            boundary_geojson: rectangleBoundary(
              ADF_NEIGHBOUR,
              "ADF de prova veïna",
              41.68,
              1.68,
              41.72,
              1.72,
            ),
          },
        ])
        .run();

      handle.db
        .insert(users)
        .values([
          { id: "e2e-admin", username: "admin", password_hash: passwordHash, adf_id: null, role: "admin" },
          {
            id: "e2e-coord-278",
            username: "278/001",
            password_hash: passwordHash,
            adf_id: ADF_PRIMARY,
            role: "coordinador",
          },
          {
            id: "e2e-vol-278",
            username: "278/GI/001",
            password_hash: passwordHash,
            adf_id: ADF_PRIMARY,
            role: "voluntari",
          },
          {
            id: "e2e-coord-279",
            username: "279/001",
            password_hash: passwordHash,
            adf_id: ADF_NEIGHBOUR,
            role: "coordinador",
          },
        ])
        .run();

      // Bot de Telegram connectat a l'ADF de prova. El token xifrat és el del
      // servidor de proves (`e2e/telegramStub.ts`), que respon `getChat` amb un
      // enllaç d'invitació.
      handle.db
        .insert(telegramBots)
        .values({
          id: "e2e-bot-278",
          adf_id: ADF_PRIMARY,
          bot_id: 123456,
          bot_username: "bot_e2e",
          bot_name: "Bot E2E",
          token_enc: encrypt(E2E_TELEGRAM_TOKEN),
          webhook_secret: "e2e-webhook-secret",
          chat_id: 777,
          group_name: "Grup ADF",
          estat: "CONFIGURAT",
        })
        .run();

      handle.db
        .insert(hidrants)
        .values([
          {
            id: HIDRANT_PRIMARY,
            adf_id: ADF_PRIMARY,
            lat: 41.6,
            lon: 1.6,
            osm_tags: {
              emergency: "fire_hydrant",
              "fire_hydrant:type": "pillar",
              "fire_hydrant:position": "sidewalk",
              couplings: "80;110",
              "addr:street": "Carrer de la Prova",
              "addr:housenumber": "1",
              "survey:date": "2026-01-15",
            },
            service_tags: { observacions: "Hidrant de dades de prova (e2e)." },
            sync_status: "SYNCED",
          },
          {
            id: HIDRANT_NEIGHBOUR,
            adf_id: ADF_NEIGHBOUR,
            lat: 41.7,
            lon: 1.7,
            osm_tags: {
              emergency: "fire_hydrant",
              "fire_hydrant:type": "pillar",
              "addr:street": "Carrer de la Veïna",
            },
            service_tags: {},
            sync_status: "SYNCED",
          },
        ])
        .run();
    });
  } finally {
    handle.close();
  }

  return resolved;
}
