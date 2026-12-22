import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/contexts/AuthContext";
import { queryKeys, viewerKey } from "@/shared/query/keys";
import {
  addFederationMember,
  createAnnouncement,
  createFederation,
  deleteAnnouncement,
  deleteAnnouncementAttachment,
  deleteFederation,
  getAnnouncements,
  getFederations,
  getMyFederation,
  markAnnouncementRead,
  removeFederationMember,
  updateAnnouncement,
  updateFederation,
  uploadAnnouncementAttachment,
} from "./api";

export function useMyFederation(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.myFederation(viewerKey(user)),
    queryFn: ({ signal }) => getMyFederation(signal),
    enabled: enabled && user !== null,
  });
}

export function useAnnouncements(federationId: number | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.federationAnnouncements(federationId, viewerKey(user)),
    queryFn: ({ signal }) =>
      federationId === null ? Promise.resolve([]) : getAnnouncements(federationId, signal),
    enabled: federationId !== null && user !== null,
  });
}

export function useAnnouncementMutations(federationId: number | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const key = queryKeys.federationAnnouncements(federationId, viewerKey(user));

  // També refresca la federació de la sessió: el comptador de comunicats nous
  // de la targeta de «Més» en surt.
  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      queryClient.invalidateQueries({ queryKey: ["federation"] }),
    ]);
  };
  const requireFederationId = () => {
    if (federationId === null) {
      throw new Error("No hi ha cap federació");
    }
    return federationId;
  };

  const create = useMutation({
    mutationFn: (input: { titol: string; cos: string; adf_id?: number | null }) =>
      createAnnouncement(requireFederationId(), input),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: { titol?: string; cos?: string; adf_id?: number | null };
    }) => updateAnnouncement(requireFederationId(), id, input),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteAnnouncement(requireFederationId(), id),
    onSuccess: invalidate,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => markAnnouncementRead(requireFederationId(), id),
    onSuccess: invalidate,
  });

  const uploadAttachment = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: { filename: string; mime_type: string; data_base64: string };
    }) => uploadAnnouncementAttachment(requireFederationId(), id, input),
    onSuccess: invalidate,
  });

  const removeAttachment = useMutation({
    mutationFn: (id: string) => deleteAnnouncementAttachment(requireFederationId(), id),
    onSuccess: invalidate,
  });

  return { create, update, remove, markRead, uploadAttachment, removeAttachment };
}

export function useFederationsAdmin(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.federationsAdmin(viewerKey(user)),
    queryFn: ({ signal }) => getFederations(signal),
    enabled: enabled && user !== null,
  });
}

export function useFederationAdminMutations() {
  const queryClient = useQueryClient();
  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["federations-admin"] }),
      queryClient.invalidateQueries({ queryKey: ["federation"] }),
      queryClient.invalidateQueries({ queryKey: ["federation-announcements"] }),
    ]);
  };

  const create = useMutation({ mutationFn: createFederation, onSuccess: invalidate });
  const update = useMutation({
    mutationFn: ({ id, input }: { id: number; input: { nom?: string; adf_ids?: number[] } }) =>
      updateFederation(id, input),
    onSuccess: invalidate,
  });
  const remove = useMutation({ mutationFn: deleteFederation, onSuccess: invalidate });
  const addMember = useMutation({
    mutationFn: ({ id, userId }: { id: number; userId: string }) => addFederationMember(id, userId),
    onSuccess: invalidate,
  });
  const removeMember = useMutation({
    mutationFn: ({ id, userId }: { id: number; userId: string }) =>
      removeFederationMember(id, userId),
    onSuccess: invalidate,
  });

  return { create, update, remove, addMember, removeMember };
}

export type FederationAdminMutations = ReturnType<typeof useFederationAdminMutations>;
