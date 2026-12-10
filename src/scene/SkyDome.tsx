import { useEffect, useMemo } from 'react';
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

    // Sun disc & corona (Day, muted during Monsoon)
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunDisc = smoothstep(0.9986, 0.9994, sunDot);
    float sunGlow = pow(sunDot, 22.0) * 0.38 + pow(sunDot, 6.0) * 0.12;
    vec3 sunColor = mix(vec3(1.0, 0.96, 0.84), vec3(1.0, 0.72, 0.45), uDusk * 0.65);
    col += sunColor * (sunDisc * 1.15 + sunGlow) * (1.0 - smoothstep(0.15, 0.75, uNight)) * (1.0 - uMonsoon * 0.85);

    // Moon disc & halo (Night, muted during Monsoon)
    float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
    float moonDisc = smoothstep(0.9990, 0.9995, moonDot);
    float moonGlow = pow(moonDot, 42.0) * 0.35 + pow(moonDot, 10.0) * 0.08;
    vec3 moonColor = vec3(0.90, 0.94, 1.0);
    col += moonColor * (moonDisc * 0.95 + moonGlow) * smoothstep(0.25, 0.9, uNight) * (1.0 - uMonsoon * 0.82);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function SkyDome({
  nightFactorRef,
  monsoonFactorRef,
  timeOfDayRef,
}: SkyDomeProps) {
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
          uSunDir: { value: new THREE.Vector3(-0.08, -0.12, -0.99).normalize() },
          uMoonDir: { value: new THREE.Vector3(-0.76, -0.12, -0.64).normalize() },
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
    const nf = nightFactorRef.current;
    const h = ((timeOfDayRef.current % 24) + 24) % 24;
    const dawnGlow = Math.exp(-Math.pow((h - 6.0) / 0.85, 2));
    const duskGlow = Math.exp(-Math.pow((h - 18.0) / 0.85, 2));
    const transitionGlow = Math.sin(nf * Math.PI) * 0.7;

    material.uniforms.uNight.value = nf;
    material.uniforms.uMonsoon.value = monsoonFactorRef.current;
    material.uniforms.uDusk.value = Math.max(dawnGlow, duskGlow, transitionGlow);
    material.uniforms.uTime.value = clock.getElapsedTime();
  });

  return (
    <mesh material={material} renderOrder={-10}>
      <sphereGeometry args={[340, 48, 32]} />
    </mesh>
  );
}
