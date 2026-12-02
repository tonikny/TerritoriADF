import type { Position } from "@territoriadf/contracts/tracking";

import { useAuth } from "@/contexts/AuthContext";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { ConnectedUsersList } from "./ConnectedUsersList";
import { SeguimentSetupSteps } from "./SeguimentSetupSteps";
import { TrackingConfigSection } from "./TrackingConfigSection";
import { TrackingShareList } from "./TrackingShareList";
import { TrackingShareToggle } from "./TrackingShareToggle";
import { useConnectedUsers } from "./useConnectedUsers";
import { useOwnTracks } from "./useOwnTracks";
import { useTrackingShare } from "./useTrackingShare";
import { useTrackingShares } from "./useTrackingShares";

/**
 * Pestanya de seguiment: estat d'OwnTracks, posicions compartides i usuaris
 * connectats. L'estat viu a `useOwnTracks`, `useTrackingShare` (la pròpia ADF) i
 * `useTrackingShares` (totes les ADFs, només admin); aquí només es compon la vista.
 */
export function SeguimentTab({
  positions,
  onCenterCoordinates,
}: {
  positions: Record<string, Position>;
  onCenterCoordinates?: ((coords: [number, number]) => void) | undefined;
}) {
  const { user } = useAuth();
  const own = useOwnTracks();
  const share = useTrackingShare();
  const shares = useTrackingShares();
  const connected = useConnectedUsers(positions);

  const centerOnUser = (username: string) => {
    const pos = positions[username];
    if (!pos) {
      return;
    }
    onCenterCoordinates?.([pos.lon, pos.lat]);
  };

  if (!user) {
    return (
      <div className="p-4 text-sm text-muted">
        Inicia sessió a la pestanya <strong>Usuaris</strong> per activar el seguiment.
      </div>
    );
  }

  return (
    <div className="p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <h3 className="panel-title">Seguiment OwnTracks</h3>
        {/* Estat en dues pastilles enganxades a la dreta del títol. */}
        <div className="flex flex-col items-end gap-1 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs leading-tight ${
              own.available
                ? "border-border bg-soft text-ink"
                : "border-alert/40 bg-alert/10 text-alert"
            }`}
          >
            {own.available ? "disponible" : "no disponible"}
            <span
              className={`w-2 h-2 rounded-full ${own.available ? "bg-ok" : "bg-alert"}`}
              aria-hidden
            />
          </span>
          {own.enabled && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-soft px-2 py-0.5 text-xs leading-tight text-ink">
              usuari activat
              <span className="w-2 h-2 rounded-full bg-ok" aria-hidden />
            </span>
          )}
        </div>
      </div>

      {/* Primera cosa que es vol veure: qui comparteix posició ara mateix. */}
      <CollapsibleSection
        // La clau canvia en passar de cap usuari a algú (o al revés): l'acordió
        // neix tancat sense ningú i obert quan n'arriba el primer.
        key={connected.length === 0 ? "empty" : "filled"}
        title="Usuaris connectats"
        count={connected.length}
        defaultOpen={connected.length > 0}
      >
        <ConnectedUsersList users={connected} onCenter={centerOnUser} />
      </CollapsibleSection>

      {/* Just a sota, qui comparteix el seguiment amb les altres ADFs. */}
      {shares.canManageAll ? (
        <TrackingShareList
          adfs={shares.adfs}
          isShared={shares.isShared}
          savingId={shares.savingId}
          loading={shares.isLoading}
          onToggle={(adfId, checked) => {
            void shares.toggle(adfId, checked);
          }}
        />
      ) : (
        share.canToggle &&
        share.activeAdf && (
          <TrackingShareToggle
            adf={share.activeAdf}
            shared={share.shared}
            saving={share.saving}
            onToggle={(checked) => {
              void share.toggle(checked);
            }}
          />
        )
      )}

      {!own.enabled ? (
        <SeguimentSetupSteps
          loading={own.loading}
          onEnable={() => {
            void own.enable();
          }}
        />
      ) : (
        <div className="space-y-3">
          <div className="space-y-2 text-sm text-muted">
            <p className="m-0">
              Obre OwnTracks al mòbil i deixa-la oberta, encara que sigui en segon pla o amb la
              pantalla bloquejada.
            </p>
            <p className="m-0">
              Si la tanques («Sortir» al menú), deixaràs de compartir la posició.
            </p>
          </div>
          <TrackingConfigSection
            loading={own.loading}
            onEnable={() => {
              void own.enable();
            }}
            onLoadConfig={() => {
              void own.loadConfig();
            }}
            onDownloadConfig={() => {
              void own.downloadConfig();
            }}
          />
        </div>
      )}
    </div>
  );
}
