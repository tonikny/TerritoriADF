// Ports que els serveis reben en lloc d'importar l'adaptador.
//
// El domini no ha de saber si una notificació viatja per Telegram ni d'on surt
// l'«ara». Els serveis accepten `ServiceDeps` (`services/deps.ts`) amb una
// implementació per defecte: la producció no canvia i un test pot passar-ne una
// de falsa sense `vi.mock` de mòduls sencers.

/** Opcions de l'enviament: `silent` és el digest i qualsevol P3 (arriba sense so). */
export interface NotifyOptions {
  silent?: boolean;
}

/**
 * Enviament de notificacions. Cap implementació no ha de llançar: quan es
 * notifica, l'escriptura ja s'ha desat i un Telegram caigut no pot fer-la
 * fracassar ni canviar la resposta. Per això es crida **després** de la
 * transacció del repositori i no s'espera.
 */
export interface Notifier {
  /** Canal global d'administració (el bot del sistema). */
  notifyAdmins(text: string, options?: NotifyOptions): Promise<void>;
  /** Grup de Telegram de l'ADF; si l'ADF no en té cap configurat, no fa res. */
  notifyAdf(adfId: number, text: string): Promise<void>;
}

/** Rellotge del domini: l'única font d'«ara» dels serveis. */
export interface Clock {
  nowIso(): string;
}
