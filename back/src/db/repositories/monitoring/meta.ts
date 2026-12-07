import { eq } from "drizzle-orm";

import { db } from "../../index.js";
import { monitoringMeta } from "../../schema.js";

/** Clau-valor del monitoratge (`last_tick_at`, `alerts_state`, silenci…). */
export const metaRepository = {
  getMeta(key: string): string | null {
    const row = db
      .select({ value: monitoringMeta.value })
      .from(monitoringMeta)
      .where(eq(monitoringMeta.key, key))
      .get();

    return row?.value ?? null;
  },

  setMeta(key: string, value: string): void {
    db.insert(monitoringMeta)
      .values({ key, value })
      .onConflictDoUpdate({ target: monitoringMeta.key, set: { value } })
      .run();
  },
};
