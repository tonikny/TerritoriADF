import { can } from "@territoriadf/contracts/permissions";
import { useState } from "react";
import { toast } from "react-toastify";

import { useAdf, type Adf } from "@/contexts/AdfContext";
import { useAuth } from "@/contexts/AuthContext";
import { apiErrorMessage } from "@/shared/api/client";
import { adfLabel } from "@/utils/adfLabel";
import { useTrackingMutations } from "./mutations";

/**
 * Compartició del seguiment de totes les ADFs en un sol lloc. Només l'admin la
 * pot fer servir; la resta d'usuaris només gestionen la seva pròpia ADF amb
 * `useTrackingShare`.
 */
export function useTrackingShares() {
  const { user } = useAuth();
  const { adfs, isLoading } = useAdf();
  const mutations = useTrackingMutations();
  // Valor optimista mentre la mutació és en curs; en acabar mana la llista d'ADFs.
  const [overrides, setOverrides] = useState<Record<number, boolean>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  const canManageAll = user?.role === "admin" && can(user.permissions, "manage_own_adf_sharing");
  const isShared = (adf: Adf) => overrides[adf.id] ?? !!adf.tracking_shared;

  async function toggle(adfId: number, checked: boolean) {
    const adf = adfs.find((a) => a.id === adfId);
    setOverrides((current) => ({ ...current, [adfId]: checked }));
    setSavingId(adfId);
    try {
      // La mutació invalida la llista d'ADFs, així que el valor definitiu arriba del servidor.
      await mutations.setSharing.mutateAsync({ adfId, shared: checked });
      toast.success(
        checked
          ? `Seguiment compartit: ${adfLabel(adfId, adf?.nom)}`
          : `Seguiment privat: ${adfLabel(adfId, adf?.nom)}`,
      );
    } catch (err) {
      // Es descarta el valor optimista i torna a manar la dada del servidor.
      setOverrides((current) => {
        const next = { ...current };
        delete next[adfId];
        return next;
      });
      toast.error(apiErrorMessage(err, "Error actualitzant el seguiment"));
    } finally {
      setSavingId(null);
    }
  }

  return { adfs, isLoading, canManageAll, isShared, savingId, toggle };
}
