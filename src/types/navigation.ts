export interface LatLng {
  lat: number;
  lng: number;
}

export type TravelMode = 'driving' | 'cycling' | 'walking';

export type ManeuverType =
  | 'depart'
  | 'straight'
  | 'slight-left'
  | 'turn-left'
  | 'sharp-left'
  | 'slight-right'
  | 'turn-right'
  | 'sharp-right'
  | 'uturn'
  | 'roundabout'
  | 'merge'
  | 'arrive';

export interface RouteStep {
  id: string;
  instruction: string;
  streetName: string;
  maneuver: ManeuverType;
  distanceMeters: number;
  durationSeconds: number;
  location: LatLng;
  /** Cumulative distance from start of route to the START of this step */
  startDistanceMeters: number;
  /** Cumulative distance from start of route to the END of this step (where next turn occurs) */
  endDistanceMeters: number;
  roundaboutExit?: number;
}

export interface ComputedRoute {
  id: string;
  originName: string;
  destinationName: string;
  origin: LatLng;
  destination: LatLng;
  mode: TravelMode;
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  coordinates: LatLng[];
  steps: RouteStep[];
  source: 'osrm' | 'preset';
}

export interface PlaceSuggestion {
  id: string;
  displayName: string;
  shortName: string;
  lat: number;
  lng: number;
}

export interface SavedRoutePreset {
  id: string;
  label: string;
  city: string;
  originName: string;
  destinationName: string;
  origin: LatLng;
  destination: LatLng;
  mode: TravelMode;
}

export type OledDisplayMode = 'map-turn' | 'turn-only' | 'full-map';
export type OledColorTheme = 'google-blue' | 'oled-emerald' | 'mono-white';
export type OledZoomMeters = 150 | 300 | 500;

export interface MiBandOledConfig {
  displayMode: OledDisplayMode;
  colorTheme: OledColorTheme;
  zoomMeters: OledZoomMeters;
  headingUp: boolean;
  stripVietnamese: boolean;
  brightnessPercent: number;
  autoDimBetweenTurns: boolean;
}

export interface BleSyncSettings {
  syncIntervalMs: 1000 | 2000 | 3000;
  hapticAlert200m: boolean;
  hapticAlert50m: boolean;
  hapticOnArrival: boolean;
  sendMiniMapVector: boolean;
  mirrorGoogleMapsNotification: boolean;
}

export type BleConnectionMode = 'disconnected' | 'connecting' | 'web-bluetooth' | 'demo-sync';

export interface BlePacketFrame {
  id: string;
  timestamp: string;
  iconId: number;
  maneuver: ManeuverType;
  distanceMeters: number;
  headingDeg: number;
  streetText: string;
  vectorPointCount: number;
  hapticCode: number;
  byteLength: number;
  hexPreview: string;
  source: 'route-live' | 'gmaps-notification';
}

export interface ActiveNavigationState {
  currentPosition: LatLng;
  headingDeg: number;
  speedKmh: number;
  traveledMeters: number;
  remainingMeters: number;
  remainingSeconds: number;
  currentStepIndex: number;
  distanceToNextTurnMeters: number;
  currentManeuver: ManeuverType;
  currentInstruction: string;
  currentStreet: string;
  nextManeuver: ManeuverType | null;
  nextStreet: string | null;
  progressRatio: number;
  etaText: string;
  isOverrideNotification: boolean;
}

export type WorkspaceTab = 'map' | 'bluetooth' | 'oppo';
