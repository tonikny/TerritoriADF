import type {
  AgendaEvent,
  AgendaEventCreate,
  AgendaEventUpdate,
} from "@territoriadf/contracts/agenda";

import { request } from "@/shared/api/client";

export function getAgenda(
  adfId: number,
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<AgendaEvent[]> {
  return request<AgendaEvent[]>("/api/agenda", {
    query: { adf: adfId, des_de: from, fins_a: to },
    signal,
  });
}

export function createAgendaEvent(input: AgendaEventCreate): Promise<AgendaEvent> {
  return request<AgendaEvent>("/api/agenda", { method: "POST", body: input });
}

export function updateAgendaEvent(
  id: string,
  adfId: number,
  input: AgendaEventUpdate,
): Promise<AgendaEvent> {
  return request<AgendaEvent>(`/api/agenda/${encodeURIComponent(id)}`, {
    method: "PATCH",
    query: { adf: adfId },
    body: input,
  });
}

export function deleteAgendaEvent(id: string, adfId: number): Promise<void> {
  return request<void>(`/api/agenda/${encodeURIComponent(id)}`, {
    method: "DELETE",
    query: { adf: adfId },
  });
}
