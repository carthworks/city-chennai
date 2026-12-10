import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

interface SkyDomeProps {
  nightFactorRef: React.MutableRefObject<number>;
  monsoonFactorRef: React.MutableRefObject<number>;
  timeOfDayRef: React.MutableRefObject<number>;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uNight;
  uniform float uMonsoon;
  uniform float uDusk;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;

  varying vec3 vDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);

    // Map elevation so isometric overview (-0.25..+0.3) and street view both show rich sky gradients
    float h = clamp((dir.y + 0.24) / 0.72, 0.0, 1.0);

    // Day sky palette
    vec3 dayHorizon = vec3(0.86, 0.915, 0.955);
    vec3 dayMid = vec3(0.58, 0.80, 0.95);
    vec3 dayZenith = vec3(0.32, 0.59, 0.87);
    vec3 daySky = mix(dayHorizon, dayMid, smoothstep(0.0, 0.42, h));
    daySky = mix(daySky, dayZenith, smoothstep(0.35, 1.0, h));

    // Dawn / Golden Hour / Dusk coastal glow
    vec3 duskHorizon = vec3(0.96, 0.63, 0.44);
    vec3 duskZenith = vec3(0.24, 0.28, 0.50);
    vec3 duskSky = mix(duskHorizon, duskZenith, smoothstep(0.0, 0.7, h));

    // Night sky palette
    vec3 nightHorizon = vec3(0.11, 0.19, 0.34);
    vec3 nightMid = vec3(0.06, 0.11, 0.23);
    vec3 nightZenith = vec3(0.025, 0.045, 0.105);
    vec3 nightSky = mix(nightHorizon, nightMid, smoothstep(0.0, 0.45, h));
    nightSky = mix(nightSky, nightZenith, smoothstep(0.35, 1.0, h));

    vec3 col = mix(daySky, nightSky, uNight);
    col = mix(col, duskSky, uDusk * 0.65 * (1.0 - uMonsoon * 0.65));

    // Overcast Monsoon tint
    vec3 monsoonDay = mix(vec3(0.54, 0.60, 0.67), vec3(0.36, 0.43, 0.51), smoothstep(0.0, 0.8, h));
    vec3 monsoonNight = mix(vec3(0.06, 0.09, 0.15), vec3(0.03, 0.05, 0.10), smoothstep(0.0, 0.8, h));
    vec3 monsoonSky = mix(monsoonDay, monsoonNight, uNight);
    col = mix(col, monsoonSky, uMonsoon * 0.88);

    // Subtle wispy upper-sky clouds
    vec2 cloudUv = dir.xz / (abs(dir.y) + 0.42) * 1.45 + vec2(uTime * 0.012, uTime * 0.004);
    float cNoise = fbm(cloudUv);
    float cloudMask = smoothstep(0.46, 0.76, cNoise) * smoothstep(0.02, 0.28, h);
    vec3 cloudDay = vec3(1.0, 0.99, 0.96);
    vec3 cloudNight = vec3(0.18, 0.26, 0.42);
    vec3 cloudCol = mix(cloudDay, cloudNight, uNight);
    cloudCol = mix(cloudCol, vec3(0.98, 0.76, 0.62), uDusk * 0.55);
    cloudCol = mix(cloudCol, mix(vec3(0.42, 0.48, 0.56), vec3(0.12, 0.16, 0.24), uNight), uMonsoon);
    col = mix(col, cloudCol, cloudMask * mix(0.52, 0.24, uNight));

    // Atmospheric Sun corona scattering (pairs with the 3D Sun mesh)
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunGlow = pow(sunDot, 28.0) * 0.42 + pow(sunDot, 6.0) * 0.15;
    vec3 sunColor = mix(vec3(1.0, 0.95, 0.82), vec3(1.0, 0.68, 0.38), uDusk * 0.72);
    col += sunColor * sunGlow * (1.0 - smoothstep(0.15, 0.75, uNight)) * (1.0 - uMonsoon * 0.85);

    // Atmospheric Moon halo scattering (pairs with the textured 3D Moon mesh)
    float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
    float moonGlow = pow(moonDot, 48.0) * 0.38 + pow(moonDot, 10.0) * 0.09;
    vec3 moonColor = vec3(0.88, 0.93, 1.0);
    col += moonColor * moonGlow * smoothstep(0.2, 0.85, uNight) * (1.0 - uMonsoon * 0.82);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const CELESTIAL_RADIUS = 250;

/** Computes normalized East -> West solar direction vector along the northern backdrop. */
function computeSunDir(hour: number, out: THREE.Vector3): THREE.Vector3 {
  const prog = THREE.MathUtils.clamp((hour - 5.4) / 13.2, 0, 1);
  const theta = prog * Math.PI;
  const horizonDrop = hour < 5.4 || hour > 18.6 ? -0.18 : 0.0;
  const x = Math.cos(theta) * 0.84;
  const y = Math.sin(theta) * 0.29 + horizonDrop;
  const z = -0.62 - Math.sin(theta) * 0.34;
  return out.set(x, y, z).normalize();
}

/** Computes normalized East -> West lunar direction vector along the nocturnal sky. */
function computeMoonDir(hour: number, out: THREE.Vector3): THREE.Vector3 {
  const nightHours = hour >= 18.4 ? hour - 18.4 : hour < 5.6 ? hour + 5.6 : 0;
  const inNight = hour >= 18.4 || hour < 5.6;
  const prog = THREE.MathUtils.clamp(nightHours / 11.2, 0, 1);
  const theta = prog * Math.PI;
  const horizonDrop = inNight ? 0.0 : -0.2;
  const x = Math.cos(theta) * 0.82;
  const y = Math.sin(theta) * 0.24 + horizonDrop;
  const z = -0.64 - Math.sin(theta) * 0.32;
  return out.set(x, y, z).normalize();
}

/** Generates a soft cratered lunar surface CanvasTexture. */
function createMoonTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(104, 100, 16, 128, 128, 140);
    grad.addColorStop(0, '#fcfdff');
    grad.addColorStop(0.65, '#e8eef8');
    grad.addColorStop(1, '#cdd8ea');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle lunar maria patches
    const maria: [number, number, number, number][] = [
      [88, 92, 34, 0.14],
      [148, 84, 28, 0.12],
      [132, 138, 40, 0.1],
      [78, 152, 22, 0.11],
      [178, 132, 24, 0.13],
    ];
    maria.forEach(([cx, cy, r, a]) => {
      const m = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      m.addColorStop(0, `rgba(110, 128, 156, ${a})`);
      m.addColorStop(1, 'rgba(110, 128, 156, 0)');
      ctx.fillStyle = m;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });

    // Soft crater highlights and rims
    const craters: [number, number, number][] = [
      [105, 164, 10],
      [162, 112, 8],
      [74, 118, 7],
      [142, 62, 6],
      [188, 156, 9],
      [120, 96, 5],
      [64, 78, 6],
    ];
    craters.forEach(([cx, cy, r]) => {
      ctx.strokeStyle = 'rgba(122, 138, 166, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(cx - r * 0.18, cy - r * 0.18, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function SkyDome({
  nightFactorRef,
  monsoonFactorRef,
  timeOfDayRef,
}: SkyDomeProps) {
  const sunGroupRef = useRef<THREE.Group>(null);
  const moonGroupRef = useRef<THREE.Group>(null);
  const sunCoreMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const sunHaloMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const moonCoreMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const moonHaloMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const sunDirVec = useMemo(() => new THREE.Vector3(), []);
  const moonDirVec = useMemo(() => new THREE.Vector3(), []);
  const sunMidColor = useMemo(() => new THREE.Color('#fff7df'), []);
  const sunWarmColor = useMemo(() => new THREE.Color('#ffad66'), []);

  const moonTexture = useMemo(() => createMoonTexture(), []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uNight: { value: 0 },
          uMonsoon: { value: 0 },
          uDusk: { value: 0 },
          uTime: { value: 0 },
          uSunDir: { value: computeSunDir(10.5, new THREE.Vector3()) },
          uMoonDir: { value: computeMoonDir(21.5, new THREE.Vector3()) },
        },
      }),
    []
  );

  useEffect(() => {
    return () => {
      material.dispose();
      moonTexture.dispose();
    };
  }, [material, moonTexture]);

  useFrame(({ clock }) => {
    const nf = nightFactorRef.current;
    const mf = monsoonFactorRef.current;
    const h = ((timeOfDayRef.current % 24) + 24) % 24;
    const dawnGlow = Math.exp(-Math.pow((h - 6.0) / 0.85, 2));
    const duskGlow = Math.exp(-Math.pow((h - 18.0) / 0.85, 2));
    const transitionGlow = Math.sin(nf * Math.PI) * 0.7;
    const duskStrength = Math.max(dawnGlow, duskGlow, transitionGlow);

    computeSunDir(h, sunDirVec);
    computeMoonDir(h, moonDirVec);

    material.uniforms.uNight.value = nf;
    material.uniforms.uMonsoon.value = mf;
    material.uniforms.uDusk.value = duskStrength;
    material.uniforms.uTime.value = clock.getElapsedTime();
    material.uniforms.uSunDir.value.copy(sunDirVec);
    material.uniforms.uMoonDir.value.copy(moonDirVec);

    const cloudDim = 1 - mf * 0.85;

    // Update 3D Sun mesh & glow
    const sunDayMask = 1 - THREE.MathUtils.smoothstep(nf, 0.15, 0.75);
    const sunHorizonMask = THREE.MathUtils.smoothstep(sunDirVec.y, -0.02, 0.09);
    const sunVis = sunDayMask * sunHorizonMask * cloudDim;
    if (sunGroupRef.current) {
      sunGroupRef.current.visible = sunVis > 0.01;
      if (sunGroupRef.current.visible) {
        sunGroupRef.current.position.copy(sunDirVec).multiplyScalar(CELESTIAL_RADIUS);
        if (sunCoreMatRef.current) {
          sunCoreMatRef.current.color
            .copy(sunMidColor)
            .lerp(sunWarmColor, Math.min(1, duskStrength * 0.85));
          sunCoreMatRef.current.opacity = sunVis;
        }
        if (sunHaloMatRef.current) {
          sunHaloMatRef.current.color
            .copy(sunMidColor)
            .lerp(sunWarmColor, Math.min(1, duskStrength * 0.9));
          sunHaloMatRef.current.opacity = 0.28 * sunVis;
        }
      }
    }

    // Update textured 3D Moon mesh & halo
    const moonNightMask = THREE.MathUtils.smoothstep(nf, 0.2, 0.82);
    const moonHorizonMask = THREE.MathUtils.smoothstep(moonDirVec.y, -0.02, 0.08);
    const moonVis = moonNightMask * moonHorizonMask * (1 - mf * 0.82);
    if (moonGroupRef.current) {
      moonGroupRef.current.visible = moonVis > 0.01;
      if (moonGroupRef.current.visible) {
        moonGroupRef.current.position.copy(moonDirVec).multiplyScalar(CELESTIAL_RADIUS);
        if (moonCoreMatRef.current) {
          moonCoreMatRef.current.opacity = moonVis;
        }
        if (moonHaloMatRef.current) {
          moonHaloMatRef.current.opacity = 0.22 * moonVis;
        }
      }
    }
  });

  return (
    <>
      <mesh material={material} renderOrder={-10}>
        <sphereGeometry args={[340, 48, 32]} />
      </mesh>

      {/* Dynamic 3D Sun */}
      <group ref={sunGroupRef} visible={false} renderOrder={-5}>
        <mesh renderOrder={-5}>
          <sphereGeometry args={[10.5, 24, 24]} />
          <meshBasicMaterial
            ref={sunCoreMatRef}
            color="#fff7df"
            transparent
            opacity={1}
            fog={false}
          />
        </mesh>
        <mesh renderOrder={-6}>
          <sphereGeometry args={[19, 24, 24]} />
          <meshBasicMaterial
            ref={sunHaloMatRef}
            color="#ffe5a3"
            transparent
            opacity={0.28}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      </group>

      {/* Dynamic Cratered 3D Moon */}
      <group ref={moonGroupRef} visible={false} renderOrder={-5}>
        <mesh rotation={[0.1, -0.8, 0.08]} renderOrder={-5}>
          <sphereGeometry args={[9.0, 28, 28]} />
          <meshBasicMaterial
            ref={moonCoreMatRef}
            map={moonTexture}
            color="#f5f8ff"
            transparent
            opacity={1}
            fog={false}
          />
        </mesh>
        <mesh renderOrder={-6}>
          <sphereGeometry args={[16.5, 24, 24]} />
          <meshBasicMaterial
            ref={moonHaloMatRef}
            color="#cfe0ff"
            transparent
            opacity={0.22}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      </group>
    </>
  );
}
