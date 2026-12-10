import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

interface MonsoonWeatherProps {
  monsoonFactorRef: React.MutableRefObject<number>;
}

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
}

interface WaterRipple {
  x: number;
  z: number;
  phase: number;
  speed: number;
}

const RAIN_COUNT = 1400;
const RIPPLE_COUNT = 90;
const RAIN_WIND_X = -4.5;
const RAIN_TILT_Z = 0.16;

function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function MonsoonWeather({ monsoonFactorRef }: MonsoonWeatherProps) {
  const rainMeshRef = useRef<THREE.InstancedMesh>(null);
  const rainMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rippleMeshRef = useRef<THREE.InstancedMesh>(null);
  const rippleMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const drops = useMemo<RainDrop[]>(() => {
    const rand = seeded(4242);
    const list: RainDrop[] = [];
    for (let i = 0; i < RAIN_COUNT; i++) {
      const a = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * 52;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const maxH = Math.min(34, Math.sqrt(Math.max(36, 59 * 59 - x * x - z * z)) - 2);
      list.push({
        x,
        y: rand() * maxH,
        z,
        speed: 26 + rand() * 11,
      });
    }
    return list;
  }, []);

  const ripples = useMemo<WaterRipple[]>(() => {
    const rand = seeded(7373);
    const list: WaterRipple[] = [];
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      let x = 0;
      let z = 0;
      const bucket = i % 10;
      if (bucket < 3) {
        // Cooum River (z = -18.5)
        x = -39 + rand() * 72;
        z = -18.5 + (rand() - 0.5) * 2.5;
      } else if (bucket < 6) {
        // Adyar River (z = +18.8)
        x = -39 + rand() * 73;
        z = 18.8 + (rand() - 0.5) * 3.3;
      } else if (bucket < 9) {
        // Bay of Bengal strip (x: 35.2..41.4)
        x = 35.3 + rand() * 6.0;
        z = -39 + rand() * 78;
      } else {
        // Guindy National Park pond (-2.8, 27.5)
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * 1.8;
        x = -2.8 + Math.cos(a) * r;
        z = 27.5 + Math.sin(a) * r;
      }
      list.push({
        x,
        z,
        phase: rand(),
        speed: 0.9 + rand() * 0.7,
      });
    }
    return list;
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((_, rawDelta) => {
    const mf = monsoonFactorRef.current;
    const rainMesh = rainMeshRef.current;
    const rippleMesh = rippleMeshRef.current;

    if (mf < 0.01) {
      if (rainMesh) rainMesh.visible = false;
      if (rippleMesh) rippleMesh.visible = false;
      return;
    }

    const dt = Math.min(rawDelta, 0.05);

    if (rainMesh && rainMatRef.current) {
      rainMesh.visible = true;
      rainMatRef.current.opacity = mf * 0.42;

      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        d.y -= d.speed * dt;
        d.x += RAIN_WIND_X * dt;
        const maxH = Math.min(
          34,
          Math.sqrt(Math.max(36, 59 * 59 - d.x * d.x - d.z * d.z)) - 2
        );
        if (d.y < 0) {
          d.y += maxH;
        }
        if (d.x * d.x + d.z * d.z > 53 * 53) {
          d.x = -d.x * 0.88;
        }

        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, 0, RAIN_TILT_Z);
        dummy.scale.set(1, 0.65 + 0.35 * mf, 1);
        dummy.updateMatrix();
        rainMesh.setMatrixAt(i, dummy.matrix);
      }
      rainMesh.instanceMatrix.needsUpdate = true;
    }

    if (rippleMesh && rippleMatRef.current) {
      rippleMesh.visible = true;
      rippleMatRef.current.opacity = mf * 0.52;

      for (let i = 0; i < ripples.length; i++) {
        const r = ripples[i];
        r.phase = (r.phase + r.speed * dt) % 1;
        const tailFade = r.phase > 0.78 ? (1 - r.phase) / 0.22 : 1;
        const s = (0.3 + r.phase * 2.1) * mf * tailFade;

        dummy.position.set(r.x, 0.065, r.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(s, s, 1);
        dummy.updateMatrix();
        rippleMesh.setMatrixAt(i, dummy.matrix);
      }
      rippleMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh
        ref={rainMeshRef}
        args={[undefined, undefined, RAIN_COUNT]}
        frustumCulled={false}
        visible={false}
      >
        <boxGeometry args={[0.025, 1.35, 0.025]} />
        <meshBasicMaterial
          ref={rainMatRef}
          color="#dce8f5"
          transparent
          opacity={0}
          depthWrite={false}
        />
      </instancedMesh>

      <instancedMesh
        ref={rippleMeshRef}
        args={[undefined, undefined, RIPPLE_COUNT]}
        frustumCulled={false}
        visible={false}
      >
        <ringGeometry args={[0.12, 0.17, 14]} />
        <meshBasicMaterial
          ref={rippleMatRef}
          color="#eef7ff"
          transparent
          opacity={0}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
    </group>
  );
}
