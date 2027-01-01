type Props = {
  label: string;
  visible: boolean;
  onVisibleChange: (visible: boolean) => void;
  /** Casella de títols de la capa; si falta, la fila només té la visibilitat. */
  titols?: {
    checked: boolean;
    onChange: (visible: boolean) => void;
    label: string;
  };
};

const rowClass = "flex items-center gap-2 py-0.5 leading-tight";

/** Fila d'una capa de nodes: visibilitat a l'esquerra i títols a la dreta. */
export function NodeLayerRow({ label, visible, onVisibleChange, titols }: Props) {
  return (
    <div className={titols ? "flex items-center justify-between gap-2" : undefined}>
      <label className={`${rowClass} cursor-pointer`}>
        <input
          type="checkbox"
          checked={visible}
          onChange={(event) => onVisibleChange(event.target.checked)}
        />
        <span>{label}</span>
      </label>
      {titols && (
        <label
          className={`${rowClass} ${visible ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}
          title={visible ? undefined : "Activa la capa per triar els títols"}
        >
          <input
            type="checkbox"
            checked={titols.checked}
            disabled={!visible}
            onChange={(event) => titols.onChange(event.target.checked)}
            aria-label={titols.label}
          />
          <span>Títols</span>
        </label>
      )}
    </div>
  );
}
