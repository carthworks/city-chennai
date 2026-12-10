import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { TimeMode } from '../types';
import { nightMaterials } from './materials';
import { SkyDome } from './SkyDome';

interface LightingRigProps {
  timeOfDayRef: React.MutableRefObject<number>;
  timeMode: TimeMode;
  isMonsoon: boolean;
  nightFactorRef: React.MutableRefObject<number>;
  monsoonFactorRef: React.MutableRefObject<number>;
}

interface AtmosphereKeyframe {
  hour: number;
  bg: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  dirColor: THREE.Color;
  dirIntensity: number;
  hemiIntensity: number;
  nightFactor: number;
  cloudColor: THREE.Color;
}

const KEYFRAMES: AtmosphereKeyframe[] = [
  {
    hour: 0.0,
    bg: new THREE.Color('#0e1526'),
    hemiSky: new THREE.Color('#1c2a4a'),
    hemiGround: new THREE.Color('#0c111e'),
    dirColor: new THREE.Color('#8bb4ff'),
    dirIntensity: 0.56,
    hemiIntensity: 0.42,
    nightFactor: 1.0,
    cloudColor: new THREE.Color('#34415c'),
  },
  {
    hour: 4.75,
    bg: new THREE.Color('#162038'),
    hemiSky: new THREE.Color('#2d3e66'),
    hemiGround: new THREE.Color('#141a2b'),
    dirColor: new THREE.Color('#9ec0ff'),
    dirIntensity: 0.5,
    hemiIntensity: 0.46,
    nightFactor: 0.92,
    cloudColor: new THREE.Color('#445270'),
  },
  {
    hour: 6.0, // Bay of Bengal Dawn
    bg: new THREE.Color('#f4c49c'),
    hemiSky: new THREE.Color('#ffe0bd'),
    hemiGround: new THREE.Color('#b89a7e'),
    dirColor: new THREE.Color('#ffaa6b'),
    dirIntensity: 1.32,
    hemiIntensity: 0.88,
    nightFactor: 0.28,
    cloudColor: new THREE.Color('#ffe3cc'),
  },
  {
    hour: 7.5, // Morning
    bg: new THREE.Color('#dce9f4'),
    hemiSky: new THREE.Color('#fff9ed'),
    hemiGround: new THREE.Color('#c8baa0'),
    dirColor: new THREE.Color('#fff0d1'),
    dirIntensity: 1.72,
    hemiIntensity: 1.02,
    nightFactor: 0.0,
    cloudColor: new THREE.Color('#faf7ef'),
  },
  {
    hour: 12.0, // Midday
    bg: new THREE.Color('#dbe9f5'),
    hemiSky: new THREE.Color('#fffdf7'),
    hemiGround: new THREE.Color('#cfc2a8'),
    dirColor: new THREE.Color('#fff7e6'),
    dirIntensity: 1.92,
    hemiIntensity: 1.12,
    nightFactor: 0.0,
    cloudColor: new THREE.Color('#fcfaf4'),
  },
  {
    hour: 16.25, // Late Afternoon
    bg: new THREE.Color('#e2eaf2'),
    hemiSky: new THREE.Color('#fff3dc'),
    hemiGround: new THREE.Color('#c4b296'),
    dirColor: new THREE.Color('#ffe8bf'),
    dirIntensity: 1.72,
    hemiIntensity: 1.0,
    nightFactor: 0.0,
    cloudColor: new THREE.Color('#faf3e6'),
  },
  {
    hour: 17.75, // Golden Hour
    bg: new THREE.Color('#f0c693'),
    hemiSky: new THREE.Color('#ffd8a6'),
    hemiGround: new THREE.Color('#ad8d6e'),
    dirColor: new THREE.Color('#ff9d52'),
    dirIntensity: 1.48,
    hemiIntensity: 0.86,
    nightFactor: 0.16,
    cloudColor: new THREE.Color('#ffd9ba'),
  },
  {
    hour: 18.75, // Dusk / Blue Hour
    bg: new THREE.Color('#273557'),
    hemiSky: new THREE.Color('#475c8a'),
    hemiGround: new THREE.Color('#1d2438'),
    dirColor: new THREE.Color('#95b2eb'),
    dirIntensity: 0.64,
    hemiIntensity: 0.56,
    nightFactor: 0.8,
    cloudColor: new THREE.Color('#5a6787'),
  },
  {
    hour: 20.0, // Night
    bg: new THREE.Color('#0e1526'),
    hemiSky: new THREE.Color('#1c2a4a'),
    hemiGround: new THREE.Color('#0c111e'),
    dirColor: new THREE.Color('#8bb4ff'),
    dirIntensity: 0.58,
    hemiIntensity: 0.42,
    nightFactor: 1.0,
    cloudColor: new THREE.Color('#34415c'),
  },
  {
    hour: 24.0,
    bg: new THREE.Color('#0e1526'),
    hemiSky: new THREE.Color('#1c2a4a'),
    hemiGround: new THREE.Color('#0c111e'),
    dirColor: new THREE.Color('#8bb4ff'),
    dirIntensity: 0.56,
    hemiIntensity: 0.42,
    nightFactor: 1.0,
    cloudColor: new THREE.Color('#34415c'),
  },
];

const MONSOON_DAY_BG = new THREE.Color('#8997a5');
const MONSOON_NIGHT_BG = new THREE.Color('#0a101d');
const MONSOON_DAY_SKY = new THREE.Color('#a6b4c2');
const MONSOON_NIGHT_SKY = new THREE.Color('#152036');
const MONSOON_DAY_GROUND = new THREE.Color('#747f8a');
const MONSOON_NIGHT_GROUND = new THREE.Color('#090e18');
const MONSOON_DAY_CLOUD = new THREE.Color('#667382');
const MONSOON_NIGHT_CLOUD = new THREE.Color('#232d40');
const LIGHTNING_FLASH_COLOR = new THREE.Color('#dceaff');

export function getChennaiIstHours(): number {
  const now = new Date();
  const utcMinutes =
    now.getUTCHours() * 60 +
    now.getUTCMinutes() +
    now.getUTCSeconds() / 60;
  const istMinutes = (utcMinutes + 330) % 1440;
  return istMinutes / 60;
}

function smoothstep01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function LightingRig({
  timeOfDayRef,
  timeMode,
  isMonsoon,
  nightFactorRef,
  monsoonFactorRef,
}: LightingRigProps) {
  const { scene } = useThree();
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const starsMatRef = useRef<THREE.PointsMaterial>(null);

  const bgColor = useMemo(() => new THREE.Color('#dbe9f5'), []);
  const hemiSky = useMemo(() => new THREE.Color('#fffaf0'), []);
  const hemiGround = useMemo(() => new THREE.Color('#c8baa0'), []);
  const dirColor = useMemo(() => new THREE.Color('#fff4dd'), []);
  const cloudColor = useMemo(() => new THREE.Color('#faf7ef'), []);
  const monsoonBgTarget = useMemo(() => new THREE.Color(), []);
  const monsoonSkyTarget = useMemo(() => new THREE.Color(), []);
  const monsoonGroundTarget = useMemo(() => new THREE.Color(), []);
  const monsoonCloudTarget = useMemo(() => new THREE.Color(), []);

  const nextFlashAtRef = useRef(10);
  const flashIntensityRef = useRef(0);

  // Subtle starfield dome for Night Mode
  const starGeo = useMemo(() => {
    const count = 420;
    const positions = new Float32Array(count * 3);
    let s = 9187;
    const next = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      const r = 230 + next() * 45;
      const theta = next() * Math.PI * 2;
      const phi = (0.14 + next() * 0.48) * Math.PI;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) + 8;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useEffect(() => {
    scene.background = bgColor;
    scene.fog = new THREE.Fog(bgColor.getHex(), 210, 380);
    return () => {
      starGeo.dispose();
    };
  }, [scene, bgColor, starGeo]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const elapsed = clock.getElapsedTime();

    // Advance or sync time of day
    if (timeMode === 'cycle') {
      timeOfDayRef.current = (timeOfDayRef.current + dt * 0.35) % 24;
    } else if (timeMode === 'live') {
      timeOfDayRef.current = getChennaiIstHours();
    }

    const h = ((timeOfDayRef.current % 24) + 24) % 24;

    // Smooth monsoon transition
    const targetMonsoon = isMonsoon ? 1 : 0;
    const curM = monsoonFactorRef.current;
    const nextM = curM + (targetMonsoon - curM) * Math.min(1, dt * 2.4);
    monsoonFactorRef.current =
      Math.abs(targetMonsoon - nextM) < 0.001 ? targetMonsoon : nextM;
    const mf = monsoonFactorRef.current;

    // Interpolate 24h keyframes
    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[KEYFRAMES.length - 1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (h >= KEYFRAMES[i].hour && h <= KEYFRAMES[i + 1].hour) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, k1.hour - k0.hour);
    const alpha = smoothstep01((h - k0.hour) / span);

    bgColor.lerpColors(k0.bg, k1.bg, alpha);
    hemiSky.lerpColors(k0.hemiSky, k1.hemiSky, alpha);
    hemiGround.lerpColors(k0.hemiGround, k1.hemiGround, alpha);
    dirColor.lerpColors(k0.dirColor, k1.dirColor, alpha);
    cloudColor.lerpColors(k0.cloudColor, k1.cloudColor, alpha);

    let dirIntensity = k0.dirIntensity + (k1.dirIntensity - k0.dirIntensity) * alpha;
    let hemiIntensity =
      k0.hemiIntensity + (k1.hemiIntensity - k0.hemiIntensity) * alpha;
    const nf = k0.nightFactor + (k1.nightFactor - k0.nightFactor) * alpha;
    nightFactorRef.current = nf;

    // Sun vs. Moon directional light arc with smooth horizon handoff
    // Sunrise handoff at 5.65, Sunset handoff at 18.45
    const dawnAtten = smoothstep01(Math.abs(h - 5.65) / 0.38);
    const duskAtten = smoothstep01(Math.abs(h - 18.45) / 0.38);
    const handoffFade = Math.min(dawnAtten, duskAtten);
    dirIntensity *= 0.06 + 0.94 * handoffFade;

    const isSunActive = h >= 5.65 && h <= 18.45;
    let lightX = 48;
    let lightY = 66;
    let lightZ = 38;

    if (isSunActive) {
      const sunProg = (h - 5.5) / 13.0;
      const theta = Math.max(0.02, Math.min(Math.PI - 0.02, sunProg * Math.PI));
      lightX = Math.cos(theta) * 82;
      lightY = Math.max(12, Math.sin(theta) * 76);
      lightZ = 24 + Math.sin(theta) * 14;
    } else {
      const nightHours = h > 18.45 ? h - 18.5 : h + 5.5;
      const moonProg = Math.max(0, Math.min(1, nightHours / 11.0));
      const moonTheta = moonProg * Math.PI;
      lightX = Math.cos(moonTheta) * 62;
      lightY = 34 + Math.sin(moonTheta) * 32;
      lightZ = -26;
    }

    // Monsoon overcast mood & occasional sheet-lightning flash
    if (mf > 0.65 && elapsed >= nextFlashAtRef.current) {
      flashIntensityRef.current = 1.0;
      nextFlashAtRef.current = elapsed + 10 + ((elapsed * 7.13) % 8);
    } else if (mf <= 0.2) {
      nextFlashAtRef.current = elapsed + 8;
    }
    flashIntensityRef.current *= Math.exp(-11 * dt);
    if (flashIntensityRef.current < 0.005) flashIntensityRef.current = 0;
    const flash = flashIntensityRef.current * mf;

    if (mf > 0.001) {
      monsoonBgTarget.lerpColors(MONSOON_DAY_BG, MONSOON_NIGHT_BG, nf);
      monsoonSkyTarget.lerpColors(MONSOON_DAY_SKY, MONSOON_NIGHT_SKY, nf);
      monsoonGroundTarget.lerpColors(MONSOON_DAY_GROUND, MONSOON_NIGHT_GROUND, nf);
      monsoonCloudTarget.lerpColors(MONSOON_DAY_CLOUD, MONSOON_NIGHT_CLOUD, nf);

      bgColor.lerp(monsoonBgTarget, mf * 0.85);
      hemiSky.lerp(monsoonSkyTarget, mf * 0.8);
      hemiGround.lerp(monsoonGroundTarget, mf * 0.8);
      cloudColor.lerp(monsoonCloudTarget, mf * 0.92);

      dirIntensity *= 1 - mf * 0.48;
      hemiIntensity *= 1 - mf * 0.14;
    }

    if (flash > 0) {
      bgColor.lerp(LIGHTNING_FLASH_COLOR, flash * 0.28);
      hemiSky.lerp(LIGHTNING_FLASH_COLOR, flash * 0.55);
      dirColor.lerp(LIGHTNING_FLASH_COLOR, flash * 0.7);
      dirIntensity += flash * 1.15;
      hemiIntensity += flash * 0.5;
    }

    scene.background = bgColor;
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(bgColor);
      scene.fog.near = 210 + (140 - 210) * mf;
      scene.fog.far = 380 + (280 - 380) * mf;
    }

    if (dirLightRef.current) {
      dirLightRef.current.color.copy(dirColor);
      dirLightRef.current.intensity = dirIntensity;
      dirLightRef.current.position.set(lightX, lightY, lightZ);
    }

    if (hemiLightRef.current) {
      hemiLightRef.current.color.copy(hemiSky);
      hemiLightRef.current.groundColor.copy(hemiGround);
      hemiLightRef.current.intensity = hemiIntensity;
    }

    if (starsMatRef.current) {
      starsMatRef.current.opacity =
        Math.max(0, (nf - 0.15) / 0.85) * 0.85 * (1 - mf * 0.85);
    }

    nightMaterials.updateEnvironment(nf, mf, cloudColor);
  });

  return (
    <>
      <SkyDome
        nightFactorRef={nightFactorRef}
        monsoonFactorRef={monsoonFactorRef}
        timeOfDayRef={timeOfDayRef}
      />
      <hemisphereLight ref={hemiLightRef} args={['#fffaf0', '#c8baa0', 1.05]} />
      <directionalLight
        ref={dirLightRef}
        position={[48, 66, 38]}
        intensity={1.82}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-58}
        shadow-camera-right={58}
        shadow-camera-top={58}
        shadow-camera-bottom={-58}
        shadow-camera-near={10}
        shadow-camera-far={180}
        shadow-bias={-0.0005}
      />
      <points geometry={starGeo}>
        <pointsMaterial
          ref={starsMatRef}
          color="#eef4ff"
          size={1.25}
          sizeAttenuation
          transparent
          opacity={0}
          depthWrite={false}
          fog={false}
        />
      </points>
    </>
  );
}
