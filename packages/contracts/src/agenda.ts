import { z } from "./zod.js";

/** Tipus d'activitat de l'agenda d'una ADF. */
export const AGENDA_TIPUS = ["guardia", "formacio", "assemblea", "manteniment", "altre"] as const;
export const agendaTipusSchema = z.enum(AGENDA_TIPUS);
export type AgendaTipus = (typeof AGENDA_TIPUS)[number];

/** Arxivat d'un recordatori: com a molt una setmana abans. */
export const AGENDA_REMINDER_MAX_MINUTES = 10080;

/**
 * Qui pot veure l'esdeveniment: només la seva ADF, totes les ADFs o totes les
 * ADFs d'una federació (`FEDERACIO`, amb `federation_id` obligatòria).
 */
export const AGENDA_VISIBILITATS = ["ADF_PRIVADA", "TOTES_ADFS", "FEDERACIO"] as const;
export const agendaVisibilitatSchema = z.enum(AGENDA_VISIBILITATS);
export type AgendaVisibilitat = (typeof AGENDA_VISIBILITATS)[number];

/** Instant ISO 8601 en UTC (sufix `Z`). */
const isoUtcSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/, "Cal una data ISO 8601 en UTC")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Data invàlida");

/** Persona assistent a un esdeveniment: id i nom d'usuari. */
export interface AgendaEventAttendee {
  id: string;
  username: string;
}

export interface AgendaEvent {
  id: string;
  adf_id: number;
  /** Federació destinatària quan `visibilitat` és `FEDERACIO`; si no, `null`. */
  federation_id: number | null;
  titol: string;
  descripcio: string | null;
  tipus: AgendaTipus;
  inici: string;
  fi: string;
  tot_el_dia: boolean;
  lloc: string | null;
  visibilitat: AgendaVisibilitat;
  /** Minuts abans de l'inici per enviar el recordatori; `null` si no n'hi ha. */
  recordatori_minuts: number | null;
  /** Persones assistents, ordenades pel nom d'usuari. */
  assistents: AgendaEventAttendee[];
  creat_per: string | null;
  creat_at: string;
  actualitzat_at: string;
}

export const agendaEventCreateSchema = z.object({
  adf_id: z.coerce.number().int().positive().optional(),
  titol: z.string().trim().min(1).max(200),
  descripcio: z.string().max(2000).nullable().optional(),
  tipus: agendaTipusSchema,
  inici: isoUtcSchema,
  fi: isoUtcSchema,
  tot_el_dia: z.boolean().optional(),
  lloc: z.string().max(200).nullable().optional(),
  visibilitat: agendaVisibilitatSchema.optional(),
  recordatori_minuts: z
    .number()
    .int()
    .min(1)
    .max(AGENDA_REMINDER_MAX_MINUTES)
    .nullable()
    .optional(),
});
export type AgendaEventCreate = z.infer<typeof agendaEventCreateSchema>;

export const agendaEventUpdateSchema = z.object({
  adf_id: z.coerce.number().int().positive().optional(),
  titol: z.string().trim().min(1).max(200).optional(),
  descripcio: z.string().max(2000).nullable().optional(),
  tipus: agendaTipusSchema.optional(),
  inici: isoUtcSchema.optional(),
  fi: isoUtcSchema.optional(),
  tot_el_dia: z.boolean().optional(),
  lloc: z.string().max(200).nullable().optional(),
  visibilitat: agendaVisibilitatSchema.optional(),
  recordatori_minuts: z
    .number()
    .int()
    .min(1)
    .max(AGENDA_REMINDER_MAX_MINUTES)
    .nullable()
    .optional(),
});
export type AgendaEventUpdate = z.infer<typeof agendaEventUpdateSchema>;

export const agendaQuerySchema = z.object({
  adf: z.coerce.number().int().positive().optional(),
  des_de: isoUtcSchema,
  fins_a: isoUtcSchema,
  tipus: agendaTipusSchema.optional(),
});

/** Autoassistència: `true` afegeix l'usuari de la sessió i `false` el treu. */
export const agendaEventAttendSchema = z.object({
  assistent: z.boolean(),
});
export type AgendaEventAttend = z.infer<typeof agendaEventAttendSchema>;

/** Data límit d'una tasca: dia local `YYYY-MM-DD` (sense hora). */
const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Cal una data YYYY-MM-DD")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Data invàlida");

/** Membre assignat a una tasca: id i nom d'usuari. */
export interface AgendaTaskAssignee {
  id: string;
  username: string;
}

/** Tasca d'una ADF dins la pestanya Activitat (privada de l'ADF). */
export interface AgendaTask {
  id: string;
  adf_id: number;
  titol: string;
  descripcio: string | null;
  /** Data límit `YYYY-MM-DD`; `null` si no en té. */
  data: string | null;
  feta: boolean;
  /** Instant ISO UTC en què es va marcar feta; `null` si és pendent o és antiga. */
  feta_at: string | null;
  /** Membres assignats (de la mateixa ADF), ordenats pel nom d'usuari. */
  assignats: AgendaTaskAssignee[];
  creat_per: string | null;
  creat_at: string;
  actualitzat_at: string;
}

/** Llista d'ids de membres assignats a la tasca. */
const taskAssigneesSchema = z.array(z.string().min(1)).max(100);

export const agendaTaskCreateSchema = z.object({
  adf_id: z.coerce.number().int().positive().optional(),
  titol: z.string().trim().min(1).max(200),
  descripcio: z.string().max(2000).nullable().optional(),
  data: dateKeySchema.nullable().optional(),
  assignats: taskAssigneesSchema.optional(),
});
export type AgendaTaskCreate = z.infer<typeof agendaTaskCreateSchema>;

export const agendaTaskUpdateSchema = z.object({
  adf_id: z.coerce.number().int().positive().optional(),
  titol: z.string().trim().min(1).max(200).optional(),
  descripcio: z.string().max(2000).nullable().optional(),
  data: dateKeySchema.nullable().optional(),
  assignats: taskAssigneesSchema.optional(),
});
export type AgendaTaskUpdate = z.infer<typeof agendaTaskUpdateSchema>;

export const agendaTaskDoneSchema = z.object({
  feta: z.boolean(),
});
export type AgendaTaskDone = z.infer<typeof agendaTaskDoneSchema>;

/** Autoassignació: `true` afegeix l'usuari de la sessió i `false` el treu. */
export const agendaTaskSelfAssigneeSchema = z.object({
  assignat: z.boolean(),
});
export type AgendaTaskSelfAssignee = z.infer<typeof agendaTaskSelfAssigneeSchema>;

export const agendaTasksQuerySchema = z.object({
  adf: z.coerce.number().int().positive().optional(),
});

/** Comptadors de la pestanya Activitat. */
export interface AgendaSummary {
  /** Esdeveniments del rang amb la mateixa visibilitat que `GET /api/agenda`. */
  upcoming_events: number;
  /** Tasques de l'ADF sense marcar com a fetes; 0 si el visor no en pot veure les privades. */
  pending_tasks: number;
}
