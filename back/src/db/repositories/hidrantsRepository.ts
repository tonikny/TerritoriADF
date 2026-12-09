import { hidrantMutations } from "./hidrants/mutations.js";
import { hidrantQueries } from "./hidrants/queries.js";
import { hidrantSync } from "./hidrants/sync.js";

export type { HidrantData } from "./hidrants/types.js";

/**
 * Únic accés a la taula `hidrants`.
 *
 * Els serveis hi arriben per aquest objecte i ningú no importa `db` ni
 * l'esquema (llevat de `src/scripts/`, que és l'excepció deliberada del
 * projecte). La lògica de sync (OSM) no viu aquí: el repositori només llegeix
 * i desa, i qui decideix quan canviar un `sync_status` és `services/osm*`.
 *
 * El cos viu partit a `repositories/hidrants/` (consultes, escriptures bàsiques
 * i estat de sincronització); aquest fitxer només els ajunta perquè els
 * cridadors i els tests vegin un sol objecte, com fa `MonitoringRepository`.
 */
export const HidrantsRepository = {
  ...hidrantQueries,
  ...hidrantMutations,
  ...hidrantSync,
};
