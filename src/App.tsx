import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { CHENNAI_LANDMARKS } from './data/chennaiLayout';
import type {
  CameraCommand,
  DragState,
  LandmarkCategory,
  LandmarkDef,
  SelectedEntity,
  SimRegistry,
  SimStats,
  TimeMode,
} from './types';
import { CityDiorama } from './scene/CityDiorama';
import { ChennaiLandmarks } from './scene/ChennaiLandmarks';
import { TrafficSimulation } from './scene/TrafficSimulation';
import { BirdsAndWires } from './scene/BirdsAndWires';
import { LightingRig, getChennaiIstHours } from './scene/LightingRig';
import { MonsoonWeather } from './scene/MonsoonWeather';
import { OceanWaves } from './scene/OceanWaves';
import { CityGlobe } from './scene/CityGlobe';
import { SpatialAudioRig } from './scene/SpatialAudioRig';
import { PostProcessingRig } from './scene/PostProcessingRig';
import type { AudioZoneName } from './audio/chennaiSoundscape';
import { CameraRig, OVERVIEW_CAMERA_POS } from './scene/CameraRig';
import { PinProjector } from './scene/PinProjector';
import { HudOverlay } from './components/HudOverlay';

export function App() {
  const [timeOfDay, setTimeOfDay] = useState(10.5);
  const [timeMode, setTimeMode] = useState<TimeMode>('manual');
  const [isMonsoon, setIsMonsoon] = useState(false);
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [tiltShiftEnabled, setTiltShiftEnabled] = useState(false);
  const [globeEnabled, setGlobeEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioZone, setAudioZone] = useState<AudioZoneName>('Chennai');

  const [exploreMode, setExploreMode] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 768px), (pointer: coarse)').matches
      : false
  );
  const [selected, setSelected] = useState<SelectedEntity | null>(null);
  const [followedEntityId, setFollowedEntityId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] =
    useState<LandmarkCategory | null>(null);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(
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

  // Periodically refresh HUD telemetry & animated timeOfDay
  useEffect(() => {
    const id = window.setInterval(() => {
      setStats({ ...simRegistryRef.current.stats });
      setTimeOfDay(timeOfDayRef.current);
    }, 350);
    return () => window.clearInterval(id);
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

  const handleSelectLandmark = useCallback((landmark: LandmarkDef) => {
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

  const handleSelectEntity = useCallback((entity: SelectedEntity) => {
    setFollowedEntityId(null);
    setSelected(entity);
  }, []);

  const handleFollowEntity = useCallback((entityId: string) => {
    setExploreMode(false);
    setFollowedEntityId(entityId);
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
    setFollowedEntityId(null);
    setExploreMode(false);
    setCameraCommand({ type: 'overview', nonce: nextNonce() });
  }, []);

  const handleZoomIn = useCallback(() => {
    setCameraCommand({ type: 'zoom', factor: 0.74, nonce: nextNonce() });
  }, []);

  const handleZoomOut = useCallback(() => {
    setCameraCommand({ type: 'zoom', factor: 1.32, nonce: nextNonce() });
  }, []);

  const handleToggleExplore = useCallback(() => {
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
        <Canvas
          shadows
          dpr={isMobile ? [1, 1.5] : [1, 2]}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          camera={{
            position: OVERVIEW_CAMERA_POS,
            fov: 40,
            near: 0.5,
            far: 600,
          }}
          onPointerMissed={() => {
            if (!dragStateRef.current.moved) {
              setSelected(null);
            }
          }}
        >
          <LightingRig
            timeOfDayRef={timeOfDayRef}
            timeMode={timeMode}
            isMonsoon={isMonsoon}
            nightFactorRef={nightFactorRef}
            monsoonFactorRef={monsoonFactorRef}
          />
          <CityDiorama
            nightFactorRef={nightFactorRef}
            monsoonFactorRef={monsoonFactorRef}
          />
          <OceanWaves
            nightFactorRef={nightFactorRef}
            monsoonFactorRef={monsoonFactorRef}
          />
          <ChennaiLandmarks
            onSelectLandmark={handleSelectLandmark}
            dragStateRef={dragStateRef}
            nightFactorRef={nightFactorRef}
            monsoonFactorRef={monsoonFactorRef}
            timeOfDayRef={timeOfDayRef}
          />
          <TrafficSimulation
            simRegistryRef={simRegistryRef}
            dragStateRef={dragStateRef}
            monsoonFactorRef={monsoonFactorRef}
            nightFactorRef={nightFactorRef}
            onSelectEntity={handleSelectEntity}
          />
          <BirdsAndWires nightFactorRef={nightFactorRef} />
          <MonsoonWeather monsoonFactorRef={monsoonFactorRef} />
          <SpatialAudioRig
            audioEnabled={audioEnabled}
            monsoonFactorRef={monsoonFactorRef}
            onZoneChange={setAudioZone}
          />
          {globeEnabled && <CityGlobe nightFactorRef={nightFactorRef} />}
          <PostProcessingRig
            bloomEnabled={bloomEnabled}
            tiltShiftEnabled={tiltShiftEnabled}
            nightFactorRef={nightFactorRef}
          />
          <CameraRig
            command={cameraCommand}
            simRegistryRef={simRegistryRef}
            onFollowStop={() => setFollowedEntityId(null)}
          />
          <PinProjector pinRefs={pinRefs} />
        </Canvas>
      </div>

      <HudOverlay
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
        selected={selected}
        onClearSelected={() => {
          setSelected(null);
          handleStopFollow();
        }}
        onSelectLandmark={handleSelectLandmark}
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
