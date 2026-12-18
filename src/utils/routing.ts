import type {
  ComputedRoute,
  LatLng,
  ManeuverType,
  PlaceSuggestion,
  RouteStep,
  SavedRoutePreset,
  TravelMode,
} from '../types/navigation';
import { getManeuverLabelVi } from './vietnamese';

const EARTH_RADIUS_M = 6371000;

export function haversineDistance(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function calculateBearing(from: LatLng, to: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Sample a point and heading along a route polyline at a given cumulative distance in meters.
 */
export function interpolateAlongRoute(
  coords: LatLng[],
  targetDistanceMeters: number
): { position: LatLng; headingDeg: number; totalMeters: number } {
  if (coords.length === 0) {
    return { position: { lat: 10.779785, lng: 106.699018 }, headingDeg: 0, totalMeters: 0 };
  }
  if (coords.length === 1) {
    return { position: coords[0], headingDeg: 0, totalMeters: 0 };
  }

  let accumulated = 0;
  let totalMeters = 0;
  const segLengths: number[] = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const d = haversineDistance(coords[i], coords[i + 1]);
    segLengths.push(d);
    totalMeters += d;
  }

  const clamped = Math.max(0, Math.min(targetDistanceMeters, totalMeters));
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (accumulated + segLen >= clamped || i === segLengths.length - 1) {
      const ratio = segLen > 0 ? (clamped - accumulated) / segLen : 0;
      const start = coords[i];
      const end = coords[i + 1];
      return {
        position: {
          lat: start.lat + (end.lat - start.lat) * ratio,
          lng: start.lng + (end.lng - start.lng) * ratio,
        },
        headingDeg: calculateBearing(start, end),
        totalMeters,
      };
    }
    accumulated += segLen;
  }

  const last = coords[coords.length - 1];
  const prev = coords[coords.length - 2];
  return {
    position: last,
    headingDeg: calculateBearing(prev, last),
    totalMeters,
  };
}

/**
 * Projects a live GPS point onto the closest distance along the route polyline.
 */
export function findClosestRouteProgress(coords: LatLng[], gpsPos: LatLng): number {
  if (coords.length < 2) return 0;
  let bestDist = Infinity;
  let bestProgress = 0;
  let accumulated = 0;

  for (let i = 0; i < coords.length - 1; i++) {
    const segLen = haversineDistance(coords[i], coords[i + 1]);
    const dStart = haversineDistance(coords[i], gpsPos);
    if (dStart < bestDist) {
      bestDist = dStart;
      bestProgress = accumulated;
    }
    accumulated += segLen;
  }
  const dEnd = haversineDistance(coords[coords.length - 1], gpsPos);
  if (dEnd < bestDist) {
    bestProgress = accumulated;
  }
  return bestProgress;
}

/**
 * Extracts a simplified compact list of local relative meter offsets (dx, dy) around the rider
 * to send over BLE to the Mi Band 10 OLED mini-map renderer (max ~10 points for minimal MTU usage).
 */
export function extractCompactOledPolyline(
  coords: LatLng[],
  center: LatLng,
  headingDeg: number,
  radiusMeters: number,
  headingUp: boolean
): Array<{ x: number; y: number }> {
  const cosLat = Math.cos((center.lat * Math.PI) / 180);
  const rotRad = headingUp ? (-headingDeg * Math.PI) / 180 : 0;
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);

  const nearby: Array<{ x: number; y: number }> = [];
  for (const pt of coords) {
    const eastM = (pt.lng - center.lng) * 111320 * cosLat;
    const northM = (pt.lat - center.lat) * 110540;
    if (Math.abs(eastM) <= radiusMeters * 2.2 && Math.abs(northM) <= radiusMeters * 2.2) {
      const rx = eastM * cosR - northM * sinR;
      const ry = eastM * sinR + northM * cosR;
      nearby.push({ x: Math.round(rx), y: Math.round(ry) });
    }
  }

  if (nearby.length <= 12) return nearby;
  const stride = Math.ceil(nearby.length / 12);
  return nearby.filter((_, idx) => idx % stride === 0 || idx === nearby.length - 1);
}

/**
 * Built-in Vietnamese city routes so the user can test Mi Band 10 OLED immediately.
 */
export const VIETNAM_PRESET_ROUTES: SavedRoutePreset[] = [
  {
    id: 'hcm-ducba-landmark',
    label: 'Nhà thờ Đức Bà → Landmark 81',
    city: 'TP. Hồ Chí Minh',
    originName: 'Nhà thờ Đức Bà, Quận 1',
    destinationName: 'Landmark 81, Bình Thạnh',
    origin: { lat: 10.779785, lng: 106.699018 },
    destination: { lat: 10.794993, lng: 106.721821 },
    mode: 'driving',
  },
  {
    id: 'hcm-benthanh-nguyenhue',
    label: 'Chợ Bến Thành → Bến Bạch Đằng',
    city: 'TP. Hồ Chí Minh',
    originName: 'Chợ Bến Thành, Quận 1',
    destinationName: 'Công viên Bến Bạch Đằng',
    origin: { lat: 10.772536, lng: 106.698026 },
    destination: { lat: 10.773684, lng: 106.706584 },
    mode: 'driving',
  },
  {
    id: 'hn-hoankiem-langbac',
    label: 'Hồ Hoàn Kiếm → Lăng Chủ tịch',
    city: 'Hà Nội',
    originName: 'Quảng trường Đông Kinh Nghĩa Thục',
    destinationName: 'Lăng Chủ tịch Hồ Chí Minh',
    origin: { lat: 21.031755, lng: 105.851835 },
    destination: { lat: 21.036897, lng: 105.834667 },
    mode: 'driving',
  },
  {
    id: 'dn-caurong-mykhe',
    label: 'Cầu Rồng → Biển Mỹ Khê',
    city: 'Đà Nẵng',
    originName: 'Cầu Rồng, Hải Châu',
    destinationName: 'Bãi biển Mỹ Khê, Sơn Trà',
    origin: { lat: 16.061102, lng: 108.227556 },
    destination: { lat: 16.059891, lng: 108.247093 },
    mode: 'driving',
  },
];

/**
 * High-accuracy offline fallback route (Nhà thờ Đức Bà → Landmark 81)
 * used instantaneously on boot or if OSRM public server rate-limits.
 */
export function buildFallbackHcmRoute(): ComputedRoute {
  const coords: LatLng[] = [
    { lat: 10.779785, lng: 106.699018 }, // Công xã Paris
    { lat: 10.78091, lng: 106.70016 },   // Lê Duẩn
    { lat: 10.78246, lng: 106.70174 },
    { lat: 10.78452, lng: 106.70383 },
    { lat: 10.78661, lng: 106.70597 },   // Lê Duẩn -> Nguyễn Bỉnh Khiêm
    { lat: 10.78782, lng: 106.70721 },   // Ngã tư Nguyễn Bỉnh Khiêm
    { lat: 10.78634, lng: 106.70875 },   // Rẽ phải Nguyễn Bỉnh Khiêm -> Nguyễn Hữu Cảnh
    { lat: 10.78521, lng: 106.71022 },
    { lat: 10.78615, lng: 106.71248 },   // Cầu Thị Nghè 2 / Nguyễn Hữu Cảnh
    { lat: 10.78772, lng: 106.71494 },
    { lat: 10.78968, lng: 106.71761 },
    { lat: 10.79184, lng: 106.71992 },   // Cổng Vinhomes Central Park
    { lat: 10.79361, lng: 106.72094 },   // Rẽ trái vào Tân Cảng / Landmark 81
    { lat: 10.794993, lng: 106.721821 }, // Landmark 81
  ];

  const rawSteps: Array<{
    maneuver: ManeuverType;
    streetName: string;
    coordIndex: number;
    roundaboutExit?: number;
  }> = [
    { maneuver: 'depart', streetName: 'Đường Lê Duẩn', coordIndex: 0 },
    { maneuver: 'straight', streetName: 'Đường Lê Duẩn', coordIndex: 2 },
    { maneuver: 'turn-right', streetName: 'Nguyễn Bỉnh Khiêm', coordIndex: 5 },
    { maneuver: 'turn-left', streetName: 'Nguyễn Hữu Cảnh', coordIndex: 7 },
    { maneuver: 'slight-left', streetName: 'Cầu vượt Nguyễn Hữu Cảnh', coordIndex: 10 },
    { maneuver: 'turn-left', streetName: 'Điện Biên Phủ · Vinhomes', coordIndex: 11 },
    { maneuver: 'arrive', streetName: 'Landmark 81, Bình Thạnh', coordIndex: 13 },
  ];

  const cumDist: number[] = [0];
  for (let i = 1; i < coords.length; i++) {
    cumDist.push(cumDist[i - 1] + haversineDistance(coords[i - 1], coords[i]));
  }
  const totalDist = cumDist[cumDist.length - 1];

  const steps: RouteStep[] = rawSteps.map((st, idx) => {
    const startD = cumDist[st.coordIndex];
    const nextIdx = idx < rawSteps.length - 1 ? rawSteps[idx + 1].coordIndex : coords.length - 1;
    const endD = cumDist[nextIdx];
    const dist = Math.max(0, endD - startD);
    return {
      id: `fallback-step-${idx}`,
      maneuver: st.maneuver,
      streetName: st.streetName,
      instruction: `${getManeuverLabelVi(st.maneuver, st.roundaboutExit)} vào ${st.streetName}`,
      distanceMeters: Math.round(dist),
      durationSeconds: Math.round(dist / 7.5),
      location: coords[st.coordIndex],
      startDistanceMeters: startD,
      endDistanceMeters: endD,
      roundaboutExit: st.roundaboutExit,
    };
  });

  return {
    id: 'fallback-hcm-route',
    originName: 'Nhà thờ Đức Bà, Quận 1',
    destinationName: 'Landmark 81, Bình Thạnh',
    origin: coords[0],
    destination: coords[coords.length - 1],
    mode: 'driving',
    totalDistanceMeters: Math.round(totalDist),
    totalDurationSeconds: Math.round(totalDist / 7.2),
    coordinates: coords,
    steps,
    source: 'preset',
  };
}

function mapOsrmManeuver(type: string, modifier?: string): ManeuverType {
  if (type === 'depart') return 'depart';
  if (type === 'arrive') return 'arrive';
  if (type === 'roundabout' || type === 'rotary' || type === 'exit roundabout') return 'roundabout';
  if (type === 'merge') return 'merge';

  switch (modifier) {
    case 'uturn':
      return 'uturn';
    case 'sharp left':
      return 'sharp-left';
    case 'left':
      return 'turn-left';
    case 'slight left':
      return 'slight-left';
    case 'sharp right':
      return 'sharp-right';
    case 'right':
      return 'turn-right';
    case 'slight right':
      return 'slight-right';
    default:
      return 'straight';
  }
}

/**
 * Queries real OpenStreetMap Nominatim places (free, no API key required).
 */
export async function searchPlacesNominatim(query: string): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=vi&countrycodes=vn&q=${encodeURIComponent(
    trimmed
  )}`;
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data: Array<{
      place_id: number;
      display_name: string;
      name?: string;
      lat: string;
      lon: string;
    }> = await res.json();
    return data.map((item) => {
      const parts = item.display_name.split(',').map((s) => s.trim());
      const shortName = item.name || parts.slice(0, 2).join(', ');
      return {
        id: String(item.place_id),
        displayName: item.display_name,
        shortName,
        lat: parseFloat(item.lat),
        lng: parseFloat(item.lon),
      };
    });
  } catch {
    return [];
  }
}

/**
 * Fetches real street-level turn-by-turn routing from OSRM public router (100% free, OpenStreetMap data).
 */
export async function computeFreeOsrmRoute(
  origin: LatLng,
  destination: LatLng,
  originName: string,
  destinationName: string,
  mode: TravelMode
): Promise<ComputedRoute> {
  const profile = mode === 'walking' ? 'foot' : mode === 'cycling' ? 'bike' : 'driving';
  const url = `https://router.project-osrm.org/route/v1/${profile}/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&steps=true`;

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`OSRM status ${res.status}`);
    }

    const json = await res.json();
    const route = json?.routes?.[0];
    if (!route || !route.geometry?.coordinates?.length) {
      throw new Error('No route returned');
    }

    const coordinates: LatLng[] = route.geometry.coordinates.map((c: [number, number]) => ({
      lat: c[1],
      lng: c[0],
    }));

    const leg = route.legs?.[0];
    const osrmSteps: Array<{
      distance: number;
      duration: number;
      name: string;
      maneuver: {
        type: string;
        modifier?: string;
        location: [number, number];
        exit?: number;
      };
    }> = leg?.steps ?? [];

    let runningDist = 0;
    const steps: RouteStep[] = osrmSteps.map((st, idx) => {
      const maneuver = mapOsrmManeuver(st.maneuver.type, st.maneuver.modifier);
      const streetName =
        st.name && st.name.trim().length > 0
          ? st.name.trim()
          : maneuver === 'arrive'
          ? destinationName
          : 'Đường phía trước';
      const startDistanceMeters = runningDist;
      const endDistanceMeters = runningDist + st.distance;
      runningDist = endDistanceMeters;

      const actionLabel = getManeuverLabelVi(maneuver, st.maneuver.exit);
      const instruction =
        maneuver === 'arrive'
          ? `Đã đến ${destinationName}`
          : maneuver === 'depart'
          ? `Xuất phát trên ${streetName}`
          : `${actionLabel} vào ${streetName}`;

      return {
        id: `osrm-step-${idx}`,
        maneuver,
        streetName,
        instruction,
        distanceMeters: Math.round(st.distance),
        durationSeconds: Math.round(st.duration),
        location: { lat: st.maneuver.location[1], lng: st.maneuver.location[0] },
        startDistanceMeters,
        endDistanceMeters,
        roundaboutExit: st.maneuver.exit,
      };
    });

    return {
      id: `osrm-${Date.now()}`,
      originName,
      destinationName,
      origin,
      destination,
      mode,
      totalDistanceMeters: Math.round(route.distance),
      totalDurationSeconds: Math.round(route.duration),
      coordinates,
      steps,
      source: 'osrm',
    };
  } catch {
    // Graceful direct fallback route so UI never stalls even if offline
    const directDist = haversineDistance(origin, destination);
    const mid: LatLng = {
      lat: (origin.lat + destination.lat) / 2 + 0.0012,
      lng: (origin.lng + destination.lng) / 2 - 0.0008,
    };
    const coords = [origin, mid, destination];
    const d1 = haversineDistance(origin, mid);
    const d2 = haversineDistance(mid, destination);
    const speedMps = mode === 'walking' ? 1.4 : mode === 'cycling' ? 4.2 : 8.5;
    return {
      id: `direct-${Date.now()}`,
      originName,
      destinationName,
      origin,
      destination,
      mode,
      totalDistanceMeters: Math.round(d1 + d2 || directDist),
      totalDurationSeconds: Math.round((d1 + d2) / speedMps),
      coordinates: coords,
      steps: [
        {
          id: 'direct-0',
          maneuver: 'depart',
          streetName: originName,
          instruction: `Xuất phát từ ${originName}`,
          distanceMeters: Math.round(d1),
          durationSeconds: Math.round(d1 / speedMps),
          location: origin,
          startDistanceMeters: 0,
          endDistanceMeters: d1,
        },
        {
          id: 'direct-1',
          maneuver: 'slight-right',
          streetName: destinationName,
          instruction: `Đi theo hướng tới ${destinationName}`,
          distanceMeters: Math.round(d2),
          durationSeconds: Math.round(d2 / speedMps),
          location: mid,
          startDistanceMeters: d1,
          endDistanceMeters: d1 + d2,
        },
        {
          id: 'direct-2',
          maneuver: 'arrive',
          streetName: destinationName,
          instruction: `Đã đến ${destinationName}`,
          distanceMeters: 0,
          durationSeconds: 0,
          location: destination,
          startDistanceMeters: d1 + d2,
          endDistanceMeters: d1 + d2,
        },
      ],
      source: 'preset',
    };
  }
}

/**
 * Generates an Android/iOS deep link to open the exact planned route inside native Google Maps on Oppo Find X8.
 */
export function buildGoogleMapsDeepLink(
  origin: LatLng,
  destination: LatLng,
  mode: TravelMode
): string {
  const gMode = mode === 'walking' ? 'walking' : mode === 'cycling' ? 'bicycling' : 'two_wheeler';
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat.toFixed(6)},${origin.lng.toFixed(
    6
  )}&destination=${destination.lat.toFixed(6)},${destination.lng.toFixed(
    6
  )}&travelmode=${gMode}&dir_action=navigate`;
}
