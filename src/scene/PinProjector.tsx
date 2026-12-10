import { useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { CHENNAI_LANDMARKS } from '../data/chennaiLayout';

interface PinProjectorProps {
  pinRefs: React.MutableRefObject<Record<number, HTMLButtonElement | null>>;
}

export function PinProjector({ pinRefs }: PinProjectorProps) {
  const { camera, size } = useThree();
  const vec = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    for (const lm of CHENNAI_LANDMARKS) {
      const el = pinRefs.current[lm.id];
      if (!el) continue;

      vec.set(lm.anchor[0], lm.anchor[1], lm.anchor[2]);
      vec.project(camera);

      // Hide if behind camera or outside clip depth
      if (vec.z > 1 || vec.z < -1) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      const x = (vec.x * 0.5 + 0.5) * size.width;
      const y = (-vec.y * 0.5 + 0.5) * size.height;

      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = '1';
      el.style.pointerEvents = 'auto';
    }
  });

  return null;
}
