// Privadesa de les dades del monitoratge: minimitzar i redactar.
//
// Dues funcions pures, sense BD ni configuració, perquè la política de l'ADR
// 0019 es pugui provar sola: `truncateIp()` és el que fa el passi diari amb els
// accessos de més de 30 dies (la IP i l'agent només viuen 30 dies), i
// `redactText()` el que s'aplica abans de desar el missatge d'un error.

/** Ja minimitzada (o desconeguda): no s'hi torna a passar. */
const ALREADY_REDACTED = /^(?:\[ip\]|.*\/(?:24|64))$/;

/**
 * Adreça sense la part que identifica la persona: IPv4 a /24 i IPv6 a /64.
 * Una IP que no encaixa en cap de les dues formes es converteix en `[ip]`: és
 * més honest que desar una cosa que no se sap què és.
 */
export function truncateIp(ip: string): string {
  if (ALREADY_REDACTED.test(ip)) {
    return ip;
  }

  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/.exec(ip);
  if (v4) {
    return `${v4[1]}.${v4[2]}.${v4[3]}.0/24`;
  }

  if (ip.includes(":")) {
    // Els quatre primers hextets són el prefix /64; la compressió `::` no
    // s'interpreta, només es retalla, i una adreça que no arribi a quatre
    // hextets (loopback, `::1`) no s'intenta.
    const hextets = ip
      .split(":")
      .filter((part) => part.length > 0)
      .slice(0, 4);
    if (hextets.length === 4) {
      return `${hextets.join(":")}::/64`;
    }
  }

  return "[ip]";
}

/** Correu electrònic, amb el domini: es queda el marcatge, no l'adreça. */
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** IPv4 dins d'un text lliure (el missatge d'un error, una URL). */
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

/** `Bearer <token>`: el token no ha de quedar al panell ni a la còpia. */
const BEARER = /\bBearer\s+[\w.~+/=-]+/gi;

/** JWT (els tres segments comencen per `eyJ` en base64url). */
const JWT = /\beyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]{5,}\b/g;

/** `password=…`, `token: …`, `secret=…` i companyia, amb o sense cometes. */
const SECRET_PAIR =
  /\b(password|passwd|token|secret|api[_-]?key|access[_-]?token)\b(\s*[=:]\s*)"?[^\s",;]+"?/gi;

/**
 * Text que es pot desar: treu el que identifica algú o obre una porta i retalla
 * a `max` caràcters. No és un substitut de no desar el missatge (per a
 * `INTERNAL_ERROR` no se'n desa cap), és la segona barrera.
 */
export function redactText(text: string, max: number): string {
  const clean = text
    .replace(EMAIL, "[correu]")
    .replace(IPV4, "[ip]")
    .replace(JWT, "[jwt]")
    .replace(BEARER, "Bearer [token]")
    .replace(
      SECRET_PAIR,
      (_match, key: string, separator: string) => `${key}${separator}[REDACTED]`,
    );

  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}
