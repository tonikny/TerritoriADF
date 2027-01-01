// Claus de caché de TanStack Query.
//
// Cada dada que depèn de l'ADF porta l'id a la clau: en canviar d'ADF es
// consulta una entrada diferent i una resposta lenta de l'ADF anterior no pot
// trepitjar la de l'actual. Les respostes que depenen de la sessió (observacions
// privades, visibilitat d'incidències) porten a més la signatura del visor, de
// manera que la vista "veure com" no reaprofita dades d'un altre rol.
export const queryKeys = {
  /** Configuració pública del backend: una sola entrada per sessió. */
  config: ["config"] as const,
  /** Sessió real; `null` significa 401 (sense sessió). */
  session: ["session"] as const,
  adfs: ["adfs"] as const,
  adfBoundary: (adfId: number | null) => ["adf-boundary", adfId] as const,
  users: (viewer: string) => ["users", viewer] as const,
  // La resposta canvia amb el visor: qui gestiona el bot en rep les dades i un
  // voluntari només el nom del grup.
  telegramStatus: (adfId: number | null, viewer: string) =>
    ["telegram-status", adfId, viewer] as const,
  hidrants: (adfId: number | null, viewer: string) => ["hidrants", adfId, viewer] as const,
  // Penja del prefix d'hidrants: editar el hidrant invalida la seva llista i el
  // seu historial alhora.
  hidrantHistory: (id: string, adfId: number | null, viewer: string) =>
    ["hidrants", adfId, viewer, "history", id] as const,
  // L'informe les demana amb les tancades: són una entrada a part, i el prefix
  // comú fa que una mutació invalide les dues alhora.
  incidencies: (adfId: number | null, viewer: string, includeClosed = false) =>
    ["incidencies", adfId, viewer, includeClosed ? "tancades" : "obertes"] as const,
  /** Prefix per invalidar la llista del mapa i la de l'informe alhora. */
  incidenciesPrefix: (adfId: number | null, viewer: string) =>
    ["incidencies", adfId, viewer] as const,
  // El detall també depèn de l'ADF efectiva: la visibilitat d'una `ADF_PRIVADA`
  // es resol contra l'ADF de qui mira, i no s'ha de reutilitzar entre ADFs.
  incidencia: (id: string, adfId: number | null, viewer: string) =>
    ["incidencia", id, adfId, viewer] as const,
  // Agenda: el rang forma part de la clau perquè cada vista (mes, setmana o properes)
  // té la seva entrada, i el prefix invalida totes les vistes de l'ADF i visor.
  agenda: (adfId: number | null, viewer: string, from: string, to: string) =>
    ["agenda", adfId, viewer, from, to] as const,
  agendaPrefix: (adfId: number | null, viewer: string) => ["agenda", adfId, viewer] as const,
  // Comptadors de la pestanya Activitat: pengen del prefix d'agenda perquè una
  // mutació d'esdeveniments els refresqui, i tenen el seu propi prefix per a les tasques.
  agendaSummary: (adfId: number | null, viewer: string, from: string, to: string) =>
    ["agenda", adfId, viewer, "summary", from, to] as const,
  agendaSummaryPrefix: (adfId: number | null, viewer: string) =>
    ["agenda", adfId, viewer, "summary"] as const,
  // Tasques de l'agenda: llista per ADF i visor, amb el seu propi prefix.
  agendaTasks: (adfId: number | null, viewer: string) => ["agenda-tasks", adfId, viewer] as const,
  agendaTasksPrefix: (adfId: number | null, viewer: string) =>
    ["agenda-tasks", adfId, viewer] as const,
  // Punts d'interès: llista per ADF i visor, detall i prefix per invalidar-ho tot.
  puntsInteres: (adfId: number | null, viewer: string) => ["punts-interes", adfId, viewer] as const,
  puntsInteresPrefix: (adfId: number | null, viewer: string) =>
    ["punts-interes", adfId, viewer] as const,
  puntInteres: (id: string, adfId: number | null, viewer: string) =>
    ["punts-interes", adfId, viewer, "detail", id] as const,
  // Federació de la sessió, comunicats i panell d'administració.
  myFederation: (viewer: string) => ["federation", viewer] as const,
  federationAnnouncements: (federationId: number | null, viewer: string) =>
    ["federation-announcements", federationId, viewer] as const,
  federationsAdmin: (viewer: string) => ["federations-admin", viewer] as const,
  osmPending: (adfId: number | null, viewer: string) => ["osm-pending", adfId, viewer] as const,
  trackingStatus: (viewer: string) => ["tracking-status", viewer] as const,
  trackingPositions: (viewer: string) => ["tracking-positions", viewer] as const,
  // Monitoratge: dades globals (només admin), sense ADF ni visor a la clau.
  monitoringOverview: (days: number) => ["monitoring", "overview", days] as const,
  monitoringIssues: (status: string) => ["monitoring", "issues", status] as const,
  monitoringIssueEvents: (id: number) => ["monitoring", "events", id] as const,
  monitoringAccess: (result: string, username: string) =>
    ["monitoring", "access", result, username] as const,
};

/** Prefix per invalidar tot el monitoratge d'un cop. */
export const monitoringKeyPrefix = ["monitoring"] as const;

/** Prefix per invalidar els pendents d'OSM de qualsevol ADF o visor. */
export const osmPendingKeyPrefix = ["osm-pending"] as const;

/** Signatura del visor efectiu (rol i identitat reals, no la vista prèvia). */
export function viewerKey(user: { id: string; role: string } | null): string {
  return user ? `${user.id}:${user.role}` : "anon";
}
