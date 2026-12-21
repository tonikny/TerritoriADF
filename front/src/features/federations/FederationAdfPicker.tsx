import { adfLabel } from "@/utils/adfLabel";

/**
 * Llista de caselles per triar les ADFs d'una federació. Només es mostra quan
 * es desplega a la fitxa (acabada de crear o en edició); les ADFs d'una altra
 * federació queden desactivades.
 */
export function FederationAdfPicker({
  legend,
  adfs,
  selected,
  unavailable,
  onToggle,
}: {
  legend: string;
  adfs: readonly { id: number; nom: string }[];
  selected: readonly number[];
  unavailable: ReadonlySet<number>;
  onToggle: (adfId: number, checked: boolean) => void;
}) {
  return (
    <fieldset className="border-0 p-0 m-0">
      <legend className="text-sm text-muted mb-1">{legend}</legend>
      <div className="flex flex-col gap-1 text-sm">
        {adfs.map((adf) => {
          const fromOther = unavailable.has(adf.id);
          return (
            <label key={adf.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.includes(adf.id)}
                disabled={fromOther}
                onChange={(event) => onToggle(adf.id, event.target.checked)}
              />
              <span className={fromOther ? "text-muted" : "text-ink"}>
                {adfLabel(adf.id, adf.nom)}
                {fromOther ? " (en una altra federació)" : ""}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
