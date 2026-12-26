import type {
  FederationAnnouncement,
  FederationWithMembers,
  MyFederationResponse,
} from "@territoriadf/contracts/federations";

import { request } from "@/shared/api/client";

/** Adjunt que viatja dins de l'alta o l'edició d'un comunicat. */
type AnnouncementAttachmentInput = {
  filename: string;
  mime_type: string;
  data_base64: string;
};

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

/** Cos d'alta d'un comunicat. */
export type AnnouncementCreateInput = {
  titol: string;
  cos: string;
  adf_ids: number[] | null;
  attachment?: AnnouncementAttachmentInput;
};

/** Cos d'edició d'un comunicat. */
export type AnnouncementUpdateInput = {
  titol?: string;
  cos?: string;
  adf_ids?: number[] | null;
  attachment?: AnnouncementAttachmentInput;
};

export function createAnnouncement(
  federationId: number,
  input: AnnouncementCreateInput,
): Promise<FederationAnnouncement> {
  return request<FederationAnnouncement>(`/api/federations/${federationId}/announcements`, {
    method: "POST",
    body: input,
  });
}

export function updateAnnouncement(
  federationId: number,
  id: string,
  input: AnnouncementUpdateInput,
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

export async function markAnnouncementRead(federationId: number, id: string): Promise<void> {
  await request<void>(
    `/api/federations/${federationId}/announcements/${encodeURIComponent(id)}/read`,
    { method: "POST" },
  );
}

export async function markAllAnnouncementsRead(federationId: number): Promise<void> {
  await request<void>(`/api/federations/${federationId}/announcements/read-all`, {
    method: "POST",
  });
}

export async function deleteAnnouncementAttachment(
  federationId: number,
  id: string,
): Promise<void> {
  await request<void>(
    `/api/federations/${federationId}/announcements/${encodeURIComponent(id)}/attachment`,
    { method: "DELETE" },
  );
}

/** URL directa de l'adjunt (la sessió viatja en cookie). `version` evita la caché en substituir-lo. */
export function announcementAttachmentUrl(
  federationId: number,
  id: string,
  version?: string,
): string {
  const url = `/api/federations/${federationId}/announcements/${encodeURIComponent(id)}/attachment`;
  return version ? `${url}?v=${encodeURIComponent(version)}` : url;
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
