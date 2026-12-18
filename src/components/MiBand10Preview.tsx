import { useEffect, useRef } from 'react';
import { Bluetooth, Compass, Vibrate } from 'lucide-react';
import type {
  ActiveNavigationState,
  BleConnectionMode,
  ComputedRoute,
  MiBandOledConfig,
  OledColorTheme,
  OledDisplayMode,
  OledZoomMeters,
} from '../types/navigation';
import {
  formatDistanceVi,
  getManeuverLabelVi,
  stripVietnameseDiacritics,
} from '../utils/vietnamese';
import { ManeuverGlyph } from './ManeuverGlyph';

interface MiBand10PreviewProps {
  route: ComputedRoute;
  navState: ActiveNavigationState;
  oledConfig: MiBandOledConfig;
  bleMode: BleConnectionMode;
  hapticPulseKey: number;
  hapticReason: string | null;
  onUpdateConfig: (partial: Partial<MiBandOledConfig>) => void;
  onTestHaptic: () => void;
}

const THEME_ACCENTS: Record<
  OledColorTheme,
  {
    primary: string;
    routeGlow: string;
    passedRoute: string;
    gridLine: string;
    turnHighlight: string;
    textAccent: string;
  }
> = {
  'google-blue': {
    primary: '#38BDF8',
    routeGlow: 'rgba(56, 189, 248, 0.35)',
    passedRoute: 'rgba(148, 163, 184, 0.35)',
    gridLine: 'rgba(148, 163, 184, 0.13)',
    turnHighlight: '#FACC15',
    textAccent: 'text-sky-400',
  },
  'oled-emerald': {
    primary: '#10B981',
    routeGlow: 'rgba(16, 185, 129, 0.35)',
    passedRoute: 'rgba(148, 163, 184, 0.3)',
    gridLine: 'rgba(52, 211, 153, 0.11)',
    turnHighlight: '#FBBF24',
    textAccent: 'text-emerald-400',
  },
  'mono-white': {
    primary: '#F8FAFC',
    routeGlow: 'rgba(248, 250, 252, 0.28)',
    passedRoute: 'rgba(148, 163, 184, 0.25)',
    gridLine: 'rgba(255, 255, 255, 0.1)',
    turnHighlight: '#FFFFFF',
    textAccent: 'text-white',
  },
};

export function MiBand10Preview({
  route,
  navState,
  oledConfig,
  bleMode,
  hapticPulseKey,
  hapticReason,
  onUpdateConfig,
  onTestHaptic,
}: MiBand10PreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const accent = THEME_ACCENTS[oledConfig.colorTheme];

  const displayStreet = oledConfig.stripVietnamese
    ? stripVietnameseDiacritics(navState.currentStreet)
    : navState.currentStreet;
  const displayManeuverTitle = oledConfig.stripVietnamese
    ? stripVietnameseDiacritics(getManeuverLabelVi(navState.currentManeuver))
    : getManeuverLabelVi(navState.currentManeuver);
  const displayDistance = formatDistanceVi(
    navState.distanceToNextTurnMeters,
    oledConfig.stripVietnamese
  );

  // Real-time true-black OLED mini-map Canvas renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || oledConfig.displayMode === 'turn-only') return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Pure OLED black background (#000000 saves AMOLED power)
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2;
    const cy = oledConfig.displayMode === 'full-map' ? height * 0.62 : height * 0.64;
    const metersVisible = oledConfig.zoomMeters;
    const pixelsPerMeter = (Math.min(width, height) * 0.62) / metersVisible;

    const center = navState.currentPosition;
    const cosLat = Math.cos((center.lat * Math.PI) / 180);
    const rotRad = oledConfig.headingUp ? (-navState.headingDeg * Math.PI) / 180 : 0;
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);

    const project = (lat: number, lng: number) => {
      const eastM = (lng - center.lng) * 111320 * cosLat;
      const northM = (lat - center.lat) * 110540;
      const rx = eastM * cosR - northM * sinR;
      const ry = eastM * sinR + northM * cosR;
      return {
        x: cx + rx * pixelsPerMeter,
        y: cy - ry * pixelsPerMeter,
      };
    };

    // Subtle OLED street-block reference grid rotated with map heading
    ctx.save();
    ctx.strokeStyle = accent.gridLine;
    ctx.lineWidth = 1;
    const gridSpacingM = metersVisible <= 150 ? 40 : metersVisible <= 300 ? 75 : 120;
    const baseEast = Math.floor((center.lng * 111320 * cosLat) / gridSpacingM) * gridSpacingM;
    const baseNorth = Math.floor((center.lat * 110540) / gridSpacingM) * gridSpacingM;

    for (let i = -5; i <= 5; i++) {
      const eLine = baseEast + i * gridSpacingM - center.lng * 111320 * cosLat;
      const p1x = eLine * cosR - -metersVisible * 2.5 * sinR;
      const p1y = eLine * sinR + -metersVisible * 2.5 * cosR;
      const p2x = eLine * cosR - metersVisible * 2.5 * sinR;
      const p2y = eLine * sinR + metersVisible * 2.5 * cosR;
      ctx.beginPath();
      ctx.moveTo(cx + p1x * pixelsPerMeter, cy - p1y * pixelsPerMeter);
      ctx.lineTo(cx + p2x * pixelsPerMeter, cy - p2y * pixelsPerMeter);
      ctx.stroke();

      const nLine = baseNorth + i * gridSpacingM - center.lat * 110540;
      const q1x = -metersVisible * 2.5 * cosR - nLine * sinR;
      const q1y = -metersVisible * 2.5 * sinR + nLine * cosR;
      const q2x = metersVisible * 2.5 * cosR - nLine * sinR;
      const q2y = metersVisible * 2.5 * sinR + nLine * cosR;
      ctx.beginPath();
      ctx.moveTo(cx + q1x * pixelsPerMeter, cy - q1y * pixelsPerMeter);
      ctx.lineTo(cx + q2x * pixelsPerMeter, cy - q2y * pixelsPerMeter);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle range circle around rider
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(width, height) * 0.34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Route polyline split into passed vs upcoming for crisp glanceability
    const coords = route.coordinates;
    if (coords.length > 1) {
      const splitIdx = Math.max(
        0,
        Math.min(coords.length - 1, Math.floor(navState.progressRatio * (coords.length - 1)))
      );

      // Passed route segment (muted)
      if (splitIdx > 0) {
        ctx.save();
        ctx.strokeStyle = accent.passedRoute;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i <= splitIdx; i++) {
          const p = project(coords[i].lat, coords[i].lng);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.lineTo(cx, cy);
        ctx.stroke();
        ctx.restore();
      }

      // Upcoming route outer glow
      ctx.save();
      ctx.strokeStyle = accent.routeGlow;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let i = splitIdx + 1; i < coords.length; i++) {
        const p = project(coords[i].lat, coords[i].lng);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      // Upcoming route core line
      ctx.strokeStyle = accent.primary;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let i = splitIdx + 1; i < coords.length; i++) {
        const p = project(coords[i].lat, coords[i].lng);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Highlight next turn point on OLED mini-map
    const nextStep = route.steps[Math.min(navState.currentStepIndex + 1, route.steps.length - 1)];
    if (nextStep) {
      const tp = project(nextStep.location.lat, nextStep.location.lng);
      if (tp.x >= -10 && tp.x <= width + 10 && tp.y >= -10 && tp.y <= height + 10) {
        ctx.save();
        ctx.fillStyle = '#000000';
        ctx.strokeStyle = accent.turnHighlight;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Destination pin
    const destPt = project(route.destination.lat, route.destination.lng);
    if (destPt.x >= -10 && destPt.x <= width + 10 && destPt.y >= -10 && destPt.y <= height + 10) {
      ctx.save();
      ctx.fillStyle = '#EF4444';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(destPt.x, destPt.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Rider directional chevron at (cx, cy)
    ctx.save();
    ctx.translate(cx, cy);
    if (!oledConfig.headingUp) {
      ctx.rotate((navState.headingDeg * Math.PI) / 180);
    }
    // Halo
    ctx.fillStyle = accent.routeGlow;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    // Crisp white navigation arrow
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(6.5, 6.5);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6.5, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Mini North Compass indicator in top-right corner of canvas
    ctx.save();
    const compX = width - 16;
    const compY = 16;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.arc(compX, compY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(compX, compY);
    if (oledConfig.headingUp) {
      ctx.rotate((-navState.headingDeg * Math.PI) / 180);
    }
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(2.5, 0);
    ctx.lineTo(-2.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(2.5, 0);
    ctx.lineTo(-2.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Scale label in bottom-left
    ctx.save();
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.fillText(`${metersVisible}m`, 10, height - 8);
    ctx.restore();
  }, [route, navState, oledConfig, accent]);

  const cycleDisplayMode = () => {
    const order: OledDisplayMode[] = ['map-turn', 'turn-only', 'full-map'];
    const idx = order.indexOf(oledConfig.displayMode);
    onUpdateConfig({ displayMode: order[(idx + 1) % order.length] });
  };

  const brightnessOpacity = Math.max(0.45, Math.min(1, oledConfig.brightnessPercent / 100));
  const nowStr = new Date().toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return (
    <div className="flex flex-col items-center">
      {/* Device Header Info */}
      <div className="w-full flex items-center justify-between mb-3 px-1">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Xiaomi Smart Band 10</h2>
          <p className="text-xs text-slate-400">1.72&quot; AMOLED · 212×520 · 60Hz</p>
        </div>
        <button
          type="button"
          onClick={onTestHaptic}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#181C23] hover:bg-[#222832] border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
          title="Thử độ rung cảnh báo trên Mi Band 10"
        >
          <Vibrate className="w-3.5 h-3.5 text-sky-400" />
          Thử rung
        </button>
      </div>

      {/* Physical Mi Band 10 Pill Watch Hardware Frame */}
      <div className="relative flex flex-col items-center select-none">
        {/* Top Silicone Strap Stub */}
        <div className="w-[104px] h-6 bg-gradient-to-b from-[#171A21] to-[#232833] rounded-t-2xl border-x border-t border-white/10 shadow-inner" />

        {/* Metallic Obsidian Pill Chassis */}
        <div
          key={hapticPulseKey}
          onClick={cycleDisplayMode}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              cycleDisplayMode();
            }
          }}
          title="Chạm vào màn hình Mi Band 10 để đổi chế độ hiển thị OLED"
          className={`relative w-[204px] h-[428px] rounded-[96px] p-[9px] bg-gradient-to-b from-[#3A414E] via-[#1B2028] to-[#2C3340] shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.28)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            hapticPulseKey > 0 ? 'animate-band-haptic' : ''
          }`}
        >
          {/* Inner Black Bezel Ring */}
          <div className="relative w-full h-full rounded-[87px] bg-black p-[4px] border border-black overflow-hidden">
            {/* Actual Active 1.72" True-Black AMOLED Viewport */}
            <div
              className="relative w-full h-full rounded-[83px] bg-black overflow-hidden flex flex-col justify-between text-white transition-opacity duration-200"
              style={{ opacity: brightnessOpacity }}
            >
              {/* Top Pill Status Strip (Clock & BLE Sync) */}
              <div className="pt-3.5 pb-1 px-6 flex items-center justify-center gap-2 text-[11px] font-mono tabular-nums text-slate-400 shrink-0 z-10">
                <span>{nowStr}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    bleMode === 'disconnected' ? 'text-slate-500' : 'text-emerald-400'
                  }
                >
                  <Bluetooth className="w-3 h-3 inline -mt-0.5" />
                </span>
                <span>86%</span>
              </div>

              {/* MODE 1: MAP + TURN (Default Signature Mi Band 10 OLED Experience) */}
              {oledConfig.displayMode === 'map-turn' && (
                <>
                  <div className="px-4 pt-1 pb-2 flex flex-col items-center text-center shrink-0 z-10">
                    <div className="flex items-center justify-center gap-2.5">
                      <div className={`${accent.textAccent} shrink-0`}>
                        <ManeuverGlyph
                          type={navState.currentManeuver}
                          className="w-10 h-10"
                          strokeWidth={2.8}
                        />
                      </div>
                      <div className="text-left">
                        <div className="text-[22px] leading-none font-bold font-mono tabular-nums tracking-tight text-white">
                          {displayDistance}
                        </div>
                        <div className="text-[10px] font-medium text-slate-400 mt-1">
                          {displayManeuverTitle}
                        </div>
                      </div>
                    </div>
                    <div className="mt-1.5 text-[12px] font-semibold text-slate-100 leading-tight line-clamp-1 max-w-[152px]">
                      {displayStreet}
                    </div>
                  </div>

                  {/* Live Vector Mini-Map Canvas */}
                  <div className="relative flex-1 w-full border-y border-white/10 overflow-hidden bg-black">
                    <canvas
                      ref={canvasRef}
                      className="w-full h-full block"
                      aria-label="Bản đồ thu nhỏ OLED trực tiếp trên Mi Band 10"
                    />
                    {navState.isOverrideNotification && (
                      <div className="absolute top-1.5 left-2 text-[9px] font-mono text-amber-300 bg-black/80 px-1.5 py-0.5 rounded">
                        G-Maps Sync
                      </div>
                    )}
                  </div>

                  {/* Bottom Pill ETA & Remaining */}
                  <div className="pt-1.5 pb-3.5 px-5 flex items-center justify-center gap-2 text-[11px] font-mono tabular-nums text-slate-300 shrink-0 bg-black">
                    <span className={accent.textAccent}>{navState.etaText}</span>
                    <span className="text-slate-600">·</span>
                    <span>
                      {formatDistanceVi(navState.remainingMeters, oledConfig.stripVietnamese)}
                    </span>
                  </div>
                </>
              )}

              {/* MODE 2: TURN-ONLY (Ultra Battery-Saving High-Visibility Riding Mode) */}
              {oledConfig.displayMode === 'turn-only' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center px-4 text-center">
                    <div
                      className={`w-20 h-20 rounded-full flex items-center justify-center bg-white/[0.06] ${accent.textAccent} mb-3`}
                    >
                      <ManeuverGlyph
                        type={navState.currentManeuver}
                        className="w-12 h-12"
                        strokeWidth={3}
                      />
                    </div>
                    <div className="text-[30px] leading-none font-bold font-mono tabular-nums text-white tracking-tight">
                      {displayDistance}
                    </div>
                    <div className={`text-xs font-semibold mt-2 ${accent.textAccent}`}>
                      {displayManeuverTitle}
                    </div>
                    <div className="text-[13px] font-medium text-slate-100 mt-1.5 leading-snug line-clamp-2 max-w-[150px]">
                      {displayStreet}
                    </div>

                    {navState.nextManeuver && (
                      <div className="mt-4 pt-3 border-t border-white/10 w-full flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                        <span>{oledConfig.stripVietnamese ? 'Sau do:' : 'Sau đó:'}</span>
                        <ManeuverGlyph
                          type={navState.nextManeuver}
                          className="w-3.5 h-3.5 text-slate-200"
                          strokeWidth={2.5}
                        />
                        <span className="truncate max-w-[85px]">
                          {oledConfig.stripVietnamese
                            ? stripVietnameseDiacritics(navState.nextStreet || '')
                            : navState.nextStreet}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="pt-1.5 pb-4 px-5 flex flex-col items-center gap-0.5 text-[11px] font-mono tabular-nums text-slate-300 shrink-0">
                    <div className="flex items-center gap-2">
                      <span className={accent.textAccent}>{navState.etaText}</span>
                      <span className="text-slate-600">·</span>
                      <span>
                        {formatDistanceVi(navState.remainingMeters, oledConfig.stripVietnamese)}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500">
                      {Math.round(navState.speedKmh)} km/h
                    </span>
                  </div>
                </>
              )}

              {/* MODE 3: FULL MINI-MAP (Maximized Vector Map for Complex Intersections) */}
              {oledConfig.displayMode === 'full-map' && (
                <>
                  <div className="px-4 py-1 flex items-center justify-center gap-2 bg-black/95 border-b border-white/10 shrink-0 z-10">
                    <span className={accent.textAccent}>
                      <ManeuverGlyph
                        type={navState.currentManeuver}
                        className="w-5 h-5"
                        strokeWidth={2.8}
                      />
                    </span>
                    <span className="text-sm font-bold font-mono tabular-nums text-white">
                      {displayDistance}
                    </span>
                  </div>

                  <div className="relative flex-1 w-full bg-black overflow-hidden">
                    <canvas
                      ref={canvasRef}
                      className="w-full h-full block"
                      aria-label="Bản đồ OLED toàn màn hình trên Mi Band 10"
                    />
                    <div className="absolute bottom-1.5 left-2 right-2 text-center">
                      <div className="inline-block max-w-full truncate px-2 py-0.5 rounded bg-black/85 text-[10px] font-medium text-slate-100 border border-white/10">
                        {displayStreet}
                      </div>
                    </div>
                  </div>

                  <div className="pt-1.5 pb-3.5 px-5 flex items-center justify-center gap-2 text-[10px] font-mono tabular-nums text-slate-300 shrink-0 bg-black">
                    <span className={accent.textAccent}>{navState.etaText}</span>
                    <span className="text-slate-600">·</span>
                    <span>{Math.round(navState.speedKmh)} km/h</span>
                  </div>
                </>
              )}

              {/* Haptic Toast Overlay on Band */}
              {hapticReason && (
                <div className="absolute inset-x-3 bottom-9 z-20 rounded-xl bg-amber-500/95 text-slate-950 px-2.5 py-1.5 text-[10px] font-bold text-center shadow-lg">
                  {oledConfig.stripVietnamese
                    ? stripVietnameseDiacritics(hapticReason)
                    : hapticReason}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Silicone Strap Stub */}
        <div className="w-[104px] h-6 bg-gradient-to-t from-[#171A21] to-[#232833] rounded-b-2xl border-x border-b border-white/10 shadow-inner" />
      </div>

      {/* Quick OLED Controls below the Mi Band */}
      <div className="w-full mt-4 space-y-3">
        {/* Display Mode Segmented Control */}
        <div>
          <div className="text-xs text-slate-400 mb-1.5 flex items-center justify-between">
            <span>Giao diện OLED</span>
            <span className="text-[11px] text-slate-500">Chạm màn hình để đổi</span>
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#141820] border border-white/[0.07] rounded-xl">
            {(
              [
                { id: 'map-turn', label: 'Bản đồ + Rẽ' },
                { id: 'turn-only', label: 'Chỉ đường' },
                { id: 'full-map', label: 'Toàn bản đồ' },
              ] as Array<{ id: OledDisplayMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateConfig({ displayMode: opt.id })}
                className={`px-2 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  oledConfig.displayMode === opt.id
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Zoom + Heading-up Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#141820] border border-white/[0.07] rounded-lg">
            {([150, 300, 500] as OledZoomMeters[]).map((zm) => (
              <button
                key={zm}
                type="button"
                onClick={() => onUpdateConfig({ zoomMeters: zm })}
                className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors whitespace-nowrap ${
                  oledConfig.zoomMeters === zm
                    ? 'bg-white/12 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {zm}m
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onUpdateConfig({ headingUp: !oledConfig.headingUp })}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              oledConfig.headingUp
                ? 'bg-sky-500/15 text-sky-300 border-sky-400/30'
                : 'bg-[#141820] text-slate-400 border-white/[0.07] hover:text-slate-200'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            {oledConfig.headingUp ? 'Xoay theo xe' : 'Cố định Bắc'}
          </button>
        </div>

        {/* OLED Theme + Strip Diacritics */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'google-blue', label: 'Xanh Google', swatch: 'bg-sky-400' },
                { id: 'oled-emerald', label: 'Ngọc OLED', swatch: 'bg-emerald-400' },
                { id: 'mono-white', label: 'Trắng', swatch: 'bg-white' },
              ] as Array<{ id: OledColorTheme; label: string; swatch: string }>
            ).map((th) => (
              <button
                key={th.id}
                type="button"
                onClick={() => onUpdateConfig({ colorTheme: th.id })}
                title={th.label}
                aria-label={th.label}
                className={`w-7 h-7 rounded-lg flex items-center justify-center border transition-colors ${
                  oledConfig.colorTheme === th.id
                    ? 'border-white/50 bg-white/10'
                    : 'border-white/10 bg-[#141820] hover:border-white/25'
                }`}
              >
                <span className={`w-3 h-3 rounded-full ${th.swatch}`} />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateConfig({ stripVietnamese: !oledConfig.stripVietnamese })
            }
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              oledConfig.stripVietnamese
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                : 'bg-[#141820] text-slate-400 border-white/[0.07] hover:text-slate-200'
            }`}
          >
            {oledConfig.stripVietnamese ? 'Khử dấu VN: Bật' : 'Khử dấu VN: Tắt'}
          </button>
        </div>
      </div>
    </div>
  );
}
