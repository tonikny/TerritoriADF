/** Diàmetre de l'anell de selecció, en píxels CSS. */
const RING_SIZE = 44;

/**
 * Cantonada superior esquerra de l'anell dins del marcador: queda centrat al
 * punt d'ancoratge de la icona, que és el punt geogràfic del node.
 */
export function ringOffset(anchor: readonly [number, number]): [number, number] {
  return [anchor[0] - RING_SIZE / 2, anchor[1] - RING_SIZE / 2];
}

/** Anell HTML per als adaptadors que pinten la icona com a cadena. */
export function ringHtml(className: string, anchor: readonly [number, number]): string {
  const [left, top] = ringOffset(anchor);
  return `<div class="${className}" style="position:absolute;left:${left}px;top:${top}px;pointer-events:none"></div>`;
}
