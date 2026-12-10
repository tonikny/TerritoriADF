import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TelegramStatusResponse } from "@territoriadf/contracts/telegram";

import {
  createTelegramLink,
  deleteTelegram,
  getTelegramStatus,
  registerTelegramBot,
  sendTelegramTest,
} from "./api";
import { queryKeys } from "@/shared/query/keys";

/** El panell refresca l'estat mentre és visible; la consulta es comparteix per ADF. */
const POLL_MS = 10_000;

/**
 * Estat de Telegram d'una ADF. `poll` només és per a qui configura: la resta de
 * membres el llegeixen una vegada a l'obrir el panell i prou (un refresc de la
 * pàgina en torna a portar l'estat actual).
 */
export function useTelegramStatus(
  adfId: number | null,
  viewer: string,
  enabled: boolean,
  poll: boolean,
) {
  return useQuery({
    queryKey: queryKeys.telegramStatus(adfId, viewer),
    queryFn: ({ signal }) => getTelegramStatus(adfId!, signal),
    enabled: enabled && adfId !== null,
    // En obrir el panell es vol l'estat d'ara mateix, no el de fa 30 s.
    staleTime: 0,
    // `refetchIntervalInBackground` és fals per defecte: no polla amb la pestanya amagada.
    refetchInterval: poll ? POLL_MS : false,
  });
}

/** Accions de configuració: escriuen l'estat nou a la mateixa entrada de caché. */
export function useTelegramActions(adfId: number | null, viewer: string) {
  const queryClient = useQueryClient();
  const key = queryKeys.telegramStatus(adfId, viewer);

  const register = useMutation({
    mutationFn: (token: string) => registerTelegramBot(adfId!, token),
    onSuccess: (data) => queryClient.setQueryData(key, data),
  });

  const link = useMutation({
    mutationFn: () => createTelegramLink(adfId!),
    onSuccess: (data) => {
      const previous = queryClient.getQueryData(key) as TelegramStatusResponse | undefined;
      const next: TelegramStatusResponse = {
        status: "GRUP_PENDENT",
        bot_username: data.bot_username,
        bot_name: data.bot_name ?? previous?.bot_name ?? null,
        group_name: previous?.group_name ?? null,
      };
      queryClient.setQueryData(key, next);
    },
  });

  const sendTest = useMutation({
    mutationFn: (message: string) => sendTelegramTest(adfId!, message),
  });

  const remove = useMutation({
    mutationFn: () => deleteTelegram(adfId!),
    onSuccess: () => {
      const next: TelegramStatusResponse = {
        status: "NO_CONFIGURAT",
        bot_username: null,
        bot_name: null,
        group_name: null,
      };
      queryClient.setQueryData(key, next);
    },
  });

  return { register, link, sendTest, remove };
}
