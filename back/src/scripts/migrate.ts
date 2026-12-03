import { closeDatabase, getDatabase } from "../db/index.js";
import { runMigrations } from "../db/migrate.js";
import { logger } from "../utils/logger.js";

const log = logger.child({ module: "db", operation: "migrate" });

const handle = getDatabase();

try {
  log.info("🔄 Executant migracions de la base de dades...");
  runMigrations(handle);
  log.info("✅ Migracions completades amb èxit.");
} catch (error) {
  log.error({ error }, "❌ Error executant migracions");
  process.exitCode = 1;
} finally {
  closeDatabase();
}
