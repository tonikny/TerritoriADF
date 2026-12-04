// Monitoratge intern (GET /api/monitoring/*): resum, errors agrupats, ocurrències
// i accessos. Només responen amb el permís `view_monitoring`.
import type {
  AccessEvent,
  AccessEventResult,
  MonitoringIssue,
  MonitoringIssueEvents,
  MonitoringIssueList,
  MonitoringIssueStatus,
  MonitoringOverview,
} from "@territoriadf/contracts/monitoring";

import { request } from "@/shared/api/client";

export function getOverview(days: 7 | 30, signal?: AbortSignal): Promise<MonitoringOverview> {
  return request<MonitoringOverview>("/api/monitoring/overview", { query: { days }, signal });
}

export function getIssues(
  options: { status?: MonitoringIssueStatus; limit?: number },
  signal?: AbortSignal,
): Promise<MonitoringIssueList> {
  return request<MonitoringIssueList>("/api/monitoring/issues", { query: options, signal });
}

export function getIssueEvents(id: number, signal?: AbortSignal): Promise<MonitoringIssueEvents> {
  return request<MonitoringIssueEvents>(`/api/monitoring/issues/${id}/events`, { signal });
}

export function setIssueStatus(
  id: number,
  status: MonitoringIssueStatus,
): Promise<MonitoringIssue> {
  return request<MonitoringIssue>(`/api/monitoring/issues/${id}`, {
    method: "PATCH",
    body: { status },
  });
}

export function getAccess(
  filters: { result?: AccessEventResult; username?: string; limit?: number },
  signal?: AbortSignal,
): Promise<AccessEvent[]> {
  return request<AccessEvent[]>("/api/monitoring/access", { query: filters, signal });
}
