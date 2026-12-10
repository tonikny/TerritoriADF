/**
 * Manual d'ús únic. El fitxer viu a `docs/manuals/manual.md` i Vite l'inclou al
 * bundle: l'app el pot obrir sense sortir-ne ni dependre d'una URL externa.
 *
 * Les seccions porten un comentari `<!-- min: rol -->` i un ancoratge `{#id}`.
 * El parser les amaga segons el rol de l'usuari: un voluntari no rep informació
 * de coordinació o administració, i un administrador ho veu tot.
 */
type ManualRole = "public" | "voluntari" | "coordinador" | "admin";

const ROLE_LEVEL: Record<ManualRole, number> = {
  public: 0,
  voluntari: 1,
  coordinador: 2,
  admin: 3,
};

export interface Manual {
  label: string;
  role: ManualRole;
  /** Carrega el Markdown sota demanda; el manual només arriba quan s'obre. */
  loadContent: () => Promise<string>;
}

interface ManualSection {
  id: string;
  title: string;
  body: string;
  minRole: ManualRole;
}

interface ParsedManual {
  intro: string;
  sections: ManualSection[];
}

const HEADING_RE = /^##\s+(.+?)\s*$/;
const ANCHOR_RE = /\s*\{#([a-z0-9-]+)\}\s*$/i;
const MIN_ROLE_LIKE_RE = /^<!--\s*min:\s*(.*?)\s*-->\s*$/i;

function loadManualContent(): Promise<string> {
  return import("../../../docs/manuals/manual.md?raw").then((module) => module.default);
}

/** Rols desconeguts o sense sessió cauen al manual públic. */
function manualRole(role: string | null | undefined): ManualRole {
  return role === "admin" || role === "coordinador" || role === "voluntari" ? role : "public";
}

/** El manual és únic; el rol només decideix quines seccions es mostren. */
export function manualForRole(role: string | null | undefined): Manual {
  return {
    label: "Manual d'ús",
    role: manualRole(role),
    loadContent: loadManualContent,
  };
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cleanBody(lines: string[]): string {
  const body = [...lines];
  while (body.length > 0 && body[body.length - 1]!.trim() === "") {
    body.pop();
  }
  while (body.length > 0 && /^---+$/.test(body[body.length - 1]!.trim())) {
    body.pop();
    while (body.length > 0 && body[body.length - 1]!.trim() === "") {
      body.pop();
    }
  }
  return body.join("\n").trim();
}

interface DraftSection {
  id: string;
  title: string;
  body: string[];
  minRole: ManualRole;
}

function finishSection(draft: DraftSection): ManualSection {
  return {
    id: draft.id,
    title: draft.title,
    body: cleanBody(draft.body),
    minRole: draft.minRole,
  };
}

/**
 * Separa el manual en introducció i seccions de nivell 2. Les seccions que el
 * rol no pot veure no arriben a la UI.
 */
export function parseManual(markdown: string, role: string | null | undefined): ParsedManual {
  const level = ROLE_LEVEL[manualRole(role)];
  const introLines: string[] = [];
  const sections: ManualSection[] = [];
  const usedIds = new Set<string>();
  let current: DraftSection | null = null;
  let inFence = false;

  const pushCurrent = () => {
    if (current) {
      sections.push(finishSection(current));
    }
  };

  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      if (current) {
        current.body.push(line);
      } else {
        introLines.push(line);
      }
      continue;
    }

    const heading = inFence ? null : line.match(HEADING_RE);
    if (heading) {
      pushCurrent();
      const rawTitle = heading[1]!;
      const anchor = rawTitle.match(ANCHOR_RE);
      const title = rawTitle.replace(ANCHOR_RE, "").trim();
      let id = anchor ? anchor[1]!.toLowerCase() : slugify(title);
      if (usedIds.has(id)) {
        let suffix = 2;
        while (usedIds.has(`${id}-${suffix}`)) {
          suffix += 1;
        }
        id = `${id}-${suffix}`;
      }
      usedIds.add(id);
      current = { id, title, body: [], minRole: "public" };
      continue;
    }

    if (!current) {
      introLines.push(line);
      continue;
    }

    const minRole = inFence ? null : line.trim().match(MIN_ROLE_LIKE_RE);
    if (minRole && current.body.every((item) => item.trim() === "")) {
      const role = minRole[1]!.toLowerCase();
      if (!(role in ROLE_LEVEL)) {
        throw new Error(`Rol desconegut al manual: "${role}"`);
      }
      current.body = [];
      current.minRole = role as ManualRole;
      continue;
    }

    current.body.push(line);
  }

  pushCurrent();

  return {
    intro: cleanBody(introLines),
    sections: sections.filter((section) => ROLE_LEVEL[section.minRole] <= level),
  };
}
