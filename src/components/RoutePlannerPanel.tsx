import { useEffect, useState } from 'react';
import {
  ArrowUpDown,
  Bike,
  Bookmark,
  Car,
  ExternalLink,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  ActiveNavigationState,
  ComputedRoute,
  LatLng,
  PlaceSuggestion,
  SavedRoutePreset,
  TravelMode,
} from '../types/navigation';
import {
  buildGoogleMapsDeepLink,
  searchPlacesNominatim,
  VIETNAM_PRESET_ROUTES,
} from '../utils/routing';
import { formatDistanceVi, formatDurationVi } from '../utils/vietnamese';
import { ManeuverGlyph } from './ManeuverGlyph';

interface RoutePlannerPanelProps {
  route: ComputedRoute;
  navState: ActiveNavigationState;
  isLoadingRoute: boolean;
  savedRoutes: SavedRoutePreset[];
  onSelectRouteEndpoints: (
    origin: LatLng,
    originName: string,
    destination: LatLng,
    destinationName: string,
    mode: TravelMode
  ) => void;
  onChangeMode: (mode: TravelMode) => void;
  onSaveCurrentRoute: () => void;
  onDeleteSavedRoute: (id: string) => void;
  onJumpToStep: (stepIndex: number) => void;
}

export function RoutePlannerPanel({
  route,
  navState,
  isLoadingRoute,
  savedRoutes,
  onSelectRouteEndpoints,
  onChangeMode,
  onSaveCurrentRoute,
  onDeleteSavedRoute,
  onJumpToStep,
}: RoutePlannerPanelProps) {
  const [originQuery, setOriginQuery] = useState(route.originName);
  const [destQuery, setDestQuery] = useState(route.destinationName);
  const [activeField, setActiveField] = useState<'origin' | 'dest' | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    setOriginQuery(route.originName);
    setDestQuery(route.destinationName);
  }, [route.originName, route.destinationName]);

  useEffect(() => {
    if (!activeField) {
      setSuggestions([]);
      return;
    }
    const q = activeField === 'origin' ? originQuery : destQuery;
    if (q.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      const res = await searchPlacesNominatim(q);
      setSuggestions(res);
      setIsSearching(false);
    }, 360);

    return () => window.clearTimeout(timer);
  }, [originQuery, destQuery, activeField]);

  const handlePickSuggestion = (place: PlaceSuggestion) => {
    if (activeField === 'origin') {
      setOriginQuery(place.shortName);
      onSelectRouteEndpoints(
        { lat: place.lat, lng: place.lng },
        place.shortName,
        route.destination,
        route.destinationName,
        route.mode
      );
    } else if (activeField === 'dest') {
      setDestQuery(place.shortName);
      onSelectRouteEndpoints(
        route.origin,
        route.originName,
        { lat: place.lat, lng: place.lng },
        place.shortName,
        route.mode
      );
    }
    setActiveField(null);
    setSuggestions([]);
  };

  const handleSwapEndpoints = () => {
    onSelectRouteEndpoints(
      route.destination,
      route.destinationName,
      route.origin,
      route.originName,
      route.mode
    );
  };

  const googleMapsUrl = buildGoogleMapsDeepLink(
    route.origin,
    route.destination,
    route.mode
  );

  return (
    <div className="flex flex-col h-full bg-[#0F1218] border-r border-white/[0.07]">
      {/* Route Search Form */}
      <div className="p-4 border-b border-white/[0.07] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">Lộ trình dẫn đường</h2>
          <span className="text-xs text-slate-400">Miễn phí · Không giới hạn</span>
        </div>

        {/* Origin & Destination Inputs */}
        <div className="relative space-y-2">
          <div className="relative flex items-center">
            <span className="absolute left-3 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-4 ring-emerald-500/20" />
            <input
              type="text"
              value={originQuery}
              onFocus={() => setActiveField('origin')}
              onChange={(e) => setOriginQuery(e.target.value)}
              placeholder="Điểm xuất phát (nhập địa chỉ Việt Nam)..."
              className="w-full pl-9 pr-10 py-2.5 text-sm bg-[#161B24] border border-white/10 focus:border-sky-400/60 focus:outline-none rounded-xl text-slate-100 placeholder:text-slate-500 transition-colors"
            />
          </div>

          <div className="relative flex items-center">
            <MapPin className="absolute left-2.5 w-4 h-4 text-rose-400" />
            <input
              type="text"
              value={destQuery}
              onFocus={() => setActiveField('dest')}
              onChange={(e) => setDestQuery(e.target.value)}
              placeholder="Bạn muốn đi đâu?"
              className="w-full pl-9 pr-10 py-2.5 text-sm bg-[#161B24] border border-white/10 focus:border-sky-400/60 focus:outline-none rounded-xl text-slate-100 placeholder:text-slate-500 transition-colors"
            />
          </div>

          <button
            type="button"
            onClick={handleSwapEndpoints}
            title="Đảo điểm đi và điểm đến"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-[#202633] hover:bg-[#2A3142] border border-white/10 text-slate-300 flex items-center justify-center transition-colors"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>

          {/* Live Nominatim Search Suggestions Dropdown */}
          {activeField && (isSearching || suggestions.length > 0) && (
            <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-[#161B24] border border-white/12 rounded-xl shadow-2xl overflow-hidden">
              {isSearching ? (
                <div className="px-3.5 py-3 text-xs text-slate-400 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                  Đang tìm địa điểm...
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.06] max-h-56 overflow-y-auto">
                  {suggestions.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handlePickSuggestion(item)}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-white/[0.05] transition-colors flex items-start gap-2.5"
                      >
                        <Search className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-100 truncate">
                            {item.shortName}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {item.displayName}
                          </div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => setActiveField(null)}
                className="w-full py-1.5 text-[11px] text-slate-400 hover:text-slate-200 bg-[#12161E] border-t border-white/[0.06]"
              >
                Đóng gợi ý
              </button>
            </div>
          )}
        </div>

        {/* Travel Mode Segmented Control */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#161B24] border border-white/[0.07] rounded-xl">
          {(
            [
              { id: 'driving', label: 'Xe máy / Ô tô', icon: Car },
              { id: 'cycling', label: 'Xe đạp', icon: Bike },
              { id: 'walking', label: 'Đi bộ', icon: Footprints },
            ] as Array<{ id: TravelMode; label: string; icon: typeof Car }>
          ).map((item) => {
            const Icon = item.icon;
            const active = route.mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeMode(item.id)}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Route Summary + Open in Google Maps on Oppo Find X8 */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2 text-xs text-slate-300 tabular-nums">
            {isLoadingRoute ? (
              <span className="inline-flex items-center gap-1.5 text-sky-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Đang tính đường...
              </span>
            ) : (
              <>
                <span className="font-semibold text-white">
                  {formatDurationVi(route.totalDurationSeconds)}
                </span>
                <span className="text-slate-500">·</span>
                <span>{formatDistanceVi(route.totalDistanceMeters)}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSaveCurrentRoute}
              title="Lưu tuyến đường này"
              className="p-1.5 rounded-lg bg-[#161B24] hover:bg-[#202633] border border-white/10 text-slate-300 transition-colors"
            >
              <Bookmark className="w-3.5 h-3.5" />
            </button>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/30 transition-colors whitespace-nowrap shrink-0"
            >
              <Navigation className="w-3 h-3" />
              Mở Google Maps
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>
          </div>
        </div>
      </div>

      {/* Scrollable Turn-by-Turn & Quick Routes Area */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
        {/* Turn-by-Turn Steps List */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-xs font-semibold text-slate-300">
              Chỉ đường từng ngã rẽ ({route.steps.length})
            </h3>
            <span className="text-[11px] text-slate-500">Chạm để xem trên OLED</span>
          </div>

          <ol className="space-y-1">
            {route.steps.map((step, idx) => {
              const isCurrent = idx === navState.currentStepIndex;
              const isPassed = idx < navState.currentStepIndex;
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    onClick={() => onJumpToStep(idx)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors ${
                      isCurrent
                        ? 'bg-sky-500/15 border border-sky-400/30'
                        : 'hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isCurrent
                          ? 'bg-sky-500/25 text-sky-300'
                          : isPassed
                          ? 'bg-white/[0.03] text-slate-600'
                          : 'bg-white/[0.05] text-slate-300'
                      }`}
                    >
                      <ManeuverGlyph type={step.maneuver} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-xs font-medium leading-snug truncate ${
                          isCurrent
                            ? 'text-white'
                            : isPassed
                            ? 'text-slate-500 line-through'
                            : 'text-slate-200'
                        }`}
                      >
                        {step.instruction}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                        {step.distanceMeters > 0
                          ? formatDistanceVi(step.distanceMeters)
                          : 'Điểm đích'}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Preset & Saved Routes */}
        <div className="p-4 space-y-3">
          <h3 className="text-xs font-semibold text-slate-300">
            Tuyến đường mẫu & Đã lưu
          </h3>

          {savedRoutes.length > 0 && (
            <div className="space-y-1.5">
              {savedRoutes.map((preset) => (
                <div
                  key={preset.id}
                  className="flex items-center gap-1.5 bg-[#151922] border border-white/[0.06] rounded-xl p-1.5"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onSelectRouteEndpoints(
                        preset.origin,
                        preset.originName,
                        preset.destination,
                        preset.destinationName,
                        preset.mode
                      )
                    }
                    className="flex-1 text-left px-2 py-1 min-w-0"
                  >
                    <div className="text-xs font-medium text-slate-200 truncate">
                      {preset.label}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Đã lưu · {preset.city}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedRoute(preset.id)}
                    aria-label="Xóa tuyến đường đã lưu"
                    className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            {VIETNAM_PRESET_ROUTES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onSelectRouteEndpoints(
                    preset.origin,
                    preset.originName,
                    preset.destination,
                    preset.destinationName,
                    preset.mode
                  )
                }
                className="w-full text-left px-3 py-2.5 rounded-xl bg-[#141820] hover:bg-[#1B212C] border border-white/[0.06] transition-colors"
              >
                <div className="text-xs font-medium text-slate-200 truncate">
                  {preset.label}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {preset.city}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
