/**
 * Alçada del bottomsheet en píxels. A escriptori l'element existeix però té
 * `display:none` (tb:hidden), així que el rectangle fa 0 i no cal cap media query.
 */
export function getBottomSheetInset(): number {
  const element = document.querySelector<HTMLElement>("[data-bottom-sheet]");
  if (!element) {
    return 0;
  }
  const rect = element.getBoundingClientRect();
  return rect.height > 0 ? Math.round(rect.height) : 0;
}

/**
 * Executa `callback` quan el bottomsheet es tanca o desapareix del DOM.
 * Retorna la funció per deixar d'observar.
 */
export function onBottomSheetClosed(callback: () => void): () => void {
  const sheet = document.querySelector<HTMLElement>("[data-bottom-sheet]");
  if (!sheet) {
    return () => undefined;
  }
  let stopped = false;
  const isOpen = () => sheet.isConnected && sheet.getAttribute("data-bottom-sheet") === "open";
  let sawOpen = isOpen();
  const observer = new MutationObserver(() => {
    if (isOpen()) {
      sawOpen = true;
      return;
    }
    if (!sawOpen || stopped) {
      return;
    }
    stopped = true;
    observer.disconnect();
    callback();
  });
  observer.observe(sheet, { attributes: true, attributeFilter: ["data-bottom-sheet"] });
  if (sheet.parentElement) {
    observer.observe(sheet.parentElement, { childList: true });
  }
  return () => {
    stopped = true;
    observer.disconnect();
  };
}
