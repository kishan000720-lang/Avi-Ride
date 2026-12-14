export type VehicleType = 'bike' | 'car';

export interface FareEstimate {
  distanceKm: number;
  estimatedMinutes: number;
  bikeFareNPR: number;
  carFareNPR: number;
  source: 'haversine' | 'routes_api';
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function estimateNepalFare(
  pickup: { lat: number; lng: number },
  destination: { lat: number; lng: number },
  routeMeters?: number,
  routeDurationSeconds?: number
): FareEstimate {
  let roadKm: number;
  let source: 'haversine' | 'routes_api' = 'haversine';

  if (typeof routeMeters === 'number' && routeMeters > 0) {
    roadKm = Math.max(0.5, routeMeters / 1000);
    source = 'routes_api';
  } else {
    const dLat = toRad(destination.lat - pickup.lat);
    const dLng = toRad(destination.lng - pickup.lng);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(pickup.lat)) *
        Math.cos(toRad(destination.lat)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const straightKm = 6371 * c;
    roadKm = Math.max(0.5, straightKm * 1.28);
  }

  const bikeRaw = 45 + Math.max(0, roadKm - 1.5) * 22;
  const carRaw = 120 + Math.max(0, roadKm - 1.5) * 48;

  const bikeFareNPR = Math.max(45, Math.round(bikeRaw / 5) * 5);
  const carFareNPR = Math.max(120, Math.round(carRaw / 10) * 10);

  const estimatedMinutes =
    typeof routeDurationSeconds === 'number' && routeDurationSeconds > 0
      ? Math.max(3, Math.round(routeDurationSeconds / 60))
      : Math.max(4, Math.round(roadKm * 3.2));

  return {
    distanceKm: Math.round(roadKm * 10) / 10,
    estimatedMinutes,
    bikeFareNPR,
    carFareNPR,
    source,
  };
}

export function formatNPR(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return 'Pending';
  return `NPR ${new Intl.NumberFormat('en-NP', { maximumFractionDigits: 0 }).format(amount)}`;
}
