import type { FastifyInstance } from "fastify";

import { defaultDeps, type ServiceDeps } from "../services/deps.js";

import { registerAccessRoutes } from "./access.js";
import { registerAdfBoundaryRoutes } from "./adfBoundaries.js";
import { registerAdfDetailRoutes } from "./adfDetail.js";
import { registerAdfRoutes } from "./adfs.js";
import { registerAgendaRoutes } from "./agenda.js";
import { registerAgendaSummaryRoutes } from "./agendaSummary.js";
import { registerAgendaTaskRoutes } from "./agendaTasks.js";
import { registerAppConfigRoutes } from "./appConfig.js";
import { registerAuthRoutes } from "./auth.js";
import { registerBoundaryRoutes } from "./boundary.js";
import { registerClientErrorRoutes } from "./clientErrors.js";
import { registerE2ERoutes } from "./e2e.js";
import { registerFederationAnnouncementAttachmentRoutes } from "./federationAnnouncementAttachments.js";
import { registerFederationAnnouncementRoutes } from "./federationAnnouncements.js";
import { registerFederationRoutes } from "./federations.js";
import { registerHealthRoutes } from "./health.js";
import { registerHidrantRoutes } from "./hidrants.js";
import { registerIncidenciaRoutes } from "./incidencies.js";
import { registerMapEngineRoutes } from "./mapEngine.js";
import { registerMonitoringRoutes } from "./monitoring.js";
import { registerOsmRoutes } from "./osm.js";
import { registerOverpassRoutes } from "./overpass.js";
import { registerPuntInteresRoutes } from "./puntsInteres.js";
import { registerRoutingRoutes } from "./route.js";
import { registerTelegramNotificationRoutes } from "./sendToTelegram.js";
import { registerTelegramRoutes } from "./telegram.js";
import { registerTelegramWebhookRoutes } from "./telegramWebhook.js";
import { registerTrackingRoutes } from "./tracking.js";
import { registerTrackingSharingRoutes } from "./trackingSharing.js";
import { registerUserRoutes } from "./users.js";

/**
 * Registre de totes les rutes de l'API.
 *
 * Cada mòdul declara les seves rutes amb esquema Zod i, al costat del handler,
 * els `preHandler` que li toquen (sessió, permís i abast d'ADF).
 */
export function registerRoutes(app: FastifyInstance, deps: ServiceDeps = defaultDeps): void {
  registerHealthRoutes(app);
  registerAppConfigRoutes(app);
  registerClientErrorRoutes(app);
  registerMapEngineRoutes(app, deps);
  registerAuthRoutes(app);
  registerAccessRoutes(app);
  registerAdfDetailRoutes(app);
  registerBoundaryRoutes(app);
  registerAdfRoutes(app);
  registerAdfBoundaryRoutes(app);
  registerTrackingRoutes(app);
  registerTrackingSharingRoutes(app);
  registerUserRoutes(app);
  registerTelegramRoutes(app);
  registerTelegramWebhookRoutes(app);
  registerOverpassRoutes(app);
  registerRoutingRoutes(app);
  registerTelegramNotificationRoutes(app);
  registerOsmRoutes(app);
  registerHidrantRoutes(app);
  registerIncidenciaRoutes(app);
  registerAgendaRoutes(app, deps);
  registerAgendaSummaryRoutes(app);
  registerAgendaTaskRoutes(app, deps);
  registerPuntInteresRoutes(app, deps);
  registerFederationRoutes(app);
  registerFederationAnnouncementRoutes(app, deps);
  registerFederationAnnouncementAttachmentRoutes(app, deps);
  registerMonitoringRoutes(app, deps);
  // Només amb `E2E_ROUTES=1`: una ruta per provocar un 500 des del navegador.
  registerE2ERoutes(app);
}
