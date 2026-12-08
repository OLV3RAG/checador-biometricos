export function distanciaMetros(
  latitudA: number,
  longitudA: number,
  latitudB: number,
  longitudB: number,
): number {
  const radio = 6_371_000;
  const aRadianes = (grados: number) => (grados * Math.PI) / 180;
  const deltaLat = aRadianes(latitudB - latitudA);
  const deltaLon = aRadianes(longitudB - longitudA);
  const latA = aRadianes(latitudA);
  const latB = aRadianes(latitudB);
  const haversine =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(latA) * Math.cos(latB) * Math.sin(deltaLon / 2) ** 2;
  return 2 * radio * Math.asin(Math.sqrt(haversine));
}

export function dentroDeRadio(
  latitud: number,
  longitud: number,
  centroLat: number | null,
  centroLon: number | null,
  radioMetros: number,
): boolean {
  if (centroLat == null || centroLon == null) return false;
  return distanciaMetros(latitud, longitud, centroLat, centroLon) <= radioMetros;
}
