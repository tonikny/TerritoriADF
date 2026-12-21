import { useState } from "react";
import { toast } from "react-toastify";
import type { FederationWithMembers } from "@territoriadf/contracts/federations";
import type { ManagedUser } from "@territoriadf/contracts/users";

import type { Adf } from "@/contexts/AdfContext";
import { ActionGlyph } from "@/shared/ui/Glyphs";
import {
  iconButtonClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  selectClass,
} from "@/styles/uiStyles";
import { FederationAdfPicker } from "./FederationAdfPicker";
import type { FederationAdminMutations } from "./useFederations";

/** Fitxa d'una federació: ADFs, membres i edició dins del panell d'admin. */
export function FederationCard({
  federation,
  allFederations,
  adfs,
  users,
  mutations,
  startEditing = false,
  onEditingDone,
}: {
  federation: FederationWithMembers;
  allFederations: FederationWithMembers[];
  adfs: Adf[];
  users: ManagedUser[];
  mutations: FederationAdminMutations;
  startEditing?: boolean;
  onEditingDone?: () => void;
}) {
  const [editing, setEditing] = useState(startEditing);
  const [autoStarted, setAutoStarted] = useState(startEditing);
  if (startEditing && !autoStarted) {
    setAutoStarted(true);
    setEditing(true);
  }
  const [showAdfPicker, setShowAdfPicker] = useState(false);
  const [nom, setNom] = useState(federation.nom);
  const [selectedAdfs, setSelectedAdfs] = useState<number[]>(federation.adfs.map((adf) => adf.id));
  const [memberToAdd, setMemberToAdd] = useState("");
  const [pending, setPending] = useState(false);

  const otherFederationAdfs = new Set(
    allFederations
      .filter((item) => item.id !== federation.id)
      .flatMap((item) => item.adfs.map((adf) => adf.id)),
  );
  const memberIds = new Set(federation.members.map((member) => member.user_id));
  const federationAdfIds = federation.adfs.map((adf) => adf.id);
  const eligibleUsers = users.filter(
    (user) =>
      user.adf_id !== null &&
      (editing ? selectedAdfs : federationAdfIds).includes(user.adf_id) &&
      !memberIds.has(user.id),
  );

  const startEdit = () => {
    setNom(federation.nom);
    setSelectedAdfs(federationAdfIds);
    setShowAdfPicker(false);
    setEditing(true);
  };

  const cancelEdit = () => {
    setNom(federation.nom);
    setSelectedAdfs(federationAdfIds);
    setShowAdfPicker(false);
    setEditing(false);
    onEditingDone?.();
  };

  const toggleAdf = (adfId: number, checked: boolean) => {
    setSelectedAdfs((current) =>
      checked ? [...new Set([...current, adfId])] : current.filter((id) => id !== adfId),
    );
  };

  const save = async () => {
    if (!nom.trim()) {
      toast.error("El nom no pot estar buit.");
      return;
    }
    setPending(true);
    try {
      await mutations.update.mutateAsync({
        id: federation.id,
        input: { nom: nom.trim(), adf_ids: selectedAdfs },
      });
      toast.success("Federació actualitzada.");
      setShowAdfPicker(false);
      setEditing(false);
      onEditingDone?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No s'ha pogut desar la federació.");
    } finally {
      setPending(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Esborrar la federació «${federation.nom}»?`)) {
      return;
    }
    setPending(true);
    try {
      await mutations.remove.mutateAsync(federation.id);
      toast.success("Federació esborrada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No s'ha pogut esborrar la federació.");
      setPending(false);
    }
  };

  const addMember = async () => {
    if (!memberToAdd) {
      return;
    }
    setPending(true);
    try {
      await mutations.addMember.mutateAsync({ id: federation.id, userId: memberToAdd });
      setMemberToAdd("");
      toast.success("Rol de federació assignat.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No s'ha pogut assignar el rol.");
    } finally {
      setPending(false);
    }
  };

  const removeMember = async (userId: string, username: string) => {
    setPending(true);
    try {
      await mutations.removeMember.mutateAsync({ id: federation.id, userId });
      toast.success(`Rol de federació retirat a ${username}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No s'ha pogut retirar el rol.");
    } finally {
      setPending(false);
    }
  };

  return (
    <article className="border border-border rounded-lg p-3 bg-white space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h5 className="m-0 text-sm font-semibold text-ink">{federation.nom}</h5>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={editing ? cancelEdit : startEdit}
            aria-label={editing ? "Tancar l'edició" : `Editar la federació ${federation.nom}`}
            title={editing ? "Tancar l'edició" : "Editar la federació"}
            className={iconButtonClass}
          >
            <ActionGlyph name={editing ? "close" : "edit"} />
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => void remove()}
            aria-label={`Esborrar la federació ${federation.nom}`}
            title="Esborrar la federació"
            className={`${iconButtonClass} border-alert/40 text-alert disabled:opacity-50`}
          >
            <ActionGlyph name="trash" />
          </button>
        </div>
      </div>

      {editing ? (
        <div className="flex flex-col gap-2 border-t border-border pt-2">
          <label className="flex flex-col gap-1 text-sm text-muted">
            Nom
            <input
              type="text"
              value={nom}
              maxLength={120}
              onChange={(event) => setNom(event.target.value)}
              className={inputClass}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowAdfPicker((visible) => !visible)}
            aria-expanded={showAdfPicker}
            className={`${secondaryButtonClass} self-start`}
          >
            {showAdfPicker
              ? "Amaga les ADFs"
              : selectedAdfs.length === 0
                ? "Afegir ADFs"
                : "Canvia les ADFs"}
          </button>
          {showAdfPicker && (
            <FederationAdfPicker
              legend="ADFs de la federació"
              adfs={adfs}
              selected={selectedAdfs}
              unavailable={otherFederationAdfs}
              onToggle={toggleAdf}
            />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => void save()}
              className={`${primaryButtonClass} flex-1 disabled:opacity-70`}
            >
              {pending ? "Desant…" : "Desa"}
            </button>
            <button type="button" onClick={cancelEdit} className={`${secondaryButtonClass} flex-1`}>
              Cancel·la
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="border-t border-border pt-2">
            <span className="text-xs text-muted">Membres amb rol de federació</span>
            {federation.members.length === 0 ? (
              <p className="m-0 mt-1 text-sm text-muted">Cap membre.</p>
            ) : (
              <ul className="m-0 mt-1 p-0 list-none flex flex-col gap-1">
                {federation.members.map((member) => (
                  <li
                    key={member.user_id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="truncate">{member.username}</span>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => void removeMember(member.user_id, member.username)}
                      aria-label={`Retirar el rol de federació a ${member.username}`}
                      title="Retirar el rol de federació"
                      className={`${iconButtonClass} border-alert/40 text-alert disabled:opacity-50`}
                    >
                      <ActionGlyph name="close" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex gap-2">
            <select
              value={memberToAdd}
              onChange={(event) => setMemberToAdd(event.target.value)}
              aria-label="Usuari per afegir a la federació"
              className={`${selectClass} min-w-0 flex-1`}
            >
              <option value="">— Afegeix un membre —</option>
              {eligibleUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.username}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={pending || !memberToAdd}
              onClick={() => void addMember()}
              className={`${secondaryButtonClass} shrink-0 disabled:opacity-50`}
            >
              Afegeix
            </button>
          </div>
          {federation.members.length > 0 && (
            <p className="m-0 text-xs text-muted">
              Per retirar un membre també pots desmarcar-ne l'ADF i desar.
            </p>
          )}
        </>
      )}
    </article>
  );
}
