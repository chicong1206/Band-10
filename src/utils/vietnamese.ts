import type { ManeuverType } from '../types/navigation';

/**
 * Strips Vietnamese diacritics for Mi Band 10 firmwares that render ASCII cleaner on small OLED fonts.
 */
export function stripVietnameseDiacritics(input: string): string {
  return input
    .replace(/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a')
    .replace(/[ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ]/g, 'A')
    .replace(/[èéẹẻẽêềếệểễ]/g, 'e')
    .replace(/[ÈÉẸẺẼÊỀẾỆỂỄ]/g, 'E')
    .replace(/[ìíịỉĩ]/g, 'i')
    .replace(/[ÌÍỊỈĨ]/g, 'I')
    .replace(/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o')
    .replace(/[ÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ]/g, 'O')
    .replace(/[ùúụủũưừứựửữ]/g, 'u')
    .replace(/[ÙÚỤỦŨƯỪỨỰỬỮ]/g, 'U')
    .replace(/[ỳýỵỷỹ]/g, 'y')
    .replace(/[ỲÝỴỶỸ]/g, 'Y')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function formatDistanceVi(meters: number, stripAscii = false): string {
  const safe = Math.max(0, Math.round(meters));
  if (safe < 1000) {
    if (safe >= 100) {
      const rounded = Math.round(safe / 10) * 10;
      return `${rounded} m`;
    }
    const rounded = Math.max(5, Math.round(safe / 5) * 5);
    return safe < 12 ? (stripAscii ? 'Ngay day' : 'Ngay đây') : `${rounded} m`;
  }
  const km = safe / 1000;
  return `${km >= 10 ? km.toFixed(0) : km.toFixed(1).replace('.', ',')} km`;
}

export function formatDurationVi(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) {
    return `${mins} phút`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours} giờ ${remMins} phút` : `${hours} giờ`;
}

export function formatEtaClock(remainingSeconds: number): string {
  const arrival = new Date(Date.now() + Math.max(0, remainingSeconds) * 1000);
  const hh = String(arrival.getHours()).padStart(2, '0');
  const mm = String(arrival.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getManeuverLabelVi(maneuver: ManeuverType, roundaboutExit?: number): string {
  switch (maneuver) {
    case 'depart':
      return 'Xuất phát';
    case 'straight':
      return 'Đi thẳng';
    case 'slight-left':
      return 'Chếch sang trái';
    case 'turn-left':
      return 'Rẽ trái';
    case 'sharp-left':
      return 'Rẽ ngoặt trái';
    case 'slight-right':
      return 'Chếch sang phải';
    case 'turn-right':
      return 'Rẽ phải';
    case 'sharp-right':
      return 'Rẽ ngoặt phải';
    case 'uturn':
      return 'Quay đầu';
    case 'roundabout':
      return roundaboutExit ? `Vòng xoay, lối ra ${roundaboutExit}` : 'Vào vòng xoay';
    case 'merge':
      return 'Nhập làn';
    case 'arrive':
      return 'Đã đến nơi';
    default:
      return 'Tiếp tục đi';
  }
}

export function getManeuverIconId(maneuver: ManeuverType): number {
  const map: Record<ManeuverType, number> = {
    depart: 0x01,
    straight: 0x02,
    'slight-left': 0x03,
    'turn-left': 0x04,
    'sharp-left': 0x05,
    'slight-right': 0x06,
    'turn-right': 0x07,
    'sharp-right': 0x08,
    uturn: 0x09,
    roundabout: 0x0a,
    merge: 0x0b,
    arrive: 0x0c,
  };
  return map[maneuver] ?? 0x02;
}

export interface ParsedGoogleMapsNotification {
  maneuver: ManeuverType;
  distanceMeters: number;
  streetName: string;
  instruction: string;
  etaText: string;
}

/**
 * Parses real Android Google Maps turn-by-turn notification text (Vietnamese & English)
 * exactly like G-Navigation's NotificationListenerService on Oppo Find X8 ColorOS 15.
 */
export function parseGoogleMapsNotification(
  title: string,
  subtext: string
): ParsedGoogleMapsNotification {
  const combined = `${title} ${subtext}`.trim();
  const normalized = stripVietnameseDiacritics(combined).toLowerCase();

  let maneuver: ManeuverType = 'straight';
  if (normalized.includes('den noi') || normalized.includes('arrived') || normalized.includes('destination')) {
    maneuver = 'arrive';
  } else if (normalized.includes('vong xoay') || normalized.includes('roundabout') || normalized.includes('bung binh')) {
    maneuver = 'roundabout';
  } else if (normalized.includes('quay dau') || normalized.includes('u-turn') || normalized.includes('uturn')) {
    maneuver = 'uturn';
  } else if (normalized.includes('ngoat trai') || normalized.includes('sharp left')) {
    maneuver = 'sharp-left';
  } else if (normalized.includes('chech trai') || normalized.includes('chech sang trai') || normalized.includes('slight left')) {
    maneuver = 'slight-left';
  } else if (normalized.includes('re trai') || normalized.includes('turn left') || normalized.includes('sang trai')) {
    maneuver = 'turn-left';
  } else if (normalized.includes('ngoat phai') || normalized.includes('sharp right')) {
    maneuver = 'sharp-right';
  } else if (normalized.includes('chech phai') || normalized.includes('chech sang phai') || normalized.includes('slight right')) {
    maneuver = 'slight-right';
  } else if (normalized.includes('re phai') || normalized.includes('turn right') || normalized.includes('sang phai')) {
    maneuver = 'turn-right';
  } else if (normalized.includes('nhap lan') || normalized.includes('merge')) {
    maneuver = 'merge';
  } else {
    maneuver = 'straight';
  }

  // Extract distance (e.g., "150 m", "1,2 km", "0.8 km")
  let distanceMeters = 120;
  const kmMatch = combined.match(/(\d+(?:[.,]\d+)?)\s*km/i);
  const mMatch = combined.match(/(\d+(?:[.,]\d+)?)\s*m(?![a-zA-Z])/i);
  if (kmMatch) {
    distanceMeters = Math.round(parseFloat(kmMatch[1].replace(',', '.')) * 1000);
  } else if (mMatch) {
    distanceMeters = Math.round(parseFloat(mMatch[1].replace(',', '.')));
  } else if (maneuver === 'arrive') {
    distanceMeters = 0;
  }

  // Extract street name (e.g., "vào Lê Lợi", "trên Võ Văn Tần", "onto Nguyen Hue")
  let streetName = subtext.trim();
  const streetRegex = /(?:vào|trên|về hướng|theo|onto|toward|on)\s+([^·•\-|,\n]+)/i;
  const match = combined.match(streetRegex);
  if (match && match[1]) {
    streetName = match[1].trim();
  } else if (!streetName) {
    streetName = title.replace(/\d+(?:[.,]\d+)?\s*(?:km|m)\b/gi, '').trim() || 'Đường phía trước';
  }

  // Extract ETA if present (e.g., "14:25" or "12 phút")
  const timeMatch = combined.match(/\b(\d{1,2}:\d{2})\b/);
  const etaText = timeMatch ? timeMatch[1] : formatEtaClock(480);

  return {
    maneuver,
    distanceMeters,
    streetName,
    instruction: `${getManeuverLabelVi(maneuver)} ${streetName ? `· ${streetName}` : ''}`.trim(),
    etaText,
  };
}
