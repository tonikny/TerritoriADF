/**
 * Obre l'app de mapes del dispositiu amb el punt com a destí, perquè l'app
 * calculi la ruta des d'on és l'usuari. `geo:` no funciona a iOS, així que
 * allí es fa servir Apple Maps i a la resta, Google Maps o el selector `geo:`.
 */
function mapDestinationUrl(lat: number, lon: number): string {
  const ua = globalThis.navigator?.userAgent ?? "";
  if (/iPad|iPhone|iPod/.test(ua)) {
    return `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=w`;
  }
  if (/Android/i.test(ua)) {
    return `geo:${lat},${lon}?q=${lat},${lon}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=walking`;
}

export function openInNativeMaps(lat: number, lng: number) {
  globalThis.location.href = mapDestinationUrl(lat, lng);
}
