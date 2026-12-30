import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";
import type { PuntInteresFilters } from "@/hooks/useListFilters";
import { useAdf } from "@/contexts/AdfContext";
import { inputClass } from "@/styles/uiStyles";
import { exportPuntInteresListPdf } from "@/utils/listPdf";
import { formatVisibilitatPuntInteres } from "@/utils/puntInteresConstants";
import { PdfExportButton } from "./PdfExportButton";

export function PuntInteresList({
  filters,
  onSelectPuntInteres,
}: {
  filters: PuntInteresFilters;
  onSelectPuntInteres?: ((feature: PuntInteresFeature) => void) | undefined;
}) {
  const { activeAdf } = useAdf();
  const filtered = filters.filtered;

  return (
    <div>
      <div className="flex items-stretch gap-2 mb-2">
        <input
          type="text"
          placeholder="Cerca per títol o descripció..."
          aria-label="Cerca punts d'interès per títol o descripció"
          value={filters.search}
          onChange={(e) => filters.setSearch(e.target.value)}
          className={`${inputClass} flex-1 min-w-0`}
        />
        <PdfExportButton
          errorLabel="Error generant el PDF dels punts d'interès"
          onExport={() =>
            exportPuntInteresListPdf({
              adf: activeAdf,
              punts: filtered,
              total: filters.total,
              filterDescription: filters.description,
            })
          }
        />
      </div>
      {filtered.length === 0 ? (
        <p className="text-muted text-sm">
          {filters.isFiltered
            ? "Cap punt d'interès coincideix amb la cerca."
            : "No hi ha punts d'interès."}
        </p>
      ) : (
        <div className="max-h-[45vh] overflow-y-auto border border-soft rounded-lg">
          {filtered.map((f) => {
            const p = f.properties;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectPuntInteres?.(f)}
                className="block w-full px-3 py-2 border-b border-soft cursor-pointer text-left transition-colors duration-100 hover:bg-soft"
              >
                <div className="flex items-start gap-2.5">
                  <span aria-hidden className="mt-px shrink-0 text-[1.05rem] leading-none">
                    {p.icona}
                  </span>
                  <div className="min-w-0 flex-1 font-semibold text-base leading-tight truncate text-ink">
                    {p.titol}
                  </div>
                </div>
                <div className="mt-1 flex min-w-0 items-center gap-2.5 text-xs text-muted">
                  <span className="min-w-0 truncate">
                    {formatVisibilitatPuntInteres(p.visibilitat)}
                  </span>
                  <span className="ml-auto shrink-0 tabular-nums">
                    {new Date(p.actualitzat_at).toLocaleString("ca-ES", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
