import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { AudioZoneName } from '../audio/chennaiSoundscape';
import type {
  CameraCommand,
  DragState,
  LandmarkDef,
  SelectedEntity,
  SimRegistry,
  TimeMode,
} from '../types';
import { CityDiorama } from './CityDiorama';
import { ChennaiLandmarks } from './ChennaiLandmarks';
import { TrafficSimulation } from './TrafficSimulation';
import { BirdsAndWires } from './BirdsAndWires';
import { LightingRig } from './LightingRig';
import { MonsoonWeather } from './MonsoonWeather';
import { OceanWaves } from './OceanWaves';
import { CityGlobe } from './CityGlobe';
import { SpatialAudioRig } from './SpatialAudioRig';
import { PostProcessingRig } from './PostProcessingRig';
import { CameraRig, OVERVIEW_CAMERA_POS } from './CameraRig';
import { PinProjector } from './PinProjector';

export interface ChennaiSceneProps {
  isMobile: boolean;
  timeMode: TimeMode;
  isMonsoon: boolean;
  bloomEnabled: boolean;
  tiltShiftEnabled: boolean;
  globeEnabled: boolean;
  audioEnabled: boolean;
  cameraCommand: CameraCommand | null;
  timeOfDayRef: React.MutableRefObject<number>;
  nightFactorRef: React.MutableRefObject<number>;
  monsoonFactorRef: React.MutableRefObject<number>;
  dragStateRef: React.MutableRefObject<DragState>;
  simRegistryRef: React.MutableRefObject<SimRegistry>;
  pinRefs: React.MutableRefObject<Record<number, HTMLButtonElement | null>>;
  compassArrowRef: React.MutableRefObject<HTMLSpanElement | null>;
  captureFrameRef: React.MutableRefObject<(() => string | null) | null>;
  onClearSelected: () => void;
  onSelectLandmark: (landmark: LandmarkDef) => void;
  onSelectEntity: (entity: SelectedEntity) => void;
  onZoneChange: (zone: AudioZoneName) => void;
  onFollowStop: () => void;
  onUserInteract?: () => void;
  onSceneReady?: () => void;
}

function SceneReadyNotifier({ onReady }: { onReady?: () => void }) {
  const firedRef = useRef(false);
  useFrame(() => {
    if (!firedRef.current) {
      firedRef.current = true;
      onReady?.();
    }
  });
  return null;
}

function FrameCaptureBridge({
  captureFrameRef,
}: {
  captureFrameRef: React.MutableRefObject<(() => string | null) | null>;
}) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    captureFrameRef.current = () => {
      gl.render(scene, camera);
      return gl.domElement.toDataURL('image/png');
    };
    return () => {
      captureFrameRef.current = null;
    };
  }, [gl, scene, camera, captureFrameRef]);
  return null;
}

export default function ChennaiScene({
  isMobile,
  timeMode,
  isMonsoon,
  bloomEnabled,
  tiltShiftEnabled,
  globeEnabled,
  audioEnabled,
  cameraCommand,
  timeOfDayRef,
  nightFactorRef,
  monsoonFactorRef,
  dragStateRef,
  simRegistryRef,
  pinRefs,
  compassArrowRef,
  captureFrameRef,
  onClearSelected,
  onSelectLandmark,
  onSelectEntity,
  onZoneChange,
  onFollowStop,
  onUserInteract,
  onSceneReady,
}: ChennaiSceneProps) {
  // Stage ambient secondary layers across 2 animation frames to avoid one long startup task
  const [extrasReady, setExtrasReady] = useState(false);
  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setExtrasReady(true));
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, []);

  return (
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
          onClearSelected();
        }
      }}
    >
      <LightingRig
        timeOfDayRef={timeOfDayRef}
        timeMode={timeMode}
        isMonsoon={isMonsoon}
        isMobile={isMobile}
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
        onSelectLandmark={onSelectLandmark}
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
        onSelectEntity={onSelectEntity}
      />
      {extrasReady && <BirdsAndWires nightFactorRef={nightFactorRef} />}
      {extrasReady && <MonsoonWeather monsoonFactorRef={monsoonFactorRef} />}
      {extrasReady && (
        <SpatialAudioRig
          audioEnabled={audioEnabled}
          monsoonFactorRef={monsoonFactorRef}
          onZoneChange={onZoneChange}
        />
      )}
      {globeEnabled && <CityGlobe nightFactorRef={nightFactorRef} />}
      {extrasReady && (
        <PostProcessingRig
          bloomEnabled={bloomEnabled}
          tiltShiftEnabled={tiltShiftEnabled}
          isMobile={isMobile}
          nightFactorRef={nightFactorRef}
        />
      )}
      <CameraRig
        command={cameraCommand}
        simRegistryRef={simRegistryRef}
        compassArrowRef={compassArrowRef}
        onFollowStop={onFollowStop}
        onUserInteract={onUserInteract}
      />
      <PinProjector pinRefs={pinRefs} />
      <FrameCaptureBridge captureFrameRef={captureFrameRef} />
      <SceneReadyNotifier onReady={onSceneReady} />
    </Canvas>
  );
}
