import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { InkBox, InkCone, InkCylinder } from './InkPrimitives';

interface OceanWavesProps {
  nightFactorRef: React.MutableRefObject<number>;
  monsoonFactorRef: React.MutableRefObject<number>;
}

const OCEAN_RADIUS = 63.8;

export function getWaveHeight(
  x: number,
  z: number,
  time: number,
  monsoon: number
): number {
  const amp = 1.0 + monsoon * 1.15;
  const w1 = Math.sin(x * 0.24 + z * 0.14 + time * 1.65) * 0.16;
  const w2 = Math.sin(x * -0.18 + z * 0.28 + time * 2.15) * 0.11;
  const w3 = Math.cos(x * 0.36 - z * 0.22 + time * 2.75) * 0.06;

  // Damp gently near island border & outer globe rim
  const dxIsland = Math.max(0, Math.max(-41.9 - x, x - 34.6));
  const dzIsland = Math.max(0, Math.abs(z) - 41.9);
  const distToShore = Math.hypot(dxIsland, dzIsland);
  const shoreMask = Math.min(1, distToShore / 3.2);
  const r = Math.hypot(x, z);
  const rimMask = Math.max(0, Math.min(1, (OCEAN_RADIUS - r) / 3.5));

  return (w1 + w2 + w3) * amp * (0.25 + 0.75 * shoreMask) * rimMask;
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uMonsoon;

  varying vec3 vWorldPos;
  varying float vWaveH;
  varying vec3 vNormalApprox;

  float waveFn(float x, float z, float t, float mf) {
    float amp = 1.0 + mf * 1.15;
    float w1 = sin(x * 0.24 + z * 0.14 + t * 1.65) * 0.16;
    float w2 = sin(x * -0.18 + z * 0.28 + t * 2.15) * 0.11;
    float w3 = cos(x * 0.36 - z * 0.22 + t * 2.75) * 0.06;
    float dxIsland = max(0.0, max(-41.9 - x, x - 34.6));
    float dzIsland = max(0.0, abs(z) - 41.9);
    float shoreMask = clamp(length(vec2(dxIsland, dzIsland)) / 3.2, 0.0, 1.0);
    float r = length(vec2(x, z));
    float rimMask = clamp((63.8 - r) / 3.5, 0.0, 1.0);
    return (w1 + w2 + w3) * amp * (0.25 + 0.75 * shoreMask) * rimMask;
  }

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float h = waveFn(wp.x, wp.z, uTime, uMonsoon);
    float hx = waveFn(wp.x + 0.35, wp.z, uTime, uMonsoon);
    float hz = waveFn(wp.x, wp.z + 0.35, uTime, uMonsoon);

    wp.y += h;
    vWorldPos = wp.xyz;
    vWaveH = h;
    vNormalApprox = normalize(vec3(h - hx, 0.35, h - hz));

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform float uMonsoon;

  varying vec3 vWorldPos;
  varying float vWaveH;
  varying vec3 vNormalApprox;

  void main() {
    float r = length(vWorldPos.xz);
    if (r > 63.8) discard;

    // Carve out solid land slab area (-41.9 .. +34.6, -41.9 .. +41.9)
    if (vWorldPos.x < 34.6 && vWorldPos.x > -41.9 && abs(vWorldPos.z) < 41.9) {
      discard;
    }

    vec3 N = normalize(vNormalApprox);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(mix(vec3(0.45, 0.78, 0.42), vec3(-0.35, 0.72, -0.58), uNight));

    // Base water palette (shallow Marina turquoise -> deeper Bay of Bengal)
    float depthT = clamp((vWorldPos.x - 34.6) / 20.0, 0.0, 1.0);
    vec3 dayShallow = vec3(0.46, 0.79, 0.85);
    vec3 dayDeep = vec3(0.24, 0.56, 0.72);
    vec3 nightShallow = vec3(0.14, 0.30, 0.42);
    vec3 nightDeep = vec3(0.07, 0.16, 0.27);

    vec3 waterCol = mix(
      mix(dayShallow, dayDeep, depthT),
      mix(nightShallow, nightDeep, depthT),
      uNight
    );
    vec3 monsoonTint = mix(vec3(0.27, 0.42, 0.48), vec3(0.08, 0.14, 0.22), uNight);
    waterCol = mix(waterCol, monsoonTint, uMonsoon * 0.65);

    // Diffuse & crisp wave specular glints
    float diff = max(dot(N, L), 0.0);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 36.0) * (1.0 - uMonsoon * 0.65);
    vec3 specCol = mix(vec3(1.0, 0.97, 0.88), vec3(0.75, 0.88, 1.0), uNight);

    waterCol *= (0.72 + 0.38 * diff);
    waterCol += specCol * spec * mix(0.65, 0.5, uNight);

    // Rolling animated surf wave bands advancing westward onto Marina & Elliot's Beach
    float surfWave = sin(vWorldPos.z * 0.42 - uTime * 2.4) * 0.45;
    float inMarinaZ = 1.0 - smoothstep(41.5, 43.2, abs(vWorldPos.z));
    float shoreDist = max(0.0, vWorldPos.x - 34.5);
    float rollingBands = smoothstep(
      0.55,
      0.92,
      sin(shoreDist * 3.8 + uTime * 2.8 + sin(vWorldPos.z * 0.25) * 1.4)
    ) * (1.0 - smoothstep(0.4, 4.8, shoreDist));
    float nearEastShore = (vWorldPos.x >= 34.5)
      ? clamp((1.0 - smoothstep(0.15, 1.85 + surfWave * 0.45, shoreDist)) + rollingBands * 0.85, 0.0, 1.0) * inMarinaZ
      : 0.0;
    float dxIsland = max(0.0, max(-41.9 - vWorldPos.x, vWorldPos.x - 34.6));
    float dzIsland = max(0.0, abs(vWorldPos.z) - 41.9);
    float distToIsland = length(vec2(dxIsland, dzIsland));
    float islandEdgeFoam = (1.0 - smoothstep(0.1, 1.6 + surfWave * 0.35, distToIsland)) * 0.65;
    float crestFoam = smoothstep(0.18, 0.34, vWaveH) * (0.35 + 0.55 * uMonsoon);
    float foam = clamp(max(nearEastShore, islandEdgeFoam) * 0.88 + crestFoam * 0.55, 0.0, 1.0);

    vec3 foamCol = mix(vec3(0.98, 0.97, 0.94), vec3(0.58, 0.68, 0.78), uNight * 0.75);
    vec3 finalCol = mix(waterCol, foamCol, foam * 0.82);

    // Subtle outer rim shading near the brass globe ring
    float rimShade = smoothstep(61.5, 63.8, r);
    finalCol = mix(finalCol, finalCol * 0.72, rimShade);

    gl_FragColor = vec4(finalCol, 0.92);
  }
`;

export function OceanWaves({
  nightFactorRef,
  monsoonFactorRef,
}: OceanWavesProps) {
  const catamaranRef = useRef<THREE.Group>(null);
  const trawlerRef = useRef<THREE.Group>(null);
  const sailboatRef = useRef<THREE.Group>(null);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
          uMonsoon: { value: 0 },
        },
      }),
    []
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const nf = nightFactorRef.current;
    const mf = monsoonFactorRef.current;

    material.uniforms.uTime.value = t;
    material.uniforms.uNight.value = nf;
    material.uniforms.uMonsoon.value = mf;

    // 1. Traditional Catamaran off Marina Beach
    if (catamaranRef.current) {
      const bx = 39.2;
      const bz = 4.0 + Math.sin(t * 0.25) * 2.2;
      const bh = getWaveHeight(bx, bz, t, mf);
      const hx = getWaveHeight(bx + 0.5, bz, t, mf);
      const hz = getWaveHeight(bx, bz + 0.5, t, mf);
      catamaranRef.current.position.set(bx, 0.14 + bh, bz);
      catamaranRef.current.rotation.set((bh - hz) * 0.45, -0.25, (hx - bh) * 0.45);
    }

    // 2. Coastal Fishing Trawler cruising Bay of Bengal
    if (trawlerRef.current) {
      const bx = 46.5 + Math.cos(t * 0.14) * 3.5;
      const bz = ((t * 1.4 + 25) % 58) - 29;
      const bh = getWaveHeight(bx, bz, t, mf);
      const hx = getWaveHeight(bx + 0.5, bz, t, mf);
      const hz = getWaveHeight(bx, bz + 0.5, t, mf);
      trawlerRef.current.position.set(bx, 0.18 + bh, bz);
      trawlerRef.current.rotation.set((bh - hz) * 0.4, 0, (hx - bh) * 0.4);
    }

    // 3. Offshore Sailboat near Elliot's Beach
    if (sailboatRef.current) {
      const bx = 43.0;
      const bz = 24.0 + Math.cos(t * 0.22) * 3.0;
      const bh = getWaveHeight(bx, bz, t, mf);
      const hx = getWaveHeight(bx + 0.5, bz, t, mf);
      const hz = getWaveHeight(bx, bz + 0.5, t, mf);
      sailboatRef.current.position.set(bx, 0.16 + bh, bz);
      sailboatRef.current.rotation.set((bh - hz) * 0.42, 0.35, (hx - bh) * 0.42);
    }
  });

  return (
    <group>
      <mesh
        position={[0, 0.02, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={material}
      >
        <planeGeometry args={[130, 130, 116, 116]} />
      </mesh>

      {/* Catamaran off Marina Beach */}
      <group ref={catamaranRef} position={[39.2, 0.16, 4]}>
        <InkBox args={[0.75, 0.28, 2.2]} position={[0, 0.14, 0]} color={0x9c6b45} />
        <InkCylinder args={[0.04, 0.05, 1.8, 8]} position={[0, 1.0, 0]} color={0x5c4632} />
        <InkCone args={[0.7, 1.4, 3]} position={[0, 1.15, 0.2]} color={0xf5ede0} />
      </group>

      {/* Coastal Fishing Trawler */}
      <group ref={trawlerRef} position={[46.5, 0.18, -10]}>
        <InkBox args={[1.1, 0.42, 2.8]} position={[0, 0.18, 0]} color={0x3e6b89} />
        <InkBox args={[0.8, 0.55, 1.0]} position={[0, 0.62, -0.3]} color={0xf4efe4} />
        <InkCylinder args={[0.08, 0.1, 0.6, 6]} position={[0, 1.05, -0.4]} color={0xc85c44} />
      </group>

      {/* Sailboat off Elliot's Beach */}
      <group ref={sailboatRef} position={[43.0, 0.16, 24]}>
        <InkBox args={[0.8, 0.3, 2.3]} position={[0, 0.14, 0]} color={0xf2ece0} />
        <InkCylinder args={[0.04, 0.05, 2.1, 8]} position={[0, 1.15, 0]} color={0x4a4e57} />
        <InkCone args={[0.78, 1.7, 3]} position={[0, 1.35, 0.18]} color={0xe06d53} />
      </group>
    </group>
  );
}
