import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  CHENNAI_LANDMARKS,
  MARINA_FOOD_STALLS,
  MTC_BUS_STOPS,
  ROUNDABOUT_CENTER,
  STREETLAMP_POSITIONS,
  generateChennaiTrees,
  generateDenseCityBuildings,
} from '../data/chennaiLayout';
import type { DragState, LandmarkDef } from '../types';
import {
  BUILDING_MATERIALS,
  LAMP_BULB_MAT,
  LIGHTHOUSE_BEAM_MAT,
  PALETTE,
  TECH_ACCENT_MAT,
} from './materials';
import { InkBox, InkCone, InkCylinder } from './InkPrimitives';

interface ChennaiLandmarksProps {
  onSelectLandmark: (landmark: LandmarkDef) => void;
  dragStateRef: React.MutableRefObject<DragState>;
  nightFactorRef: React.MutableRefObject<number>;
  monsoonFactorRef: React.MutableRefObject<number>;
  timeOfDayRef: React.MutableRefObject<number>;
}

function createNapierCheckerTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const cols = 4;
  const rows = 8;
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f4f2ec' : '#2e333c';
      ctx.fillRect(c * cw, r * ch, cw + 0.5, ch + 0.5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface BoxInstanceSpec {
  landmarkId: number | null;
  pos: [number, number, number];
  rot?: [number, number, number];
  size: [number, number, number];
  color: number;
}

interface CylInstanceSpec {
  landmarkId: number | null;
  pos: [number, number, number];
  rot?: [number, number, number];
  radius: number;
  height: number;
  color: number;
}

interface LampSphereSpec {
  pos: [number, number, number];
  radius: number;
}

interface LampBoxSpec {
  landmarkId: number | null;
  pos: [number, number, number];
  rot?: [number, number, number];
  size: [number, number, number];
}

function createDenseFacadeTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 256;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mCtx = mapCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const eCtx = emCanvas.getContext('2d')!;

  // White plaster base so per-instance setColorAt wall tint preserves its exact hue
  mCtx.fillStyle = '#ffffff';
  mCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const rows = 4;
  const cols = 4;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let r = 0; r < rows; r++) {
    // Subtle floor cornice band
    mCtx.fillStyle = '#e7e1d5';
    mCtx.fillRect(0, r * cellH, size, 3);

    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + 13;
      const wy = r * cellH + 14;
      const ww = cellW - 26;
      const wh = cellH - 28;

      // Window sill & frame
      mCtx.fillStyle = '#ded7c8';
      mCtx.fillRect(wx - 2, wy + wh, ww + 4, 4);

      // Recessed dark glazing
      mCtx.fillStyle = '#324154';
      mCtx.fillRect(wx, wy, ww, wh);
      mCtx.fillStyle = '#475b75';
      mCtx.fillRect(wx + 2, wy + 2, ww - 4, 4);

      // Warm lit window panes at night (~70% occupancy)
      if ((r * 7 + c * 11) % 10 < 7) {
        eCtx.fillStyle = (r + c) % 2 === 0 ? '#ffe094' : '#ffcf73';
        eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.needsUpdate = true;

  return { map, emissiveMap };
}

function createCurvedPalmTrunkGeometry(): THREE.BufferGeometry {
  const rings = 7;
  const radialSegs = 8;
  const height = 2.35;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const radius = THREE.MathUtils.lerp(0.115, 0.052, t);
    const y = t * height;
    const bendZ = Math.pow(t, 1.7) * 0.24;
    for (let s = 0; s < radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2;
      positions.push(Math.cos(a) * radius, y, Math.sin(a) * radius + bendZ);
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      const a = r * radialSegs + s;
      const b = r * radialSegs + next;
      const c = (r + 1) * radialSegs + next;
      const d = (r + 1) * radialSegs + s;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createLushCanopyGeometry(): THREE.BufferGeometry {
  const lobes: [number, number, number, number][] = [
    [0, 0.08, 0, 0.72],
    [-0.44, -0.06, 0.28, 0.56],
    [0.45, -0.02, -0.22, 0.58],
    [0.06, 0.36, -0.08, 0.54],
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  let offset = 0;

  for (const [lx, ly, lz, radius] of lobes) {
    const ico = new THREE.IcosahedronGeometry(radius, 1);
    const nonIdx = ico.toNonIndexed();
    const posAttr = nonIdx.getAttribute('position');
    for (let i = 0; i < posAttr.count; i++) {
      positions.push(
        posAttr.getX(i) + lx,
        posAttr.getY(i) * 0.88 + ly,
        posAttr.getZ(i) + lz
      );
      indices.push(offset++);
    }
    nonIdx.dispose();
    ico.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createPalmFrondCrownGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const tiers = [
    {
      count: 6,
      phase: 0,
      segs: [
        { r: 0.02, y: 0.04, w: 0.085 },
        { r: 0.38, y: 0.20, w: 0.21 },
        { r: 0.76, y: 0.0, w: 0.15 },
        { r: 1.08, y: -0.42, w: 0.02 },
      ],
    },
    {
      count: 3,
      phase: 0.52,
      segs: [
        { r: 0.02, y: 0.1, w: 0.07 },
        { r: 0.28, y: 0.32, w: 0.15 },
        { r: 0.58, y: 0.22, w: 0.11 },
        { r: 0.82, y: -0.06, w: 0.02 },
      ],
    },
  ];

  let vOffset = 0;
  for (const tier of tiers) {
    for (let f = 0; f < tier.count; f++) {
      const angle = (f / tier.count) * Math.PI * 2 + tier.phase;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const perpX = -sin;
      const perpZ = cos;

      for (let s = 0; s < tier.segs.length; s++) {
        const p = tier.segs[s];
        const cx = cos * p.r;
        const cz = sin * p.r;
        positions.push(
          cx - perpX * p.w, p.y, cz - perpZ * p.w,
          cx + perpX * p.w, p.y, cz + perpZ * p.w
        );
      }

      for (let s = 0; s < tier.segs.length - 1; s++) {
        const a = vOffset + s * 2;
        const b = vOffset + (s + 1) * 2;
        indices.push(a, a + 1, b + 1, a, b + 1, b);
      }
      vOffset += tier.segs.length * 2;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function ChennaiLandmarks({
  onSelectLandmark,
  dragStateRef,
  nightFactorRef,
  monsoonFactorRef,
  timeOfDayRef,
}: ChennaiLandmarksProps) {
  const beamGroupRef = useRef<THREE.Group>(null);
  const lakeRef = useRef<THREE.Mesh>(null);
  const radarRef = useRef<THREE.Group>(null);
  const hourHandRef = useRef<THREE.Group>(null);
  const minuteHandRef = useRef<THREE.Group>(null);
  const palmTrunkRef = useRef<THREE.InstancedMesh>(null);
  const palmCrownRef = useRef<THREE.InstancedMesh>(null);
  const palmCoconutRef = useRef<THREE.InstancedMesh>(null);
  const neemTrunkRef = useRef<THREE.InstancedMesh>(null);
  const neemCrownRef = useRef<THREE.InstancedMesh>(null);
  const flowerBushRef = useRef<THREE.InstancedMesh>(null);
  const flowerBloomRef = useRef<THREE.InstancedMesh>(null);

  const denseWallRef = useRef<THREE.InstancedMesh>(null);
  const denseWallMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const denseRoofRef = useRef<THREE.InstancedMesh>(null);
  const denseTankRef = useRef<THREE.InstancedMesh>(null);
  const densePenthouseRef = useRef<THREE.InstancedMesh>(null);
  const denseAwningRef = useRef<THREE.InstancedMesh>(null);

  const landmarkSolidBoxRef = useRef<THREE.InstancedMesh>(null);
  const landmarkFlatBoxRef = useRef<THREE.InstancedMesh>(null);
  const landmarkCylInstRef = useRef<THREE.InstancedMesh>(null);
  const streetlampPoleRef = useRef<THREE.InstancedMesh>(null);
  const lampSphereInstRef = useRef<THREE.InstancedMesh>(null);
  const lampBoxInstRef = useRef<THREE.InstancedMesh>(null);

  const denseBuildings = useMemo(() => generateDenseCityBuildings(), []);
  const tankBuildings = useMemo(
    () => denseBuildings.filter((b) => b.hasWaterTank),
    [denseBuildings]
  );
  const penthouseBuildings = useMemo(
    () => denseBuildings.filter((_, i) => i % 2 === 0 || i % 5 === 0),
    [denseBuildings]
  );
  const awningBuildings = useMemo(
    () => denseBuildings.filter((_, i) => i % 5 === 1 || i % 5 === 3),
    [denseBuildings]
  );

  const trees = useMemo(() => generateChennaiTrees(), []);
  const palmTrees = useMemo(() => trees.filter((t) => t.type === 'palm'), [trees]);
  const neemTrees = useMemo(() => trees.filter((t) => t.type === 'neem'), [trees]);

  // Batched static landmark/street boxes, decorative cylinders & glowing lamp instances
  const {
    solidBoxes,
    flatBoxes,
    cylSpecs,
    lampSpheres,
    lampBoxes,
  } = useMemo(() => {
    const solid: BoxInstanceSpec[] = [];
    const flat: BoxInstanceSpec[] = [];
    const cyls: CylInstanceSpec[] = [];
    const lSpheres: LampSphereSpec[] = [];
    const lBoxes: LampBoxSpec[] = [];

    const addLocalSolid = (
      landmarkId: number | null,
      ox: number,
      oz: number,
      pos: [number, number, number],
      size: [number, number, number],
      color: number,
      rot?: [number, number, number]
    ) => {
      solid.push({
        landmarkId,
        pos: [ox + pos[0], pos[1], oz + pos[2]],
        rot,
        size,
        color,
      });
    };

    // 1. Kapaleeshwarar Temple [17.2, 0, 8.0] (Realistic 7-tier Dravidian temple, cross-free Kodimaram & stepped Teppakulam)
    // Courtyard plinth
    addLocalSolid(1, 17.2, 8.0, [0, 0.11, 0], [10.0, 0.22, 9.6], 0xeee8da);

    // Raja Gopuram Adhishthana base, stepped West portal stairs, dark doorway & golden frame
    addLocalSolid(1, 17.2, 8.0, [-2.95, 0.92, 0], [2.9, 1.62, 3.6], 0xeae1cf);
    addLocalSolid(1, 17.2, 8.0, [-4.45, 0.24, 0], [0.35, 0.26, 1.45], 0xdcd2be);
    addLocalSolid(1, 17.2, 8.0, [-4.65, 0.16, 0], [0.25, 0.12, 1.55], 0xdcd2be);
    addLocalSolid(1, 17.2, 8.0, [-4.38, 0.72, 0], [0.2, 1.15, 1.15], 0x2a231e);
    addLocalSolid(1, 17.2, 8.0, [-4.42, 1.32, 0], [0.16, 0.12, 1.35], PALETTE.templeGold);
    addLocalSolid(1, 17.2, 8.0, [-4.42, 0.74, -0.62], [0.14, 1.05, 0.12], PALETTE.templeGold);
    addLocalSolid(1, 17.2, 8.0, [-4.42, 0.74, 0.62], [0.14, 1.05, 0.12], PALETTE.templeGold);
    addLocalSolid(1, 17.2, 8.0, [-1.52, 0.72, 0], [0.18, 1.1, 1.1], 0x2a231e);
    lSpheres.push(
      { pos: [17.2 - 4.46, 1.05, 8.0 - 0.78], radius: 0.06 },
      { pos: [17.2 - 4.46, 1.05, 8.0 + 0.78], radius: 0.06 }
    );

    // Projecting horizontal kapota cornice ledges & corner kuta reliefs across 7 Raja Gopuram tiers
    [
      [1.76, 3.02, 0.1, 3.72],
      [2.54, 2.74, 0.09, 3.34],
      [3.26, 2.46, 0.09, 3.0],
      [3.92, 2.2, 0.08, 2.68],
      [4.52, 1.94, 0.08, 2.36],
      [5.06, 1.68, 0.07, 2.04],
      [5.56, 1.4, 0.07, 1.74],
      [6.08, 1.12, 0.08, 1.48],
    ].forEach(([cy, cw, ch, cd]) => {
      addLocalSolid(1, 17.2, 8.0, [-2.95, cy, 0], [cw, ch, cd], 0xfaf6ec);
    });

    // Cross-free Kodimaram lotus pedestal, Bali Peetam, Nandi Mandapam plinth & Prakaram stone wall copings
    addLocalSolid(1, 17.2, 8.0, [-1.25, 0.34, 0.4], [0.52, 0.34, 0.52], 0xe2d9c5);
    addLocalSolid(1, 17.2, 8.0, [-1.25, 0.56, 0.4], [0.34, 0.16, 0.34], PALETTE.templeGold);
    addLocalSolid(1, 17.2, 8.0, [-0.86, 0.34, 0.4], [0.32, 0.32, 0.32], 0xe6decb);
    addLocalSolid(1, 17.2, 8.0, [-0.86, 0.53, 0.4], [0.22, 0.06, 0.22], 0xd9cfba);
    addLocalSolid(1, 17.2, 8.0, [-0.42, 0.28, 0.4], [0.68, 0.14, 0.68], 0xe6dfd0);
    addLocalSolid(1, 17.2, 8.0, [-0.42, 0.94, 0.4], [0.76, 0.14, 0.76], PALETTE.terracotta);
    addLocalSolid(1, 17.2, 8.0, [-0.42, 1.05, 0.4], [0.52, 0.12, 0.52], PALETTE.templeGold);
    // Prakaram compound wall white stone coping caps
    addLocalSolid(1, 17.2, 8.0, [0, 1.07, -4.5], [9.88, 0.08, 0.4], 0xfaf6ec);
    addLocalSolid(1, 17.2, 8.0, [0, 1.07, 4.5], [9.88, 0.08, 0.4], 0xfaf6ec);
    addLocalSolid(1, 17.2, 8.0, [-4.74, 1.07, 0], [0.4, 0.08, 9.08], 0xfaf6ec);
    addLocalSolid(1, 17.2, 8.0, [4.74, 1.07, -3.1], [0.4, 0.08, 2.86], 0xfaf6ec);
    addLocalSolid(1, 17.2, 8.0, [4.74, 1.07, 3.1], [0.4, 0.08, 2.86], 0xfaf6ec);

    // Main Garbhagriha Sanctum, Pillared Mandapam & stepped Golden Vimana tiers
    addLocalSolid(1, 17.2, 8.0, [0.55, 0.88, 0.4], [2.55, 1.32, 2.95], 0xf4eee0);
    addLocalSolid(1, 17.2, 8.0, [0.55, 1.56, 0.4], [2.72, 0.1, 3.12], 0xfaf6ec);
    addLocalSolid(1, 17.2, 8.0, [0.55, 1.82, 0.4], [1.92, 0.44, 2.05], PALETTE.templeGold);
    addLocalSolid(1, 17.2, 8.0, [0.55, 2.06, 0.4], [2.02, 0.08, 2.15], 0xfaf6ec);
    addLocalSolid(1, 17.2, 8.0, [0.55, 2.26, 0.4], [1.36, 0.34, 1.46], PALETTE.terracotta);
    addLocalSolid(1, 17.2, 8.0, [0.55, 2.45, 0.4], [1.44, 0.07, 1.54], 0xfaf6ec);
    addLocalSolid(1, 17.2, 8.0, [-0.72, 0.68, 0.4], [0.16, 0.92, 0.82], 0x2c221b);
    lSpheres.push({ pos: [17.2 - 0.72, 0.78, 8.0 + 0.4], radius: 0.075 });

    // Karpagambal Amman North Shrine + Cornices
    addLocalSolid(1, 17.2, 8.0, [-0.25, 0.72, -2.25], [1.68, 1.0, 2.1], 0xf4efe4);
    addLocalSolid(1, 17.2, 8.0, [-1.08, 0.58, -2.25], [0.14, 0.72, 0.64], 0x2c221b);
    addLocalSolid(1, 17.2, 8.0, [-0.25, 1.24, -2.25], [1.8, 0.09, 2.22], 0xfaf6ec);
    addLocalSolid(1, 17.2, 8.0, [-0.25, 1.78, -2.25], [1.48, 0.08, 1.8], 0xfaf6ec);
    addLocalSolid(1, 17.2, 8.0, [-0.25, 2.28, -2.25], [1.18, 0.07, 1.42], 0xfaf6ec);
    addLocalSolid(1, 17.2, 8.0, [-0.25, 2.74, -2.25], [0.9, 0.07, 1.08], 0xfaf6ec);
    lSpheres.push({ pos: [17.2 - 1.1, 0.65, 8.0 - 2.25], radius: 0.06 });

    // Sacred Teppakulam Tank 3-tier descending granite ghats & Neerazhi Mandapam base
    addLocalSolid(1, 17.2, 8.0, [3.12, 0.18, 0], [3.38, 0.16, 4.52], 0xd6cdb8);
    addLocalSolid(1, 17.2, 8.0, [3.12, 0.27, 0], [3.12, 0.16, 4.24], 0xe2dac8);
    addLocalSolid(1, 17.2, 8.0, [3.12, 0.35, 0], [2.82, 0.14, 3.94], 0xebe4d4);
    addLocalSolid(1, 17.2, 8.0, [3.12, 0.44, 0], [0.88, 0.24, 0.88], 0xece5d6);
    addLocalSolid(1, 17.2, 8.0, [3.12, 0.94, 0], [0.92, 0.12, 0.92], PALETTE.terracotta);

    // Kodimaram mast + 3 brass rings + Nandi Mandapam pillars + Sanctum Mandapam pillars + Teppakulam pillars & Deepa Stambhams
    cyls.push(
      { landmarkId: 1, pos: [17.2 - 1.25, 1.56, 8.0 + 0.4], radius: 0.058, height: 2.15, color: PALETTE.templeGold },
      { landmarkId: 1, pos: [17.2 - 1.25, 1.2, 8.0 + 0.4], radius: 0.082, height: 0.035, color: 0xf5cc60 },
      { landmarkId: 1, pos: [17.2 - 1.25, 1.75, 8.0 + 0.4], radius: 0.082, height: 0.035, color: 0xf5cc60 },
      { landmarkId: 1, pos: [17.2 - 1.25, 2.3, 8.0 + 0.4], radius: 0.082, height: 0.035, color: 0xf5cc60 },
      { landmarkId: 1, pos: [17.2 + 0.55, 2.54, 8.0 + 0.4], radius: 0.48, height: 0.28, color: 0xfaf6ec }
    );
    // Nandi Mandapam 4 pillars
    [
      [-0.68, 0.14],
      [-0.16, 0.14],
      [-0.68, 0.66],
      [-0.16, 0.66],
    ].forEach(([nx, nz]) =>
      cyls.push({ landmarkId: 1, pos: [17.2 + nx, 0.61, 8.0 + nz], radius: 0.045, height: 0.54, color: 0xf2ecdc })
    );
    // Sanctum Mandapam outer verandah columns
    [-0.85, 1.95].forEach((px) =>
      [-0.95, 0.4, 1.75].forEach((pz) =>
        cyls.push({ landmarkId: 1, pos: [17.2 + px, 0.88, 8.0 + pz], radius: 0.068, height: 1.32, color: 0xf5f0e2 })
      )
    );
    // Neerazhi Mandapam columns in tank
    [
      [2.82, -0.3],
      [3.42, -0.3],
      [2.82, 0.3],
      [3.42, 0.3],
    ].forEach(([px, pz]) =>
      cyls.push({ landmarkId: 1, pos: [17.2 + px, 0.7, 8.0 + pz], radius: 0.045, height: 0.44, color: 0xf7f5ef })
    );
    // Teppakulam corner Deepa Stambham lamp pillars & Eastern Gate Vilakku lamps
    [
      [1.56, -2.02],
      [4.68, -2.02],
      [1.56, 2.02],
      [4.68, 2.02],
      [4.88, -1.55],
      [4.88, 1.55],
    ].forEach(([dx, dz]) => {
      cyls.push({ landmarkId: 1, pos: [17.2 + dx, 0.56, 8.0 + dz], radius: 0.065, height: 0.42, color: 0xd6cdb8 });
      lSpheres.push({ pos: [17.2 + dx, 0.82, 8.0 + dz], radius: 0.075 });
    });

    // 2. Marina Beach umbrella poles [28.5, 0, 7.5]
    [
      [2.8, -16],
      [3.5, -10],
      [3.0, -4.5],
      [3.6, 4.5],
      [2.8, 19.5],
      [3.4, 25.0],
    ].forEach(([ux, uz]) =>
      cyls.push({ landmarkId: 2, pos: [28.5 + ux, 0.55, 7.5 + uz], radius: 0.04, height: 1.1, color: 0x5d4b3b })
    );

    // 3. T. Nagar Bazaar [-8.5, 0, 8.0]
    addLocalSolid(3, -8.5, 8.0, [0, 0.08, 0], [8.8, 0.16, 9.2], 0xe8e2d3);
    addLocalSolid(3, -8.5, 8.0, [-2.1, 4.02, -2.1], [3.8, 0.3, 3.6], 0xd46f4f);
    addLocalSolid(3, -8.5, 8.0, [-2.1, 1.3, 0.0], [3.6, 0.2, 0.9], 0xd9a13b);
    addLocalSolid(3, -8.5, 8.0, [2.2, 3.4, -2.1], [3.6, 0.28, 3.6], 0x5d9968);
    addLocalSolid(3, -8.5, 8.0, [-2.0, 1.2, 4.0], [3.4, 0.2, 0.8], 0xc96951);
    addLocalSolid(3, -8.5, 8.0, [2.2, 4.6, 3.6], [2.0, 0.65, 0.25], 0xf5d46e);
    [
      [0, -0.1, 0xd96e57],
      [0, 1.6, 0x5f96b8],
    ].forEach(([sx, sz, scol]) => {
      addLocalSolid(3, -8.5, 8.0, [sx, 0.46, sz], [1.1, 0.6, 0.8], 0xf7f4ec);
      addLocalSolid(3, -8.5, 8.0, [sx, 0.88, sz], [1.25, 0.14, 0.95], scol);
    });

    // 4. Guindy National Park [-0.4, 0, 28.0]
    flat.push({ landmarkId: 4, pos: [-0.4, 0.04, 28.0], size: [16.4, 0.06, 11.4], color: PALETTE.grassPark });
    [
      [2.55, 0.4],
      [3.85, 0.4],
      [2.55, 1.6],
      [3.85, 1.6],
    ].forEach(([px, pz]) =>
      cyls.push({ landmarkId: 4, pos: [-0.4 + px, 0.85, 28.0 + pz], radius: 0.08, height: 1.2, color: 0x70553e })
    );

    // 6. Express Ave [4.6, 0, -5.8]
    addLocalSolid(6, 4.6, -5.8, [-1.9, 9.35, -2.0], [2.9, 0.3, 2.9], 0xf2efe6);
    addLocalSolid(6, 4.6, -5.8, [1.9, 11.0, 0.6], [2.4, 0.4, 2.4], 0x5c6b7a);

    // 7. TIDEL Park [17.2, 0, 28.0]
    addLocalSolid(7, 17.2, 28.0, [0, 0.09, 0], [7.8, 0.18, 9.0], 0xe3e7ec);
    addLocalSolid(7, 17.2, 28.0, [-1.7, 7.72, -1.6], [3.3, 0.28, 3.3], 0xf2f0ea, [0, 0.18, 0]);
    addLocalSolid(7, 17.2, 28.0, [1.7, 8.92, 1.4], [3.5, 0.3, 3.5], 0xf2f0ea, [0, 0.18, 0]);

    // 8. Chennai Central [-8.0, 0, -28.0]
    addLocalSolid(8, -8.0, -28.0, [0, 0.85, 2.05], [4.4, 1.7, 0.9], 0xf7f4ec);
    addLocalSolid(8, -8.0, -28.0, [-5.4, 3.4, 0.2], [2.4, 1.2, 3.4], PALETTE.terracotta);
    addLocalSolid(8, -8.0, -28.0, [5.4, 3.4, 0.2], [2.4, 1.2, 3.4], PALETTE.terracotta);
    addLocalSolid(8, -8.0, -28.0, [0, 4.2, 0.4], [2.2, 3.4, 2.2], 0xf7f5ef);
    addLocalSolid(8, -8.0, -28.0, [0, 0.16, -2.3], [18.8, 0.25, 2.1], 0xd9d0be);
    addLocalSolid(8, -8.0, -28.0, [0, 2.1, -2.3], [17.2, 0.16, 2.0], 0xeae3d3);
    addLocalSolid(8, -8.0, -28.0, [0, 2.75, -4.6], [1.3, 0.55, 6.4], 0x6d7582);
    [-6.8, -2.3, 2.3, 6.8].forEach((px) =>
      cyls.push({ landmarkId: 8, pos: [-8.0 + px, 1.15, -28.0 - 2.3], radius: 0.07, height: 1.9, color: 0x5e646e })
    );

    // 9. Tambaram Airport [-34.5, 0, 31.2]
    flat.push({ landmarkId: 9, pos: [-34.5, 0.03, 31.2], size: [11.2, 0.04, 18.6], color: 0xaec495 });
    flat.push({ landmarkId: 9, pos: [-34.5 - 2.0, 0.06, 31.2], size: [3.8, 0.08, 17.6], color: 0x464b54 });
    flat.push({ landmarkId: 9, pos: [-34.5 + 0.8, 0.07, 31.2 + 1.5], size: [2.6, 0.06, 1.8], color: 0x666c75 });
    flat.push({ landmarkId: 9, pos: [-34.5 + 3.0, 0.06, 31.2 - 0.4], size: [4.2, 0.09, 13.6], color: 0xded9cc });
    [-6.4, -4.4, -2.4, -0.4, 1.6, 3.6, 5.6].forEach((rz) =>
      flat.push({ landmarkId: 9, pos: [-34.5 - 2.0, 0.11, 31.2 + rz], size: [0.16, 0.01, 1.0], color: 0xf5f2e8 })
    );
    [-8.1, 8.1].forEach((tz) =>
      [-1.2, -0.4, 0.4, 1.2].forEach((kx) =>
        flat.push({ landmarkId: 9, pos: [-34.5 - 2.0 + kx, 0.11, 31.2 + tz], size: [0.28, 0.01, 0.9], color: 0xf5f2e8 })
      )
    );
    [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].forEach((lz) =>
      [-3.75, -0.25].forEach((lx) =>
        lSpheres.push({ pos: [-34.5 + lx, 0.15, 31.2 + lz], radius: 0.1 })
      )
    );

    // 10. Ripon Building [-20.5, 0, -27.8]
    addLocalSolid(10, -20.5, -27.8, [0, 1.2, 0], [5.8, 2.4, 3.4], 0xfaf8f2);
    addLocalSolid(10, -20.5, -27.8, [0, 2.6, 0], [1.6, 2.8, 1.6], 0xfaf8f2);

    // 11. Semmozhi Poonga columns [-8.5, 0, -5.8]
    [0, 1.57, 3.14, 4.71].forEach((a) =>
      cyls.push({
        landmarkId: 11,
        pos: [-8.5 + Math.cos(a) * 0.85, 0.75, -5.8 + Math.sin(a) * 0.85],
        radius: 0.06,
        height: 1.15,
        color: 0xf7f5ef,
      })
    );

    // 12. Napier Bridge [24.0, 0, -18.5]
    addLocalSolid(12, 24.0, -18.5, [0, 0.12, 0], [3.4, 0.2, 5.2], 0xd9d3c6);
    [-1.48, 1.48].forEach((ax) => {
      [-1.4, -0.7, 0, 0.7, 1.4].forEach((hz) => {
        const h = Math.sqrt(Math.max(0.1, 2.25 * 2.25 - hz * hz));
        cyls.push({
          landmarkId: 12,
          pos: [24.0 + ax, 0.24 + h * 0.5, -18.5 + hz],
          radius: 0.03,
          height: h,
          color: 0xe6e2d8,
        });
      });
      lBoxes.push({ landmarkId: 12, pos: [24.0 + ax, 0.32, -18.5], size: [0.08, 0.08, 4.4] });
    });

    // 13. Chepauk Stadium floodlights [17.2, 0, -5.8]
    [
      [-3.4, -3.9],
      [3.4, -3.9],
      [-3.4, 3.9],
      [3.4, 3.9],
    ].forEach(([fx, fz]) => {
      cyls.push({ landmarkId: 13, pos: [17.2 + fx, 2.2, -5.8 + fz], radius: 0.12, height: 4.4, color: 0x5c6470 });
      lBoxes.push({
        landmarkId: 13,
        pos: [17.2 + fx, 4.45, -5.8 + fz],
        rot: [0, Math.atan2(-fx, -fz), 0],
        size: [0.85, 0.42, 0.14],
      });
    });

    // 14. Santhome Basilica [27.6, 0, 13.6]
    addLocalSolid(14, 27.6, 13.6, [0, 0.1, 0], [3.4, 0.2, 5.4], 0xe6dfd0);
    addLocalSolid(14, 27.6, 13.6, [0, 2.9, 1.5], [1.3, 3.2, 1.3], 0xfaf8f2);
    [-0.9, 0.9].forEach((px) =>
      addLocalSolid(14, 27.6, 13.6, [px, 3.0, 1.75], [0.42, 1.1, 0.42], 0xfaf8f2)
    );
    cyls.push({ landmarkId: 14, pos: [27.6, 7.7, 13.6 + 1.5], radius: 0.03, height: 0.55, color: PALETTE.templeGold });

    // 15. LIC Building [3.6, 0, 7.2]
    [-1.8, -0.9, 0, 0.9, 1.8].forEach((fx) =>
      addLocalSolid(15, 3.6, 7.2, [fx, 5.4, 0], [0.14, 8.2, 2.02], 0xf2efe6)
    );
    addLocalSolid(15, 3.6, 7.2, [0, 9.65, 0], [4.6, 0.35, 2.05], 0xf2efe6);
    lBoxes.push({ landmarkId: 15, pos: [3.6, 10.1, 7.2], size: [2.2, 0.48, 0.38] });

    // Valluvar Kottam [-20.5, 0, -6.0]
    addLocalSolid(null, -20.5, -6.0, [0, 0.3, 0], [4.4, 0.6, 3.8], 0xe3d8c3);
    addLocalSolid(null, -20.5, -6.0, [0, 1.3, 0], [2.2, 1.4, 2.2], 0xd9c7a6);

    // Marina Beach Food Stalls
    MARINA_FOOD_STALLS.forEach((st) => {
      addLocalSolid(null, st.x, st.z, [0, 0.28, 0], [0.75, 0.55, 0.95], 0xf4efe4);
      addLocalSolid(null, st.x, st.z, [0, 0.82, 0], [0.92, 0.14, 1.1], st.awningColor);
      lSpheres.push({ pos: [st.x, 0.65, st.z], radius: 0.07 });
    });

    // MTC Bus Stops
    MTC_BUS_STOPS.forEach((bs) => {
      const c = Math.cos(bs.rotY);
      const s = Math.sin(bs.rotY);
      const rotXZ = (lx: number, ly: number, lz: number): [number, number, number] => [
        bs.x + lx * c + lz * s,
        ly,
        bs.z - lx * s + lz * c,
      ];
      solid.push({ landmarkId: null, pos: rotXZ(0, 0.04, 0), rot: [0, bs.rotY, 0], size: [1.6, 0.08, 0.72], color: 0xd9d2c4 });
      solid.push({ landmarkId: null, pos: rotXZ(0, 0.4, -0.28), rot: [0, bs.rotY, 0], size: [1.45, 0.62, 0.08], color: 0x5c89b5 });
      solid.push({ landmarkId: null, pos: rotXZ(0, 0.78, -0.02), rot: [0, bs.rotY, 0], size: [1.68, 0.1, 0.78], color: 0x1d6fa5 });
      solid.push({ landmarkId: null, pos: rotXZ(0.92, 0.48, 0), rot: [0, bs.rotY, 0], size: [0.08, 0.95, 0.08], color: 0xf5c43d });
    });

    // Streetlamp bulbs
    STREETLAMP_POSITIONS.forEach(([lx, lz]) => {
      lSpheres.push({ pos: [lx, 1.85, lz], radius: 0.14 });
    });

    return {
      solidBoxes: solid,
      flatBoxes: flat,
      cylSpecs: cyls,
      lampSpheres: lSpheres,
      lampBoxes: lBoxes,
    };
  }, []);
  const shrubs = useMemo(() => {
    const spots: { x: number; z: number; scale: number; bloomColor: number; bushColor: number }[] = [];
    const bloomPalette = [0xe11d48, 0xdb2777, 0xf59e0b, 0xf97316, 0xf43f5e, 0xa855f7];
    const bushPalette = [0x2f7d36, 0x3b8e42, 0x266b2d, 0x459a49];

    // Semmozhi Poonga floral rings
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = i % 2 === 0 ? 3.35 : 4.25;
      spots.push({
        x: -8.5 + Math.cos(a) * rad,
        z: -5.8 + Math.sin(a) * rad,
        scale: 0.72 + (i % 3) * 0.14,
        bloomColor: bloomPalette[i % bloomPalette.length],
        bushColor: bushPalette[i % bushPalette.length],
      });
    }
    // Guindy National Park perimeter flora
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + 0.18;
      const radX = 3.8 + (i % 3) * 1.15;
      const radZ = 3.6 + ((i + 1) % 3) * 1.05;
      spots.push({
        x: -0.4 + Math.cos(a) * radX,
        z: 28.0 + Math.sin(a) * radZ,
        scale: 0.78 + (i % 4) * 0.12,
        bloomColor: bloomPalette[(i + 2) % bloomPalette.length],
        bushColor: bushPalette[i % bushPalette.length],
      });
    }
    // Kapaleeshwarar Temple garden borders
    [
      [12.1, 3.0], [12.1, 13.0], [22.4, 3.0], [22.4, 13.0],
      [14.2, 2.8], [20.2, 2.8], [14.2, 13.2], [20.2, 13.2],
    ].forEach(([sx, sz], i) => {
      spots.push({
        x: sx,
        z: sz,
        scale: 0.8,
        bloomColor: bloomPalette[(i + 1) % bloomPalette.length],
        bushColor: bushPalette[i % bushPalette.length],
      });
    });
    // Marina Promenade & Riverbank lush shrubs (clear of bridges & water)
    const parkX = [-33, -22, -10, -5, 4, 15, 20, 26.2];
    parkX.forEach((px, i) => {
      spots.push({
        x: px,
        z: -15.8 - (i % 2) * 0.25,
        scale: 0.75 + (i % 3) * 0.15,
        bloomColor: bloomPalette[i % bloomPalette.length],
        bushColor: bushPalette[i % bushPalette.length],
      });
      spots.push({
        x: px + 1.2,
        z: 15.6 + (i % 2) * 0.25,
        scale: 0.76 + ((i + 1) % 3) * 0.14,
        bloomColor: bloomPalette[(i + 3) % bloomPalette.length],
        bushColor: bushPalette[(i + 1) % bushPalette.length],
      });
    });
    // Add flowering shrubs near selected neem/palm street pockets
    trees.filter((_, idx) => idx % 4 === 0).slice(0, 32).forEach((t, i) => {
      spots.push({
        x: t.x + Math.cos(t.rotY) * 0.45,
        z: t.z + Math.sin(t.rotY) * 0.45,
        scale: 0.65 + (i % 3) * 0.1,
        bloomColor: bloomPalette[i % bloomPalette.length],
        bushColor: bushPalette[i % bushPalette.length],
      });
    });
    return spots;
  }, [trees]);

  const denseFacadeTex = useMemo(() => createDenseFacadeTextures(), []);
  const palmTrunkGeo = useMemo(() => createCurvedPalmTrunkGeometry(), []);
  const palmCrownGeo = useMemo(() => createPalmFrondCrownGeometry(), []);
  const neemCrownGeo = useMemo(() => createLushCanopyGeometry(), []);
  const napierCheckerTex = useMemo(() => createNapierCheckerTexture(), []);

  useEffect(() => {
    return () => {
      denseFacadeTex.map.dispose();
      denseFacadeTex.emissiveMap.dispose();
      palmTrunkGeo.dispose();
      palmCrownGeo.dispose();
      neemCrownGeo.dispose();
      napierCheckerTex.dispose();
    };
  }, [denseFacadeTex, palmTrunkGeo, palmCrownGeo, neemCrownGeo, napierCheckerTex]);

  // Populate dense instanced residential/commercial fabric
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (denseWallRef.current && denseRoofRef.current) {
      denseBuildings.forEach((b, i) => {
        dummy.position.set(b.x, b.h * 0.5, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        denseWallRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHex(b.wallColor);
        denseWallRef.current!.setColorAt(i, color);

        const roofH = b.hasTerracottaRoof ? 0.24 : 0.14;
        dummy.position.set(b.x, b.h + roofH * 0.5, b.z);
        dummy.scale.set(b.w + 0.08, roofH, b.d + 0.08);
        dummy.updateMatrix();
        denseRoofRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHex(b.hasTerracottaRoof ? b.roofColor : 0xebe6dc);
        denseRoofRef.current!.setColorAt(i, color);
      });
      denseWallRef.current.instanceMatrix.needsUpdate = true;
      denseRoofRef.current.instanceMatrix.needsUpdate = true;
      if (denseWallRef.current.instanceColor) {
        denseWallRef.current.instanceColor.needsUpdate = true;
      }
      if (denseRoofRef.current.instanceColor) {
        denseRoofRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (denseTankRef.current) {
      tankBuildings.forEach((b, i) => {
        const roofH = b.hasTerracottaRoof ? 0.24 : 0.14;
        dummy.position.set(
          b.x + b.tankOffsetX,
          b.h + roofH + 0.12,
          b.z + b.tankOffsetZ
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        denseTankRef.current!.setMatrixAt(i, dummy.matrix);
      });
      denseTankRef.current.instanceMatrix.needsUpdate = true;
    }

    if (densePenthouseRef.current) {
      penthouseBuildings.forEach((b, i) => {
        const roofH = b.hasTerracottaRoof ? 0.24 : 0.14;
        const pw = Math.min(0.68, b.w * 0.36);
        const pd = Math.min(0.68, b.d * 0.36);
        const ph = 0.26 + (i % 3) * 0.06;
        dummy.position.set(
          b.x - b.w * 0.14,
          b.h + roofH + ph * 0.5,
          b.z - b.d * 0.12
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(pw, ph, pd);
        dummy.updateMatrix();
        densePenthouseRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHex(i % 2 === 0 ? 0xe5dfd3 : 0xd2cbc0);
        densePenthouseRef.current!.setColorAt(i, color);
      });
      densePenthouseRef.current.instanceMatrix.needsUpdate = true;
      if (densePenthouseRef.current.instanceColor) {
        densePenthouseRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (denseAwningRef.current) {
      const awningColors = [0xd95f43, 0x2f858d, 0xe3a83b, 0x346ca6, 0x3e8c5f];
      awningBuildings.forEach((b, i) => {
        const sideSign = i % 2 === 0 ? 1 : -1;
        dummy.position.set(
          b.x,
          0.64,
          b.z + sideSign * (b.d * 0.5 + 0.11)
        );
        dummy.rotation.set(sideSign * 0.18, 0, 0);
        dummy.scale.set(b.w * 0.78, 0.08, 0.24);
        dummy.updateMatrix();
        denseAwningRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHex(awningColors[i % awningColors.length]);
        denseAwningRef.current!.setColorAt(i, color);
      });
      denseAwningRef.current.instanceMatrix.needsUpdate = true;
      if (denseAwningRef.current.instanceColor) {
        denseAwningRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [denseBuildings, tankBuildings, penthouseBuildings, awningBuildings]);

  // Populate coconut palms, coconuts, neem trees & flowering shrubs
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palmColors = [
      new THREE.Color(0x419444),
      new THREE.Color(0x4ea64e),
      new THREE.Color(0x368038),
    ];
    const neemColors = [
      new THREE.Color(0x317c35),
      new THREE.Color(0x409244),
      new THREE.Color(0x52a64f),
      new THREE.Color(0x286b2c),
    ];

    if (palmTrunkRef.current && palmCrownRef.current) {
      palmTrees.forEach((t, i) => {
        const s = t.scale;
        dummy.position.set(t.x, 0, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        palmTrunkRef.current!.setMatrixAt(i, dummy.matrix);

        const tipOffset = 0.24 * s;
        const crownX = t.x + Math.sin(t.rotY) * tipOffset;
        const crownY = 2.35 * s;
        const crownZ = t.z + Math.cos(t.rotY) * tipOffset;

        dummy.position.set(crownX, crownY, crownZ);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(s * 1.15, s * 1.05, s * 1.15);
        dummy.updateMatrix();
        palmCrownRef.current!.setMatrixAt(i, dummy.matrix);
        palmCrownRef.current!.setColorAt(i, palmColors[i % palmColors.length]);

        if (palmCoconutRef.current) {
          dummy.position.set(crownX, crownY - 0.14 * s, crownZ);
          dummy.rotation.set(0, t.rotY + 0.4, 0);
          dummy.scale.set(s * 1.2, s * 0.9, s * 1.2);
          dummy.updateMatrix();
          palmCoconutRef.current.setMatrixAt(i, dummy.matrix);
        }
      });
      palmTrunkRef.current.instanceMatrix.needsUpdate = true;
      palmCrownRef.current.instanceMatrix.needsUpdate = true;
      if (palmCrownRef.current.instanceColor) {
        palmCrownRef.current.instanceColor.needsUpdate = true;
      }
      if (palmCoconutRef.current) {
        palmCoconutRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    if (neemTrunkRef.current && neemCrownRef.current) {
      neemTrees.forEach((t, i) => {
        const s = t.scale;
        dummy.position.set(t.x, 0.55 * s, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        neemTrunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 1.48 * s, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(s, s * 0.94, s);
        dummy.updateMatrix();
        neemCrownRef.current!.setMatrixAt(i, dummy.matrix);
        neemCrownRef.current!.setColorAt(i, neemColors[i % neemColors.length]);
      });
      neemTrunkRef.current.instanceMatrix.needsUpdate = true;
      neemCrownRef.current.instanceMatrix.needsUpdate = true;
      if (neemCrownRef.current.instanceColor) {
        neemCrownRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (flowerBushRef.current && flowerBloomRef.current) {
      shrubs.forEach((sh, i) => {
        const s = sh.scale;
        dummy.position.set(sh.x, 0.16 * s, sh.z);
        dummy.rotation.set(0, i * 0.9, 0);
        dummy.scale.set(s * 1.15, s * 0.85, s * 1.15);
        dummy.updateMatrix();
        flowerBushRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHex(sh.bushColor);
        flowerBushRef.current!.setColorAt(i, color);

        dummy.position.set(sh.x, 0.25 * s, sh.z);
        dummy.rotation.set(0.2, i * 1.1, 0);
        dummy.scale.set(s * 0.9, s * 0.72, s * 0.9);
        dummy.updateMatrix();
        flowerBloomRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHex(sh.bloomColor);
        flowerBloomRef.current!.setColorAt(i, color);
      });
      flowerBushRef.current.instanceMatrix.needsUpdate = true;
      flowerBloomRef.current.instanceMatrix.needsUpdate = true;
      if (flowerBushRef.current.instanceColor) {
        flowerBushRef.current.instanceColor.needsUpdate = true;
      }
      if (flowerBloomRef.current.instanceColor) {
        flowerBloomRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [palmTrees, neemTrees, shrubs]);

  // Populate batched landmark boxes, decorative cylinders, streetlamps & glowing bulbs
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const populateBoxes = (mesh: THREE.InstancedMesh | null, list: BoxInstanceSpec[]) => {
      if (!mesh) return;
      list.forEach((b, i) => {
        dummy.position.set(...b.pos);
        if (b.rot) dummy.rotation.set(...b.rot);
        else dummy.rotation.set(0, 0, 0);
        dummy.scale.set(...b.size);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        color.setHex(b.color);
        mesh.setColorAt(i, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
    };

    populateBoxes(landmarkSolidBoxRef.current, solidBoxes);
    populateBoxes(landmarkFlatBoxRef.current, flatBoxes);

    if (landmarkCylInstRef.current) {
      cylSpecs.forEach((c, i) => {
        dummy.position.set(...c.pos);
        if (c.rot) dummy.rotation.set(...c.rot);
        else dummy.rotation.set(0, 0, 0);
        dummy.scale.set(c.radius, c.height, c.radius);
        dummy.updateMatrix();
        landmarkCylInstRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHex(c.color);
        landmarkCylInstRef.current!.setColorAt(i, color);
      });
      landmarkCylInstRef.current.instanceMatrix.needsUpdate = true;
      if (landmarkCylInstRef.current.instanceColor) {
        landmarkCylInstRef.current.instanceColor.needsUpdate = true;
      }
      landmarkCylInstRef.current.computeBoundingBox();
      landmarkCylInstRef.current.computeBoundingSphere();
    }

    if (streetlampPoleRef.current) {
      STREETLAMP_POSITIONS.forEach(([lx, lz], i) => {
        dummy.position.set(lx, 0.9, lz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        streetlampPoleRef.current!.setMatrixAt(i, dummy.matrix);
      });
      streetlampPoleRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lampSphereInstRef.current) {
      lampSpheres.forEach((s, i) => {
        dummy.position.set(...s.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(s.radius);
        dummy.updateMatrix();
        lampSphereInstRef.current!.setMatrixAt(i, dummy.matrix);
      });
      lampSphereInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lampBoxInstRef.current) {
      lampBoxes.forEach((b, i) => {
        dummy.position.set(...b.pos);
        if (b.rot) dummy.rotation.set(...b.rot);
        else dummy.rotation.set(0, 0, 0);
        dummy.scale.set(...b.size);
        dummy.updateMatrix();
        lampBoxInstRef.current!.setMatrixAt(i, dummy.matrix);
      });
      lampBoxInstRef.current.instanceMatrix.needsUpdate = true;
      lampBoxInstRef.current.computeBoundingBox();
      lampBoxInstRef.current.computeBoundingSphere();
    }
  }, [solidBoxes, flatBoxes, cylSpecs, lampSpheres, lampBoxes]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (denseWallMatRef.current) {
      denseWallMatRef.current.emissiveIntensity =
        nightFactorRef.current * 0.95 * (1 - monsoonFactorRef.current * 0.18);
    }
    if (beamGroupRef.current) {
      beamGroupRef.current.rotation.y = t * 0.65;
      LIGHTHOUSE_BEAM_MAT.opacity =
        Math.max(nightFactorRef.current, monsoonFactorRef.current * 0.55) * 0.36;
    }
    if (lakeRef.current) {
      const m = lakeRef.current.material as THREE.MeshStandardMaterial;
      m.opacity = 0.88 + Math.sin(t * 2.2) * 0.04;
    }
    if (radarRef.current) {
      radarRef.current.rotation.y = t * 1.4;
    }
    const h = ((timeOfDayRef.current % 24) + 24) % 24;
    if (hourHandRef.current) {
      hourHandRef.current.rotation.z = -(((h % 12) / 12) * Math.PI * 2);
    }
    if (minuteHandRef.current) {
      minuteHandRef.current.rotation.z = -((h % 1) * Math.PI * 2);
    }
  });

  const makeHandlers = (landmarkId: number) => {
    const landmark = CHENNAI_LANDMARKS.find((l) => l.id === landmarkId)!;
    return {
      onClick: (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (dragStateRef.current.moved) return;
        onSelectLandmark(landmark);
      },
      onPointerOver: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      },
      onPointerOut: () => {
        document.body.style.cursor = 'auto';
      },
    };
  };

  const makeInstHandlers = <T extends { landmarkId: number | null }>(list: T[]) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (e.instanceId === undefined) return;
      const spec = list[e.instanceId];
      if (!spec || spec.landmarkId === null) return;
      e.stopPropagation();
      if (dragStateRef.current.moved) return;
      const landmark = CHENNAI_LANDMARKS.find((l) => l.id === spec.landmarkId);
      if (landmark) onSelectLandmark(landmark);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      if (e.instanceId === undefined) return;
      const spec = list[e.instanceId];
      if (!spec || spec.landmarkId === null) return;
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      document.body.style.cursor = 'auto';
    },
  });

  return (
    <group>
      {/* 1. KAPALEESHWARAR TEMPLE (Authentic 7-tier Sculpted Dravidian Raja Gopuram, Cross-Free Kodimaram, Golden Vimana & Teppakulam) */}
      <group position={[17.2, 0, 8.0]} {...makeHandlers(1)}>
        {/* Red-and-white vertical striped Prakaram compound walls */}
        <InkBox
          args={[9.8, 0.92, 0.32]}
          position={[0, 0.58, -4.5]}
          material={BUILDING_MATERIALS.templeStripeWall}
        />
        <InkBox
          args={[9.8, 0.92, 0.32]}
          position={[0, 0.58, 4.5]}
          material={BUILDING_MATERIALS.templeStripeWall}
        />
        <InkBox
          args={[0.32, 0.92, 9.0]}
          position={[-4.74, 0.58, 0]}
          material={BUILDING_MATERIALS.templeStripeWall}
        />
        <InkBox
          args={[0.32, 0.92, 2.8]}
          position={[4.74, 0.58, -3.1]}
          material={BUILDING_MATERIALS.templeStripeWall}
        />
        <InkBox
          args={[0.32, 0.92, 2.8]}
          position={[4.74, 0.58, 3.1]}
          material={BUILDING_MATERIALS.templeStripeWall}
        />
        {/* Prakaram corner Kalasam urn spires */}
        {[
          [-4.74, -4.5],
          [-4.74, 4.5],
          [4.74, -4.5],
          [4.74, 4.5],
        ].map(([cx, cz], idx) => (
          <group key={`tc_${idx}`} position={[cx, 1.16, cz]}>
            <mesh>
              <sphereGeometry args={[0.14, 10, 8]} />
              <meshStandardMaterial color={PALETTE.templeGold} roughness={0.35} metalness={0.35} />
            </mesh>
            <InkCone args={[0.14, 0.34, 10]} position={[0, 0.24, 0]} color={PALETTE.templeGold} />
          </group>
        ))}

        {/* 7-Tier Polychrome Sculpted Raja Gopuram */}
        {[
          [2.15, 2.65, 0.78, 3.25],
          [2.90, 2.38, 0.72, 2.92],
          [3.59, 2.12, 0.66, 2.60],
          [4.22, 1.86, 0.60, 2.28],
          [4.79, 1.60, 0.54, 1.98],
          [5.31, 1.32, 0.50, 1.68],
          [5.82, 1.02, 0.52, 1.38],
        ].map(([ty, tw, th, td], idx) => (
          <InkBox
            key={`rg_tier_${idx}`}
            args={[tw, th, td]}
            position={[-2.95, ty, 0]}
            material={BUILDING_MATERIALS.templeGopuramTier}
          />
        ))}
        {/* Barrel-vaulted Sala Shikhara roof with Kirtimukha end medallions & 7 Golden Kalasams */}
        <InkCylinder
          args={[0.42, 0.48, 1.38, 16]}
          position={[-2.95, 6.32, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          color={PALETTE.templeGold}
        />
        {[-0.71, 0.71].map((ez) => (
          <mesh key={`kirti_${ez}`} position={[-2.95, 6.32, ez]}>
            <cylinderGeometry args={[0.42, 0.42, 0.05, 16]} />
            <meshStandardMaterial color={0xd9583c} roughness={0.6} />
          </mesh>
        ))}
        {[-0.54, -0.36, -0.18, 0, 0.18, 0.36, 0.54].map((kz) => (
          <group key={kz} position={[-2.95, 6.82, kz]}>
            <mesh>
              <sphereGeometry args={[0.055, 8, 8]} />
              <meshStandardMaterial color={0xf5cc60} roughness={0.28} metalness={0.45} />
            </mesh>
            <InkCone args={[0.065, 0.28, 10]} position={[0, 0.14, 0]} color={0xf5cc60} />
          </group>
        ))}

        {/* Cross-Free Kodimaram Finial: Golden Kalasam Urn & One-Sided Saffron Temple Flag */}
        <group position={[-1.25, 2.66, 0.4]}>
          <mesh>
            <sphereGeometry args={[0.068, 10, 8]} />
            <meshStandardMaterial color={0xf5cc60} roughness={0.25} metalness={0.5} />
          </mesh>
          <InkCone args={[0.075, 0.24, 12]} position={[0, 0.16, 0]} color={0xf5cc60} />
          <mesh position={[0.18, -0.22, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.11, 0.32, 4]} />
            <meshStandardMaterial color={0xe05324} roughness={0.7} />
          </mesh>
        </group>

        {/* Stylized Stone Nandi & Mandapam Dome Facing East Sanctum */}
        <mesh position={[-0.42, 0.45, 0.4]}>
          <boxGeometry args={[0.26, 0.16, 0.14]} />
          <meshStandardMaterial color={0x5c5850} roughness={0.85} />
        </mesh>
        <mesh position={[-0.26, 0.55, 0.4]}>
          <sphereGeometry args={[0.08, 8, 8]} />
          <meshStandardMaterial color={0x5c5850} roughness={0.85} />
        </mesh>
        <InkCone args={[0.26, 0.28, 12]} position={[-0.42, 1.24, 0.4]} color={PALETTE.templeGold} />

        {/* Main Garbhagriha Sanctum Rounded Golden Dravidian Stupi Dome & Kalasam */}
        <mesh position={[0.55, 2.68, 0.4]} castShadow>
          <sphereGeometry args={[0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
          <meshStandardMaterial color={PALETTE.templeGold} roughness={0.32} metalness={0.38} />
        </mesh>
        <InkCone args={[0.14, 0.46, 12]} position={[0.55, 3.42, 0.4]} color={0xf5cc60} />

        {/* Karpagambal Amman North Shrine 3-tier Chinna Gopuram & 5 Kalasams */}
        {[
          [1.52, 1.38, 0.46, 1.72],
          [2.04, 1.10, 0.42, 1.36],
          [2.51, 0.84, 0.38, 1.04],
        ].map(([cy, cw, ch, cd], idx) => (
          <InkBox
            key={`cg_tier_${idx}`}
            args={[cw, ch, cd]}
            position={[-0.25, cy, -2.25]}
            material={BUILDING_MATERIALS.templeGopuramTier}
          />
        ))}
        <InkCylinder
          args={[0.24, 0.28, 0.96, 14]}
          position={[-0.25, 2.94, -2.25]}
          rotation={[Math.PI / 2, 0, 0]}
          color={PALETTE.templeGold}
        />
        {[-0.36, -0.18, 0, 0.18, 0.36].map((kz) => (
          <InkCone
            key={`ck_${kz}`}
            args={[0.05, 0.2, 10]}
            position={[-0.25, 3.24, -2.25 + kz]}
            color={0xf5cc60}
          />
        ))}

        {/* Sacred Teppakulam Water, Lotus Blossoms & Central Neerazhi Mandapam Dome */}
        <mesh position={[3.12, 0.43, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.48, 3.6]} />
          <meshStandardMaterial color={0x3db5c6} roughness={0.22} />
        </mesh>
        {[
          [2.38, -1.05],
          [3.78, -0.82],
          [2.3, 0.95],
          [3.76, 1.18],
          [2.48, 0.12],
        ].map(([lx, lz], idx) => (
          <group key={`tl_${idx}`} position={[lx, 0.44, lz]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.14, 10]} />
              <meshStandardMaterial color={0x2f8a4b} roughness={0.75} />
            </mesh>
            <mesh position={[0, 0.03, 0]}>
              <sphereGeometry args={[0.048, 6, 6]} />
              <meshStandardMaterial color={0xf472b6} roughness={0.5} />
            </mesh>
          </group>
        ))}
        <mesh position={[3.12, 1.0, 0]} castShadow>
          <sphereGeometry args={[0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
          <meshStandardMaterial color={PALETTE.templeGold} roughness={0.35} metalness={0.35} />
        </mesh>
        <InkCone args={[0.09, 0.34, 10]} position={[3.12, 1.48, 0]} color={0xf5cc60} />
      </group>

      {/* 2. MARINA BEACH & LIGHTHOUSE (East Coast; umbrella poles batched) */}
      <group position={[28.5, 0, 7.5]} {...makeHandlers(2)}>
        <InkCylinder args={[1.35, 1.55, 1.1, 20]} position={[0, 0.55, 0]} color={0xf7f5ef} />
        <InkCylinder args={[0.92, 1.08, 2.2, 18]} position={[0, 2.2, 0]} color={0xd95843} />
        <InkCylinder args={[0.82, 0.92, 2.1, 18]} position={[0, 4.35, 0]} color={0xfaf7ef} />
        <InkCylinder args={[0.72, 0.82, 2.0, 18]} position={[0, 6.4, 0]} color={0xd95843} />
        <InkCylinder args={[1.05, 0.95, 0.35, 20]} position={[0, 7.55, 0]} color={0x373a42} />
        <InkCylinder args={[0.62, 0.62, 0.9, 20]} position={[0, 8.15, 0]} material={LAMP_BULB_MAT} />
        <InkCone args={[0.8, 0.75, 20]} position={[0, 8.95, 0]} color={0xc94a38} />

        <group ref={beamGroupRef} position={[0, 8.15, 0]}>
          <mesh
            position={[6.5, -0.5, 0]}
            rotation={[0, 0, Math.PI / 2 + 0.08]}
            material={LIGHTHOUSE_BEAM_MAT}
          >
            <coneGeometry args={[2.6, 13, 20, 1, true]} />
          </mesh>
        </group>

        {[
          [2.8, -16, 0xe06d53],
          [3.5, -10, 0x569cd6],
          [3.0, -4.5, 0xebb14d],
          [3.6, 4.5, 0x6ba876],
          [2.8, 19.5, 0xe06d53],
          [3.4, 25.0, 0x569cd6],
        ].map(([ux, uz, ucol], idx) => (
          <InkCone key={idx} args={[0.75, 0.45, 14]} position={[ux, 1.15, uz]} color={ucol} />
        ))}
      </group>

      {/* 3. T. NAGAR BAZAAR (Textured hero shop blocks; solid roofs/awnings/stalls batched) */}
      <group position={[-8.5, 0, 8.0]} {...makeHandlers(3)}>
        <InkBox
          args={[3.6, 3.8, 3.4]}
          position={[-2.1, 1.98, -2.1]}
          material={BUILDING_MATERIALS.peachWin}
        />
        <InkBox
          args={[3.4, 3.2, 3.4]}
          position={[2.2, 1.68, -2.1]}
          material={BUILDING_MATERIALS.creamWin}
        />
        <InkBox
          args={[3.4, 2.8, 3.2]}
          position={[-2.0, 1.48, 2.2]}
          material={BUILDING_MATERIALS.sandWin}
        />
        <InkBox
          args={[3.4, 4.2, 3.2]}
          position={[2.2, 2.18, 2.2]}
          material={BUILDING_MATERIALS.terracottaWin}
        />
      </group>

      {/* 4. GUINDY NATIONAL PARK & BIRLA PLANETARIUM */}
      <group position={[-0.4, 0, 28.0]} {...makeHandlers(4)}>
        <mesh ref={lakeRef} position={[-2.4, 0.08, -0.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[2.35, 32]} />
          <meshStandardMaterial
            color={0x4fc0cf}
            roughness={0.22}
            transparent
            opacity={0.9}
          />
        </mesh>
        <InkCylinder args={[1.15, 1.25, 0.2, 16]} position={[3.2, 0.18, 1.0]} color={0xb89670} />
        <InkCone args={[1.35, 0.75, 16]} position={[3.2, 1.75, 1.0]} color={0xc96951} />

        <group position={[6.8, 0, -4.6]}>
          <InkCylinder args={[1.75, 1.85, 0.9, 28]} position={[0, 0.45, 0]} color={0xf4f1ea} />
          <mesh position={[0, 0.9, 0]} castShadow>
            <sphereGeometry args={[1.55, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshStandardMaterial color={0x28354a} roughness={0.42} metalness={0.25} />
          </mesh>
        </group>
      </group>

      {/* 5. KATHIPARA JUNCTION ROUNDABOUT (Guindy · South-West) */}
      <group
        position={[ROUNDABOUT_CENTER.x, 0, ROUNDABOUT_CENTER.z]}
        {...makeHandlers(5)}
      >
        <InkCylinder args={[2.75, 2.85, 0.24, 32]} position={[0, 0.12, 0]} color={0xe3dac6} />
        <InkCylinder args={[2.1, 2.15, 0.12, 28]} position={[0, 0.26, 0]} color={PALETTE.grass} />
        <InkCylinder args={[1.35, 1.45, 0.35, 28]} position={[0, 0.45, 0]} color={0xd9ceb8} />
        <mesh position={[0, 0.64, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.22, 28]} />
          <meshStandardMaterial color={0x4fc0cf} roughness={0.2} />
        </mesh>
        <InkCylinder args={[0.28, 0.38, 1.5, 20]} position={[0, 1.2, 0]} color={0xf7f4ec} />
        <InkCylinder args={[0.5, 0.5, 0.18, 20]} position={[0, 1.98, 0]} color={0xe5decb} />
        <InkCone args={[0.24, 0.65, 16]} position={[0, 2.38, 0]} color={PALETTE.templeGold} />
      </group>

      {/* 6. EXPRESS AVENUE & ANNA SALAI SKYLINE (Royapettah · Central) */}
      <group position={[4.6, 0, -5.8]} {...makeHandlers(6)}>
        <InkBox args={[8.0, 1.6, 9.6]} position={[0, 0.8, 0]} material={BUILDING_MATERIALS.creamWin} />
        <InkBox args={[2.8, 7.6, 2.8]} position={[-1.9, 5.4, -2.0]} material={BUILDING_MATERIALS.ribbonBlueGlass} />
        <InkBox args={[3.0, 9.2, 3.0]} position={[1.9, 6.2, 0.6]} material={BUILDING_MATERIALS.creamWin} />
        <InkCylinder args={[0.05, 0.05, 1.1, 10]} position={[1.9, 11.7, 0.6]} color={0x373a42} />
        <InkBox args={[2.6, 6.4, 2.6]} position={[-1.8, 4.8, 2.4]} material={BUILDING_MATERIALS.sandWin} />
      </group>

      {/* 7. TIDEL PARK & OMR TECH HUB (Twin Angled Navy-Glass Ribbon Towers) */}
      <group position={[17.2, 0, 28.0]} {...makeHandlers(7)}>
        <InkBox
          args={[3.2, 7.4, 3.2]}
          position={[-1.7, 3.88, -1.6]}
          rotation={[0, 0.18, 0]}
          material={BUILDING_MATERIALS.ribbonBlueGlass}
        />
        <InkBox
          args={[3.4, 8.6, 3.4]}
          position={[1.7, 4.48, 1.4]}
          rotation={[0, 0.18, 0]}
          material={BUILDING_MATERIALS.ribbonBlueGlass}
        />
        <InkCylinder
          args={[2.1, 2.2, 3.8, 28]}
          position={[0.2, 2.08, -0.1]}
          material={BUILDING_MATERIALS.techGlassWin}
        />
        <mesh position={[0.2, 4.02, -0.1]} rotation={[-Math.PI / 2, 0, 0]} material={TECH_ACCENT_MAT}>
          <ringGeometry args={[1.65, 1.98, 28]} />
        </mesh>
      </group>

      {/* 8. CHENNAI CENTRAL STATION (Hero terracotta block + animated clock hands) */}
      <group position={[-8.0, 0, -28.0]} {...makeHandlers(8)}>
        <InkBox args={[14.4, 2.9, 3.2]} position={[0, 1.45, 0.2]} material={BUILDING_MATERIALS.terracottaWin} />
        <InkCone args={[1.2, 1.1, 4]} position={[-5.4, 4.55, 0.2]} rotation={[0, Math.PI / 4, 0]} color={0xf7f4ec} />
        <InkCone args={[1.2, 1.1, 4]} position={[5.4, 4.55, 0.2]} rotation={[0, Math.PI / 4, 0]} color={0xf7f4ec} />

        {/* Iconic Central White Clock Tower with Working Clock Hands */}
        <InkCylinder args={[0.56, 0.56, 0.1, 24]} position={[0, 4.7, 1.52]} rotation={[Math.PI / 2, 0, 0]} color={0x26262a} />
        <mesh position={[0, 4.7, 1.58]}>
          <circleGeometry args={[0.47, 24]} />
          <meshStandardMaterial color={0xfaf8f2} roughness={0.6} />
        </mesh>
        <group position={[0, 4.7, 1.595]}>
          <group ref={hourHandRef}>
            <mesh position={[0, 0.13, 0]}>
              <boxGeometry args={[0.055, 0.26, 0.02]} />
              <meshStandardMaterial color={0x1f2228} />
            </mesh>
          </group>
          <group ref={minuteHandRef}>
            <mesh position={[0, 0.19, 0.01]}>
              <boxGeometry args={[0.038, 0.38, 0.02]} />
              <meshStandardMaterial color={0xc85c44} />
            </mesh>
          </group>
          <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 0.03, 12]} />
            <meshStandardMaterial color={0x26262a} />
          </mesh>
        </group>
        <InkCone args={[1.35, 1.6, 16]} position={[0, 6.7, 0.4]} color={0xc85c44} />
      </group>

      {/* 9. TAMBARAM AIRPORT (Hangar, ATC Tower & Radar) */}
      <group position={[-34.5, 0, 31.2]} {...makeHandlers(9)}>
        <InkBox
          args={[2.8, 2.2, 5.6]}
          position={[3.4, 1.15, 2.8]}
          material={BUILDING_MATERIALS.slateWin}
        />
        <InkCylinder
          args={[1.45, 1.45, 5.8, 24]}
          position={[3.4, 2.25, 2.8]}
          rotation={[Math.PI / 2, 0, 0]}
          color={0xf7f4ec}
        />
        <InkCylinder args={[0.45, 0.65, 4.2, 16]} position={[3.4, 2.15, -4.4]} color={0xf7f4ec} />
        <InkCylinder args={[1.05, 0.72, 0.95, 16]} position={[3.4, 4.65, -4.4]} material={LAMP_BULB_MAT} />
        <InkCone args={[1.15, 0.55, 16]} position={[3.4, 5.4, -4.4]} color={0xc85c44} />
        <group ref={radarRef} position={[3.4, 5.8, -4.4]}>
          <InkBox args={[0.95, 0.25, 0.14]} position={[0, 0, 0]} color={0x373a42} />
        </group>
      </group>

      {/* 10. RIPON BUILDING HERITAGE CIVIC HALL (Dome Spire) */}
      <group position={[-20.5, 0, -27.8]} {...makeHandlers(10)}>
        <InkCone args={[0.95, 1.2, 16]} position={[0, 4.6, 0]} color={0xc8644c} />
      </group>

      {/* 11. SEMMOZHI POONGA BOTANICAL PARK */}
      <group position={[-8.5, 0, -5.8]} {...makeHandlers(11)}>
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[4.9, 36]} />
          <meshStandardMaterial color={PALETTE.grassPark} roughness={0.92} />
        </mesh>
        <mesh position={[0, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.2, 2.75, 36]} />
          <meshStandardMaterial color={0xe6dfd0} roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.55, 1.9, 32]} />
          <meshStandardMaterial color={0xe06d53} roughness={0.85} />
        </mesh>
        <InkCylinder args={[1.1, 1.2, 0.2, 20]} position={[0, 0.14, 0]} color={0xdfd4bf} />
        <InkCone args={[1.25, 0.75, 20]} position={[0, 1.55, 0]} color={PALETTE.terracotta} />
      </group>

      {/* 12. NAPIER BRIDGE (Checkerboard Deck & Bowstring Arches) */}
      <group position={[24.0, 0, -18.5]} {...makeHandlers(12)}>
        <mesh position={[0, 0.23, 0]} receiveShadow>
          <boxGeometry args={[2.7, 0.02, 5.1]} />
          <meshStandardMaterial map={napierCheckerTex} roughness={0.85} />
        </mesh>
        {[-1.48, 1.48].map((ax) => (
          <mesh key={ax} position={[ax, 0.24, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[2.25, 0.13, 12, 28, Math.PI]} />
            <meshStandardMaterial color={0xf7f5ef} roughness={0.65} />
          </mesh>
        ))}
      </group>

      {/* 13. CHEPAUK CRICKET STADIUM (Oval Tiered Bowl & Outfield) */}
      <group position={[17.2, 0, -5.8]} {...makeHandlers(13)}>
        <InkCylinder
          args={[4.2, 4.5, 1.4, 32]}
          position={[0, 0.7, 0]}
          scale={[1.0, 1, 1.16]}
          color={0xf2eee6}
        />
        <InkCylinder
          args={[3.7, 4.0, 0.45, 32]}
          position={[0, 1.55, 0]}
          scale={[1.0, 1, 1.16]}
          color={0xd96b4d}
        />
        <mesh position={[0, 1.8, 0]} scale={[1.0, 1, 1.16]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[3.45, 32]} />
          <meshStandardMaterial color={0x3e9e4a} roughness={0.88} />
        </mesh>
        <mesh position={[0, 1.82, 0]} scale={[1.0, 1, 1.16]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.95, 3.08, 32]} />
          <meshStandardMaterial color={0xfaf8f2} roughness={0.8} />
        </mesh>
        <mesh position={[0, 1.83, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.46, 1.6]} />
          <meshStandardMaterial color={0xd9be8c} roughness={0.9} />
        </mesh>
      </group>

      {/* 14. SANTHOME BASILICA (Neo-Gothic Cathedral Spires) */}
      <group position={[27.6, 0, 13.6]} {...makeHandlers(14)}>
        <InkBox args={[2.6, 2.3, 4.6]} position={[0, 1.35, 0]} material={BUILDING_MATERIALS.creamWin} />
        <InkCone args={[0.78, 3.1, 12]} position={[0, 6.0, 1.5]} color={0xf5f2ea} />
        {[-0.9, 0.9].map((px) => (
          <InkCone key={px} args={[0.3, 0.9, 8]} position={[px, 4.0, 1.75]} color={0xf5f2ea} />
        ))}
      </group>

      {/* 15. LIC BUILDING (Anna Salai Modernist Tower) */}
      <group position={[3.6, 0, 7.2]} {...makeHandlers(15)}>
        <InkBox args={[5.6, 1.3, 4.8]} position={[0, 0.65, 0]} material={BUILDING_MATERIALS.creamWin} />
        <InkBox args={[4.4, 8.2, 1.85]} position={[0, 5.4, 0]} material={BUILDING_MATERIALS.ribbonBlueGlass} />
      </group>

      {/* VALLUVAR KOTTAM CHARIOT ROOF */}
      <InkCone
        args={[1.35, 1.6, 4]}
        position={[-20.5, 2.8, -6.0]}
        rotation={[0, Math.PI / 4, 0]}
        color={0xc9a977}
      />

      {/* BATCHED STATIC LANDMARK, STALL, BUS STOP & AIRPORT BOXES */}
      <instancedMesh
        ref={landmarkSolidBoxRef}
        args={[undefined, undefined, solidBoxes.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        {...makeInstHandlers(solidBoxes)}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={0xffffff} roughness={0.78} metalness={0.04} />
      </instancedMesh>
      <instancedMesh
        ref={landmarkFlatBoxRef}
        args={[undefined, undefined, flatBoxes.length]}
        frustumCulled={false}
        receiveShadow
        {...makeInstHandlers(flatBoxes)}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={0xffffff} roughness={0.9} />
      </instancedMesh>

      {/* BATCHED DECORATIVE PILLARS, POLES, ARCH HANGERS & FLOODLIGHT MASTS */}
      <instancedMesh
        ref={landmarkCylInstRef}
        args={[undefined, undefined, cylSpecs.length]}
        frustumCulled={false}
        castShadow
        {...makeInstHandlers(cylSpecs)}
      >
        <cylinderGeometry args={[0.92, 1.0, 1, 10]} />
        <meshStandardMaterial color={0xffffff} roughness={0.75} metalness={0.06} />
      </instancedMesh>

      {/* BATCHED STREETLAMP POLES & GLOWING LAMP BULBS / LIGHT BARS */}
      <instancedMesh
        ref={streetlampPoleRef}
        args={[undefined, undefined, STREETLAMP_POSITIONS.length]}
        frustumCulled={false}
        castShadow
      >
        <cylinderGeometry args={[0.04, 0.06, 1.8, 8]} />
        <meshStandardMaterial color={0x373a42} roughness={0.7} />
      </instancedMesh>
      <instancedMesh
        ref={lampSphereInstRef}
        args={[undefined, LAMP_BULB_MAT, lampSpheres.length]}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 8, 8]} />
      </instancedMesh>
      <instancedMesh
        ref={lampBoxInstRef}
        args={[undefined, LAMP_BULB_MAT, lampBoxes.length]}
        frustumCulled={false}
        {...makeInstHandlers(lampBoxes)}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      {/* DENSE INSTANCED URBAN BUILDINGS + WINDOWS + AWNINGS + PENTHOUSES + WATER TANKS */}
      <instancedMesh
        ref={denseWallRef}
        args={[undefined, undefined, denseBuildings.length]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          ref={denseWallMatRef}
          color={0xffffff}
          map={denseFacadeTex.map}
          emissive={0xffffff}
          emissiveMap={denseFacadeTex.emissiveMap}
          emissiveIntensity={0}
          roughness={0.78}
          metalness={0.04}
        />
      </instancedMesh>
      <instancedMesh
        ref={denseRoofRef}
        args={[undefined, undefined, denseBuildings.length]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={0xffffff} roughness={0.82} metalness={0.03} />
      </instancedMesh>
      <instancedMesh
        ref={densePenthouseRef}
        args={[undefined, undefined, penthouseBuildings.length]}
        castShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={0xffffff} roughness={0.8} metalness={0.04} />
      </instancedMesh>
      <instancedMesh
        ref={denseAwningRef}
        args={[undefined, undefined, awningBuildings.length]}
        castShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={0xffffff} roughness={0.75} metalness={0.02} />
      </instancedMesh>
      <instancedMesh
        ref={denseTankRef}
        args={[undefined, BUILDING_MATERIALS.waterTankBlack, tankBuildings.length]}
        castShadow
      >
        <cylinderGeometry args={[0.14, 0.14, 0.24, 12]} />
      </instancedMesh>

      {/* INSTANCED COCONUT PALMS WITH CURVED TRUNKS, COCONUTS & 2-TIER ARCHED FRONDS */}
      <instancedMesh
        ref={palmTrunkRef}
        args={[palmTrunkGeo, undefined, palmTrees.length]}
        castShadow
      >
        <meshStandardMaterial color={0x8a6d50} roughness={0.92} />
      </instancedMesh>
      <instancedMesh
        ref={palmCrownRef}
        args={[palmCrownGeo, undefined, palmTrees.length]}
        castShadow
      >
        <meshStandardMaterial
          color={0xffffff}
          roughness={0.8}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      <instancedMesh
        ref={palmCoconutRef}
        args={[undefined, undefined, palmTrees.length]}
      >
        <icosahedronGeometry args={[0.095, 0]} />
        <meshStandardMaterial color={0x6b4726} roughness={0.88} />
      </instancedMesh>

      {/* INSTANCED LUSH MULTI-LOBE NEEM / SHADE TREES */}
      <instancedMesh
        ref={neemTrunkRef}
        args={[undefined, undefined, neemTrees.length]}
        castShadow
      >
        <cylinderGeometry args={[0.09, 0.14, 1.1, 10]} />
        <meshStandardMaterial color={0x70563f} roughness={0.92} />
      </instancedMesh>
      <instancedMesh
        ref={neemCrownRef}
        args={[neemCrownGeo, undefined, neemTrees.length]}
        castShadow
      >
        <meshStandardMaterial color={0xffffff} roughness={0.84} />
      </instancedMesh>

      {/* INSTANCED TROPICAL SHRUBS & FLOWERING BUSHES */}
      <instancedMesh
        ref={flowerBushRef}
        args={[undefined, undefined, shrubs.length]}
        castShadow
      >
        <dodecahedronGeometry args={[0.24, 0]} />
        <meshStandardMaterial color={0xffffff} roughness={0.88} />
      </instancedMesh>
      <instancedMesh
        ref={flowerBloomRef}
        args={[undefined, undefined, shrubs.length]}
      >
        <icosahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial color={0xffffff} roughness={0.72} />
      </instancedMesh>
    </group>
  );
}
