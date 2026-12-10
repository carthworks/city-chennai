import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ChennaiSoundscape, type AudioZoneName } from '../audio/chennaiSoundscape';

interface SpatialAudioRigProps {
  audioEnabled: boolean;
  monsoonFactorRef: React.MutableRefObject<number>;
  onZoneChange: (zone: AudioZoneName) => void;
}

export function SpatialAudioRig({
  audioEnabled,
  monsoonFactorRef,
  onZoneChange,
}: SpatialAudioRigProps) {
  const { camera } = useThree();
  const soundscape = useMemo(() => new ChennaiSoundscape(), []);
  const accumRef = useRef(0);
  const lastZoneRef = useRef<AudioZoneName>('Chennai');

  useEffect(() => {
    soundscape.setEnabled(audioEnabled);
  }, [soundscape, audioEnabled]);

  useEffect(() => {
    return () => {
      soundscape.dispose();
    };
  }, [soundscape]);

  useFrame((_, rawDelta) => {
    accumRef.current += rawDelta;
    if (accumRef.current < 0.1) return;
    accumRef.current = 0;

    const zone = soundscape.updateSpatial(
      camera.position,
      monsoonFactorRef.current
    );
    if (zone !== lastZoneRef.current) {
      lastZoneRef.current = zone;
      onZoneChange(zone);
    }
  });

  return null;
}
