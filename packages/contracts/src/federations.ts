import { z } from "./zod.js";
import type { FederationRole } from "./permissions.js";

/** Federació d'ADFs (normalment una comarca). */
export interface Federation {
  id: number;
  nom: string;
  created_at: string;
}

/** ADF dins d'una federació. */
export interface FederationAdf {
  id: number;
  nom: string;
}

/** Membre amb rol de federació. */
export interface FederationMember {
  user_id: string;
  username: string;
  adf_id: number | null;
  role: FederationRole;
}

/** Federació amb les ADFs i els membres, per al panell d'administració. */
export interface FederationWithMembers extends Federation {
  adfs: FederationAdf[];
  members: FederationMember[];
}

/** Federació de l'usuari de la sessió (lectura). */
export interface MyFederation {
  id: number;
  nom: string;
  adfs: FederationAdf[];
}

/** Resposta de `GET /api/federation`.
 * `unread_announcements` compta els comunicats visibles que l'usuari no ha marcat
 * com a llegits (0 si no té federació).
 */
export interface MyFederationResponse {
  federation: MyFederation | null;
  unread_announcements: number;
}

/** Tipus de fitxer admesos com a adjunt d'un comunicat. */
export const FEDERATION_ATTACHMENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type FederationAttachmentMime = (typeof FEDERATION_ATTACHMENT_TYPES)[number];

/** Mida màxima d'un adjunt, en bytes, abans de codificar-lo en base64. */
export const FEDERATION_ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024;

/** Metadades de l'adjunt d'un comunicat (el contingut es demana a part). */
export interface FederationAnnouncementAttachment {
  filename: string;
  mime_type: string;
  size: number;
  /** Instant de l'última pujada; serveix perquè la miniatura no quedi en caché. */
  uploaded_at: string;
}

/** Lectura d'un comunicat pels usuaris d'una ADF destinatària. */
export interface FederationAnnouncementAdfRead {
  adf_id: number;
  /** Usuaris de l'ADF que l'han marcat com a llegit. */
  read_count: number;
  /** Total d'usuaris de l'ADF. */
  user_count: number;
}

/**
 * Comunicat d'una federació. Si `all_adfs` és cert, va adreçat a totes les
 * ADFs de la federació i `adfs` les llista totes; si no, `adfs` són les ADFs
 * destinatàries triades (sempre una o més, de la mateixa federació). El veuen
 * els usuaris de les ADFs destinatàries i qui gestiona la federació.
 */
export interface FederationAnnouncement {
  id: string;
  federation_id: number;
  all_adfs: boolean;
  adfs: FederationAdf[];
  titol: string;
  cos: string;
  creat_per: string | null;
  autor: string | null;
  creat_at: string;
  actualitzat_at: string;
  /** Quan l'usuari de la sessió l'ha marcat com a llegit; `null` si no. */
  read_at: string | null;
  /** Quantes persones l'han marcat com a llegit. */
  read_count: number;
  /** Per cada ADF destinatària, quants usuaris l'han llegit i quants n'hi ha. */
  adf_reads: FederationAnnouncementAdfRead[];
  /** Adjunt opcional (PDF o imatge). */
  attachment: FederationAnnouncementAttachment | null;
}

export const federationInputSchema = z.object({
  nom: z.string().trim().min(1).max(120),
  adf_ids: z.array(z.number().int().positive()).max(500).optional(),
});

export const federationUpdateSchema = z.object({
  nom: z.string().trim().min(1).max(120).optional(),
  adf_ids: z.array(z.number().int().positive()).max(500).optional(),
});

export const federationMemberInputSchema = z.object({
  user_id: z.string().min(1),
});

export const federationAnnouncementAttachmentSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  mime_type: z.enum(FEDERATION_ATTACHMENT_TYPES),
  // Base64 amb marge: el handler comprova la mida real després de descodificar.
  data_base64: z
    .string()
    .min(1)
    .max(Math.ceil(FEDERATION_ATTACHMENT_MAX_BYTES / 3) * 4 + 4),
});

/**
 * ADFs destinatàries d'un comunicat: una o més de la seva federació. `null`
 * vol dir totes les ADFs de la federació.
 */
const announcementAdfIdsSchema = z.array(z.number().int().positive()).min(1).max(500).nullable();

export const federationAnnouncementCreateSchema = z.object({
  titol: z.string().trim().min(1).max(200),
  cos: z.string().trim().min(1).max(4000),
  adf_ids: announcementAdfIdsSchema.optional(),
  attachment: federationAnnouncementAttachmentSchema.optional(),
});

export const federationAnnouncementUpdateSchema = z.object({
  titol: z.string().trim().min(1).max(200).optional(),
  cos: z.string().trim().min(1).max(4000).optional(),
  adf_ids: announcementAdfIdsSchema.optional(),
  attachment: federationAnnouncementAttachmentSchema.optional(),
});
