import type {
  AgendaEvent,
  AgendaEventCreate,
  AgendaEventUpdate,
  AgendaSummary,
  AgendaTask,
  AgendaTaskCreate,
  AgendaTaskUpdate,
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

export function getAgendaSummary(
  adfId: number,
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<AgendaSummary> {
  return request<AgendaSummary>("/api/agenda/resum", {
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

export function setAgendaEventAttendee(id: string, assistent: boolean): Promise<AgendaEvent> {
  return request<AgendaEvent>(`/api/agenda/${encodeURIComponent(id)}/assistencia`, {
    method: "PATCH",
    body: { assistent },
  });
}

export function getAgendaTasks(adfId: number, signal?: AbortSignal): Promise<AgendaTask[]> {
  return request<AgendaTask[]>("/api/agenda/tasques", {
    query: { adf: adfId },
    signal,
  });
}

export function createAgendaTask(input: AgendaTaskCreate): Promise<AgendaTask> {
  return request<AgendaTask>("/api/agenda/tasques", { method: "POST", body: input });
}

export function updateAgendaTask(
  id: string,
  adfId: number,
  input: AgendaTaskUpdate,
): Promise<AgendaTask> {
  return request<AgendaTask>(`/api/agenda/tasques/${encodeURIComponent(id)}`, {
    method: "PATCH",
    query: { adf: adfId },
    body: input,
  });
}

export function setAgendaTaskDone(id: string, adfId: number, feta: boolean): Promise<AgendaTask> {
  return request<AgendaTask>(`/api/agenda/tasques/${encodeURIComponent(id)}/fet`, {
    method: "PATCH",
    query: { adf: adfId },
    body: { feta },
  });
}

export function setAgendaTaskAssignee(
  id: string,
  adfId: number,
  assignat: boolean,
): Promise<AgendaTask> {
  return request<AgendaTask>(`/api/agenda/tasques/${encodeURIComponent(id)}/assignat`, {
    method: "PATCH",
    query: { adf: adfId },
    body: { assignat },
  });
}

export function deleteAgendaTask(id: string, adfId: number): Promise<void> {
  return request<void>(`/api/agenda/tasques/${encodeURIComponent(id)}`, {
    method: "DELETE",
    query: { adf: adfId },
  });
}
