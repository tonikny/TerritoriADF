import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { HidrantFeature, HidrantUiFields } from "@territoriadf/contracts/hidrants";
import { toast } from "react-toastify";

import type { Adf } from "@/contexts/AdfContext";
import { useAuth } from "@/contexts/AuthContext";
import { invalidateHidrantQueries } from "@/shared/query/invalidate";
import { deleteHidrant, updateHidrant } from "./api";
import { viewerKey } from "@/shared/query/keys";
import { logError } from "@/utils/log";
import { sendToTelegram } from "@/shared/api/notifications";

type FieldPatch = Partial<HidrantUiFields & { observacions: string; coordinates: string }>;

function calculateChanges(
  original: HidrantUiFields,
  modified: HidrantUiFields,
  originalObservacions: string,
  modifiedObservacions: string,
  originalCoords?: { lat: number; lon: number },
  newCoords?: { lat: number; lon: number },
) {
  const changes: FieldPatch = {};
  const originalValues: FieldPatch = {};

  for (const key in modified) {
    const k = key as keyof HidrantUiFields;
    if (original[k] !== modified[k]) {
      changes[k] = modified[k];
      originalValues[k] = original[k];
    }
  }

  if (originalObservacions !== modifiedObservacions) {
    changes.observacions = modifiedObservacions;
    originalValues.observacions = originalObservacions;
  } else {
    // Netejar observacions si no ha canviat (per netejar el valor buit)
    delete changes.observacions;
  }

  if (
    newCoords &&
    originalCoords &&
    (newCoords.lat !== originalCoords.lat || newCoords.lon !== originalCoords.lon)
  ) {
    changes.coordinates = `${newCoords.lat.toFixed(6)}, ${newCoords.lon.toFixed(6)}`;
    originalValues.coordinates = `${originalCoords.lat.toFixed(6)}, ${originalCoords.lon.toFixed(6)}`;
  }

  return { changes, originalValues };
}

/**
 * Edició, estat ràpid i esborrat d'un hidrant. Cada acció invalida la llista
 * d'hidrants i els pendents d'OSM: el panell no ha de rebre cap `refresh`.
 */
export function useHidrantActions(feature: HidrantFeature, adf: Adf | null) {
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const viewer = viewerKey(user);
  const poi = {
    lat: feature.geometry.coordinates[1],
    lng: feature.geometry.coordinates[0],
  };

  const afterChange = () => invalidateHidrantQueries(queryClient, adf?.id ?? null, viewer);

  const save = async (opts: {
    uiFields: HidrantUiFields;
    observacions: string;
    originalUiFields: HidrantUiFields;
    originalObservacions: string;
    newLat?: number | undefined;
    newLon?: number | undefined;
  }): Promise<boolean> => {
    if (!adf) {
      return false;
    }
    setBusy(true);
    try {
      const serviceTags = {
        ...feature.properties.service_tags,
        observacions: opts.observacions.trim() || undefined,
      };
      const hasNewPosition = opts.newLat !== undefined && opts.newLon !== undefined;
      const finalLat = opts.newLat ?? poi.lat;
      const finalLon = opts.newLon ?? poi.lng;
      const { changes, originalValues } = calculateChanges(
        opts.originalUiFields,
        opts.uiFields,
        opts.originalObservacions,
        opts.observacions.trim(),
        { lat: poi.lat, lon: poi.lng },
        hasNewPosition ? { lat: finalLat, lon: finalLon } : undefined,
      );
      await updateHidrant(feature.id, adf.id, {
        ui_fields: opts.uiFields,
        service_tags: serviceTags,
        ...(hasNewPosition ? { lat: opts.newLat, lon: opts.newLon } : {}),
      });

      await sendToTelegram({
        lat: finalLat,
        lon: finalLon,
        tags: { ...feature.properties, ui_fields: opts.uiFields, service_tags: serviceTags },
        originalData: originalValues,
        changes,
        adf_id: adf.id,
        isEdit: true,
      });

      await afterChange();
      toast.success("Hidrant actualitzat");
      return true;
    } catch (err) {
      logError("Error en actualitzar l'hidrant", err);
      toast.error("Error en actualitzar l'hidrant");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const quickStatus = async (isOperative: boolean, data: HidrantUiFields) => {
    if (!adf) {
      return;
    }
    const statusText = isOperative ? "OPERATIU" : "FORA DE SERVEI";
    if (!window.confirm(`Vols marcar aquest hidrant com a ${statusText} amb data d'avui?`)) {
      return;
    }

    setBusy(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const newData: HidrantUiFields = {
        ...data,
        surveyDate: today,
        estat: isOperative ? "Operatiu" : "Fora de servei",
      };
      await updateHidrant(feature.id, adf.id, { ui_fields: newData });
      await afterChange();
      toast.success(`Hidrant actualitzat a ${statusText}`);

      await sendToTelegram({
        lat: poi.lat,
        lon: poi.lng,
        tags: { ...feature.properties, ui_fields: newData },
        originalData: {
          estat: feature.properties.ui_fields.estat,
          surveyDate: feature.properties.ui_fields.surveyDate,
        },
        changes: { estat: newData.estat, surveyDate: today },
        adf_id: adf.id,
        isEdit: true,
      });

      return newData;
    } catch (err) {
      logError("Error en l'actualització ràpida", err);
      toast.error("Error en l’actualització ràpida");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!adf) {
      return;
    }
    if (!window.confirm("Estàs segur que vols esborrar aquest hidrant?")) {
      return;
    }

    setBusy(true);
    try {
      await deleteHidrant(feature.id, adf.id);
      try {
        await sendToTelegram({
          lat: poi.lat,
          lon: poi.lng,
          tags: { ...feature.properties },
          adf_id: adf.id,
          action: "delete",
        });
      } catch (err) {
        // L'esborrat ja s'ha fet: una fallada de Telegram no ha de fer-lo semblar fallit.
        logError("Error notificant l'esborrat a Telegram", err);
      }
      await afterChange();
      toast.success("Hidrant esborrat");
    } catch (err) {
      logError("Error en esborrar l'hidrant", err);
      toast.error("Error en esborrar l'hidrant");
    } finally {
      setBusy(false);
    }
  };

  return { busy, save, quickStatus, remove };
}
