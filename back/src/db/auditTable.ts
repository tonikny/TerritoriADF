import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

import { AUDIT_ENTITIES, type AuditDetails } from "@territoriadf/contracts/audit";

import { auditLogConstraints } from "./constraints.js";

// --- Auditoria de les accions (ADR 0022) ---
//
// Qui ha canviat què, amb un resum curt i sense cossos, contrasenyes ni tokens.
// És historial: `actor_id` i `adf_id` no tenen clau forana a posta, perquè
// esborrar un usuari o una ADF no ha de fer desaparèixer la fila que explica
// qui va fer què (la retenció és de 400 dies, com els resums del monitoratge).
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: text("at").notNull(), // ISO
    actor_id: text("actor_id").notNull(),
    // Nom de l'actor en el moment de l'acció (ADR 0032): `actor_id` és un id i
    // l'usuari es pot esborrar o renombrar. És `null` a les files anteriors a la
    // migració `0023`, que no tenien el nom.
    actor_name: text("actor_name"),
    // Rol/ADF simulats amb «veure com»: avui és el mateix actor, però el camp
    // queda perquè una impersonació real no s'hagi de migrar.
    effective_actor_id: text("effective_actor_id"),
    action: text("action").notNull(), // `hidrant.create`, `usuari.role`…
    entity: text("entity", { enum: [...AUDIT_ENTITIES] }).notNull(),
    entity_id: text("entity_id"),
    adf_id: integer("adf_id"),
    summary: text("summary").notNull(), // truncat a 500 caràcters
    // Canvis «abans → després» (ADR 0032). Opcional: el resum ja diu què ha
    // passat i les accions sense camps comparables no en porten.
    details: text("details", { mode: "json" }).$type<AuditDetails>(),
  },
  (t) => auditLogConstraints(t),
);
