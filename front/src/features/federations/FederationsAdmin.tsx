import { useState, type FormEvent } from "react";
import { toast } from "react-toastify";

import { useAdf } from "@/contexts/AdfContext";
import { useUsers } from "@/features/users/useUsers";
import { inputClass, primaryButtonClass, roleSurfaceClass } from "@/styles/uiStyles";
import { errorMessage } from "./errorMessage";
import { FederationCard } from "./FederationCard";
import { useFederationAdminMutations, useFederationsAdmin } from "./useFederations";

/** Gestió de federacions (només admin): alta, ADFs, membres i esborrat. */
export function FederationsAdmin() {
  const { adfs } = useAdf();
  const query = useFederationsAdmin(true);
  const usersQuery = useUsers(true);
  const mutations = useFederationAdminMutations();
  const [nom, setNom] = useState("");
  const [justCreatedId, setJustCreatedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const federations = query.data ?? [];
  const users = usersQuery.data ?? [];

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!nom.trim()) {
      toast.error("Escriu un nom per a la federació.");
      return;
    }
    setCreating(true);
    try {
      const created = await mutations.create.mutateAsync({ nom: nom.trim() });
      setNom("");
      setJustCreatedId(created.id);
      toast.success("Federació creada.");
    } catch (error) {
      toast.error(errorMessage(error, "No s'ha pogut crear la federació."));
    } finally {
      setCreating(false);
    }
  };

  return (
    <section className={`space-y-3 p-3 ${roleSurfaceClass("admin")}`}>
      <h4 className="m-0 text-sm font-semibold">Gestió de federacions</h4>
      <form onSubmit={(event) => void create(event)} className="flex gap-2">
        <input
          type="text"
          value={nom}
          maxLength={120}
          placeholder="Nom de la federació"
          aria-label="Nom de la nova federació"
          onChange={(event) => setNom(event.target.value)}
          className={inputClass}
        />
        <button
          type="submit"
          disabled={creating}
          className={`${primaryButtonClass} shrink-0 disabled:opacity-70`}
        >
          {creating ? "Creant…" : "Crea"}
        </button>
      </form>

      {query.isPending && <p className="text-sm text-muted">Carregant federacions…</p>}
      {query.error && (
        <p role="alert" className="text-sm text-alert">
          No s'han pogut carregar les federacions.
        </p>
      )}
      {!query.isPending && !query.error && federations.length === 0 && (
        <p className="text-sm text-muted">Encara no hi ha cap federació.</p>
      )}
      {federations.map((federation) => (
        <FederationCard
          key={federation.id}
          federation={federation}
          allFederations={federations}
          adfs={adfs}
          users={users}
          mutations={mutations}
          startEditing={federation.id === justCreatedId}
          onEditingDone={() =>
            setJustCreatedId((current) => (current === federation.id ? null : current))
          }
        />
      ))}
    </section>
  );
}
