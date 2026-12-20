import { z } from "zod";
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

/** Resposta de `GET /api/federation`. */
export interface MyFederationResponse {
  federation: MyFederation | null;
}

/**
 * Comunicat d'una federació. `adf_id` nul vol dir per a totes les ADFs de la
 * federació; si porta valor, només el veuen els usuaris d'aquella ADF (i qui
 * gestiona la federació).
 */
export interface FederationAnnouncement {
  id: string;
  federation_id: number;
  adf_id: number | null;
  adf_nom: string | null;
  titol: string;
  cos: string;
  creat_per: string | null;
  autor: string | null;
  creat_at: string;
  actualitzat_at: string;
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

export const federationAnnouncementCreateSchema = z.object({
  titol: z.string().trim().min(1).max(200),
  cos: z.string().trim().min(1).max(4000),
  adf_id: z.number().int().positive().nullable().optional(),
});

export const federationAnnouncementUpdateSchema = z.object({
  titol: z.string().trim().min(1).max(200).optional(),
  cos: z.string().trim().min(1).max(4000).optional(),
  adf_id: z.number().int().positive().nullable().optional(),
});
