import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

import { db } from "../src/db/index.js";
import {
  federationAnnouncementAttachments,
  federationAnnouncements,
  federations,
} from "../src/db/schema.js";
import {
  attachmentFilePath,
  attachmentsDirectory,
  attachmentStorageStats,
  readAttachmentFile,
  reconcileAttachmentFiles,
  removeAttachmentFile,
  writeAttachmentFile,
} from "../src/services/federationAttachmentStore.js";
import { storageStats } from "../src/services/storageStats.js";
import { resetWorld } from "./helpers/db.js";

beforeEach(() => {
  resetWorld();
});

describe("magatzem de fitxers dels adjunts", () => {
  it("viu al costat de la BD temporal i escriu de manera atòmica amb permisos privats", () => {
    const file = attachmentFilePath("comunicat-1");
    expect(file).toBe(path.join(attachmentsDirectory(), "comunicat-1"));
    expect(attachmentsDirectory()).toBe(
      path.join(path.dirname(process.env.DB_PATH!), "attachments"),
    );

    writeAttachmentFile("comunicat-1", Buffer.from("primer"));
    expect(readAttachmentFile("comunicat-1")?.toString()).toBe("primer");
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    expect(fs.statSync(attachmentsDirectory()).mode & 0o777).toBe(0o700);

    writeAttachmentFile("comunicat-1", Buffer.from("segon"));
    expect(readAttachmentFile("comunicat-1")?.toString()).toBe("segon");
    expect(fs.readdirSync(attachmentsDirectory())).toEqual(["comunicat-1"]);
  });

  it("retorna null si el fitxer no hi és i rebutja ids amb camins", () => {
    expect(readAttachmentFile("inexistent")).toBeNull();
    expect(() => attachmentFilePath("../fora")).toThrow(/no vàlid/);
    expect(() => attachmentFilePath("a/b")).toThrow(/no vàlid/);
  });

  it("esborra el fitxer i no falla si ja no hi és", () => {
    writeAttachmentFile("comunicat-2", Buffer.from("dades"));
    removeAttachmentFile("comunicat-2");
    expect(readAttachmentFile("comunicat-2")).toBeNull();
    expect(() => removeAttachmentFile("comunicat-2")).not.toThrow();
  });

  it("compta fitxers i bytes i inclou els adjunts en el total de dades", () => {
    fs.rmSync(attachmentsDirectory(), { recursive: true, force: true });
    expect(attachmentStorageStats()).toEqual({ count: 0, bytes: 0 });

    writeAttachmentFile("a", Buffer.alloc(10));
    writeAttachmentFile("b", Buffer.alloc(20));
    expect(attachmentStorageStats()).toEqual({ count: 2, bytes: 30 });
    const stats = storageStats();
    expect(stats.databaseBytes).toBeGreaterThan(0);
    expect(stats.totalBytes).toBe((stats.databaseBytes ?? 0) + 30);
  });

  it("reconciliació esborra fitxers orfes i temporals i conserva els de la BD", () => {
    db.insert(federations).values({ id: 1, nom: "Comarcal" }).run();
    db.insert(federationAnnouncements)
      .values({ id: "known", federation_id: 1, all_adfs: true, titol: "Títol", cos: "Text" })
      .run();
    db.insert(federationAnnouncementAttachments)
      .values({
        announcement_id: "known",
        filename: "cartell.pdf",
        mime_type: "application/pdf",
        size: 4,
        uploaded_at: "2026-12-20T10:00:00.000Z",
      })
      .run();

    writeAttachmentFile("known", Buffer.from("pdf"));
    writeAttachmentFile("orfe", Buffer.from("res"));
    fs.writeFileSync(path.join(attachmentsDirectory(), "known.tmp-123"), "temporal");

    expect(reconcileAttachmentFiles()).toEqual({ removed: 2, kept: 1 });
    expect(fs.readdirSync(attachmentsDirectory())).toEqual(["known"]);
    expect(readAttachmentFile("orfe")).toBeNull();
  });

  it("reconciliació sense directori no fa res", () => {
    fs.rmSync(attachmentsDirectory(), { recursive: true, force: true });
    expect(reconcileAttachmentFiles()).toEqual({ removed: 0, kept: 0 });
  });
});
