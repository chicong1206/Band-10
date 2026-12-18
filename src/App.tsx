import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bluetooth, BluetoothConnected } from 'lucide-react';
import type {
  ActiveNavigationState,
  BleConnectionMode,
  BlePacketFrame,
  BleSyncSettings,
  ComputedRoute,
  LatLng,
  MiBandOledConfig,
  SavedRoutePreset,
  TravelMode,
  WorkspaceTab,
} from './types/navigation';
import {
  buildFallbackHcmRoute,
  computeFreeOsrmRoute,
  extractCompactOledPolyline,
  findClosestRouteProgress,
  interpolateAlongRoute,
} from './utils/routing';
import {
  formatDistanceVi,
  formatEtaClock,
  getManeuverLabelVi,
  parseGoogleMapsNotification,
  type ParsedGoogleMapsNotification,
} from './utils/vietnamese';
import {
  encodeMiBandNavigationFrame,
  miBandBluetooth,
  type BleDeviceInfo,
} from './utils/bluetooth';
import { RoutePlannerPanel } from './components/RoutePlannerPanel';
import { LiveMapCanvas } from './components/LiveMapCanvas';
import { MiBand10Preview } from './components/MiBand10Preview';
import { BluetoothBridgeView } from './components/BluetoothBridgeView';
import { OppoSetupView } from './components/OppoSetupView';

const SAVED_ROUTES_KEY = 'bandnav_saved_routes_v1';
const OLED_CONFIG_KEY = 'bandnav_oled_config_v1';

const DEFAULT_OLED_CONFIG: MiBandOledConfig = {
  displayMode: 'map-turn',
  colorTheme: 'google-blue',
  zoomMeters: 300,
  headingUp: true,
  stripVietnamese: false,
  brightnessPercent: 95,
  autoDimBetweenTurns: false,
};

const DEFAULT_BLE_SETTINGS: BleSyncSettings = {
  syncIntervalMs: 1000,
  hapticAlert200m: true,
  hapticAlert50m: true,
  hapticOnArrival: true,
  sendMiniMapVector: true,
  mirrorGoogleMapsNotification: true,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('map');

  // Route & Navigation State
  const [route, setRoute] = useState<ComputedRoute>(() => buildFallbackHcmRoute());
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);
  const [traveledMeters, setTraveledMeters] = useState(140);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simSpeedMultiplier, setSimSpeedMultiplier] = useState<1 | 2 | 4>(2);

  // Real Phone Geolocation State
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [liveGpsPosition, setLiveGpsPosition] = useState<LatLng | null>(null);
  const [liveGpsSpeedKmh, setLiveGpsSpeedKmh] = useState<number | null>(null);

  // Saved Favorite Routes (localStorage)
  const [savedRoutes, setSavedRoutes] = useState<SavedRoutePreset[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_ROUTES_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore storage error
    }
    return [];
  });

  // Mi Band 10 OLED Configuration (localStorage)
  const [oledConfig, setOledConfig] = useState<MiBandOledConfig>(() => {
    try {
      const raw = localStorage.getItem(OLED_CONFIG_KEY);
      if (raw) return { ...DEFAULT_OLED_CONFIG, ...JSON.parse(raw) };
    } catch {
      // Ignore storage error
    }
    return DEFAULT_OLED_CONFIG;
  });

  // Bluetooth BLE Sync State
  const [bleMode, setBleMode] = useState<BleConnectionMode>('demo-sync');
  const [deviceInfo, setDeviceInfo] = useState<BleDeviceInfo | null>({
    name: 'Xiaomi Smart Band 10',
    id: 'MB10-DEMO-BLE54',
    mode: 'demo-sync',
    batteryPercent: 86,
    rssiDbm: -52,
    firmware: 'HyperOS 2.1 · BLE 5.4',
  });
  const [bleError, setBleError] = useState<string | null>(null);
  const [bleSettings, setBleSettings] = useState<BleSyncSettings>(DEFAULT_BLE_SETTINGS);
  const [packetHistory, setPacketHistory] = useState<BlePacketFrame[]>([]);

  // Haptic Feedback State on Mi Band 10
  const [hapticPulseKey, setHapticPulseKey] = useState(0);
  const [hapticReason, setHapticReason] = useState<string | null>(null);
  const lastHapticMilestoneRef = useRef<string>('');

  // Optional live Google Maps Notification Override (G-Navigation Bridge Tester)
  const [notifOverride, setNotifOverride] = useState<ParsedGoogleMapsNotification | null>(null);

  // Persist saved routes & OLED preferences
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_ROUTES_KEY, JSON.stringify(savedRoutes));
    } catch {
      // Ignore storage error
    }
  }, [savedRoutes]);

  useEffect(() => {
    try {
      localStorage.setItem(OLED_CONFIG_KEY, JSON.stringify(oledConfig));
    } catch {
      // Ignore storage error
    }
  }, [oledConfig]);

  // Upgrade initial default route with real OSRM road geometry in background
  useEffect(() => {
    let active = true;
    const initial = buildFallbackHcmRoute();
    computeFreeOsrmRoute(
      initial.origin,
      initial.destination,
      initial.originName,
      initial.destinationName,
      initial.mode
    ).then((fresh) => {
      if (active && fresh.source === 'osrm') {
        setRoute(fresh);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Derive active turn-by-turn navigation state from route + traveledMeters (or notification override)
  const navState = useMemo<ActiveNavigationState>(() => {
    const sample = interpolateAlongRoute(route.coordinates, traveledMeters);
    const total = Math.max(1, sample.totalMeters || route.totalDistanceMeters);
    const clampedTraveled = Math.max(0, Math.min(traveledMeters, total));
    const progressRatio = clampedTraveled / total;
    const remainingMeters = Math.max(0, total - clampedTraveled);

    const baseSpeedKmh =
      route.mode === 'walking' ? 5 : route.mode === 'cycling' ? 16 : 32;
    const speedKmh =
      gpsActive && liveGpsSpeedKmh !== null
        ? liveGpsSpeedKmh
        : isSimulating
        ? baseSpeedKmh
        : 0;

    const remainingSeconds = Math.round(route.totalDurationSeconds * (1 - progressRatio));

    // Locate current active step
    let stepIndex = 0;
    for (let i = 0; i < route.steps.length; i++) {
      if (clampedTraveled >= route.steps[i].startDistanceMeters) {
        stepIndex = i;
      }
    }
    const activeStep = route.steps[stepIndex] ?? route.steps[0];
    const nextStep = route.steps[stepIndex + 1] ?? null;

    // Show distance to the upcoming maneuver (nextStep) when still traveling on activeStep
    const upcomingStep = nextStep ?? activeStep;
    const distToNext = nextStep
      ? Math.max(0, nextStep.startDistanceMeters - clampedTraveled)
      : remainingMeters;

    if (notifOverride) {
      return {
        currentPosition: liveGpsPosition ?? sample.position,
        headingDeg: sample.headingDeg,
        speedKmh: speedKmh || baseSpeedKmh,
        traveledMeters: clampedTraveled,
        remainingMeters: Math.max(remainingMeters, notifOverride.distanceMeters),
        remainingSeconds,
        currentStepIndex: stepIndex,
        distanceToNextTurnMeters: notifOverride.distanceMeters,
        currentManeuver: notifOverride.maneuver,
        currentInstruction: notifOverride.instruction,
        currentStreet: notifOverride.streetName,
        nextManeuver: nextStep?.maneuver ?? null,
        nextStreet: nextStep?.streetName ?? null,
        progressRatio,
        etaText: notifOverride.etaText,
        isOverrideNotification: true,
      };
    }

    return {
      currentPosition: liveGpsPosition ?? sample.position,
      headingDeg: sample.headingDeg,
      speedKmh,
      traveledMeters: clampedTraveled,
      remainingMeters,
      remainingSeconds,
      currentStepIndex: stepIndex,
      distanceToNextTurnMeters: distToNext,
      currentManeuver: upcomingStep.maneuver,
      currentInstruction: upcomingStep.instruction,
      currentStreet: upcomingStep.streetName,
      nextManeuver: route.steps[stepIndex + 2]?.maneuver ?? null,
      nextStreet: route.steps[stepIndex + 2]?.streetName ?? null,
      progressRatio,
      etaText: formatEtaClock(remainingSeconds),
      isOverrideNotification: false,
    };
  }, [
    route,
    traveledMeters,
    isSimulating,
    gpsActive,
    liveGpsPosition,
    liveGpsSpeedKmh,
    notifOverride,
  ]);

  const triggerHapticFeedback = useCallback((reason: string) => {
    setHapticPulseKey((k) => k + 1);
    setHapticReason(reason);
    window.setTimeout(() => {
      setHapticReason((current) => (current === reason ? null : current));
    }, 1800);
  }, []);

  // Transmit BLE navigation packet helper
  const dispatchBlePacket = useCallback(
    (
      stateSnapshot: ActiveNavigationState,
      hapticCode: number,
      source: 'route-live' | 'gmaps-notification'
    ) => {
      if (bleMode === 'disconnected') return;

      const vectorPoints = extractCompactOledPolyline(
        route.coordinates,
        stateSnapshot.currentPosition,
        stateSnapshot.headingDeg,
        oledConfig.zoomMeters,
        oledConfig.headingUp
      );

      const { bytes, frame } = encodeMiBandNavigationFrame({
        maneuver: stateSnapshot.currentManeuver,
        distanceMeters: stateSnapshot.distanceToNextTurnMeters,
        headingDeg: stateSnapshot.headingDeg,
        streetName: stateSnapshot.currentStreet,
        stripVietnamese: oledConfig.stripVietnamese,
        hapticCode,
        vectorPoints,
        includeVector: bleSettings.sendMiniMapVector,
        source,
      });

      setPacketHistory((prev) => [frame, ...prev.slice(0, 24)]);

      if (bleMode === 'web-bluetooth') {
        const alertLine = `${formatDistanceVi(
          stateSnapshot.distanceToNextTurnMeters,
          oledConfig.stripVietnamese
        )} ${getManeuverLabelVi(stateSnapshot.currentManeuver)} - ${frame.streetText}`;
        void miBandBluetooth.sendNavigationAlert(alertLine, bytes, hapticCode);
      }
    },
    [bleMode, route.coordinates, oledConfig, bleSettings.sendMiniMapVector]
  );

  // Smooth Drive/Ride Simulator Loop
  useEffect(() => {
    if (!isSimulating) return;

    const baseMetersPerSec =
      route.mode === 'walking' ? 2.2 : route.mode === 'cycling' ? 5.5 : 10.5;
    const tickMs = 200;
    const stepDelta = (baseMetersPerSec * simSpeedMultiplier * tickMs) / 1000;

    const timer = window.setInterval(() => {
      setTraveledMeters((prev) => {
        const next = prev + stepDelta;
        if (next >= route.totalDistanceMeters) {
          setIsSimulating(false);
          return route.totalDistanceMeters;
        }
        return next;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [isSimulating, simSpeedMultiplier, route.mode, route.totalDistanceMeters]);

  // Automatic Haptic Alert Detection at 200m, 50m, and Arrival
  useEffect(() => {
    if (!isSimulating && !gpsActive) return;

    const dist = navState.distanceToNextTurnMeters;
    const stepId = navState.currentStepIndex;

    if (navState.remainingMeters <= 15 && bleSettings.hapticOnArrival) {
      const key = `arrive-${route.id}`;
      if (lastHapticMilestoneRef.current !== key) {
        lastHapticMilestoneRef.current = key;
        triggerHapticFeedback('Đã đến điểm đích!');
        dispatchBlePacket(navState, 3, 'route-live');
      }
    } else if (dist <= 55 && dist > 15 && bleSettings.hapticAlert50m) {
      const key = `50m-${stepId}`;
      if (lastHapticMilestoneRef.current !== key) {
        lastHapticMilestoneRef.current = key;
        triggerHapticFeedback(`Rung kép · Còn ${Math.round(dist)} m`);
        dispatchBlePacket(navState, 2, 'route-live');
      }
    } else if (dist <= 205 && dist > 165 && bleSettings.hapticAlert200m) {
      const key = `200m-${stepId}`;
      if (lastHapticMilestoneRef.current !== key) {
        lastHapticMilestoneRef.current = key;
        triggerHapticFeedback('Chuẩn bị rẽ · 200 m');
        dispatchBlePacket(navState, 1, 'route-live');
      }
    }
  }, [
    navState,
    isSimulating,
    gpsActive,
    bleSettings,
    route.id,
    triggerHapticFeedback,
    dispatchBlePacket,
  ]);

  // Periodic Real-Time BLE Sync Heartbeat while navigating
  const navStateRef = useRef(navState);
  navStateRef.current = navState;

  useEffect(() => {
    if (bleMode === 'disconnected') return;
    if (!isSimulating && !gpsActive) return;

    const id = window.setInterval(() => {
      dispatchBlePacket(navStateRef.current, 0, 'route-live');
    }, bleSettings.syncIntervalMs);

    return () => window.clearInterval(id);
  }, [bleMode, isSimulating, gpsActive, bleSettings.syncIntervalMs, dispatchBlePacket]);

  // Real Phone Geolocation Watcher (for Oppo Find X8 browser)
  useEffect(() => {
    if (!gpsActive) {
      setLiveGpsPosition(null);
      setLiveGpsSpeedKmh(null);
      return;
    }

    if (!navigator.geolocation) {
      setGpsError('Trình duyệt không hỗ trợ cảm biến GPS.');
      setGpsActive(false);
      return;
    }

    setGpsError(null);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setLiveGpsPosition(coords);
        if (pos.coords.speed !== null && pos.coords.speed >= 0) {
          setLiveGpsSpeedKmh(pos.coords.speed * 3.6);
        }
        const projected = findClosestRouteProgress(route.coordinates, coords);
        setTraveledMeters(projected);
      },
      () => {
        setGpsError(
          'Chưa nhận được quyền GPS. Bạn có thể cấp quyền Vị trí trên Oppo Find X8 hoặc dùng chế độ Mô phỏng chạy xe.'
        );
        setGpsActive(false);
      },
      { enableHighAccuracy: true, maximumAge: 1500, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [gpsActive, route.coordinates]);

  // Route Selection Handler
  const handleSelectRouteEndpoints = useCallback(
    async (
      origin: LatLng,
      originName: string,
      destination: LatLng,
      destinationName: string,
      mode: TravelMode
    ) => {
      setNotifOverride(null);
      setIsSimulating(false);
      setIsLoadingRoute(true);
      lastHapticMilestoneRef.current = '';

      const computed = await computeFreeOsrmRoute(
        origin,
        destination,
        originName,
        destinationName,
        mode
      );
      setRoute(computed);
      setTraveledMeters(0);
      setIsLoadingRoute(false);
    },
    []
  );

  const handleChangeMode = (mode: TravelMode) => {
    void handleSelectRouteEndpoints(
      route.origin,
      route.originName,
      route.destination,
      route.destinationName,
      mode
    );
  };

  const handleMapClickDestination = useCallback(
    (pos: LatLng) => {
      const label = `Điểm chọn (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)})`;
      void handleSelectRouteEndpoints(
        route.origin,
        route.originName,
        pos,
        label,
        route.mode
      );
    },
    [route.origin, route.originName, route.mode, handleSelectRouteEndpoints]
  );

  const handleSaveCurrentRoute = () => {
    const label = `${route.originName.split(',')[0]} → ${route.destinationName.split(',')[0]}`;
    const newPreset: SavedRoutePreset = {
      id: `saved-${Date.now()}`,
      label,
      city: 'Tuyến cá nhân',
      originName: route.originName,
      destinationName: route.destinationName,
      origin: route.origin,
      destination: route.destination,
      mode: route.mode,
    };
    setSavedRoutes((prev) => [newPreset, ...prev.slice(0, 7)]);
  };

  const handleDeleteSavedRoute = (id: string) => {
    setSavedRoutes((prev) => prev.filter((item) => item.id !== id));
  };

  const handleJumpToStep = (stepIndex: number) => {
    setNotifOverride(null);
    const step = route.steps[stepIndex];
    if (!step) return;
    setTraveledMeters(Math.max(0, step.startDistanceMeters - 45));
  };

  // Bluetooth Actions
  const handleConnectWebBluetooth = async () => {
    setBleError(null);
    if (!miBandBluetooth.isWebBluetoothSupported()) {
      setBleError(
        'Trình duyệt hiện tại không bật Web Bluetooth. Hãy mở trang này trên Google Chrome (Oppo Find X8) hoặc bật chế độ Đồng bộ mô phỏng để xem gói BLE.'
      );
      setBleMode('demo-sync');
      return;
    }

    setBleMode('connecting');
    try {
      const info = await miBandBluetooth.connectRealMiBand(() => {
        setBleMode('disconnected');
        setDeviceInfo(null);
      });
      setDeviceInfo(info);
      setBleMode('web-bluetooth');
      triggerHapticFeedback('Đã kết nối Mi Band 10');
      dispatchBlePacket(navState, 1, 'route-live');
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotFoundError'
          ? 'Bạn đã hủy chọn thiết bị Bluetooth. Có thể tiếp tục dùng chế độ Đồng bộ mô phỏng.'
          : 'Không thể ghép nối trực tiếp trong khung nhúng. Hãy mở trên Chrome của Oppo Find X8 hoặc dùng chế độ Đồng bộ mô phỏng.';
      setBleError(msg);
      setBleMode('demo-sync');
    }
  };

  const handleStartDemoBleSync = () => {
    setBleError(null);
    setBleMode('demo-sync');
    setDeviceInfo({
      name: 'Xiaomi Smart Band 10',
      id: 'MB10-DEMO-BLE54',
      mode: 'demo-sync',
      batteryPercent: 86,
      rssiDbm: -52,
      firmware: 'HyperOS 2.1 · BLE 5.4',
    });
    triggerHapticFeedback('Đã bật đồng bộ BLE');
    dispatchBlePacket(navState, 1, 'route-live');
  };

  const handleDisconnectBle = () => {
    miBandBluetooth.disconnect();
    setBleMode('disconnected');
    setDeviceInfo(null);
  };

  // Push simulated Google Maps Android Notification directly onto Mi Band 10 OLED
  const handlePushGoogleMapsNotification = (title: string, subtext: string) => {
    const parsed = parseGoogleMapsNotification(title, subtext);
    setNotifOverride(parsed);
    triggerHapticFeedback(`G-Maps · ${formatDistanceVi(parsed.distanceMeters)}`);

    const syntheticState: ActiveNavigationState = {
      ...navState,
      distanceToNextTurnMeters: parsed.distanceMeters,
      currentManeuver: parsed.maneuver,
      currentInstruction: parsed.instruction,
      currentStreet: parsed.streetName,
      etaText: parsed.etaText,
      isOverrideNotification: true,
    };
    dispatchBlePacket(syntheticState, 2, 'gmaps-notification');
  };

  const handlePrimaryBleButton = () => {
    if (bleMode === 'disconnected') {
      void handleConnectWebBluetooth();
    } else {
      setActiveTab('bluetooth');
    }
  };

  return (
    <div className="min-h-screen bg-[#090B0E] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="h-16 px-4 lg:px-6 border-b border-white/[0.08] bg-[#0B0E13]/95 backdrop-blur-md sticky top-0 z-50 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('map');
          }}
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          BandNav
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          aria-label="Điều hướng chính"
          className="flex items-center gap-5 sm:gap-7 text-sm font-medium overflow-x-auto"
        >
          {(
            [
              { id: 'map', label: 'Bản đồ & OLED' },
              { id: 'bluetooth', label: 'Cầu nối Bluetooth' },
              { id: 'oppo', label: 'Tạo APK & Oppo' },
            ] as Array<{ id: WorkspaceTab; label: string }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  active
                    ? 'text-white border-sky-400'
                    : 'text-slate-400 hover:text-slate-100 border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handlePrimaryBleButton}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              bleMode === 'disconnected'
                ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/30'
            }`}
          >
            {bleMode === 'disconnected' ? (
              <>
                <Bluetooth className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Kết nối Mi Band 10</span>
                <span className="sm:hidden">Kết nối</span>
              </>
            ) : (
              <>
                <BluetoothConnected className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mi Band 10 · Đang đồng bộ</span>
                <span className="sm:hidden">Đã kết nối</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content Workspace */}
      {activeTab === 'map' && (
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-[350px_1fr_320px] xl:grid-cols-[370px_1fr_340px] lg:h-[calc(100vh-64px)] lg:overflow-hidden">
          {/* Left Panel: Free Route Planner & Turn-by-Turn Steps */}
          <aside className="order-2 lg:order-1 lg:h-full lg:overflow-hidden">
            <RoutePlannerPanel
              route={route}
              navState={navState}
              isLoadingRoute={isLoadingRoute}
              savedRoutes={savedRoutes}
              onSelectRouteEndpoints={handleSelectRouteEndpoints}
              onChangeMode={handleChangeMode}
              onSaveCurrentRoute={handleSaveCurrentRoute}
              onDeleteSavedRoute={handleDeleteSavedRoute}
              onJumpToStep={handleJumpToStep}
            />
          </aside>

          {/* Center Focal Anchor: Live Real-World Map */}
          <section className="order-1 lg:order-2 min-w-0 min-h-[460px] lg:min-h-0 lg:h-full">
            <LiveMapCanvas
              route={route}
              navState={navState}
              isSimulating={isSimulating}
              simSpeedMultiplier={simSpeedMultiplier}
              gpsActive={gpsActive}
              gpsError={gpsError}
              onToggleSimulate={() => {
                setNotifOverride(null);
                if (traveledMeters >= route.totalDistanceMeters - 5) {
                  setTraveledMeters(0);
                }
                setIsSimulating((s) => !s);
              }}
              onResetSimulation={() => {
                setIsSimulating(false);
                setNotifOverride(null);
                setTraveledMeters(0);
                lastHapticMilestoneRef.current = '';
              }}
              onChangeSimSpeed={setSimSpeedMultiplier}
              onScrubProgress={(ratio) => {
                setNotifOverride(null);
                setTraveledMeters(ratio * route.totalDistanceMeters);
              }}
              onToggleRealGps={() => {
                setIsSimulating(false);
                setGpsActive((g) => !g);
              }}
              onMapClickDestination={handleMapClickDestination}
            />
          </section>

          {/* Right Hardware Dock: Live Xiaomi Mi Band 10 OLED Preview */}
          <aside className="order-3 bg-[#0C0F14] border-t lg:border-t-0 lg:border-l border-white/[0.07] p-5 lg:h-full lg:overflow-y-auto flex flex-col justify-between">
            <MiBand10Preview
              route={route}
              navState={navState}
              oledConfig={oledConfig}
              bleMode={bleMode}
              hapticPulseKey={hapticPulseKey}
              hapticReason={hapticReason}
              onUpdateConfig={(partial) =>
                setOledConfig((prev) => ({ ...prev, ...partial }))
              }
              onTestHaptic={() => {
                triggerHapticFeedback('Rung cảnh báo ngã rẽ');
                dispatchBlePacket(navState, 2, 'route-live');
              }}
            />
          </aside>
        </main>
      )}

      {activeTab === 'bluetooth' && (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-6 py-6 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
          <BluetoothBridgeView
            bleMode={bleMode}
            deviceInfo={deviceInfo}
            bleError={bleError}
            isWebBluetoothAvailable={miBandBluetooth.isWebBluetoothSupported()}
            bleSettings={bleSettings}
            oledConfig={oledConfig}
            packetHistory={packetHistory}
            onConnectWebBluetooth={handleConnectWebBluetooth}
            onStartDemoBleSync={handleStartDemoBleSync}
            onDisconnectBle={handleDisconnectBle}
            onUpdateBleSettings={(partial) =>
              setBleSettings((prev) => ({ ...prev, ...partial }))
            }
            onUpdateOledConfig={(partial) =>
              setOledConfig((prev) => ({ ...prev, ...partial }))
            }
            onPushGoogleMapsNotification={handlePushGoogleMapsNotification}
            onClearNotificationOverride={() => setNotifOverride(null)}
            isNotificationOverrideActive={notifOverride !== null}
          />

          {/* Keep Mi Band 10 Live Preview pinned alongside Bluetooth tester */}
          <aside className="bg-[#0C0F14] border border-white/[0.08] rounded-2xl p-5 lg:sticky lg:top-22">
            <MiBand10Preview
              route={route}
              navState={navState}
              oledConfig={oledConfig}
              bleMode={bleMode}
              hapticPulseKey={hapticPulseKey}
              hapticReason={hapticReason}
              onUpdateConfig={(partial) =>
                setOledConfig((prev) => ({ ...prev, ...partial }))
              }
              onTestHaptic={() => {
                triggerHapticFeedback('Rung cảnh báo ngã rẽ');
                dispatchBlePacket(navState, 2, 'route-live');
              }}
            />
          </aside>
        </main>
      )}

      {activeTab === 'oppo' && (
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 lg:px-6 py-6">
          <OppoSetupView />
        </main>
      )}
    </div>
  );
}
