import { Glyph } from "@/shared/ui/Glyphs";

/** Mesura de rumb: activa el mode en què el clic al mapa marca el punt final. */
export function BearingButton({
  className,
  active,
  onToggle,
}: Readonly<{
  className?: string;
  active: boolean;
  onToggle: () => void;
}>) {
  const label = active
    ? "Desactiva la mesura de distància i rumb"
    : "Mesura la distància i el rumb fins a un punt";

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`${className || ""} relative`}
      title={label}
      aria-label={label}
      aria-pressed={active}
    >
      <Glyph
        name="ruler"
        size={20}
        strokeWidth={2.1}
        className={active ? "text-primary" : "text-ink"}
      />
      {active && (
        <span className="w-2 h-2 rounded-full bg-alert border-[1.5px] border-white absolute top-0.25 right-0.25" />
      )}
    </button>
  );
}
