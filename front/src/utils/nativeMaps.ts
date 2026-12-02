/**
 * Obre una ubicació a l’app de mapes nativa (Android o iOS).
 */
export function openInNativeMaps(lat: number, lng: number) {
  const geoLink = `geo:${lat},${lng}`;
  globalThis.location.href = geoLink;
}
