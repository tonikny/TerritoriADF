import { storageKey } from "@/utils/storageKeys";
import { getQueryParam } from "@/utils/urlParams";

/** Id del comunicat enllaçat des de Telegram (`?comunicat=<id>`). */
export function linkedAnnouncementId(): string | null {
  return getQueryParam("comunicat");
}

/** Obre Activitat > Comunicats federació quan la URL porta un comunicat enllaçat. */
export function applyAnnouncementLink(): void {
  if (linkedAnnouncementId() === null) {
    return;
  }
  try {
    localStorage.setItem(storageKey("active_tab"), JSON.stringify("activitat"));
    localStorage.setItem(storageKey("activitat_seccio"), JSON.stringify("federacio"));
  } catch {
    /* storage sense espai / indisponible: ignorem */
  }
}
