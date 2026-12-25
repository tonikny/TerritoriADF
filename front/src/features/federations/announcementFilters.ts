import type { FederationAnnouncement } from "@territoriadf/contracts/federations";

/** Quants comunicats es mostren de cop abans de «Carrega'n més». */
export const ANNOUNCEMENTS_PAGE_SIZE = 10;

export type AnnouncementFilter = "all" | "unread";

/** Comprova un valor desat o rebut perquè només admeti filtres coneguts. */
export function isAnnouncementFilter(value: unknown): value is AnnouncementFilter {
  return value === "all" || value === "unread";
}

/** Minúscules i sense accents: «reunio» troba «Reunió». */
function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Filtra la llista de comunicats pel llegit/no llegit i pel text cercat. */
export function filterAnnouncements(
  announcements: FederationAnnouncement[],
  filter: AnnouncementFilter,
  search: string,
): FederationAnnouncement[] {
  const needle = normalizeText(search.trim());
  return announcements.filter((announcement) => {
    if (filter === "unread" && announcement.read_at !== null) {
      return false;
    }
    if (needle === "") {
      return true;
    }
    return normalizeText(`${announcement.titol} ${announcement.cos}`).includes(needle);
  });
}
