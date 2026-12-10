import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { CHENNAI_LANDMARKS, CHENNAI_TOUR_STOPS } from './data/chennaiLayout';
import type {
  CameraCommand,
  DragState,
  LandmarkCategory,
  LandmarkDef,
  LiveEntityTelemetry,
  SelectedEntity,
  SimRegistry,
  SimStats,
  TimeMode,
} from './types';
import { formatSimTime, getChennaiIstHours, getTimePhase } from './utils/time';
import { exportChennaiPostcard } from './utils/postcard';
import { playKovilAradhana, type AudioZoneName } from './audio/chennaiSoundscape';
import { HudOverlay } from './components/HudOverlay';

const ChennaiScene = lazy(() => import('./scene/ChennaiScene'));

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
}

export function App() {
  const [isMobile, setIsMobile] = useState(detectMobileViewport);
  const [sceneMounted, setSceneMounted] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState(10.5);
  const [timeMode, setTimeMode] = useState<TimeMode>('manual');
  const [isMonsoon, setIsMonsoon] = useState(false);
  const [bloomEnabled, setBloomEnabled] = useState(() => !detectMobileViewport());
  const [tiltShiftEnabled, setTiltShiftEnabled] = useState(false);
  const [globeEnabled, setGlobeEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioZone, setAudioZone] = useState<AudioZoneName>('Chennai');

  const [exploreMode, setExploreMode] = useState(false);
  const [selected, setSelected] = useState<SelectedEntity | null>(null);
  const [followedEntityId, setFollowedEntityId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] =
    useState<LandmarkCategory | null>(null);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(
    null
  );
  const [tourActive, setTourActive] = useState(false);
  const [tourPaused, setTourPaused] = useState(false);
  const [tourIndex, setTourIndex] = useState(0);
  const [captureStatus, setCaptureStatus] = useState<'idle' | 'saved'>('idle');
  const [liveTelemetry, setLiveTelemetry] = useState<LiveEntityTelemetry | null>(
    null
  );
  const [stats, setStats] = useState<SimStats>({
    vehicleCount: 94,
    pedestrianCount: 340,
    metroCount: 4,
    trainStatus: 'Approaching Chennai Central',
    planePhase: 'Climbing over Chennai',
  });

  const nonceRef = useRef(0);
  const nextNonce = () => ++nonceRef.current;

  const pinRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const compassArrowRef = useRef<HTMLSpanElement | null>(null);
  const captureFrameRef = useRef<(() => string | null) | null>(null);
  const captureResetTimerRef = useRef<number | null>(null);
  const selectedRef = useRef<SelectedEntity | null>(null);
  selectedRef.current = selected;

  const timeOfDayRef = useRef(10.5);
  const nightFactorRef = useRef(0);
  const monsoonFactorRef = useRef(0);
  const dragStateRef = useRef<DragState>({
    downX: 0,
    downY: 0,
    moved: false,
  });

  const simRegistryRef = useRef<SimRegistry>({
    getEntityWorldPos: () => false,
    getEntityTelemetry: () => null,
    getRandomVehicle: () => null,
    stats: {
      vehicleCount: 94,
      pedestrianCount: 340,
      metroCount: 4,
      trainStatus: 'Approaching Chennai Central',
      planePhase: 'Climbing over Chennai',
    },
  });

  const isNightPhase = timeOfDay < 5.75 || timeOfDay >= 18.6;

  // Sync body class and mobile theme-color meta for Day/Night CSS styling
  useEffect(() => {
    document.body.classList.toggle('night', isNightPhase);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isNightPhase ? '#0c1528' : '#cfe4f5');
    }
  }, [isNightPhase]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px), (pointer: coarse)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Let initial shell paint first, then mount the lazy 3D WebGL scene chunk
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setSceneMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const handleSceneReady = useCallback(() => setSceneReady(true), []);

  // Periodically refresh HUD telemetry, live ride-along speed/location & animated timeOfDay
  useEffect(() => {
    const id = window.setInterval(() => {
      setStats({ ...simRegistryRef.current.stats });
      setTimeOfDay(timeOfDayRef.current);
      const sel = selectedRef.current;
      if (sel && sel.kind !== 'landmark') {
        setLiveTelemetry(simRegistryRef.current.getEntityTelemetry(sel.entityId));
      } else {
        setLiveTelemetry(null);
      }
    }, 350);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (captureResetTimerRef.current) {
        window.clearTimeout(captureResetTimerRef.current);
      }
    };
  }, []);

  const flyToLandmark = useCallback((landmark: LandmarkDef) => {
    if (landmark.id === 1) {
      playKovilAradhana();
    }
    setFollowedEntityId(null);
    setExploreMode(false);
    setSelected({ kind: 'landmark', landmark });
    setCameraCommand({
      type: 'flyTo',
      target: landmark.focusTarget,
      position: landmark.cameraPos,
      nonce: nextNonce(),
    });
  }, []);

  const goToTourStop = useCallback(
    (idx: number) => {
      const len = CHENNAI_TOUR_STOPS.length;
      const nextIdx = ((idx % len) + len) % len;
      const stop = CHENNAI_TOUR_STOPS[nextIdx];
      const lm = CHENNAI_LANDMARKS.find((l) => l.id === stop.landmarkId);
      setTourIndex(nextIdx);
      if (lm) flyToLandmark(lm);
    },
    [flyToLandmark]
  );

  // Auto-advance Chennai Tour every 6.5s unless paused
  useEffect(() => {
    if (!tourActive || tourPaused) return;
    const id = window.setTimeout(() => {
      goToTourStop(tourIndex + 1);
    }, 6500);
    return () => window.clearTimeout(id);
  }, [tourActive, tourPaused, tourIndex, goToTourStop]);

  const handleStopTour = useCallback(() => {
    setTourActive(false);
    setTourPaused(false);
  }, []);

  const handleToggleTour = useCallback(() => {
    if (tourActive) {
      handleStopTour();
    } else {
      setTourActive(true);
      setTourPaused(false);
      goToTourStop(0);
    }
  }, [tourActive, handleStopTour, goToTourStop]);

  const handleTourPrev = useCallback(() => {
    goToTourStop(tourIndex - 1);
  }, [tourIndex, goToTourStop]);

  const handleTourNext = useCallback(() => {
    goToTourStop(tourIndex + 1);
  }, [tourIndex, goToTourStop]);

  const handleTourTogglePause = useCallback(() => {
    setTourPaused((p) => !p);
  }, []);

  const handleSetTimeOfDay = useCallback((hour: number) => {
    setTimeMode('manual');
    timeOfDayRef.current = hour;
    setTimeOfDay(hour);
  }, []);

  const handleSetTimeMode = useCallback((mode: TimeMode) => {
    setTimeMode(mode);
    if (mode === 'live') {
      const ist = getChennaiIstHours();
      timeOfDayRef.current = ist;
      setTimeOfDay(ist);
    }
  }, []);

  const handleSelectLandmark = useCallback(
    (landmark: LandmarkDef) => {
      setTourActive(false);
      setTourPaused(false);
      flyToLandmark(landmark);
    },
    [flyToLandmark]
  );

  const handleSelectEntity = useCallback((entity: SelectedEntity) => {
    setTourActive(false);
    setTourPaused(false);
    setFollowedEntityId(null);
    setSelected(entity);
    if (entity.kind !== 'landmark') {
      setLiveTelemetry(simRegistryRef.current.getEntityTelemetry(entity.entityId));
    }
  }, []);

  const handleFollowEntity = useCallback((entityId: string) => {
    setTourActive(false);
    setTourPaused(false);
    setExploreMode(false);
    setFollowedEntityId(entityId);
    setLiveTelemetry(simRegistryRef.current.getEntityTelemetry(entityId));
    setCameraCommand({
      type: 'follow',
      entityId,
      nonce: nextNonce(),
    });
  }, []);

  const handleStopFollow = useCallback(() => {
    setFollowedEntityId(null);
    setCameraCommand({ type: 'unfollow', nonce: nextNonce() });
  }, []);

  const handleResetOverview = useCallback(() => {
    setTourActive(false);
    setTourPaused(false);
    setFollowedEntityId(null);
    setExploreMode(false);
    setCameraCommand({ type: 'overview', nonce: nextNonce() });
  }, []);

  const handleSnapNorth = useCallback(() => {
    setTourActive(false);
    setTourPaused(false);
    setFollowedEntityId(null);
    setCameraCommand({ type: 'snapNorth', nonce: nextNonce() });
  }, []);

  const handleCapturePostcard = useCallback(async () => {
    const raw = captureFrameRef.current?.();
    if (!raw) return;
    const hr = timeOfDayRef.current;
    const sel = selectedRef.current;
    const subtitle =
      sel?.kind === 'landmark'
        ? sel.landmark.name
        : sel
        ? sel.label
        : undefined;
    const ok = await exportChennaiPostcard(raw, {
      simClock: formatSimTime(hr),
      phase: getTimePhase(hr),
      isMonsoon,
      subtitle,
    });
    if (ok) {
      setCaptureStatus('saved');
      if (captureResetTimerRef.current) {
        window.clearTimeout(captureResetTimerRef.current);
      }
      captureResetTimerRef.current = window.setTimeout(() => {
        setCaptureStatus('idle');
      }, 2000);
    }
  }, [isMonsoon]);

  const handleZoomIn = useCallback(() => {
    setCameraCommand({ type: 'zoom', factor: 0.74, nonce: nextNonce() });
  }, []);

  const handleZoomOut = useCallback(() => {
    setCameraCommand({ type: 'zoom', factor: 1.32, nonce: nextNonce() });
  }, []);

  const handleToggleExplore = useCallback(() => {
    setTourActive(false);
    setTourPaused(false);
    setFollowedEntityId(null);
    setExploreMode((prev) => {
      const next = !prev;
      setCameraCommand({
        type: next ? 'explore' : 'overview',
        nonce: nextNonce(),
      });
      return next;
    });
  }, []);

  const handleToggleCategory = useCallback((cat: LandmarkCategory) => {
    setActiveCategory((prev) => (prev === cat ? null : cat));
  }, []);

  // Global keyboard shortcuts (F, N, M, R, 1-9, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }

      if (e.code === 'KeyN') {
        const nextHour = isNightPhase ? 10.5 : 21.5;
        handleSetTimeOfDay(nextHour);
      } else if (e.code === 'KeyM') {
        setIsMonsoon((v) => !v);
      } else if (e.code === 'KeyG') {
        setGlobeEnabled((v) => !v);
      } else if (e.code === 'KeyU') {
        setAudioEnabled((v) => !v);
      } else if (e.code === 'KeyT') {
        setTiltShiftEnabled((v) => !v);
      } else if (e.code === 'KeyR') {
        handleResetOverview();
      } else if (e.code === 'Escape') {
        setTourActive(false);
        setTourPaused(false);
        setSelected(null);
        handleStopFollow();
      } else if (e.code === 'KeyF') {
        if (followedEntityId) {
          handleStopFollow();
        } else if (
          selected &&
          (selected.kind === 'vehicle' ||
            selected.kind === 'train' ||
            selected.kind === 'metro' ||
            selected.kind === 'plane')
        ) {
          handleFollowEntity(selected.entityId);
        } else {
          const rnd = simRegistryRef.current.getRandomVehicle();
          if (rnd) {
            setSelected({
              kind: 'vehicle',
              entityId: rnd.entityId,
              label: rnd.label,
              vehicleType: rnd.vehicleType,
              neighborhood: 'Chennai City',
              speedKmh: rnd.speedKmh,
            });
            handleFollowEntity(rnd.entityId);
          }
        }
      } else if (e.key >= '1' && e.key <= '9') {
        const lm = CHENNAI_LANDMARKS.find((l) => l.id === Number(e.key));
        if (lm) handleSelectLandmark(lm);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isNightPhase,
    followedEntityId,
    selected,
    handleSetTimeOfDay,
    handleFollowEntity,
    handleResetOverview,
    handleSelectLandmark,
    handleStopFollow,
  ]);

  return (
    <div className="app-shell">
      <div
        className="canvas-wrap"
        onPointerDown={(e) => {
          dragStateRef.current.downX = e.clientX;
          dragStateRef.current.downY = e.clientY;
          dragStateRef.current.moved = false;
        }}
        onPointerMove={(e) => {
          const dragThreshold = e.pointerType === 'touch' ? 14 : 6;
          if (
            Math.hypot(
              e.clientX - dragStateRef.current.downX,
              e.clientY - dragStateRef.current.downY
            ) >= dragThreshold
          ) {
            dragStateRef.current.moved = true;
          }
        }}
      >
        <div className={`canvas-stage${sceneReady ? ' ready' : ''}`}>
          <Suspense fallback={null}>
            {sceneMounted && (
              <ChennaiScene
                isMobile={isMobile}
                timeMode={timeMode}
                isMonsoon={isMonsoon}
                bloomEnabled={bloomEnabled}
                tiltShiftEnabled={tiltShiftEnabled}
                globeEnabled={globeEnabled}
                audioEnabled={audioEnabled}
                cameraCommand={cameraCommand}
                timeOfDayRef={timeOfDayRef}
                nightFactorRef={nightFactorRef}
                monsoonFactorRef={monsoonFactorRef}
                dragStateRef={dragStateRef}
                simRegistryRef={simRegistryRef}
                pinRefs={pinRefs}
                compassArrowRef={compassArrowRef}
                captureFrameRef={captureFrameRef}
                onClearSelected={() => {
                  setTourActive(false);
                  setTourPaused(false);
                  setSelected(null);
                }}
                onSelectLandmark={handleSelectLandmark}
                onSelectEntity={handleSelectEntity}
                onZoneChange={setAudioZone}
                onFollowStop={() => setFollowedEntityId(null)}
                onUserInteract={handleStopTour}
                onSceneReady={handleSceneReady}
              />
            )}
          </Suspense>
        </div>
        {!sceneReady && (
          <div className="scene-loading-chip" aria-live="polite">
            Loading 3D Chennai…
          </div>
        )}
      </div>

      <HudOverlay
        sceneReady={sceneReady}
        timeOfDay={timeOfDay}
        timeMode={timeMode}
        onSetTimeOfDay={handleSetTimeOfDay}
        onSetTimeMode={handleSetTimeMode}
        isMonsoon={isMonsoon}
        onToggleMonsoon={() => setIsMonsoon((v) => !v)}
        bloomEnabled={bloomEnabled}
        onToggleBloom={() => setBloomEnabled((v) => !v)}
        tiltShiftEnabled={tiltShiftEnabled}
        onToggleTiltShift={() => setTiltShiftEnabled((v) => !v)}
        globeEnabled={globeEnabled}
        onToggleGlobe={() => setGlobeEnabled((v) => !v)}
        audioEnabled={audioEnabled}
        audioZone={audioZone}
        onToggleAudio={() => setAudioEnabled((v) => !v)}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        exploreMode={exploreMode}
        onToggleExplore={handleToggleExplore}
        onResetOverview={handleResetOverview}
        compassArrowRef={compassArrowRef}
        onSnapNorth={handleSnapNorth}
        tourActive={tourActive}
        tourPaused={tourPaused}
        tourIndex={tourIndex}
        tourStopCount={CHENNAI_TOUR_STOPS.length}
        tourCaption={CHENNAI_TOUR_STOPS[tourIndex]?.caption ?? ''}
        tourLandmarkName={
          CHENNAI_LANDMARKS.find(
            (l) => l.id === CHENNAI_TOUR_STOPS[tourIndex]?.landmarkId
          )?.name ?? ''
        }
        onToggleTour={handleToggleTour}
        onTourPrev={handleTourPrev}
        onTourNext={handleTourNext}
        onTourTogglePause={handleTourTogglePause}
        onStopTour={handleStopTour}
        onCapturePostcard={handleCapturePostcard}
        captureStatus={captureStatus}
        liveTelemetry={liveTelemetry}
        selected={selected}
        onClearSelected={() => {
          setTourActive(false);
          setTourPaused(false);
          setSelected(null);
          handleStopFollow();
        }}
        onSelectLandmark={handleSelectLandmark}
        onPlayTempleBell={playKovilAradhana}
        followedEntityId={followedEntityId}
        onFollowEntity={handleFollowEntity}
        onStopFollow={handleStopFollow}
        activeCategory={activeCategory}
        onToggleCategory={handleToggleCategory}
        stats={stats}
        pinRefs={pinRefs}
      />
    </div>
  );
}
