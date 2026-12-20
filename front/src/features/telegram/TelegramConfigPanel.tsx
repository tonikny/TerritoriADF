import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { Glyph } from "@/shared/ui/Glyphs";
import { TelegramConfiguredPanel } from "./TelegramConfiguredPanel";
import { TelegramSteps } from "./TelegramSteps";
import { TelegramTokenInvalidPanel } from "./TelegramTokenInvalidPanel";
import { telegramIntro } from "./telegramIntro";
import { useTelegramSetup } from "./useTelegramSetup";
import { VisibleObserver } from "./VisibleObserver";

/**
 * Configuració de les notificacions de Telegram: l'estat i les accions viuen a
 * `useTelegramSetup` i cada pas de l'assistent és un component a part.
 */
export function TelegramConfigPanel() {
  const s = useTelegramSetup();

  // Sense sessió (visitant o vista pública) la secció no surt: no hi ha res a
  // configurar ni cap acció a fer-hi.
  if (!s.user) {
    return null;
  }

  if (!s.activeAdf) {
    return (
      <div className="text-sm text-muted">
        Selecciona una ADF a la pestanya <strong>ADF</strong> per gestionar les seves notificacions
        de Telegram.
      </div>
    );
  }

  const intro = telegramIntro(s);

  return (
    <VisibleObserver onVisibilityChange={s.setVisible}>
      <CollapsibleSection
        title="Notificacions de Telegram"
        icon={<Glyph name="bell" />}
        open={s.telegramOpen}
        onToggle={s.toggleOpen}
        tone={s.canManage ? "coord" : undefined}
      >
        <div className="space-y-3 text-sm">
          <p className="m-0 text-sm text-muted leading-snug">{intro}</p>

          {/* Un enviament fallit o el bot fora del grup: qui configura ho ha de
              veure a la fitxa, no només al monitoratge de l'admin. */}
          {s.canManage && s.lastFailure && (
            <div className="border border-border rounded-lg p-3 space-y-1 text-sm">
              <p className="m-0 font-semibold">
                {s.lastFailure.code === "TELEGRAM_BOT_LEFT"
                  ? "El bot ha sortit del grup"
                  : "L'últim enviament al grup ha fallat"}
              </p>
              <p className="m-0 text-muted">
                {new Date(s.lastFailure.at).toLocaleString("ca")}
                {s.lastFailure.message ? ` · ${s.lastFailure.message}` : ""}
              </p>
              <p className="m-0 text-muted">
                Comprova que el bot encara és al grup i que hi pot escriure. Quan un enviament torni
                a sortir bé, l'avís desapareix.
              </p>
            </div>
          )}

          {/* Token indesxifrable: el grup ja hi és, només cal tornar a validar el bot */}
          {s.canManage && s.status === "TOKEN_INVALID" && (
            <TelegramTokenInvalidPanel
              botName={s.botName}
              botUsername={s.botUsername}
              groupName={s.groupName}
              tokenInput={s.tokenInput}
              registerPending={s.pending.register}
              onTokenChange={s.setTokenInput}
              onRegister={() => {
                void s.register();
              }}
            />
          )}

          {/* Passos per al coordinador: l'1–3 mentre falta el bot, el 4 quan ja hi és */}
          {s.canManage && !s.configured && s.status !== "TOKEN_INVALID" && (
            <TelegramSteps
              stage={s.botReady ? "before-link" : "before-bot"}
              groupAdf={s.groupAdf}
              adf={s.activeAdf}
              botName={s.botName}
              botUsername={s.botUsername}
              tokenInput={s.tokenInput}
              registerPending={s.pending.register}
              linkUrl={s.linkUrl}
              linkPending={s.pending.link}
              onTokenChange={s.setTokenInput}
              onRegister={() => {
                void s.register();
              }}
              onLink={() => {
                void s.link();
              }}
            />
          )}

          {/* Configurat: ús + què significa cada botó */}
          {s.canManage && s.configured && (
            <TelegramConfiguredPanel
              groupName={s.groupName}
              botUsername={s.botUsername}
              inviteLink={s.inviteLink}
              customMsg={s.customMsg}
              sendPending={s.pending.send}
              linkPending={s.pending.link}
              removePending={s.pending.remove}
              onMessageChange={s.setCustomMsg}
              onSend={() => {
                void s.send();
              }}
              onLink={() => {
                void s.link();
              }}
              onRemove={() => {
                void s.remove();
              }}
            />
          )}
        </div>
      </CollapsibleSection>
    </VisibleObserver>
  );
}
