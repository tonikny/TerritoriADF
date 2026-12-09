/**
 * Manuals d'ús per rol. Els fitxers viuen a `docs/manuals/` del repositori de
 * codi; l'URL base arriba de `GET /api/config` (`MANUALS_URL`) i no es fixa
 * aquí, perquè cada desplegament pugui apuntar on els publiqui.
 *
 * Un rol veu el seu manual i els dels rols que té per sota. Els manuals són
 * acumulatius, així que un voluntari no rep informació de coordinació o
 * administració.
 */
const MANUALS = [
  { role: "admin", file: "admin.md", label: "Manual de l'administrador" },
  { role: "coordinador", file: "coordinador.md", label: "Manual del coordinador" },
  { role: "voluntari", file: "voluntari.md", label: "Manual del voluntari" },
  { role: "public", file: "public.md", label: "Manual del públic" },
] as const;

type ManualRole = (typeof MANUALS)[number]["role"];

export interface ManualLink {
  file: string;
  label: string;
  url: string;
}

/** Rols visibles des de cada rol, de més alt a més baix. */
const VISIBLE_ROLES: Record<ManualRole, readonly ManualRole[]> = {
  admin: ["admin", "coordinador", "voluntari", "public"],
  coordinador: ["coordinador", "voluntari", "public"],
  voluntari: ["voluntari", "public"],
  public: ["public"],
};

function roleKey(role: string | null | undefined): ManualRole {
  return role === "admin" || role === "coordinador" || role === "voluntari" ? role : "public";
}

/** Manuals que pot obrir el rol, amb l'URL base ja resolta. */
export function manualsForRole(
  role: string | null | undefined,
  baseUrl: string | null | undefined,
): ManualLink[] {
  if (!baseUrl) {
    return [];
  }
  const base = baseUrl.replace(/\/+$/, "");
  return VISIBLE_ROLES[roleKey(role)].map((key) => {
    const manual = MANUALS.find((entry) => entry.role === key)!;
    return { file: manual.file, label: manual.label, url: `${base}/${manual.file}` };
  });
}
