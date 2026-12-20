import type {
  FederationAnnouncement,
  FederationWithMembers,
  MyFederationResponse,
} from "@territoriadf/contracts/federations";

import { request } from "@/shared/api/client";

export function getMyFederation(signal?: AbortSignal): Promise<MyFederationResponse> {
  return request<MyFederationResponse>("/api/federation", { signal });
}

export function getAnnouncements(
  federationId: number,
  signal?: AbortSignal,
): Promise<FederationAnnouncement[]> {
  return request<FederationAnnouncement[]>(`/api/federations/${federationId}/announcements`, {
    signal,
  });
}

export function createAnnouncement(
  federationId: number,
  input: { titol: string; cos: string; adf_id?: number | null },
): Promise<FederationAnnouncement> {
  return request<FederationAnnouncement>(`/api/federations/${federationId}/announcements`, {
    method: "POST",
    body: input,
  });
}

export function updateAnnouncement(
  federationId: number,
  id: string,
  input: { titol?: string; cos?: string; adf_id?: number | null },
): Promise<FederationAnnouncement> {
  return request<FederationAnnouncement>(
    `/api/federations/${federationId}/announcements/${encodeURIComponent(id)}`,
    { method: "PATCH", body: input },
  );
}

export async function deleteAnnouncement(federationId: number, id: string): Promise<void> {
  await request<void>(`/api/federations/${federationId}/announcements/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function getFederations(signal?: AbortSignal): Promise<FederationWithMembers[]> {
  return request<FederationWithMembers[]>("/api/federations", { signal });
}

export function createFederation(input: {
  nom: string;
  adf_ids?: number[];
}): Promise<FederationWithMembers> {
  return request<FederationWithMembers>("/api/federations", { method: "POST", body: input });
}

export function updateFederation(
  id: number,
  input: { nom?: string; adf_ids?: number[] },
): Promise<FederationWithMembers> {
  return request<FederationWithMembers>(`/api/federations/${id}`, {
    method: "PUT",
    body: input,
  });
}

export async function deleteFederation(id: number): Promise<void> {
  await request<void>(`/api/federations/${id}`, { method: "DELETE" });
}

export async function addFederationMember(id: number, userId: string): Promise<void> {
  await request<unknown>(`/api/federations/${id}/members`, {
    method: "POST",
    body: { user_id: userId },
  });
}

export async function removeFederationMember(id: number, userId: string): Promise<void> {
  await request<void>(`/api/federations/${id}/members/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}
