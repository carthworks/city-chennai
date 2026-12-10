import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  METRO_SPLINES,
  RIVER_BRIDGES,
  ROAD_EDGES,
  ROAD_NODES,
  ROUNDABOUT_CENTER,
} from '../data/chennaiLayout';
import { CLOUD_MAT, PALETTE, ROAD_MAT, sharedInkLineMat } from './materials';
import { InkBox, InkCone, InkCylinder } from './InkPrimitives';

interface CloudSpec {
  id: number;
  baseX: number;
  y: number;
  z: number;
  scale: number;
  speed: number;
  monsoonOnly?: boolean;
}

const CLOUDS: CloudSpec[] = [
  { id: 0, baseX: -26, y: 20, z: -30, scale: 1.35, speed: 0.55 },
  { id: 1, baseX: -4, y: 24, z: -34, scale: 1.55, speed: 0.42 },
  { id: 2, baseX: 22, y: 21, z: -28, scale: 1.25, speed: 0.5 },
  { id: 3, baseX: 30, y: 17, z: 10, scale: 1.15, speed: 0.62 },
  { id: 4, baseX: -28, y: 19, z: 6, scale: 1.05, speed: 0.48 },
  { id: 5, baseX: -16, y: 27, z: -20, scale: 1.2, speed: 0.38 },
  { id: 6, baseX: 14, y: 26, z: -18, scale: 1.15, speed: 0.44 },
  { id: 7, baseX: 20, y: 18, z: 26, scale: 1.1, speed: 0.58 },
  { id: 8, baseX: -20, y: 18, z: 24, scale: 1.0, speed: 0.52 },
  { id: 9, baseX: -10, y: 21, z: -14, scale: 1.4, speed: 0.68, monsoonOnly: true },
  { id: 10, baseX: 16, y: 22, z: -6, scale: 1.35, speed: 0.6, monsoonOnly: true },
];

const SAND_SEGMENTS = [
  { key: 'north', cz: -30.9, len: 21.4 },
  { key: 'marina', cz: -0.1, len: 33.4 },
  { key: 'elliots', cz: 31.3, len: 20.6 },
];

function buildSweptRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  width: number,
  height: number,
  lateralOffset = 0,
  verticalOffset = 0,
  segments = 76
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const positions: number[] = [];
  const indices: number[] = [];

  // Cross section 4 corners per ring (TL, TR, BR, BL)
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const pt = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).setY(0).normalize();
    const rx = -tan.z;
    const rz = tan.x;
    const cx = pt.x + rx * lateralOffset;
    const cy = pt.y + verticalOffset;
    const cz = pt.z + rz * lateralOffset;

    // 0: TL, 1: TR, 2: BR, 3: BL
    positions.push(
      cx - rx * hw, cy + hh, cz - rz * hw,
      cx + rx * hw, cy + hh, cz + rz * hw,
      cx + rx * hw, cy - hh, cz + rz * hw,
      cx - rx * hw, cy - hh, cz - rz * hw
    );
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // Top face (0, 1)
    indices.push(a + 0, a + 1, b + 1, a + 0, b + 1, b + 0);
    // Right face (1, 2)
    indices.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
    // Bottom face (2, 3)
    indices.push(a + 2, a + 3, b + 3, a + 2, b + 3, b + 2);
    // Left face (3, 0)
    indices.push(a + 3, a + 0, b + 0, a + 3, b + 0, b + 3);
  }

  // Start & end caps
  indices.push(0, 3, 2, 0, 2, 1);
  const last = segments * 4;
  indices.push(last + 0, last + 1, last + 2, last + 0, last + 2, last + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildViaductPiers(curve: THREE.CatmullRomCurve3, count = 11) {
  const piers: { x: number; y: number; z: number; yaw: number }[] = [];
  for (let i = 0; i <= count; i++) {
    const u = 0.04 + (i / count) * 0.92;
    const pt = curve.getPointAt(u);
    // Skip piers sitting directly inside Cooum, Adyar water, or Kathipara center
    if (Math.abs(pt.z - -18.5) < 2.2) continue;
    if (Math.abs(pt.z - 18.8) < 2.6) continue;
    if (Math.hypot(pt.x - ROUNDABOUT_CENTER.x, pt.z - ROUNDABOUT_CENTER.z) < 4.8) continue;
    const tan = curve.getTangentAt(u).setY(0).normalize();
    piers.push({ x: pt.x, y: pt.y, z: pt.z, yaw: Math.atan2(tan.x, tan.z) });
  }
  return piers;
}

const RIVER_DAY_COLOR = new THREE.Color(0x4fc0cf);
const RIVER_NIGHT_COLOR = new THREE.Color(0x254457);
const RIVER_MONSOON_COLOR = new THREE.Color(0x486975);
const CLOUD_NIGHT_EMISSIVE = new THREE.Color('#21304d');

function createRiverWaterTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Flowing longitudinal stream bands + bright ripple highlights (scroll along X)
  for (let i = 0; i < 48; i++) {
    const y = (i * 29) % size;
    const x = (i * 67) % size;
    const len = 34 + (i % 5) * 18;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(180,225,235,0.28)';
    ctx.fillRect(x, y, len, 3);
    if (x + len > size) {
      ctx.fillRect(x - size, y, len, 3);
    }
  }
  for (let i = 0; i < 24; i++) {
    const y = (i * 43 + 11) % size;
    const x = (i * 83 + 19) % size;
    ctx.fillStyle = 'rgba(130, 195, 210, 0.2)';
    ctx.fillRect(x, y, 48, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const COOUM_BRIDGE_XS = [-27, -15.5, -1.5, 10.5, 24];
const ADYAR_BRIDGE_XS = [-27, -15.5, 10.5, 24];
const nearAny = (x: number, xs: number[], tol: number) =>
  xs.some((bx) => Math.abs(x - bx) < tol);

const RIVER_BOAT_SPECS = [
  { x: 17.5, z: -18.4, yaw: 1.48, hullColor: 0x8b5a2b, accentColor: 0xd96b43 },
  { x: 31.2, z: -18.6, yaw: 1.62, hullColor: 0x734a24, accentColor: 0x3d85c6 },
  { x: 2.5, z: 18.7, yaw: 1.54, hullColor: 0x8c5c30, accentColor: 0xe6a83a },
  { x: 31.8, z: 18.9, yaw: 1.44, hullColor: 0x6b4522, accentColor: 0x2c8a5b },
];

interface CityDioramaProps {
  nightFactorRef: React.MutableRefObject<number>;
  monsoonFactorRef: React.MutableRefObject<number>;
}

const CLOUD_LOBES: { pos: [number, number, number]; radius: number }[] = [
  { pos: [0, 0, 0], radius: 1.8 },
  { pos: [1.5, -0.2, 0.3], radius: 1.35 },
  { pos: [-1.4, -0.3, -0.2], radius: 1.25 },
  { pos: [0.4, 0.55, -0.15], radius: 1.15 },
];

const RIVER_BOAT_PARTS: {
  pos: [number, number, number];
  size: [number, number, number];
  colorKey: 'hullColor' | 'accentColor' | 'oar';
}[] = [
  { pos: [0, 0.04, 0], size: [0.32, 0.12, 0.92], colorKey: 'hullColor' },
  { pos: [0, 0.12, -0.08], size: [0.24, 0.06, 0.32], colorKey: 'accentColor' },
  { pos: [0.18, 0.09, 0], size: [0.04, 0.04, 0.72], colorKey: 'oar' },
];

interface DioramaStaticBoxSpec {
  pos: [number, number, number];
  size: [number, number, number];
  color: number | string;
}

export function CityDiorama({
  nightFactorRef,
  monsoonFactorRef,
}: CityDioramaProps) {
  const cooumRef = useRef<THREE.Mesh>(null);
  const adyarRef = useRef<THREE.Mesh>(null);
  const adyarMouthRef = useRef<THREE.Mesh>(null);
  const floaterRef = useRef<THREE.Group>(null);
  const sleeperInstRef = useRef<THREE.InstancedMesh>(null);
  const roadDashInstRef = useRef<THREE.InstancedMesh>(null);
  const roadSegInstRef = useRef<THREE.InstancedMesh>(null);
  const bridgeRoadInstRef = useRef<THREE.InstancedMesh>(null);
  const bridgeStructInstRef = useRef<THREE.InstancedMesh>(null);
  const metroPierColInstRef = useRef<THREE.InstancedMesh>(null);
  const metroPierCapInstRef = useRef<THREE.InstancedMesh>(null);
  const railSteelInstRef = useRef<THREE.InstancedMesh>(null);
  const dioramaStaticBoxRef = useRef<THREE.InstancedMesh>(null);
  const cloudInstRef = useRef<THREE.InstancedMesh>(null);
  const riverBoatBoxInstRef = useRef<THREE.InstancedMesh>(null);
  const reedInstRef = useRef<THREE.InstancedMesh>(null);
  const lilyPadInstRef = useRef<THREE.InstancedMesh>(null);
  const lotusBudInstRef = useRef<THREE.InstancedMesh>(null);
  const cloudTravelRef = useRef(0);
  const waterColorTmp = useMemo(() => new THREE.Color(), []);
  const riverWaterTex = useMemo(() => createRiverWaterTexture(), []);

  // Curved Metro Viaduct Geometries (Blue & Green CMRL Lines)
  const metroAssets = useMemo(() => {
    const blueCurve = new THREE.CatmullRomCurve3(
      METRO_SPLINES.blue.points.map((p) => new THREE.Vector3(...p)),
      false,
      'catmullrom',
      0.5
    );
    const greenCurve = new THREE.CatmullRomCurve3(
      METRO_SPLINES.green.points.map((p) => new THREE.Vector3(...p)),
      false,
      'catmullrom',
      0.5
    );

    const makeLine = (curve: THREE.CatmullRomCurve3) => ({
      curve,
      deck: buildSweptRibbonGeometry(curve, 2.25, 0.32, 0, 0, 84),
      parapetL: buildSweptRibbonGeometry(curve, 0.16, 0.24, -1.04, 0.24, 84),
      parapetR: buildSweptRibbonGeometry(curve, 0.16, 0.24, 1.04, 0.24, 84),
      railL: buildSweptRibbonGeometry(curve, 0.14, 0.06, -0.5, 0.17, 84),
      railR: buildSweptRibbonGeometry(curve, 0.14, 0.06, 0.5, 0.17, 84),
      piers: buildViaductPiers(curve, 11),
    });

    return {
      blue: makeLine(blueCurve),
      green: makeLine(greenCurve),
    };
  }, []);

  useEffect(() => {
    return () => {
      riverWaterTex.dispose();
      for (const line of [metroAssets.blue, metroAssets.green]) {
        line.deck.dispose();
        line.parapetL.dispose();
        line.parapetR.dispose();
        line.railL.dispose();
        line.railR.dispose();
      }
    };
  }, [metroAssets, riverWaterTex]);

  // Riverside reed clusters + floating water-lily pads & lotus buds (clear of bridges)
  const { riverReeds, lilyPads, lotusBuds } = useMemo(() => {
    const reeds: { x: number; z: number; s: number; rotY: number; color: number }[] = [];
    const pads: { x: number; z: number; s: number; rotY: number }[] = [];
    const buds: { x: number; z: number; s: number }[] = [];
    const reedCols = [0x3d7d3f, 0x4e934a, 0x2f6c32, 0x62a04b];

    for (let i = 0; i < 34; i++) {
      const rx = -37 + i * 2.05;
      const side = i % 2 === 0 ? -1 : 1;
      if (!nearAny(rx, COOUM_BRIDGE_XS, 2.35)) {
        reeds.push({
          x: rx,
          z: -18.5 + side * (1.42 + (i % 3) * 0.1),
          s: 0.78 + (i % 4) * 0.14,
          rotY: i * 1.1,
          color: reedCols[i % reedCols.length],
        });
      }
      if (!nearAny(rx, ADYAR_BRIDGE_XS, 2.5)) {
        reeds.push({
          x: rx + 0.6,
          z: 18.8 + side * (1.88 + ((i + 1) % 3) * 0.1),
          s: 0.85 + ((i + 2) % 4) * 0.14,
          rotY: i * 1.4,
          color: reedCols[(i + 1) % reedCols.length],
        });
      }
    }

    for (let i = 0; i < 22; i++) {
      const lx = -35 + i * 3.1;
      if (!nearAny(lx, COOUM_BRIDGE_XS, 2.5)) {
        const lz = -18.5 + ((i % 2 === 0 ? -1 : 1) * (0.42 + (i % 3) * 0.22));
        pads.push({ x: lx, z: lz, s: 0.8 + (i % 3) * 0.2, rotY: i * 0.9 });
        if (i % 2 === 0) buds.push({ x: lx + 0.04, z: lz, s: 0.9 });
      }
      if (!nearAny(lx + 1.1, ADYAR_BRIDGE_XS, 2.6)) {
        const lz = 18.8 + ((i % 2 === 0 ? 1 : -1) * (0.55 + (i % 3) * 0.26));
        pads.push({ x: lx + 1.1, z: lz, s: 0.85 + (i % 3) * 0.22, rotY: i * 1.3 });
        if (i % 3 === 0) buds.push({ x: lx + 1.14, z: lz, s: 0.95 });
      }
    }

    return { riverReeds: reeds, lilyPads: pads, lotusBuds: buds };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    if (reedInstRef.current) {
      riverReeds.forEach((r, idx) => {
        dummy.position.set(r.x, 0.14 * r.s, r.z);
        dummy.rotation.set(0.08, r.rotY, 0.05);
        dummy.scale.set(r.s, r.s, r.s);
        dummy.updateMatrix();
        reedInstRef.current!.setMatrixAt(idx, dummy.matrix);
        color.setHex(r.color);
        reedInstRef.current!.setColorAt(idx, color);
      });
      reedInstRef.current.instanceMatrix.needsUpdate = true;
      if (reedInstRef.current.instanceColor) reedInstRef.current.instanceColor.needsUpdate = true;
    }
    if (lilyPadInstRef.current) {
      lilyPads.forEach((p, idx) => {
        dummy.position.set(p.x, 0.056, p.z);
        dummy.rotation.set(-Math.PI / 2, p.rotY, 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        lilyPadInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      lilyPadInstRef.current.instanceMatrix.needsUpdate = true;
    }
    if (lotusBudInstRef.current) {
      lotusBuds.forEach((b, idx) => {
        dummy.position.set(b.x, 0.085, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.s);
        dummy.updateMatrix();
        lotusBudInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      lotusBudInstRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [riverReeds, lilyPads, lotusBuds]);

  // Deduplicated straight road segments from graph
  const roadSegments = useMemo(() => {
    const nodeMap = new Map(ROAD_NODES.map((n) => [n.id, n]));
    const seen = new Set<string>();
    const segs: {
      key: string;
      cx: number;
      cz: number;
      len: number;
      angle: number;
    }[] = [];

    for (const edge of ROAD_EDGES) {
      if (edge.isRoundabout) continue;
      const pairKey = [edge.from, edge.to].sort().join('::');
      if (seen.has(pairKey)) continue;
      seen.add(pairKey);

      const a = nodeMap.get(edge.from);
      const b = nodeMap.get(edge.to);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      segs.push({
        key: pairKey,
        cx: (a.x + b.x) * 0.5,
        cz: (a.z + b.z) * 0.5,
        len,
        angle,
      });
    }
    return segs;
  }, []);

  // Uniform dashed white centerline markings across all straight roads
  const roadDashes = useMemo(() => {
    const dashes: { x: number; z: number; angle: number }[] = [];
    for (const seg of roadSegments) {
      const usableLen = Math.max(0, seg.len - 2.2);
      const step = 1.65;
      const count = Math.floor(usableLen / step);
      const sin = Math.sin(seg.angle);
      const cos = Math.cos(seg.angle);
      const start = -((count - 1) * step) * 0.5;
      for (let i = 0; i < count; i++) {
        const offset = start + i * step;
        dashes.push({
          x: seg.cx + sin * offset,
          z: seg.cz + cos * offset,
          angle: seg.angle,
        });
      }
    }
    return dashes;
  }, [roadSegments]);

  useEffect(() => {
    const mesh = roadDashInstRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    roadDashes.forEach((d, idx) => {
      dummy.position.set(d.x, 0.068, d.z);
      dummy.rotation.set(0, d.angle, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [roadDashes]);

  // Wooden railway sleepers along East-West corridor (x = -36..26, z = -34.2 & -31.8)
  const sleeperCount = 136;
  useEffect(() => {
    const mesh = sleeperInstRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let i = 0; i < 68; i++) {
      const x = -35.6 + i * 0.92;
      for (const tz of [-34.2, -31.8]) {
        dummy.position.set(x, 0.08, tz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  // Batched static diorama boxes, road pavements, bridges, railway steel & metro piers
  const bridgeSpecs = useMemo(
    () => RIVER_BRIDGES.filter((br) => br.id !== 'cooum_marina'),
    []
  );
  const metroPiers = useMemo(() => {
    const list: { x: number; y: number; z: number; yaw: number }[] = [];
    for (const p of metroAssets.blue.piers) list.push(p);
    for (const p of metroAssets.green.piers) list.push(p);
    return list;
  }, [metroAssets]);
  const dioramaStaticBoxes = useMemo<DioramaStaticBoxSpec[]>(() => {
    const list: DioramaStaticBoxSpec[] = [];
    // Sand & wet shore bands
    for (const seg of SAND_SEGMENTS) {
      list.push({ pos: [30.7, 0.02, seg.cz], size: [8.4, 0.04, seg.len], color: PALETTE.sand });
      list.push({ pos: [34.6, 0.025, seg.cz], size: [1.0, 0.045, seg.len], color: PALETTE.sandWet });
    }
    // Riverbeds & embankment stone curbs
    list.push({ pos: [-3.3, 0.018, -18.5], size: [76.6, 0.036, 4.1], color: 0xb7c29f });
    list.push({ pos: [-4.5, 0.065, -18.5 - 1.7], size: [74.2, 0.08, 0.22], color: 0xc5bdac });
    list.push({ pos: [-4.5, 0.065, -18.5 + 1.7], size: [74.2, 0.08, 0.22], color: 0xc5bdac });
    list.push({ pos: [-3.3, 0.018, 18.8], size: [76.6, 0.036, 5.1], color: 0xb7c29f });
    list.push({ pos: [-4.5, 0.065, 18.8 - 2.14], size: [74.2, 0.08, 0.24], color: 0xc5bdac });
    list.push({ pos: [-4.5, 0.065, 18.8 + 2.14], size: [74.2, 0.08, 0.24], color: 0xc5bdac });
    // Railway ballast & dark tunnel mouths
    list.push({ pos: [-5.0, 0.035, -33.0], size: [68, 0.04, 5.2], color: 0xc5b8a4 });
    list.push({ pos: [-38.2 + 2.92, 1.25, -33.0], size: [0.16, 2.1, 4.5], color: 0x1b1d22 });
    list.push({ pos: [28.0 - 2.92, 1.25, -33.0], size: [0.16, 2.1, 4.5], color: 0x1b1d22 });
    return list;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (roadSegInstRef.current) {
      roadSegments.forEach((seg, idx) => {
        dummy.position.set(seg.cx, 0.045, seg.cz);
        dummy.rotation.set(0, seg.angle, 0);
        dummy.scale.set(2.6, 0.03, seg.len + 2.4);
        dummy.updateMatrix();
        roadSegInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      roadSegInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (bridgeRoadInstRef.current && bridgeStructInstRef.current) {
      let structIdx = 0;
      bridgeSpecs.forEach((br, idx) => {
        dummy.position.set(br.x, 0.2, br.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(2.6, 0.02, br.length);
        dummy.updateMatrix();
        bridgeRoadInstRef.current!.setMatrixAt(idx, dummy.matrix);

        // Bridge deck base + two side parapets
        dummy.position.set(br.x, 0.12, br.z);
        dummy.scale.set(3.2, 0.14, br.length);
        dummy.updateMatrix();
        bridgeStructInstRef.current!.setMatrixAt(structIdx, dummy.matrix);
        color.setHex(0xd9d1c0);
        bridgeStructInstRef.current!.setColorAt(structIdx++, color);

        for (const px of [-1.48, 1.48]) {
          dummy.position.set(br.x + px, 0.28, br.z);
          dummy.scale.set(0.18, 0.26, br.length);
          dummy.updateMatrix();
          bridgeStructInstRef.current!.setMatrixAt(structIdx, dummy.matrix);
          color.setHex(0xf2ece0);
          bridgeStructInstRef.current!.setColorAt(structIdx++, color);
        }
      });
      bridgeRoadInstRef.current.instanceMatrix.needsUpdate = true;
      bridgeStructInstRef.current.instanceMatrix.needsUpdate = true;
      if (bridgeStructInstRef.current.instanceColor) {
        bridgeStructInstRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (metroPierColInstRef.current && metroPierCapInstRef.current) {
      metroPiers.forEach((p, idx) => {
        const colH = p.y - 0.16;
        dummy.position.set(p.x, colH * 0.5, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, colH, 1);
        dummy.updateMatrix();
        metroPierColInstRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, p.y - 0.22, p.z);
        dummy.scale.set(1.65, 0.24, 0.56);
        dummy.updateMatrix();
        metroPierCapInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      metroPierColInstRef.current.instanceMatrix.needsUpdate = true;
      metroPierCapInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (railSteelInstRef.current) {
      [-34.58, -33.82, -32.18, -31.42].forEach((rz, idx) => {
        dummy.position.set(-5.0, 0.12, rz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(67, 0.08, 0.09);
        dummy.updateMatrix();
        railSteelInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      railSteelInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (dioramaStaticBoxRef.current) {
      dioramaStaticBoxes.forEach((box, idx) => {
        dummy.position.set(...box.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(...box.size);
        dummy.updateMatrix();
        dioramaStaticBoxRef.current!.setMatrixAt(idx, dummy.matrix);
        color.set(box.color);
        dioramaStaticBoxRef.current!.setColorAt(idx, color);
      });
      dioramaStaticBoxRef.current.instanceMatrix.needsUpdate = true;
      if (dioramaStaticBoxRef.current.instanceColor) {
        dioramaStaticBoxRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (riverBoatBoxInstRef.current) {
      let boatIdx = 0;
      RIVER_BOAT_SPECS.forEach((b) => {
        RIVER_BOAT_PARTS.forEach((part) => {
          color.setHex(part.colorKey === 'oar' ? 0xd9cbb8 : b[part.colorKey]);
          riverBoatBoxInstRef.current!.setColorAt(boatIdx++, color);
        });
      });
      if (riverBoatBoxInstRef.current.instanceColor) {
        riverBoatBoxInstRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [roadSegments, bridgeSpecs, metroPiers, dioramaStaticBoxes]);

  const grpDummy = useMemo(() => new THREE.Object3D(), []);
  const partDummy = useMemo(() => new THREE.Object3D(), []);
  const composedMat = useMemo(() => new THREE.Matrix4(), []);

  // Tapered earth frustum edges for diorama underside
  const earthGeo = useMemo(
    () => new THREE.CylinderGeometry(59.35, 51.8, 3.8, 4),
    []
  );
  const earthEdges = useMemo(
    () => new THREE.EdgesGeometry(earthGeo, 20),
    [earthGeo]
  );
  useEffect(() => {
    return () => {
      earthGeo.dispose();
      earthEdges.dispose();
    };
  }, [earthGeo, earthEdges]);

  useFrame(({ clock }, rawDelta) => {
    const t = clock.getElapsedTime();
    const dt = Math.min(rawDelta, 0.05);
    const nf = nightFactorRef.current;
    const mf = monsoonFactorRef.current;

    cloudTravelRef.current += dt * (1 + mf * 0.9);
    riverWaterTex.offset.x = (riverWaterTex.offset.x - dt * (0.065 + mf * 0.04)) % 1;

    waterColorTmp.copy(RIVER_DAY_COLOR).lerp(RIVER_NIGHT_COLOR, nf * 0.78);
    waterColorTmp.lerp(RIVER_MONSOON_COLOR, mf * 0.58);

    if (riverBoatBoxInstRef.current) {
      let boatPartIdx = 0;
      RIVER_BOAT_SPECS.forEach((b, idx) => {
        grpDummy.position.set(
          b.x,
          0.062 + Math.sin(t * 2.1 + idx * 1.4) * 0.016,
          b.z
        );
        grpDummy.rotation.set(
          Math.cos(t * 1.5 + idx) * 0.025,
          b.yaw,
          Math.sin(t * 1.7 + idx * 0.9) * 0.045,
          'YXZ'
        );
        grpDummy.scale.setScalar(1);
        grpDummy.updateMatrix();

        RIVER_BOAT_PARTS.forEach((part) => {
          partDummy.position.set(...part.pos);
          partDummy.rotation.set(0, 0, 0);
          partDummy.scale.set(...part.size);
          partDummy.updateMatrix();
          composedMat.copy(grpDummy.matrix).multiply(partDummy.matrix);
          riverBoatBoxInstRef.current!.setMatrixAt(boatPartIdx++, composedMat);
        });
      });
      riverBoatBoxInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (cooumRef.current) {
      const mat = cooumRef.current.material as THREE.MeshStandardMaterial;
      mat.opacity = 0.84 + Math.cos(t * 1.6) * 0.04;
      mat.color.copy(waterColorTmp);
    }
    if (adyarRef.current) {
      const mat = adyarRef.current.material as THREE.MeshStandardMaterial;
      mat.opacity = 0.85 + Math.sin(t * 1.5 + 1) * 0.04;
      mat.color.copy(waterColorTmp);
    }
    if (adyarMouthRef.current) {
      const mat = adyarMouthRef.current.material as THREE.MeshStandardMaterial;
      mat.color.copy(waterColorTmp);
    }

    if (floaterRef.current) {
      floaterRef.current.position.y = 4.2 + Math.sin(t * 1.4) * 0.45;
      floaterRef.current.rotation.y = t * 0.35;
    }

    if (cloudInstRef.current) {
      let cloudIdx = 0;
      CLOUDS.forEach((c, idx) => {
        const span = 72;
        const offset = ((c.baseX + 36 + cloudTravelRef.current * c.speed) % span) - 36;
        const sc = c.monsoonOnly
          ? mf > 0.02
            ? Math.max(0.001, c.scale * mf)
            : 0
          : c.scale * (1 + mf * 0.16);

        grpDummy.position.set(offset, c.y + Math.sin(t * 0.8 + idx) * 0.25, c.z);
        grpDummy.rotation.set(0, 0, 0);
        grpDummy.scale.setScalar(sc);
        grpDummy.updateMatrix();

        CLOUD_LOBES.forEach((lobe) => {
          partDummy.position.set(...lobe.pos);
          partDummy.rotation.set(0, 0, 0);
          partDummy.scale.setScalar(lobe.radius);
          partDummy.updateMatrix();
          composedMat.copy(grpDummy.matrix).multiply(partDummy.matrix);
          cloudInstRef.current!.setMatrixAt(cloudIdx++, composedMat);
        });
      });
      cloudInstRef.current.instanceMatrix.needsUpdate = true;
    }

    CLOUD_MAT.emissive.copy(CLOUD_NIGHT_EMISSIVE);
    CLOUD_MAT.emissiveIntensity = nf * 0.28 * (1 - mf * 0.7);
  });

  return (
    <group>
      {/* Floating Diorama Slab Top (trimmed at East shoreline x = 34.6 for wavy open Bay of Bengal) */}
      <InkBox
        args={[76.6, 0.5, 84]}
        position={[-3.7, -0.25, 0]}
        color={PALETTE.slabTop}
        castShadow={false}
        receiveShadow
      />

      {/* Tapered Earth Underside */}
      <group
        position={[-3.7, -2.4, 0]}
        rotation={[0, Math.PI / 4, 0]}
        scale={[76.6 / 84, 1, 1]}
      >
        <mesh geometry={earthGeo} receiveShadow>
          <meshStandardMaterial
            color={PALETTE.slabEarth}
            roughness={0.95}
            metalness={0.02}
          />
        </mesh>
        <lineSegments geometry={earthEdges} material={sharedInkLineMat} />
      </group>

      {/* Static Diorama Colored Boxes (Sand, Riverbeds, Curbs, Rail Ballast, Tunnels) */}
      <instancedMesh
        ref={dioramaStaticBoxRef}
        args={[undefined, undefined, dioramaStaticBoxes.length]}
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={0xffffff} roughness={0.92} />
      </instancedMesh>

      {/* Cooum River Water (West -> East into Bay of Bengal at z = -18.5) */}
      <mesh ref={cooumRef} position={[-3.3, 0.03, -18.5]} receiveShadow>
        <boxGeometry args={[76.6, 0.04, 3.2]} />
        <meshStandardMaterial
          color={0x6aaec0}
          map={riverWaterTex}
          roughness={0.28}
          metalness={0.12}
          transparent
          opacity={0.86}
        />
      </mesh>

      {/* Adyar River Water (West -> East into Bay of Bengal at z = +18.8) */}
      <mesh ref={adyarRef} position={[-3.3, 0.03, 18.8]} receiveShadow>
        <boxGeometry args={[76.6, 0.04, 4.1]} />
        <meshStandardMaterial
          color={0x65aab9}
          map={riverWaterTex}
          roughness={0.26}
          metalness={0.12}
          transparent
          opacity={0.88}
        />
      </mesh>
      {/* Adyar Estuary Mouth Flare */}
      <mesh ref={adyarMouthRef} position={[32.2, 0.03, 18.8]} receiveShadow>
        <boxGeometry args={[5.8, 0.04, 5.4]} />
        <meshStandardMaterial
          color={0x6aaec0}
          map={riverWaterTex}
          roughness={0.28}
          transparent
          opacity={0.88}
        />
      </mesh>

      {/* Riverside Reeds, Water-Lily Pads & Lotus Blooms */}
      <instancedMesh ref={reedInstRef} args={[undefined, undefined, riverReeds.length]} castShadow>
        <coneGeometry args={[0.11, 0.34, 5]} />
        <meshStandardMaterial color={0xffffff} roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={lilyPadInstRef} args={[undefined, undefined, lilyPads.length]}>
        <circleGeometry args={[0.14, 10]} />
        <meshStandardMaterial color={0x378a4e} roughness={0.78} />
      </instancedMesh>
      <instancedMesh ref={lotusBudInstRef} args={[undefined, undefined, lotusBuds.length]}>
        <sphereGeometry args={[0.042, 6, 6]} />
        <meshStandardMaterial color={0xf472b6} roughness={0.5} />
      </instancedMesh>

      {/* Traditional Chennai River Fishing Boats / Catamarans (Instanced) */}
      <instancedMesh
        ref={riverBoatBoxInstRef}
        args={[undefined, undefined, RIVER_BOAT_SPECS.length * RIVER_BOAT_PARTS.length]}
        castShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={0xffffff} roughness={0.8} metalness={0.04} />
      </instancedMesh>

      {/* Paved Roads (Instanced) */}
      <instancedMesh
        ref={roadSegInstRef}
        args={[undefined, ROAD_MAT, roadSegments.length]}
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      {/* Crisp Uniform Dashed Road Markings */}
      <instancedMesh
        ref={roadDashInstRef}
        args={[undefined, undefined, roadDashes.length]}
      >
        <boxGeometry args={[0.11, 0.012, 0.82]} />
        <meshStandardMaterial color={PALETTE.roadLine} roughness={0.85} />
      </instancedMesh>

      {/* Raised Road Bridges over Cooum & Adyar Rivers (Instanced) */}
      <instancedMesh
        ref={bridgeRoadInstRef}
        args={[undefined, ROAD_MAT, bridgeSpecs.length]}
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh
        ref={bridgeStructInstRef}
        args={[undefined, undefined, bridgeSpecs.length * 3]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={0xffffff} roughness={0.78} metalness={0.04} />
      </instancedMesh>

      {/* Kathipara Roundabout Asphalt Ring (South-West) */}
      <mesh
        position={[ROUNDABOUT_CENTER.x, 0.048, ROUNDABOUT_CENTER.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={ROAD_MAT}
      >
        <ringGeometry args={[2.8, 5.2, 40]} />
      </mesh>
      <mesh
        position={[ROUNDABOUT_CENTER.x, 0.055, ROUNDABOUT_CENTER.z]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[3.95, 4.04, 40]} />
        <meshStandardMaterial color={PALETTE.roadLine} roughness={0.9} />
      </mesh>

      {/* East-West Railway Sleepers */}
      <instancedMesh
        ref={sleeperInstRef}
        args={[undefined, undefined, sleeperCount]}
        receiveShadow
      >
        <boxGeometry args={[0.28, 0.06, 1.4]} />
        <meshStandardMaterial color={PALETTE.railSleeper} roughness={0.9} />
      </instancedMesh>

      {/* Four continuous East-West steel rails (Instanced) */}
      <instancedMesh ref={railSteelInstRef} args={[undefined, undefined, 4]} castShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={PALETTE.railSteel} roughness={0.5} metalness={0.45} />
      </instancedMesh>

      {/* West & East Grassy Railway Tunnel Portals */}
      {[-38.2, 28.0].map((tx) => (
        <group key={tx} position={[tx, 0, -33.0]}>
          <InkBox args={[5.8, 3.0, 6.8]} position={[0, 1.5, 0]} color={PALETTE.grassPark} />
          <InkCylinder
            args={[3.4, 3.4, 5.8, 16]}
            position={[0, 2.85, 0]}
            rotation={[0, 0, Math.PI / 2]}
            color={PALETTE.grass}
          />
        </group>
      ))}

      {/* CMRL BLUE & GREEN LINE METRO VIADUCTS + SHARED INSTANCED PIERS */}
      <group>
        <mesh geometry={metroAssets.blue.deck} castShadow receiveShadow>
          <meshStandardMaterial color={0xd9d4c9} roughness={0.82} />
        </mesh>
        <mesh geometry={metroAssets.blue.parapetL} castShadow>
          <meshStandardMaterial color={0x2e78c8} roughness={0.72} />
        </mesh>
        <mesh geometry={metroAssets.blue.parapetR} castShadow>
          <meshStandardMaterial color={0x2e78c8} roughness={0.72} />
        </mesh>
        <mesh geometry={metroAssets.blue.railL}>
          <meshStandardMaterial color={0x3a4048} roughness={0.6} />
        </mesh>
        <mesh geometry={metroAssets.blue.railR}>
          <meshStandardMaterial color={0x3a4048} roughness={0.6} />
        </mesh>
        {METRO_SPLINES.blue.stationsU.map((su) => {
          const pt = metroAssets.blue.curve.getPointAt(su);
          const tan = metroAssets.blue.curve.getTangentAt(su).setY(0).normalize();
          const yaw = Math.atan2(tan.x, tan.z);
          return (
            <group key={su} position={[pt.x, pt.y + 0.85, pt.z]} rotation={[0, yaw, 0]}>
              <InkBox args={[2.55, 0.14, 4.8]} position={[0, 0.52, 0]} color={0x2e78c8} />
              <InkBox args={[2.35, 0.08, 4.4]} position={[0, 0.62, 0]} color={0xeaf2f8} />
            </group>
          );
        })}
      </group>

      <group>
        <mesh geometry={metroAssets.green.deck} castShadow receiveShadow>
          <meshStandardMaterial color={0xd9d4c9} roughness={0.82} />
        </mesh>
        <mesh geometry={metroAssets.green.parapetL} castShadow>
          <meshStandardMaterial color={0x349464} roughness={0.72} />
        </mesh>
        <mesh geometry={metroAssets.green.parapetR} castShadow>
          <meshStandardMaterial color={0x349464} roughness={0.72} />
        </mesh>
        <mesh geometry={metroAssets.green.railL}>
          <meshStandardMaterial color={0x3a4048} roughness={0.6} />
        </mesh>
        <mesh geometry={metroAssets.green.railR}>
          <meshStandardMaterial color={0x3a4048} roughness={0.6} />
        </mesh>
        {METRO_SPLINES.green.stationsU.map((su) => {
          const pt = metroAssets.green.curve.getPointAt(su);
          const tan = metroAssets.green.curve.getTangentAt(su).setY(0).normalize();
          const yaw = Math.atan2(tan.x, tan.z);
          return (
            <group key={su} position={[pt.x, pt.y + 0.85, pt.z]} rotation={[0, yaw, 0]}>
              <InkBox args={[2.55, 0.14, 4.8]} position={[0, 0.52, 0]} color={0x349464} />
              <InkBox args={[2.35, 0.08, 4.4]} position={[0, 0.62, 0]} color={0xeaf5ef} />
            </group>
          );
        })}
      </group>

      {/* Shared Metro Viaduct Piers & Crossheads (Instanced) */}
      <instancedMesh
        ref={metroPierColInstRef}
        args={[undefined, undefined, metroPiers.length]}
        castShadow
      >
        <cylinderGeometry args={[0.26, 0.32, 1, 14]} />
        <meshStandardMaterial color={0xc9c3b8} roughness={0.82} />
      </instancedMesh>
      <instancedMesh
        ref={metroPierCapInstRef}
        args={[undefined, undefined, metroPiers.length]}
        castShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={0xd6d0c4} roughness={0.8} />
      </instancedMesh>

      {/* Drifting Low-Poly Cloud Clusters (Instanced inside globe) */}
      <instancedMesh
        ref={cloudInstRef}
        args={[undefined, CLOUD_MAT, CLOUDS.length * CLOUD_LOBES.length]}
      >
        <dodecahedronGeometry args={[1, 1]} />
      </instancedMesh>

      {/* Floating Geometric Marker Diamond off South-East Coast */}
      <group ref={floaterRef} position={[44, 4.2, 24]}>
        <InkCone args={[1.1, 1.8, 5]} position={[0, -0.9, 0]} rotation={[Math.PI, 0, 0]} color={0x8c7258} />
        <InkCone args={[1.1, 0.9, 5]} position={[0, 0.45, 0]} color={0xd4b690} />
      </group>
    </group>
  );
}
