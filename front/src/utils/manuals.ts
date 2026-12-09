/**
 * Manuals d'ús per rol. Els fitxers viuen a `docs/manuals/` i Vite els inclou
 * al bundle: l'app els pot obrir sense sortir-ne ni dependre d'una URL externa.
 *
 * Un rol veu el seu manual i els dels rols que té per sota. Els manuals són
 * acumulatius, així que un voluntari no rep informació de coordinació o
 * administració.
 */
type ManualKey = "admin" | "coordinador" | "voluntari" | "public";

export interface Manual {
  key: ManualKey;
  label: string;
  /** Carrega el Markdown sota demanda; el manual només arriba quan s'obre. */
  loadContent: () => Promise<string>;
}

const CONTENT_LOADERS: Record<ManualKey, () => Promise<string>> = {
  admin: () => import("../../../docs/manuals/admin.md?raw").then((module) => module.default),
  coordinador: () =>
    import("../../../docs/manuals/coordinador.md?raw").then((module) => module.default),
  voluntari: () =>
    import("../../../docs/manuals/voluntari.md?raw").then((module) => module.default),
  public: () => import("../../../docs/manuals/public.md?raw").then((module) => module.default),
};

const MANUALS: readonly Manual[] = [
  { key: "admin", label: "Manual de l'administrador", loadContent: CONTENT_LOADERS.admin },
  { key: "coordinador", label: "Manual del coordinador", loadContent: CONTENT_LOADERS.coordinador },
  { key: "voluntari", label: "Manual del voluntari", loadContent: CONTENT_LOADERS.voluntari },
  { key: "public", label: "Manual del públic", loadContent: CONTENT_LOADERS.public },
];

/** Rols visibles des de cada rol, de més alt a més baix. */
const VISIBLE_ROLES: Record<ManualKey, readonly ManualKey[]> = {
  admin: ["admin", "coordinador", "voluntari", "public"],
  coordinador: ["coordinador", "voluntari", "public"],
  voluntari: ["voluntari", "public"],
  public: ["public"],
};

function roleKey(role: string | null | undefined): ManualKey {
  return role === "admin" || role === "coordinador" || role === "voluntari" ? role : "public";
}

/** Manuals que pot obrir el rol, de més alt a més baix. */
export function manualsForRole(role: string | null | undefined): Manual[] {
  return VISIBLE_ROLES[roleKey(role)].map((key) => MANUALS.find((manual) => manual.key === key)!);
}
