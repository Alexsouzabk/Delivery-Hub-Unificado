export type Coordinates = { latitude: number; longitude: number };

export function haversineDistanceKm(origin: Coordinates, destination: Coordinates) {
  const earthRadiusKm = 6371;
  const toRadians = (value: number) => value * Math.PI / 180;
  const latitudeDelta = toRadians(destination.latitude - origin.latitude);
  const longitudeDelta = toRadians(destination.longitude - origin.longitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(origin.latitude)) *
      Math.cos(toRadians(destination.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.sqrt(Math.max(0, Math.min(1, a))));
}

export function optimizeNearestNeighbor<T extends Coordinates & { targetId: string }>(origin: Coordinates, stops: T[]) {
  const remaining = [...stops];
  const route: T[] = [];
  let current = origin;
  let distanceKm = 0;

  while (remaining.length) {
    let nearestIndex = 0;
    let nearestDistance = Infinity;
    remaining.forEach((stop, index) => {
      const candidate = haversineDistanceKm(current, stop);
      if (candidate < nearestDistance) {
        nearestDistance = candidate;
        nearestIndex = index;
      }
    });
    const [next] = remaining.splice(nearestIndex, 1);
    if (!next) break;
    distanceKm += nearestDistance;
    route.push(next);
    current = next;
  }

  return { route, distanceKm };
}

export function calculateDeliveryFee({
  distanceKm,
  baseFee,
  perKmFee,
  weatherAdjustmentPercent = 0,
}: {
  distanceKm: number;
  baseFee: number;
  perKmFee: number;
  weatherAdjustmentPercent?: number;
}) {
  const subtotal = baseFee + distanceKm * perKmFee;
  return Math.max(0, Math.round((subtotal * (1 + weatherAdjustmentPercent / 100)) * 100) / 100);
}
