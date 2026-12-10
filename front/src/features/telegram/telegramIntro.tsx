import type { ReactNode } from "react";

/**
 * Text d'introducció de la secció de Telegram segons qui mira. És una funció
 * pura perquè els casos (amb i sense permís de gestió, configurat o no, token
 * trencat) es puguin provar sense muntar el panell. El nom del grup surt tal
 * com és, en negreta i entre cometes.
 */
export type TelegramIntroState = {
  canManage: boolean;
  canRead: boolean;
  configured: boolean;
  status: string | null;
  groupName: string | null | undefined;
  /** Enllaç per entrar al grup; només arriba a qui no gestiona el bot. */
  inviteLink?: string | null | undefined;
};

export function telegramIntro(s: TelegramIntroState): ReactNode {
  const group = s.groupName ? <strong>«{s.groupName}»</strong> : null;

  if (s.canManage) {
    if (s.status === "TOKEN_INVALID") {
      return "El bot i el grup continuen associats, però el token desat no es pot desxifrar (ha canviat la clau de xifrat del servidor). Torna a enganxar el token per reactivar les notificacions.";
    }
    if (!s.configured) {
      return "Les notificacions de l'ADF (noves incidències, altes i edicions d'hidrants) s'envien al grup de Telegram. Quatre passos i llest.";
    }
    return group ? (
      <>Telegram està configurat per enviar notificacions de l'app al grup {group}.</>
    ) : (
      "Telegram està configurat per enviar notificacions de l'app."
    );
  }

  // Sense permís de gestió: només lectura. El voluntari ha de saber si els
  // avisos li arribaran i on, sense cap botó que no pugui fer servir.
  if (!s.canRead) {
    return "Només els membres de l'ADF poden veure aquesta configuració.";
  }
  if (s.configured) {
    return (
      <>
        {group ? (
          <>
            Les notificacions d'incidències i hidrants d'aquesta ADF arriben al grup {group}. Les
            configura un coordinador.
          </>
        ) : (
          "Les notificacions d'incidències i hidrants d'aquesta ADF arriben al grup de Telegram. Les configura un coordinador."
        )}
        {s.inviteLink ? (
          <>
            {" "}
            <a
              href={s.inviteLink}
              target="_blank"
              rel="noreferrer"
              className="underline text-primary"
            >
              Entra al grup de Telegram
            </a>
            .
          </>
        ) : (
          <> Si encara no hi ets, demana a un coordinador de la teva ADF que t'hi afegeixi.</>
        )}
      </>
    );
  }
  if (s.status === null || s.status === "NO_CONFIGURAT") {
    return "Aquesta ADF encara no té Telegram connectat. Quan un coordinador el configuri, els avisos d'incidències i hidrants arribaran al grup.";
  }
  return "El Telegram de l'ADF encara no està acabat de configurar. Quan un coordinador l'acabi, els avisos d'incidències i hidrants arribaran al grup.";
}
