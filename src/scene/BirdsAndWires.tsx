import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { generateDenseCityBuildings } from '../data/chennaiLayout';

interface PoleRunSpec {
  id: string;
  poles: [number, number][];
  poleHeight: number;
  crossHalfSpan: number;
  sag: number;
}

interface PerchedBirdSpec {
  x: number;
  y: number;
  z: number;
  baseYaw: number;
  scale: number;
  colorHex: number;
  phase: number;
  turnSpeed: number;
  onWire: boolean;
}

interface FlyingBirdSpec {
  flock: 'seagull' | 'pigeon' | 'crow';
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  bobAmp: number;
  angularSpeed: number;
  phase: number;
  direction: 1 | -1;
  flapSpeed: number;
  flapPhase: number;
  glideOffset: number;
  scale: number;
  colorHex: number;
}

interface EgretSpec {
  x: number;
  z: number;
  yaw: number;
  scale: number;
  phase: number;
}

interface RiverDuckSpec {
  riverZ: number;
  xStart: number;
  xEnd: number;
  zOffset: number;
  speed: number;
  phase: number;
  scale: number;
  colorHex: number;
}

// Overhead utility corridors placed along sidewalk edges clear of roadways, rivers, and Metro lines.
const POLE_RUNS: PoleRunSpec[] = [
  {
    id: 'mylapore_lane',
    poles: [
      [4.5, 13.0],
      [9.25, 13.0],
      [14.0, 13.0],
      [18.75, 13.0],
      [23.5, 13.0],
    ],
    poleHeight: 2.7,
    crossHalfSpan: 0.24,
    sag: 0.24,
  },
  {
    id: 'tnagar_street',
    poles: [
      [-29.0, 13.0],
      [-24.0, 13.0],
      [-19.0, 13.0],
      [-14.0, 13.0],
    ],
    poleHeight: 2.65,
    crossHalfSpan: 0.22,
    sag: 0.22,
  },
  {
    id: 'marina_promenade',
    poles: [
      [25.6, -11.0],
      [25.6, -5.25],
      [25.6, 0.5],
      [25.6, 6.25],
      [25.6, 12.0],
    ],
    poleHeight: 2.75,
    crossHalfSpan: 0.24,
    sag: 0.25,
  },
  {
    id: 'park_town',
    poles: [
      [-14.0, -22.2],
      [-8.0, -22.2],
      [-2.0, -22.2],
      [4.0, -22.2],
      [10.0, -22.2],
    ],
    poleHeight: 2.7,
    crossHalfSpan: 0.24,
    sag: 0.24,
  },
  {
    id: 'anna_salai_alwarpet',
    poles: [
      [0.25, -11.0],
      [0.25, -5.5],
      [0.25, 0.0],
      [0.25, 5.5],
      [0.25, 11.0],
    ],
    poleHeight: 2.68,
    crossHalfSpan: 0.22,
    sag: 0.22,
  },
];

const SEAGULL_COLORS = [0xf8fafc, 0xf1f5f9, 0xe2e8f0];
const PIGEON_COLORS = [0x94a3b8, 0x64748b, 0xcbd5e1, 0x7c8ea6];
const CROW_COLORS = [0x1e293b, 0x27303f, 0x334155];

function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Builds a swept wing BufferGeometry anchored at shoulder x = 0 extending along side (-1 left, +1 right). */
function createWingGeometry(side: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const sx = side;
  // Two triangles forming a tapered swept bird wing with subtle camber thickness via DoubleSide material.
  const vertices = new Float32Array([
    // Inner wing: root leading -> mid leading -> root trailing
    0.0, 0.01, 0.075,
    sx * 0.21, 0.015, 0.035,
    0.0, 0.0, -0.085,
    // Outer wing: mid leading -> wingtip -> root trailing
    sx * 0.21, 0.015, 0.035,
    sx * 0.42, 0.005, -0.095,
    0.0, 0.0, -0.085,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

function mergeIndexedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    totalVerts += g.getAttribute('position').count;
    totalIndices += g.getIndex() ? g.getIndex()!.count : g.getAttribute('position').count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const idxAttr = g.getIndex();
    for (let i = 0; i < pos.count; i++) {
      const dst = (vOff + i) * 3;
      positions[dst] = pos.getX(i);
      positions[dst + 1] = pos.getY(i);
      positions[dst + 2] = pos.getZ(i);
      if (norm) {
        normals[dst] = norm.getX(i);
        normals[dst + 1] = norm.getY(i);
        normals[dst + 2] = norm.getZ(i);
      }
    }
    if (idxAttr) {
      for (let i = 0; i < idxAttr.count; i++) {
        indices[iOff++] = idxAttr.getX(i) + vOff;
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOff++] = vOff + i;
      }
    }
    vOff += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

/** Builds a fanned tail wedge BufferGeometry behind the bird in local -Z. */
function createTailGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    0.0, 0.01, -0.09,
    -0.075, 0.015, -0.22,
    0.075, 0.015, -0.22,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

interface BirdsAndWiresProps {
  nightFactorRef: React.MutableRefObject<number>;
}

export const BirdsAndWires: React.FC<BirdsAndWiresProps> = ({ nightFactorRef }) => {
  const poleMeshRef = useRef<THREE.InstancedMesh>(null);
  const crossarmMeshRef = useRef<THREE.InstancedMesh>(null);
  const perchedBodyRef = useRef<THREE.InstancedMesh>(null);
  const perchedHeadRef = useRef<THREE.InstancedMesh>(null);
  const perchedBeakRef = useRef<THREE.InstancedMesh>(null);
  const flyBodyRef = useRef<THREE.InstancedMesh>(null);
  const flyLeftWingRef = useRef<THREE.InstancedMesh>(null);
  const flyRightWingRef = useRef<THREE.InstancedMesh>(null);
  const flyTailRef = useRef<THREE.InstancedMesh>(null);

  const egretBodyRef = useRef<THREE.InstancedMesh>(null);
  const egretNeckRef = useRef<THREE.InstancedMesh>(null);
  const egretLegsRef = useRef<THREE.InstancedMesh>(null);
  const egretBeakRef = useRef<THREE.InstancedMesh>(null);

  const duckBodyRef = useRef<THREE.InstancedMesh>(null);
  const duckHeadRef = useRef<THREE.InstancedMesh>(null);
  const duckBeakRef = useRef<THREE.InstancedMesh>(null);

  const {
    poles,
    mergedWireGeo,
    perchedBirds,
    flyingBirds,
    egrets,
    riverDucks,
  } = useMemo(() => {
    const poleList: { x: number; z: number; h: number; yaw: number; crossHalf: number }[] = [];
    const curves: THREE.CatmullRomCurve3[] = [];
    const wireGeos: THREE.TubeGeometry[] = [];
    const perched: PerchedBirdSpec[] = [];

    // 1. Utility poles + twin sagging catenary wires
    POLE_RUNS.forEach((run) => {
      for (let i = 0; i < run.poles.length; i++) {
        const [px, pz] = run.poles[i];
        const next = run.poles[Math.min(i + 1, run.poles.length - 1)];
        const prev = run.poles[Math.max(i - 1, 0)];
        const dx = next[0] - prev[0];
        const dz = next[1] - prev[1];
        const yaw = Math.atan2(dx, dz); // +Z aligned along corridor
        poleList.push({
          x: px,
          z: pz,
          h: run.poleHeight,
          yaw,
          crossHalf: run.crossHalfSpan,
        });

        if (i < run.poles.length - 1) {
          const [nx, nz] = run.poles[i + 1];
          const segDx = nx - px;
          const segDz = nz - pz;
          const segLen = Math.hypot(segDx, segDz) || 1;
          // Perpendicular unit vector for twin wire offset
          const perpX = -segDz / segLen;
          const perpZ = segDx / segLen;
          const yTop = run.poleHeight - 0.14;

          for (const side of [-1, 1] as const) {
            const offX = perpX * run.crossHalfSpan * side;
            const offZ = perpZ * run.crossHalfSpan * side;
            const pts: THREE.Vector3[] = [];
            for (let s = 0; s <= 4; s++) {
              const t = s / 4;
              const wx = px + segDx * t + offX;
              const wz = pz + segDz * t + offZ;
              const wy = yTop - 4 * run.sag * t * (1 - t);
              pts.push(new THREE.Vector3(wx, wy, wz));
            }
            const curve = new THREE.CatmullRomCurve3(pts);
            curves.push(curve);
            wireGeos.push(new THREE.TubeGeometry(curve, 16, 0.018, 5, false));
          }
        }
      }
    });

    // 2. Perched birds along sagging wire spans (~44 birds)
    curves.forEach((curve, curveIdx) => {
      const countOnSpan = hash01(curveIdx * 7.3 + 1.1) > 0.45 ? 2 : 1;
      for (let k = 0; k < countOnSpan; k++) {
        if (perched.length >= 44) break;
        const r = hash01(curveIdx * 19.7 + k * 5.3);
        const t = 0.16 + r * 0.68;
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const wireAngle = Math.atan2(tan.x, tan.z);
        const facingSign = hash01(curveIdx * 11.1 + k * 3.7) > 0.5 ? 1 : -1;
        const isCoast = pt.x > 20;
        const palette = isCoast ? SEAGULL_COLORS : PIGEON_COLORS.concat(CROW_COLORS);
        const colorHex = palette[Math.floor(hash01(curveIdx * 23.9 + k) * palette.length)];

        perched.push({
          x: pt.x,
          y: pt.y + 0.068,
          z: pt.z,
          baseYaw: wireAngle + facingSign * (Math.PI * 0.5) + (r - 0.5) * 0.4,
          scale: isCoast ? 0.95 + r * 0.2 : 0.8 + r * 0.22,
          colorHex,
          phase: hash01(curveIdx * 31.4 + k) * Math.PI * 2,
          turnSpeed: 0.7 + hash01(curveIdx * 13.7 + k) * 0.8,
          onWire: true,
        });
      }
    });

    // 3. Perched birds on building rooftops & iconic ledges (~42 birds)
    const buildings = generateDenseCityBuildings();
    const step = Math.max(1, Math.floor(buildings.length / 36));
    let rooftopCount = 0;
    for (let i = 0; i < buildings.length && rooftopCount < 36; i += step) {
      const b = buildings[i];
      const seed = i * 17.3 + b.x * 3.1 + b.z * 2.7;
      const edgeX = (hash01(seed + 1) > 0.5 ? 1 : -1) * (b.w * 0.36);
      const edgeZ = (hash01(seed + 2) > 0.5 ? 1 : -1) * (b.d * 0.36);
      const roofY = b.h + (b.hasTerracottaRoof ? 0.22 : 0.12) + 0.065;
      const isCoast = b.x > 16;
      const palette = isCoast ? SEAGULL_COLORS : PIGEON_COLORS.concat(CROW_COLORS);
      const colorHex = palette[Math.floor(hash01(seed + 3) * palette.length)];

      perched.push({
        x: b.x + edgeX,
        y: roofY,
        z: b.z + edgeZ,
        baseYaw: hash01(seed + 4) * Math.PI * 2,
        scale: isCoast ? 1.0 : 0.82 + hash01(seed + 5) * 0.25,
        colorHex,
        phase: hash01(seed + 6) * Math.PI * 2,
        turnSpeed: 0.6 + hash01(seed + 7) * 0.9,
        onWire: false,
      });
      rooftopCount++;
    }

    // Landmark ledges: Kapaleeshwarar wall, Napier Bridge arch crown, Chennai Central eaves
    const landmarkPerches: [number, number, number, number[]][] = [
      [10.2, 2.35, 3.2, PIGEON_COLORS],
      [13.4, 2.35, 3.2, PIGEON_COLORS],
      [27.0, 2.95, -18.5, SEAGULL_COLORS],
      [29.8, 2.95, -18.5, SEAGULL_COLORS],
      [6.4, 4.15, -27.2, CROW_COLORS],
      [9.2, 4.15, -27.2, PIGEON_COLORS],
    ];
    landmarkPerches.forEach(([lx, ly, lz, pal], idx) => {
      perched.push({
        x: lx,
        y: ly,
        z: lz,
        baseYaw: hash01(idx * 9.1 + 40) * Math.PI * 2,
        scale: 0.96,
        colorHex: pal[idx % pal.length],
        phase: idx * 1.3,
        turnSpeed: 0.85,
        onWire: false,
      });
    });

    // 4. Flying flocks (48 birds safely inside R=65 Glass Globe, r < 52)
    const flyers: FlyingBirdSpec[] = [];

    // Flock A: 18 Marina Beach & Santhome seagulls
    for (let i = 0; i < 18; i++) {
      const s = i * 13.7 + 5.1;
      flyers.push({
        flock: 'seagull',
        centerX: 25.5 + (hash01(s + 1) - 0.5) * 6,
        centerZ: 1.5 + (hash01(s + 2) - 0.5) * 10,
        radiusX: 7 + hash01(s + 3) * 8,
        radiusZ: 12 + hash01(s + 4) * 11,
        baseY: 10.5 + hash01(s + 5) * 7.5,
        bobAmp: 0.55 + hash01(s + 6) * 0.45,
        angularSpeed: 0.18 + hash01(s + 7) * 0.11,
        phase: hash01(s + 8) * Math.PI * 2,
        direction: 1,
        flapSpeed: 7.8 + hash01(s + 9) * 2.2,
        flapPhase: hash01(s + 10) * Math.PI * 2,
        glideOffset: hash01(s + 11) * Math.PI * 2,
        scale: 1.05 + hash01(s + 12) * 0.25,
        colorHex: SEAGULL_COLORS[i % SEAGULL_COLORS.length],
      });
    }

    // Flock B: 16 Mylapore & Chennai Central pigeons
    for (let i = 0; i < 16; i++) {
      const s = i * 17.9 + 102.3;
      flyers.push({
        flock: 'pigeon',
        centerX: 6.0 + (hash01(s + 1) - 0.5) * 8,
        centerZ: -7.0 + (hash01(s + 2) - 0.5) * 12,
        radiusX: 8 + hash01(s + 3) * 7,
        radiusZ: 9 + hash01(s + 4) * 9,
        baseY: 9.0 + hash01(s + 5) * 6.5,
        bobAmp: 0.4 + hash01(s + 6) * 0.35,
        angularSpeed: 0.24 + hash01(s + 7) * 0.14,
        phase: hash01(s + 8) * Math.PI * 2,
        direction: -1,
        flapSpeed: 10.2 + hash01(s + 9) * 2.4,
        flapPhase: hash01(s + 10) * Math.PI * 2,
        glideOffset: hash01(s + 11) * Math.PI * 2,
        scale: 0.88 + hash01(s + 12) * 0.18,
        colorHex: PIGEON_COLORS[i % PIGEON_COLORS.length],
      });
    }

    // Flock C: 14 Guindy Park & Adyar crows/swifts
    for (let i = 0; i < 14; i++) {
      const s = i * 21.1 + 211.9;
      flyers.push({
        flock: 'crow',
        centerX: -12.0 + (hash01(s + 1) - 0.5) * 9,
        centerZ: 12.0 + (hash01(s + 2) - 0.5) * 9,
        radiusX: 10 + hash01(s + 3) * 8,
        radiusZ: 9 + hash01(s + 4) * 9,
        baseY: 13.0 + hash01(s + 5) * 8.0,
        bobAmp: 0.65 + hash01(s + 6) * 0.45,
        angularSpeed: 0.2 + hash01(s + 7) * 0.12,
        phase: hash01(s + 8) * Math.PI * 2,
        direction: 1,
        flapSpeed: 8.6 + hash01(s + 9) * 2.0,
        flapPhase: hash01(s + 10) * Math.PI * 2,
        glideOffset: hash01(s + 11) * Math.PI * 2,
        scale: 0.95 + hash01(s + 12) * 0.22,
        colorHex: CROW_COLORS[i % CROW_COLORS.length],
      });
    }

    // 5. White wading Egrets / Herons along Cooum, Adyar & Guindy Park pond (16 birds)
    const egretList: EgretSpec[] = [
      // Cooum banks (z = -18.5 ± 1.38, clear of bridges)
      { x: -33.2, z: -17.15, yaw: 3.0, scale: 1.0, phase: 0.4 },
      { x: -21.5, z: -19.85, yaw: 0.2, scale: 0.94, phase: 1.7 },
      { x: -8.6, z: -17.12, yaw: 2.9, scale: 1.05, phase: 2.8 },
      { x: 4.2, z: -19.86, yaw: 0.3, scale: 0.98, phase: 3.9 },
      { x: 16.0, z: -17.15, yaw: 3.1, scale: 1.02, phase: 5.1 },
      { x: 28.4, z: -19.82, yaw: -0.2, scale: 0.96, phase: 0.9 },
      // Adyar banks (z = 18.8 ± 1.76, clear of bridges)
      { x: -33.8, z: 17.05, yaw: 0.15, scale: 1.04, phase: 1.2 },
      { x: -21.2, z: 20.55, yaw: 3.15, scale: 0.96, phase: 2.3 },
      { x: -7.5, z: 17.06, yaw: -0.1, scale: 1.08, phase: 3.4 },
      { x: 2.8, z: 20.54, yaw: 2.95, scale: 1.0, phase: 4.5 },
      { x: 15.8, z: 17.05, yaw: 0.25, scale: 1.02, phase: 5.6 },
      { x: 28.8, z: 20.56, yaw: 3.05, scale: 0.95, phase: 0.7 },
      { x: 31.2, z: 16.85, yaw: -0.35, scale: 1.05, phase: 1.9 },
      // Guindy Park forest pond shoreline
      { x: 1.15, z: 27.6, yaw: 1.4, scale: 0.92, phase: 2.7 },
      { x: 2.1, z: 28.5, yaw: -1.6, scale: 0.98, phase: 4.1 },
      { x: 1.55, z: 29.2, yaw: 3.1, scale: 0.95, phase: 5.4 },
    ];

    // 6. Swimming River Ducks / Waterfowl gliding along open river bays (18 ducks)
    const duckPalette = [0x8c6239, 0x6f4e37, 0xd8d2c5, 0x4b5d44, 0x9e7447];
    const duckSpans: { riverZ: number; xMin: number; xMax: number; count: number }[] = [
      { riverZ: -18.5, xMin: -23.6, xMax: -18.4, count: 3 },
      { riverZ: -18.5, xMin: -12.4, xMax: -4.6, count: 3 },
      { riverZ: -18.5, xMin: 1.6, xMax: 7.4, count: 3 },
      { riverZ: 18.8, xMin: -11.5, xMax: 6.5, count: 5 },
      { riverZ: 18.8, xMin: 13.8, xMax: 20.5, count: 4 },
    ];
    const duckList: RiverDuckSpec[] = [];
    let dIdx = 0;
    duckSpans.forEach((span) => {
      for (let k = 0; k < span.count; k++) {
        const s = dIdx * 9.7 + 3.2;
        const frac = (k + 0.5) / span.count;
        const midX = THREE.MathUtils.lerp(span.xMin, span.xMax, frac);
        const halfSwim = Math.min(1.8, (span.xMax - span.xMin) * 0.28);
        duckList.push({
          riverZ: span.riverZ,
          xStart: midX - halfSwim,
          xEnd: midX + halfSwim,
          zOffset: ((dIdx % 3) - 1) * 0.42,
          speed: 0.22 + hash01(s) * 0.14,
          phase: hash01(s + 1) * Math.PI * 2,
          scale: 0.88 + hash01(s + 2) * 0.22,
          colorHex: duckPalette[dIdx % duckPalette.length],
        });
        dIdx++;
      }
    });

    const combinedWireGeo = mergeIndexedGeometries(wireGeos);
    wireGeos.forEach((g) => g.dispose());

    return {
      poles: poleList,
      mergedWireGeo: combinedWireGeo,
      perchedBirds: perched,
      flyingBirds: flyers,
      egrets: egretList,
      riverDucks: duckList,
    };
  }, []);

  const flyBodyGeo = useMemo(() => {
    const geo = new THREE.CapsuleGeometry(0.052, 0.15, 4, 8);
    geo.rotateX(Math.PI / 2);
    return geo;
  }, []);
  const leftWingGeo = useMemo(() => createWingGeometry(-1), []);
  const rightWingGeo = useMemo(() => createWingGeometry(1), []);
  const tailGeo = useMemo(() => createTailGeometry(), []);

  // Dispose procedural wire, body, wing & tail geometries on unmount
  useEffect(() => {
    return () => {
      mergedWireGeo.dispose();
      flyBodyGeo.dispose();
      leftWingGeo.dispose();
      rightWingGeo.dispose();
      tailGeo.dispose();
    };
  }, [mergedWireGeo, flyBodyGeo, leftWingGeo, rightWingGeo, tailGeo]);

  // Populate static pole & crossarm instances + perched bird colors
  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (poleMeshRef.current && crossarmMeshRef.current) {
      poles.forEach((p, idx) => {
        dummy.position.set(p.x, p.h * 0.5, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, p.h, 1);
        dummy.updateMatrix();
        poleMeshRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, p.h - 0.14, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(p.crossHalf * 2.25, 1, 1);
        dummy.updateMatrix();
        crossarmMeshRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      poleMeshRef.current.instanceMatrix.needsUpdate = true;
      crossarmMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    const tmpColor = new THREE.Color();
    if (perchedBodyRef.current && perchedHeadRef.current) {
      perchedBirds.forEach((b, idx) => {
        tmpColor.setHex(b.colorHex);
        perchedBodyRef.current!.setColorAt(idx, tmpColor);
        perchedHeadRef.current!.setColorAt(idx, tmpColor);
      });
      if (perchedBodyRef.current.instanceColor) {
        perchedBodyRef.current.instanceColor.needsUpdate = true;
      }
      if (perchedHeadRef.current.instanceColor) {
        perchedHeadRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (flyBodyRef.current && flyLeftWingRef.current && flyRightWingRef.current) {
      flyingBirds.forEach((f, idx) => {
        tmpColor.setHex(f.colorHex);
        flyBodyRef.current!.setColorAt(idx, tmpColor);
        flyLeftWingRef.current!.setColorAt(idx, tmpColor);
        flyRightWingRef.current!.setColorAt(idx, tmpColor);
        flyTailRef.current?.setColorAt(idx, tmpColor);
      });
      if (flyBodyRef.current.instanceColor) flyBodyRef.current.instanceColor.needsUpdate = true;
      if (flyLeftWingRef.current.instanceColor) flyLeftWingRef.current.instanceColor.needsUpdate = true;
      if (flyRightWingRef.current.instanceColor) flyRightWingRef.current.instanceColor.needsUpdate = true;
      if (flyTailRef.current?.instanceColor) flyTailRef.current.instanceColor.needsUpdate = true;
    }

    if (duckBodyRef.current && duckHeadRef.current) {
      riverDucks.forEach((d, idx) => {
        tmpColor.setHex(d.colorHex);
        duckBodyRef.current!.setColorAt(idx, tmpColor);
        duckHeadRef.current!.setColorAt(
          idx,
          idx % 3 === 0 ? new THREE.Color(0x1f6b47) : tmpColor
        );
      });
      if (duckBodyRef.current.instanceColor) duckBodyRef.current.instanceColor.needsUpdate = true;
      if (duckHeadRef.current.instanceColor) duckHeadRef.current.instanceColor.needsUpdate = true;
    }
  }, [poles, perchedBirds, flyingBirds, riverDucks]);

  const bodyDummy = useMemo(() => new THREE.Object3D(), []);
  const headDummy = useMemo(() => new THREE.Object3D(), []);
  const localFlap = useMemo(() => new THREE.Matrix4(), []);
  const wingMatrix = useMemo(() => new THREE.Matrix4(), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const night = nightFactorRef.current;

    // Perched wire/rooftop birds settle quietly as night falls
    const wakefulness = Math.max(0.08, 1 - night * 0.92);
    const hopFactor = Math.max(0, 1 - night * 1.3);

    // Animate perched birds: subtle head look-around and occasional tiny hop
    if (perchedBodyRef.current && perchedHeadRef.current) {
      for (let i = 0; i < perchedBirds.length; i++) {
        const b = perchedBirds[i];
        const hopPulse = Math.max(0, Math.sin(t * 1.4 + b.phase * 3.1) - 0.92) * 12.5;
        const hopY = Math.sin(hopPulse * Math.PI) * (b.onWire ? 0.028 : 0.045) * hopFactor;
        const swayRoll = b.onWire ? Math.sin(t * 1.9 + b.phase) * 0.045 * wakefulness : 0;

        bodyDummy.position.set(b.x, b.y + hopY, b.z);
        bodyDummy.rotation.set(0.18, b.baseYaw, swayRoll, 'YXZ');
        bodyDummy.scale.set(b.scale * 0.72, b.scale * 0.65, b.scale * 1.35);
        bodyDummy.updateMatrix();
        perchedBodyRef.current.setMatrixAt(i, bodyDummy.matrix);

        // Head slightly forward & upward with gentle scanning yaw
        const lookYaw = b.baseYaw + Math.sin(t * b.turnSpeed + b.phase) * 0.48 * wakefulness;
        const forward = 0.085 * b.scale;
        const headX = b.x + Math.sin(b.baseYaw) * forward;
        const headY = b.y + hopY + 0.075 * b.scale;
        const headZ = b.z + Math.cos(b.baseYaw) * forward;
        headDummy.position.set(headX, headY, headZ);
        headDummy.rotation.set(0, lookYaw, 0);
        headDummy.scale.setScalar(b.scale);
        headDummy.updateMatrix();
        perchedHeadRef.current.setMatrixAt(i, headDummy.matrix);

        if (perchedBeakRef.current) {
          const beakFwd = 0.052 * b.scale;
          headDummy.position.set(
            headX + Math.sin(lookYaw) * beakFwd,
            headY - 0.004 * b.scale,
            headZ + Math.cos(lookYaw) * beakFwd
          );
          headDummy.rotation.set(Math.PI / 2, lookYaw, 0);
          headDummy.scale.setScalar(b.scale);
          headDummy.updateMatrix();
          perchedBeakRef.current.setMatrixAt(i, headDummy.matrix);
        }
      }
      perchedBodyRef.current.instanceMatrix.needsUpdate = true;
      perchedHeadRef.current.instanceMatrix.needsUpdate = true;
      if (perchedBeakRef.current) perchedBeakRef.current.instanceMatrix.needsUpdate = true;
    }

    // Animate wading egrets along Cooum, Adyar & Guindy Park pond
    if (egretBodyRef.current && egretNeckRef.current && egretLegsRef.current && egretBeakRef.current) {
      for (let i = 0; i < egrets.length; i++) {
        const e = egrets[i];
        const dip = Math.max(0, Math.sin(t * 1.15 + e.phase) - 0.65) * 2.85 * wakefulness;
        const neckPitch = 0.14 + dip * 0.65;

        headDummy.position.set(e.x, 0.16 * e.scale, e.z);
        headDummy.rotation.set(0, e.yaw, 0);
        headDummy.scale.setScalar(e.scale);
        headDummy.updateMatrix();
        egretLegsRef.current.setMatrixAt(i, headDummy.matrix);

        bodyDummy.position.set(e.x, 0.29 * e.scale, e.z);
        bodyDummy.rotation.set(dip * 0.15, e.yaw, 0, 'YXZ');
        bodyDummy.scale.set(e.scale * 0.78, e.scale * 0.65, e.scale * 1.38);
        bodyDummy.updateMatrix();
        egretBodyRef.current.setMatrixAt(i, bodyDummy.matrix);

        const sinY = Math.sin(e.yaw);
        const cosY = Math.cos(e.yaw);
        const neckX = e.x + sinY * 0.08 * e.scale;
        const neckY = (0.41 - dip * 0.06) * e.scale;
        const neckZ = e.z + cosY * 0.08 * e.scale;
        headDummy.position.set(neckX, neckY, neckZ);
        headDummy.rotation.set(neckPitch, e.yaw, 0, 'YXZ');
        headDummy.scale.setScalar(e.scale);
        headDummy.updateMatrix();
        egretNeckRef.current.setMatrixAt(i, headDummy.matrix);

        const tipOffset = (0.11 + dip * 0.09) * e.scale;
        const tipY = (0.51 - dip * 0.18) * e.scale;
        headDummy.position.set(
          neckX + sinY * tipOffset,
          tipY,
          neckZ + cosY * tipOffset
        );
        headDummy.rotation.set(Math.PI / 2 + neckPitch * 0.4, e.yaw, 0, 'YXZ');
        headDummy.scale.setScalar(e.scale);
        headDummy.updateMatrix();
        egretBeakRef.current.setMatrixAt(i, headDummy.matrix);
      }
      egretLegsRef.current.instanceMatrix.needsUpdate = true;
      egretBodyRef.current.instanceMatrix.needsUpdate = true;
      egretNeckRef.current.instanceMatrix.needsUpdate = true;
      egretBeakRef.current.instanceMatrix.needsUpdate = true;
    }

    // Animate river ducks swimming gently along Cooum & Adyar waters
    if (duckBodyRef.current && duckHeadRef.current && duckBeakRef.current) {
      const swimTime = t * (0.45 + 0.55 * wakefulness);
      for (let i = 0; i < riverDucks.length; i++) {
        const d = riverDucks[i];
        const wave = Math.sin(swimTime * d.speed + d.phase);
        const vel = Math.cos(swimTime * d.speed + d.phase);
        const dxPos = THREE.MathUtils.lerp(d.xStart, d.xEnd, wave * 0.5 + 0.5);
        const dzPos = d.riverZ + d.zOffset + Math.sin(t * 0.7 + d.phase) * 0.08;
        const bobY = 0.072 + Math.sin(t * 2.6 + d.phase) * 0.008;
        const duckYaw = vel >= 0 ? Math.PI / 2 : -Math.PI / 2;

        bodyDummy.position.set(dxPos, bobY, dzPos);
        bodyDummy.rotation.set(0, duckYaw, Math.sin(t * 2.2 + d.phase) * 0.04, 'YXZ');
        bodyDummy.scale.set(d.scale * 0.85, d.scale * 0.65, d.scale * 1.45);
        bodyDummy.updateMatrix();
        duckBodyRef.current.setMatrixAt(i, bodyDummy.matrix);

        const fwd = 0.095 * d.scale;
        const hx = dxPos + Math.sin(duckYaw) * fwd;
        const hy = bobY + 0.072 * d.scale;
        const hz = dzPos + Math.cos(duckYaw) * fwd;
        headDummy.position.set(hx, hy, hz);
        headDummy.rotation.set(0, duckYaw, 0);
        headDummy.scale.setScalar(d.scale);
        headDummy.updateMatrix();
        duckHeadRef.current.setMatrixAt(i, headDummy.matrix);

        const bfwd = 0.055 * d.scale;
        headDummy.position.set(hx + Math.sin(duckYaw) * bfwd, hy - 0.006 * d.scale, hz + Math.cos(duckYaw) * bfwd);
        headDummy.rotation.set(Math.PI / 2, duckYaw, 0);
        headDummy.scale.setScalar(d.scale);
        headDummy.updateMatrix();
        duckBeakRef.current.setMatrixAt(i, headDummy.matrix);
      }
      duckBodyRef.current.instanceMatrix.needsUpdate = true;
      duckHeadRef.current.instanceMatrix.needsUpdate = true;
      duckBeakRef.current.instanceMatrix.needsUpdate = true;
    }

    // Flying flocks smoothly descend & roost at dusk; hidden completely at night
    const duskT = THREE.MathUtils.clamp((night - 0.35) / 0.37, 0, 1);
    const flyFactor = 1 - duskT * duskT * (3 - 2 * duskT);
    const flyingVisible = flyFactor > 0.01;

    if (flyBodyRef.current && flyLeftWingRef.current && flyRightWingRef.current) {
      flyBodyRef.current.visible = flyingVisible;
      flyLeftWingRef.current.visible = flyingVisible;
      flyRightWingRef.current.visible = flyingVisible;
      if (flyTailRef.current) flyTailRef.current.visible = flyingVisible;

      if (flyingVisible) {
        for (let i = 0; i < flyingBirds.length; i++) {
          const f = flyingBirds[i];
          const angle = f.phase + t * f.angularSpeed * f.direction;
          const x = f.centerX + Math.cos(angle) * f.radiusX;
          const z = f.centerZ + Math.sin(angle) * f.radiusZ;
          const y =
            f.baseY - (1 - flyFactor) * 4.5 + Math.sin(t * 0.95 + f.phase) * f.bobAmp;

          // Instantaneous velocity vector for smooth heading & gentle bank into turns
          const vx = -Math.sin(angle) * f.radiusX * f.direction;
          const vz = Math.cos(angle) * f.radiusZ * f.direction;
          const vy = Math.cos(t * 0.95 + f.phase) * f.bobAmp * 0.95;
          const yaw = Math.atan2(vx, vz);
          const horizSpeed = Math.hypot(vx, vz) || 1;
          const pitch = -Math.atan2(vy * 0.35, horizSpeed);
          const bank = -f.direction * 0.22;

          // Alternate active flapping bursts with natural soaring glides
          const glideEnvelope = 0.22 + 0.78 * Math.max(0, Math.sin(t * 0.65 + f.glideOffset));
          const flapAngle =
            Math.sin(t * f.flapSpeed + f.flapPhase) * (0.58 * glideEnvelope) + 0.08;

          bodyDummy.position.set(x, y, z);
          bodyDummy.rotation.set(pitch, yaw, bank, 'YXZ');
          bodyDummy.scale.setScalar(f.scale * flyFactor);
          bodyDummy.updateMatrix();
          flyBodyRef.current.setMatrixAt(i, bodyDummy.matrix);

          // Attach wings directly in the bird's local shoulder space (zero drift/detachment)
          localFlap.makeRotationZ(-flapAngle);
          wingMatrix.copy(bodyDummy.matrix).multiply(localFlap);
          flyLeftWingRef.current.setMatrixAt(i, wingMatrix);

          localFlap.makeRotationZ(flapAngle);
          wingMatrix.copy(bodyDummy.matrix).multiply(localFlap);
          flyRightWingRef.current.setMatrixAt(i, wingMatrix);

          flyTailRef.current?.setMatrixAt(i, bodyDummy.matrix);
        }
        flyBodyRef.current.instanceMatrix.needsUpdate = true;
        flyLeftWingRef.current.instanceMatrix.needsUpdate = true;
        flyRightWingRef.current.instanceMatrix.needsUpdate = true;
        if (flyTailRef.current) flyTailRef.current.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group>
      {/* Overhead concrete utility poles */}
      <instancedMesh ref={poleMeshRef} args={[undefined, undefined, poles.length]} castShadow receiveShadow>
        <cylinderGeometry args={[0.042, 0.058, 1, 8]} />
        <meshStandardMaterial color="#64748b" roughness={0.85} metalness={0.1} />
      </instancedMesh>

      {/* Pole crossarms */}
      <instancedMesh ref={crossarmMeshRef} args={[undefined, undefined, poles.length]} castShadow>
        <boxGeometry args={[1, 0.045, 0.045]} />
        <meshStandardMaterial color="#475569" roughness={0.75} metalness={0.25} />
      </instancedMesh>

      {/* Sagging catenary power/telecom wires (merged into 1 draw call) */}
      <mesh geometry={mergedWireGeo}>
        <meshStandardMaterial color="#1e293b" roughness={0.7} metalness={0.2} />
      </mesh>

      {/* Perched birds (wire & rooftop + beaks) */}
      <instancedMesh ref={perchedBodyRef} args={[undefined, undefined, perchedBirds.length]} castShadow>
        <sphereGeometry args={[0.085, 8, 6]} />
        <meshStandardMaterial color={0xffffff} roughness={0.72} metalness={0.05} />
      </instancedMesh>
      <instancedMesh ref={perchedHeadRef} args={[undefined, undefined, perchedBirds.length]} castShadow>
        <sphereGeometry args={[0.048, 7, 6]} />
        <meshStandardMaterial color={0xffffff} roughness={0.7} metalness={0.05} />
      </instancedMesh>
      <instancedMesh ref={perchedBeakRef} args={[undefined, undefined, perchedBirds.length]}>
        <coneGeometry args={[0.015, 0.045, 5]} />
        <meshStandardMaterial color={0xf59e0b} roughness={0.6} />
      </instancedMesh>

      {/* Wading White Egrets / Herons along Cooum, Adyar & Guindy Pond */}
      <instancedMesh ref={egretLegsRef} args={[undefined, undefined, egrets.length]}>
        <cylinderGeometry args={[0.012, 0.012, 0.24, 5]} />
        <meshStandardMaterial color={0x374151} roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={egretBodyRef} args={[undefined, undefined, egrets.length]} castShadow>
        <sphereGeometry args={[0.095, 8, 6]} />
        <meshStandardMaterial color={0xf8fafc} roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={egretNeckRef} args={[undefined, undefined, egrets.length]} castShadow>
        <cylinderGeometry args={[0.022, 0.032, 0.22, 6]} />
        <meshStandardMaterial color={0xf8fafc} roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={egretBeakRef} args={[undefined, undefined, egrets.length]}>
        <coneGeometry args={[0.016, 0.085, 5]} />
        <meshStandardMaterial color={0xf59e0b} roughness={0.55} />
      </instancedMesh>

      {/* Swimming River Ducks / Waterfowl */}
      <instancedMesh ref={duckBodyRef} args={[undefined, undefined, riverDucks.length]} castShadow>
        <sphereGeometry args={[0.085, 8, 6]} />
        <meshStandardMaterial color={0xffffff} roughness={0.74} />
      </instancedMesh>
      <instancedMesh ref={duckHeadRef} args={[undefined, undefined, riverDucks.length]} castShadow>
        <sphereGeometry args={[0.044, 7, 6]} />
        <meshStandardMaterial color={0xffffff} roughness={0.72} />
      </instancedMesh>
      <instancedMesh ref={duckBeakRef} args={[undefined, undefined, riverDucks.length]}>
        <coneGeometry args={[0.016, 0.048, 5]} />
        <meshStandardMaterial color={0xf59e0b} roughness={0.55} />
      </instancedMesh>

      {/* Flying flocks inside Glass Globe (+ fanned tails) */}
      <instancedMesh ref={flyBodyRef} args={[flyBodyGeo, undefined, flyingBirds.length]} castShadow>
        <meshStandardMaterial color={0xffffff} roughness={0.68} metalness={0.05} />
      </instancedMesh>
      <instancedMesh ref={flyLeftWingRef} args={[leftWingGeo, undefined, flyingBirds.length]} castShadow>
        <meshStandardMaterial color={0xffffff} roughness={0.68} metalness={0.05} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={flyRightWingRef} args={[rightWingGeo, undefined, flyingBirds.length]} castShadow>
        <meshStandardMaterial color={0xffffff} roughness={0.68} metalness={0.05} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={flyTailRef} args={[tailGeo, undefined, flyingBirds.length]}>
        <meshStandardMaterial color={0xffffff} roughness={0.68} metalness={0.05} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
};
