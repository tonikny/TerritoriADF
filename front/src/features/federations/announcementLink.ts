import { storageKey } from "@/utils/storageKeys";
import { getQueryParam } from "@/utils/urlParams";

/** Id del comunicat enllaçat des de Telegram (`?comunicat=<id>`). */
export function linkedAnnouncementId(): string | null {
  return getQueryParam("comunicat");
}

/** Obre Més > Federació quan la URL porta un comunicat enllaçat. */
export function applyAnnouncementLink(): void {
  if (linkedAnnouncementId() === null) {
    return;
  }
  try {
    localStorage.setItem(storageKey("active_tab"), JSON.stringify("mes"));
    localStorage.setItem(storageKey("mes_subtab"), JSON.stringify("federacio"));
  } catch {
    /* storage sense espai / indisponible: ignorem */
  }
}
