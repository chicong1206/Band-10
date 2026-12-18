import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Crosshair,
  Layers,
  LocateFixed,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { ActiveNavigationState, ComputedRoute, LatLng } from '../types/navigation';
import { formatDistanceVi, formatDurationVi } from '../utils/vietnamese';
import { ManeuverGlyph } from './ManeuverGlyph';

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
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const mapClickCbRef = useRef(onMapClickDestination);

  const [mapStyle, setMapStyle] = useState<'dark' | 'light'>('dark');
  const [followRider, setFollowRider] = useState<boolean>(true);

  useEffect(() => {
    mapClickCbRef.current = onMapClickDestination;
  }, [onMapClickDestination]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [route.origin.lat, route.origin.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    const tileLayer = L.tileLayer(
      'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      {
        subdomains: 'abcd',
        maxZoom: 20,
        attribution: '&copy; OpenStreetMap &copy; CARTO',
      }
    ).addTo(map);

    const routeGroup = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      mapClickCbRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    map.on('dragstart', () => {
      setFollowRider(false);
    });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    routeLayerRef.current = routeGroup;

    // Resize observer so Leaflet tiles never clip on desktop/mobile layout changes
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      routeLayerRef.current = null;
      riderMarkerRef.current = null;
    };
  }, []);

  // Switch CartoDB Dark Navigation vs Daylight Street tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const url =
      mapStyle === 'dark'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

    tileLayerRef.current = L.tileLayer(url, {
      subdomains: 'abcd',
      maxZoom: 20,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    }).addTo(map);
  }, [mapStyle]);

  // Draw route polyline, origin & destination markers whenever route changes
  useEffect(() => {
    const map = mapRef.current;
    const group = routeLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const latLngs: L.LatLngExpression[] = route.coordinates.map((c) => [c.lat, c.lng]);

    // Outer casing
    L.polyline(latLngs, {
      color: '#0EA5E9',
      weight: 9,
      opacity: 0.25,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(group);

    // Core navigation line
    L.polyline(latLngs, {
      color: '#38BDF8',
      weight: 4.5,
      opacity: 0.95,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(group);

    // Origin dot
    const originIcon = L.divIcon({
      className: '',
      iconSize: [16, 16],
      iconAnchor: [8, 8],
      html: `<div style="width:16px;height:16px;border-radius:999px;background:#10B981;border:3px solid #090B0E;box-shadow:0 0 0 2px rgba(16,185,129,0.45);"></div>`,
    });
    L.marker([route.origin.lat, route.origin.lng], { icon: originIcon }).addTo(group);

    // Destination pin
    const destIcon = L.divIcon({
      className: '',
      iconSize: [22, 22],
      iconAnchor: [11, 11],
      html: `<div style="width:22px;height:22px;border-radius:999px;background:#EF4444;border:3px solid #FFFFFF;box-shadow:0 4px 12px rgba(0,0,0,0.45);"></div>`,
    });
    L.marker([route.destination.lat, route.destination.lng], { icon: destIcon }).addTo(group);

    // Fit map cleanly to the computed route
    if (latLngs.length >= 2) {
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [56, 56], maxZoom: 16 });
    }
  }, [route]);

  // Update live rotating rider chevron marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const riderHtml = `
      <div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;transform:rotate(${Math.round(
        navState.headingDeg
      )}deg);transition:transform 180ms linear;">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <circle cx="14" cy="14" r="12" fill="rgba(56,189,248,0.22)" />
          <path d="M14 4L21.5 21.5L14 17.5L6.5 21.5L14 4Z" fill="#FFFFFF" stroke="#0284C7" stroke-width="2" stroke-linejoin="round" />
        </svg>
      </div>
    `;

    const icon = L.divIcon({
      className: '',
      iconSize: [32, 32],
      iconAnchor: [16, 16],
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
    <div className="relative w-full h-[460px] lg:h-full bg-[#0B0E14] overflow-hidden">
      {/* Leaflet Mount Container */}
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Top Floating Turn Banner (Mirrors Oppo Find X8 Navigation Head-Up Banner) */}
      <div className="absolute top-4 left-4 right-16 z-[400] pointer-events-none">
        <div className="pointer-events-auto max-w-md bg-[#0E131B]/92 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 shadow-xl flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
            <ManeuverGlyph type={navState.currentManeuver} className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold font-mono tabular-nums text-white">
                {formatDistanceVi(navState.distanceToNextTurnMeters)}
              </span>
              <span className="text-xs text-slate-400 truncate">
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

      {/* Right-Side Compact Map Utility Buttons */}
      <div className="absolute top-28 right-3 z-[400] flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setMapStyle((s) => (s === 'dark' ? 'light' : 'dark'))}
          title={mapStyle === 'dark' ? 'Chuyển sang bản đồ ban ngày' : 'Chuyển sang bản đồ ban đêm'}
          className="w-9 h-9 rounded-lg bg-[#131720]/95 border border-white/10 text-slate-200 hover:bg-[#1E2431] flex items-center justify-center shadow-lg transition-colors"
        >
          <Layers className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          title="Đưa tâm bản đồ về vị trí đang đi"
          className={`w-9 h-9 rounded-lg border flex items-center justify-center shadow-lg transition-colors ${
            followRider
              ? 'bg-sky-500/20 border-sky-400/40 text-sky-300'
              : 'bg-[#131720]/95 border-white/10 text-slate-200 hover:bg-[#1E2431]'
          }`}
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>

      {/* GPS Error Notice */}
      {gpsError && (
        <div className="absolute bottom-24 left-4 right-4 z-[400] max-w-md mx-auto bg-amber-950/90 border border-amber-500/30 text-amber-200 text-xs px-3.5 py-2 rounded-xl backdrop-blur-md">
          {gpsError}
        </div>
      )}

      {/* Bottom Floating Live GPS & Drive Simulation Dock */}
      <div className="absolute bottom-4 left-4 right-4 z-[400]">
        <div className="max-w-2xl mx-auto bg-[#0E131B]/94 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 shadow-2xl">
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
            <span className="text-[11px] text-slate-500 hidden sm:inline whitespace-nowrap">
              Chạm bản đồ để đổi điểm đến
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
