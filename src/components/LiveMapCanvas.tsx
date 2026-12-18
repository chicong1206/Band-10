import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Crosshair,
  LocateFixed,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Satellite,
  Sun,
} from 'lucide-react';
import type { ActiveNavigationState, ComputedRoute, LatLng } from '../types/navigation';
import { formatDistanceVi, formatDurationVi } from '../utils/vietnamese';
import { ManeuverGlyph } from './ManeuverGlyph';

type MapThemeStyle = 'street' | 'dark' | 'satellite';

interface TileProviderSpec {
  url: string;
  options: L.TileLayerOptions;
  extraClass?: string;
}

const TILE_PROVIDERS: Record<MapThemeStyle, TileProviderSpec[]> = {
  street: [
    {
      url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
      options: {
        subdomains: 'abcd',
        maxZoom: 20,
        attribution: '&copy; OpenStreetMap &copy; CARTO',
      },
    },
    {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      options: {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      },
    },
    {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      options: {
        maxZoom: 19,
        attribution: '&copy; Esri',
      },
    },
  ],
  dark: [
    {
      url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      options: {
        subdomains: 'abcd',
        maxZoom: 20,
        attribution: '&copy; OpenStreetMap &copy; CARTO',
      },
      extraClass: 'leaflet-dark-tiles',
    },
    {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      options: {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      },
      extraClass: 'leaflet-osm-dark',
    },
  ],
  satellite: [
    {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      options: {
        maxZoom: 19,
        attribution: '&copy; Esri World Imagery',
      },
    },
    {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      options: {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      },
    },
  ],
};

/**
 * Lightweight local Canvas base grid so the map viewport is always visibly structured
 * while remote OpenStreetMap/CARTO tiles stream in (or if offline).
 */
function createLocalVectorBackdropLayer(isDark: boolean): L.GridLayer {
  const BackdropLayer = L.GridLayer.extend({
    createTile(coords: L.Coords) {
      const tile = document.createElement('canvas');
      const size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      const ctx = tile.getContext('2d');
      if (!ctx) return tile;

      ctx.fillStyle = isDark ? '#11161F' : '#E8ECEF';
      ctx.fillRect(0, 0, size.x, size.y);

      // Subtle urban block pattern
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(100, 116, 139, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= size.x; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size.x, i);
        ctx.stroke();
      }

      // Deterministic subtle road lines across tiles
      const seed = Math.abs((coords.x * 73856093) ^ (coords.y * 19349663));
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2;
      const offset = (seed % 120) + 40;
      ctx.beginPath();
      ctx.moveTo(0, offset);
      ctx.lineTo(size.x, (offset + 48) % size.y);
      ctx.stroke();

      return tile;
    },
  });
  return new (BackdropLayer as unknown as new (opts?: L.GridLayerOptions) => L.GridLayer)({
    zIndex: 1,
    opacity: 1,
  });
}

interface LiveMapCanvasProps {
  route: ComputedRoute;
  navState: ActiveNavigationState;
  isSimulating: boolean;
  simSpeedMultiplier: 1 | 2 | 4;
  gpsActive: boolean;
  gpsError: string | null;
  onToggleSimulate: () => void;
  onResetSimulation: () => void;
  onChangeSimSpeed: (speed: 1 | 2 | 4) => void;
  onScrubProgress: (ratio: number) => void;
  onToggleRealGps: () => void;
  onMapClickDestination: (pos: LatLng) => void;
}

export function LiveMapCanvas({
  route,
  navState,
  isSimulating,
  simSpeedMultiplier,
  gpsActive,
  gpsError,
  onToggleSimulate,
  onResetSimulation,
  onChangeSimSpeed,
  onScrubProgress,
  onToggleRealGps,
  onMapClickDestination,
}: LiveMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const backdropLayerRef = useRef<L.GridLayer | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const mapClickCbRef = useRef(onMapClickDestination);

  // Default to crisp Daylight Street map (Google-Maps-style visibility in preview)
  const [mapStyle, setMapStyle] = useState<MapThemeStyle>('street');
  const [providerIndex, setProviderIndex] = useState<number>(0);
  const [followRider, setFollowRider] = useState<boolean>(true);

  useEffect(() => {
    mapClickCbRef.current = onMapClickDestination;
  }, [onMapClickDestination]);

  // Reset provider fallback index whenever user switches map style
  useEffect(() => {
    setProviderIndex(0);
  }, [mapStyle]);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [route.origin.lat, route.origin.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'topright' }).addTo(map);
    const routeGroup = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      mapClickCbRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    map.on('dragstart', () => {
      setFollowRider(false);
    });

    mapRef.current = map;
    routeLayerRef.current = routeGroup;

    // Force layout recalculation after initial paint & on container resize
    const t1 = window.setTimeout(() => map.invalidateSize(), 60);
    const t2 = window.setTimeout(() => map.invalidateSize(), 320);

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(el);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      backdropLayerRef.current = null;
      tileLayerRef.current = null;
      routeLayerRef.current = null;
      riderMarkerRef.current = null;
    };
  }, []);

  // Mount local backdrop + active tile provider with automatic fallback on tile errors
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (backdropLayerRef.current) {
      map.removeLayer(backdropLayerRef.current);
    }
    const backdrop = createLocalVectorBackdropLayer(mapStyle === 'dark');
    backdrop.addTo(map);
    backdropLayerRef.current = backdrop;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const providers = TILE_PROVIDERS[mapStyle];
    const safeIdx = Math.min(providerIndex, providers.length - 1);
    const spec = providers[safeIdx];

    const containerEl = map.getContainer();
    containerEl.classList.remove('leaflet-dark-tiles', 'leaflet-osm-dark');
    if (spec.extraClass) {
      containerEl.classList.add(spec.extraClass);
    }

    let errorCount = 0;
    const layer = L.tileLayer(spec.url, {
      ...spec.options,
      zIndex: 2,
    });

    layer.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 3 && safeIdx < providers.length - 1) {
        setProviderIndex(safeIdx + 1);
      }
    });

    layer.addTo(map);
    tileLayerRef.current = layer;
    map.invalidateSize();
  }, [mapStyle, providerIndex]);

  // Draw route polyline, turn dots, origin & destination markers whenever route changes
  useEffect(() => {
    const map = mapRef.current;
    const group = routeLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const latLngs: L.LatLngExpression[] = route.coordinates.map((c) => [c.lat, c.lng]);

    // Deep blue navigation route casing (familiar Google Maps style)
    L.polyline(latLngs, {
      color: '#1D4ED8',
      weight: 9,
      opacity: 0.9,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(group);

    // Bright inner navigation route fill
    L.polyline(latLngs, {
      color: '#38BDF8',
      weight: 5,
      opacity: 1,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(group);

    // Subtle waypoint dots at upcoming turn locations
    route.steps.slice(1, -1).forEach((step) => {
      L.circleMarker([step.location.lat, step.location.lng], {
        radius: 4.5,
        color: '#1D4ED8',
        weight: 2,
        fillColor: '#FFFFFF',
        fillOpacity: 1,
      }).addTo(group);
    });

    // Origin marker
    const originIcon = L.divIcon({
      className: '',
      iconSize: [18, 18],
      iconAnchor: [9, 9],
      html: `<div style="width:18px;height:18px;border-radius:999px;background:#10B981;border:3px solid #FFFFFF;box-shadow:0 2px 10px rgba(0,0,0,0.45);"></div>`,
    });
    L.marker([route.origin.lat, route.origin.lng], { icon: originIcon })
      .bindTooltip(route.originName, { direction: 'top', offset: [0, -8] })
      .addTo(group);

    // Destination pin
    const destIcon = L.divIcon({
      className: '',
      iconSize: [26, 26],
      iconAnchor: [13, 13],
      html: `<div style="width:26px;height:26px;border-radius:999px;background:#EF4444;border:3px solid #FFFFFF;box-shadow:0 4px 14px rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;"><div style="width:7px;height:7px;border-radius:999px;background:#FFFFFF;"></div></div>`,
    });
    L.marker([route.destination.lat, route.destination.lng], { icon: destIcon })
      .bindTooltip(route.destinationName, { direction: 'top', offset: [0, -10] })
      .addTo(group);

    // Fit map cleanly to the computed route
    if (latLngs.length >= 2) {
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [64, 72], maxZoom: 16 });
    }
  }, [route]);

  // Update live rotating rider chevron marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const riderHtml = `
      <div style="width:36px;height:36px;display:flex;align-items:center;justify-content:center;transform:rotate(${Math.round(
        navState.headingDeg
      )}deg);transition:transform 180ms linear;">
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="14" fill="rgba(29,78,216,0.28)" />
          <path d="M16 4L25 25L16 20.5L7 25L16 4Z" fill="#2563EB" stroke="#FFFFFF" stroke-width="2.4" stroke-linejoin="round" />
        </svg>
      </div>
    `;

    const icon = L.divIcon({
      className: '',
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      html: riderHtml,
    });

    if (!riderMarkerRef.current) {
      riderMarkerRef.current = L.marker(
        [navState.currentPosition.lat, navState.currentPosition.lng],
        { icon, zIndexOffset: 1000 }
      ).addTo(map);
    } else {
      riderMarkerRef.current.setLatLng([
        navState.currentPosition.lat,
        navState.currentPosition.lng,
      ]);
      riderMarkerRef.current.setIcon(icon);
    }

    if (followRider && (isSimulating || gpsActive)) {
      map.panTo([navState.currentPosition.lat, navState.currentPosition.lng], {
        animate: true,
        duration: 0.35,
      });
    }
  }, [navState.currentPosition, navState.headingDeg, followRider, isSimulating, gpsActive]);

  const handleRecenter = () => {
    setFollowRider(true);
    mapRef.current?.setView(
      [navState.currentPosition.lat, navState.currentPosition.lng],
      16,
      { animate: true }
    );
  };

  return (
    <div className="relative w-full h-[500px] min-h-[460px] lg:h-full bg-[#131922] overflow-hidden">
      {/* Leaflet Mount Container with guaranteed explicit dimensions */}
      <div
        ref={containerRef}
        className="absolute inset-0 w-full h-full z-0"
        aria-label="Bản đồ dẫn đường tương tác trực tiếp"
      />

      {/* Top Floating Turn Banner (Mirrors Oppo Find X8 Google Maps Head-Up Banner) */}
      <div className="absolute top-3.5 left-3.5 right-16 z-[400] pointer-events-none">
        <div className="pointer-events-auto max-w-md bg-[#0E131B]/94 backdrop-blur-md border border-white/12 rounded-2xl px-4 py-3 shadow-2xl flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
            <ManeuverGlyph type={navState.currentManeuver} className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold font-mono tabular-nums text-white">
                {formatDistanceVi(navState.distanceToNextTurnMeters)}
              </span>
              <span className="text-xs text-slate-300 truncate">
                {navState.currentInstruction}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2 tabular-nums">
              <span className="text-emerald-400 font-medium">
                Đến lúc {navState.etaText}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatDurationVi(navState.remainingSeconds)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDistanceVi(navState.remainingMeters)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right-Side Compact Map Style & Recenter Controls */}
      <div className="absolute top-28 right-3 z-[400] flex flex-col gap-2">
        <div className="flex flex-col bg-[#131720]/95 border border-white/12 rounded-lg overflow-hidden shadow-lg">
          <button
            type="button"
            onClick={() => setMapStyle('street')}
            title="Bản đồ đường phố sáng (chuẩn Google Maps)"
            className={`w-9 h-9 flex items-center justify-center transition-colors border-b border-white/10 ${
              mapStyle === 'street'
                ? 'bg-sky-500/25 text-sky-300'
                : 'text-slate-300 hover:bg-[#1E2431]'
            }`}
          >
            <Sun className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMapStyle('dark')}
            title="Bản đồ chế độ ban đêm"
            className={`w-9 h-9 flex items-center justify-center transition-colors border-b border-white/10 ${
              mapStyle === 'dark'
                ? 'bg-sky-500/25 text-sky-300'
                : 'text-slate-300 hover:bg-[#1E2431]'
            }`}
          >
            <Moon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMapStyle('satellite')}
            title="Bản đồ vệ tinh"
            className={`w-9 h-9 flex items-center justify-center transition-colors ${
              mapStyle === 'satellite'
                ? 'bg-sky-500/25 text-sky-300'
                : 'text-slate-300 hover:bg-[#1E2431]'
            }`}
          >
            <Satellite className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleRecenter}
          title="Đưa tâm bản đồ về vị trí đang đi"
          className={`w-9 h-9 rounded-lg border flex items-center justify-center shadow-lg transition-colors ${
            followRider
              ? 'bg-sky-500/25 border-sky-400/45 text-sky-300'
              : 'bg-[#131720]/95 border-white/12 text-slate-200 hover:bg-[#1E2431]'
          }`}
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>

      {/* GPS Error Notice */}
      {gpsError && (
        <div className="absolute bottom-28 left-4 right-4 z-[400] max-w-md mx-auto bg-amber-950/92 border border-amber-500/35 text-amber-200 text-xs px-3.5 py-2 rounded-xl backdrop-blur-md">
          {gpsError}
        </div>
      )}

      {/* Bottom Floating Live GPS & Drive Simulation Dock */}
      <div className="absolute bottom-4 left-4 right-4 z-[400]">
        <div className="max-w-2xl mx-auto bg-[#0E131B]/94 backdrop-blur-md border border-white/12 rounded-2xl px-4 py-3 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Play / Pause & Reset */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleSimulate}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap shrink-0"
              >
                {isSimulating ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Tạm dừng
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Mô phỏng chạy xe
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onResetSimulation}
                title="Đưa về điểm xuất phát"
                className="p-2 rounded-xl bg-[#181C23] hover:bg-[#222832] text-slate-300 border border-white/10 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              {/* Speed Multiplier */}
              <div className="flex items-center p-0.5 bg-[#161A22] border border-white/10 rounded-lg">
                {([1, 2, 4] as Array<1 | 2 | 4>).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onChangeSimSpeed(sp)}
                    className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors ${
                      simSpeedMultiplier === sp
                        ? 'bg-white/15 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>

            {/* Real Phone GPS Toggle */}
            <button
              type="button"
              onClick={onToggleRealGps}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                gpsActive
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
                  : 'bg-[#181C23] text-slate-300 border-white/10 hover:bg-[#222832]'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5" />
              {gpsActive ? 'Đang dùng GPS thực' : 'Bật GPS điện thoại'}
            </button>
          </div>

          {/* Scrubbable Route Progress Slider */}
          <div className="mt-2.5 flex items-center gap-3">
            <span className="text-[11px] font-mono tabular-nums text-slate-400 w-12">
              {Math.round(navState.progressRatio * 100)}%
            </span>
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(navState.progressRatio * 1000)}
              onChange={(e) => onScrubProgress(Number(e.target.value) / 1000)}
              aria-label="Kéo để xem trước lộ trình trên Mi Band 10"
              className="flex-1 h-1.5 accent-sky-400 bg-slate-800 rounded-lg cursor-pointer"
            />
            <span className="text-[11px] text-slate-400 hidden sm:inline whitespace-nowrap">
              Chạm bản đồ để đổi điểm đến
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
