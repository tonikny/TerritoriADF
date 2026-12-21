import type { Adf } from "@/contexts/AdfContext";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { FlameSpinner } from "@/shared/ui/FlameSpinner";
import { adfLabel } from "@/utils/adfLabel";

/**
 * Acordió amb totes les ADFs per activar o desactivar el seguiment compartit
 * de cadascuna. Només el pinta l'admin: la resta d'usuaris només poden canviar
 * la seva pròpia ADF (`TrackingShareToggle`).
 */
export function TrackingShareList({
  adfs,
  isShared,
  savingId,
  loading,
  onToggle,
}: {
  adfs: Adf[];
  isShared: (adf: Adf) => boolean;
  savingId: number | null;
  loading: boolean;
  onToggle: (adfId: number, checked: boolean) => void;
}) {
  const sharedCount = adfs.filter(isShared).length;

  return (
    <CollapsibleSection title="Seguiment compartit" count={sharedCount} tone="admin">
      <div className="rounded-lg border border-border-strong bg-white shadow-control overflow-hidden">
        <p className="m-0 px-3 py-2 text-sm text-muted border-b border-soft">
          Les ADFs marcades deixen veure les posicions OwnTracks de les seves unitats a la resta
          d'ADFs.
        </p>
        {loading ? (
          <div className="flex justify-center px-3 py-2">
            <FlameSpinner label="Carregant les ADFs" />
          </div>
        ) : adfs.length === 0 ? (
          <p className="m-0 px-3 py-2 text-sm text-muted">No hi ha cap ADF.</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-soft">
            {adfs.map((adf) => (
              <li key={adf.id}>
                <label className="flex items-center justify-between gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-soft">
                  <span className="min-w-0 text-ink">{adfLabel(adf.id, adf.nom)}</span>
                  <input
                    type="checkbox"
                    checked={isShared(adf)}
                    disabled={savingId === adf.id}
                    onChange={(e) => onToggle(adf.id, e.target.checked)}
                  />
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </CollapsibleSection>
  );
}
