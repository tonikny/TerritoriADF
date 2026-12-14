import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { HidrantEstatFilter, HidrantFilters } from "@/hooks/useListFilters";
import { HIDRANT_ESTAT_OPTIONS } from "@/hooks/useListFilters";
import { useAdf } from "@/contexts/AdfContext";
import { exportHidrantListPdf } from "@/utils/listPdf";
import { getHidrantStatus, getHidrantIconUrl } from "@/utils/hidrantIcons";
import { compactSelectClass, inputClass } from "@/styles/uiStyles";
import { PdfExportButton } from "./PdfExportButton";

export function HidrantList({
  filters,
  onSelectNode,
}: {
  filters: HidrantFilters;
  onSelectNode?: ((feature: HidrantFeature) => void) | undefined;
}) {
  const { activeAdf } = useAdf();
  const filtered = filters.filtered;

  return (
    <div>
      <div className="flex flex-col gap-2 mb-2">
        <input
          type="text"
          placeholder="Cerca per carrer/barri..."
          aria-label="Cerca hidrants per carrer o barri"
          value={filters.search}
          onChange={(e) => filters.setSearch(e.target.value)}
          className={`${inputClass} w-full`}
        />
        <div className="flex items-stretch gap-2">
          <select
            aria-label="Filtra els hidrants per estat"
            value={filters.estat}
            onChange={(e) => filters.setEstat(e.target.value as HidrantEstatFilter)}
            className={`${compactSelectClass} flex-1 min-w-0`}
          >
            <option value="">Tots els estats</option>
            {HIDRANT_ESTAT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <PdfExportButton
            errorLabel="Error generant el PDF dels hidrants"
            onExport={() =>
              exportHidrantListPdf({
                adf: activeAdf,
                hidrants: filtered,
                total: filters.total,
                filterDescription: filters.description,
              })
            }
          />
        </div>
      </div>
      <div className="max-h-[45vh] overflow-y-auto border border-soft rounded-lg">
        {filtered.length === 0 ? (
          <p className="text-center text-muted p-4 text-sm">
            {filters.isFiltered
              ? "Cap hidrant coincideix amb els filtres."
              : "No s'han trobat hidrants."}
          </p>
        ) : (
          filtered.map((f) => {
            const ui = f.properties.ui_fields;
            const address = `${ui.street || ""} ${ui.num || ""}`.trim();
            const neighborhood = ui.barri ? `(${ui.barri})` : "";
            const diameters = ui.diameters ? ui.diameters.split(";").join(", ") + " mm" : "";
            const isOutOfService = ui.estat === "Fora de servei";
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectNode?.(f)}
                className="flex w-full items-center gap-3 px-3 py-2.5 border-b border-soft cursor-pointer text-left transition-colors duration-100 hover:bg-soft"
              >
                <img
                  src={getHidrantIconUrl(getHidrantStatus(ui))}
                  alt="Estat"
                  className="w-4 h-6.5 object-contain shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div
                    className="font-semibold text-base whitespace-nowrap overflow-hidden text-ellipsis text-ink"
                    title={`${address} ${neighborhood}`}
                  >
                    {address || "Sense adreça"}{" "}
                    <span className="text-muted text-sm">{neighborhood}</span>
                  </div>
                  <div className="text-xs text-muted flex flex-wrap gap-1 mt-0.5">
                    <span className={`font-medium ${isOutOfService ? "text-alert" : "text-ok"}`}>
                      {ui.estat || "Desconegut"}
                    </span>
                    <span>•</span>
                    <span>{ui.surveyDate || "No revisat"}</span>
                    {diameters && (
                      <>
                        <span>•</span>
                        <span>{diameters}</span>
                      </>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
