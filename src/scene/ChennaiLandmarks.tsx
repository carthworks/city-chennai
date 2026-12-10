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

function createPalmFrondCrownGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const frondCount = 7;

  let vOffset = 0;
  for (let f = 0; f < frondCount; f++) {
    const angle = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.14;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const perpX = -sin;
    const perpZ = cos;

    // 4-segment arching leaf blade
    const segs = [
      { r: 0.02, y: 0.05, w: 0.08 },
      { r: 0.34, y: 0.18, w: 0.19 },
      { r: 0.68, y: 0.02, w: 0.14 },
      { r: 0.98, y: -0.34, w: 0.02 },
    ];

    for (let s = 0; s < segs.length; s++) {
      const p = segs[s];
      const cx = cos * p.r;
      const cz = sin * p.r;
      positions.push(
        cx - perpX * p.w, p.y, cz - perpZ * p.w,
        cx + perpX * p.w, p.y, cz + perpZ * p.w
      );
    }

    for (let s = 0; s < segs.length - 1; s++) {
      const a = vOffset + s * 2;
      const b = vOffset + (s + 1) * 2;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
    }
    vOffset += segs.length * 2;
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
  const neemTrunkRef = useRef<THREE.InstancedMesh>(null);
  const neemCrownRef = useRef<THREE.InstancedMesh>(null);

  const denseWallRef = useRef<THREE.InstancedMesh>(null);
  const denseRoofRef = useRef<THREE.InstancedMesh>(null);
  const denseTankRef = useRef<THREE.InstancedMesh>(null);

  const denseBuildings = useMemo(() => generateDenseCityBuildings(), []);
  const tankBuildings = useMemo(
    () => denseBuildings.filter((b) => b.hasWaterTank),
    [denseBuildings]
  );

  const trees = useMemo(() => generateChennaiTrees(), []);
  const palmTrees = useMemo(() => trees.filter((t) => t.type === 'palm'), [trees]);
  const neemTrees = useMemo(() => trees.filter((t) => t.type === 'neem'), [trees]);
  const palmCrownGeo = useMemo(() => createPalmFrondCrownGeometry(), []);
  const napierCheckerTex = useMemo(() => createNapierCheckerTexture(), []);

  useEffect(() => {
    return () => {
      palmCrownGeo.dispose();
      napierCheckerTex.dispose();
    };
  }, [palmCrownGeo, napierCheckerTex]);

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
  }, [denseBuildings, tankBuildings]);

  // Populate coconut palms & neem trees
  useEffect(() => {
    const dummy = new THREE.Object3D();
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
        dummy.position.set(t.x, 1.18 * s, t.z);
        dummy.rotation.set(0.05, t.rotY, 0.04);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        palmTrunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          t.x + Math.sin(t.rotY) * 0.08,
          2.35 * s,
          t.z + Math.cos(t.rotY) * 0.08
        );
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(s * 1.15, s * 1.05, s * 1.15);
        dummy.updateMatrix();
        palmCrownRef.current!.setMatrixAt(i, dummy.matrix);
        palmCrownRef.current!.setColorAt(i, palmColors[i % palmColors.length]);
      });
      palmTrunkRef.current.instanceMatrix.needsUpdate = true;
      palmCrownRef.current.instanceMatrix.needsUpdate = true;
      if (palmCrownRef.current.instanceColor) {
        palmCrownRef.current.instanceColor.needsUpdate = true;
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

        dummy.position.set(t.x, 1.55 * s, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(s, s * 0.92, s);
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
  }, [palmTrees, neemTrees]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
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

  return (
    <group>
      {/* 1. KAPALEESHWARAR TEMPLE (Mylapore · East-Central with Red-White Striped Compound Walls) */}
      <group position={[17.2, 0, 8.0]} {...makeHandlers(1)}>
        <InkBox args={[10.0, 0.22, 9.6]} position={[0, 0.11, 0]} color={0xeee8da} />
        {/* Red-and-white vertical striped Tamil temple compound walls */}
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

        {/* Main Polychrome West Raja Gopuram */}
        <InkBox args={[2.8, 1.6, 3.4]} position={[-2.8, 1.02, 0]} color={0xf5eee0} />
        <InkBox args={[2.35, 1.35, 2.8]} position={[-2.8, 2.48, 0]} color={PALETTE.templePink} />
        <InkBox args={[1.85, 1.2, 2.25]} position={[-2.8, 3.74, 0]} color={0xedd074} />
        <InkBox args={[1.38, 1.05, 1.7]} position={[-2.8, 4.86, 0]} color={PALETTE.templeTeal} />
        <InkBox args={[0.92, 0.8, 1.15]} position={[-2.8, 5.78, 0]} color={PALETTE.terracotta} />
        <InkCylinder
          args={[0.42, 0.48, 1.1, 16]}
          position={[-2.8, 6.45, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          color={PALETTE.templeGold}
        />
        {[-0.35, 0, 0.35].map((kz) => (
          <InkCone
            key={kz}
            args={[0.1, 0.36, 12]}
            position={[-2.8, 6.96, kz]}
            color={0xf5cc60}
          />
        ))}

        {/* Secondary Inner Gopuram */}
        <InkBox args={[1.6, 1.2, 2.0]} position={[-0.2, 0.82, -2.1]} color={0xf4efe4} />
        <InkBox args={[1.25, 0.9, 1.55]} position={[-0.2, 1.85, -2.1]} color={0xedd074} />
        <InkBox args={[0.9, 0.7, 1.1]} position={[-0.2, 2.65, -2.1]} color={PALETTE.templePink} />
        <InkCone args={[0.4, 0.55, 12]} position={[-0.2, 3.25, -2.1]} color={PALETTE.templeGold} />

        {/* White Pillared Mandapam */}
        <InkBox args={[2.5, 1.45, 3.0]} position={[0.15, 0.95, 0.4]} color={0xf7f4ec} />
        <InkCone
          args={[1.05, 1.15, 4]}
          position={[0.15, 2.25, 0.4]}
          rotation={[0, Math.PI / 4, 0]}
          color={PALETTE.templeGold}
        />

        {/* Sacred Teppakulam Temple Tank */}
        <InkBox args={[3.2, 0.3, 4.3]} position={[3.05, 0.25, 0]} color={0xded6c5} />
        <mesh position={[3.05, 0.42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.6, 3.7]} />
          <meshStandardMaterial color={0x4dc1cf} roughness={0.25} />
        </mesh>
        <InkBox args={[0.78, 0.65, 0.78]} position={[3.05, 0.72, 0]} color={0xf7f5ef} />
        <InkCone
          args={[0.58, 0.55, 4]}
          position={[3.05, 1.3, 0]}
          rotation={[0, Math.PI / 4, 0]}
          color={PALETTE.templeGold}
        />
      </group>

      {/* 2. MARINA BEACH & LIGHTHOUSE (East Coast) */}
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
          <group key={idx} position={[ux, 0, uz]}>
            <InkCylinder args={[0.04, 0.04, 1.1, 8]} position={[0, 0.55, 0]} color={0x5d4b3b} />
            <InkCone args={[0.75, 0.45, 14]} position={[0, 1.15, 0]} color={ucol} />
          </group>
        ))}
      </group>

      {/* 3. T. NAGAR BAZAAR (Central-West) */}
      <group position={[-8.5, 0, 8.0]} {...makeHandlers(3)}>
        <InkBox args={[8.8, 0.16, 9.2]} position={[0, 0.08, 0]} color={0xe8e2d3} />
        <InkBox
          args={[3.6, 3.8, 3.4]}
          position={[-2.1, 1.98, -2.1]}
          material={BUILDING_MATERIALS.peachWin}
        />
        <InkBox args={[3.8, 0.3, 3.6]} position={[-2.1, 4.02, -2.1]} color={0xd46f4f} />
        <InkBox args={[3.6, 0.2, 0.9]} position={[-2.1, 1.3, 0.0]} color={0xd9a13b} />

        <InkBox
          args={[3.4, 3.2, 3.4]}
          position={[2.2, 1.68, -2.1]}
          material={BUILDING_MATERIALS.creamWin}
        />
        <InkBox args={[3.6, 0.28, 3.6]} position={[2.2, 3.4, -2.1]} color={0x5d9968} />

        <InkBox
          args={[3.4, 2.8, 3.2]}
          position={[-2.0, 1.48, 2.2]}
          material={BUILDING_MATERIALS.sandWin}
        />
        <InkBox args={[3.4, 0.2, 0.8]} position={[-2.0, 1.2, 4.0]} color={0xc96951} />

        <InkBox
          args={[3.4, 4.2, 3.2]}
          position={[2.2, 2.18, 2.2]}
          material={BUILDING_MATERIALS.terracottaWin}
        />
        <InkBox args={[2.0, 0.65, 0.25]} position={[2.2, 4.6, 3.6]} color={0xf5d46e} />

        {[
          [0, -0.1, 0xd96e57],
          [0, 1.6, 0x5f96b8],
        ].map(([sx, sz, scol], idx) => (
          <group key={idx} position={[sx, 0.16, sz]}>
            <InkBox args={[1.1, 0.6, 0.8]} position={[0, 0.3, 0]} color={0xf7f4ec} />
            <InkBox args={[1.25, 0.14, 0.95]} position={[0, 0.72, 0]} color={scol} />
          </group>
        ))}
      </group>

      {/* 4. GUINDY NATIONAL PARK & BIRLA PLANETARIUM */}
      <group position={[-0.4, 0, 28.0]} {...makeHandlers(4)}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <boxGeometry args={[16.4, 0.06, 11.4]} />
          <meshStandardMaterial color={PALETTE.grassPark} roughness={0.92} />
        </mesh>
        <mesh ref={lakeRef} position={[-2.4, 0.08, -0.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[2.35, 32]} />
          <meshStandardMaterial
            color={0x4fc0cf}
            roughness={0.22}
            transparent
            opacity={0.9}
          />
        </mesh>
        {/* Timber Viewing Pavilion */}
        <InkCylinder args={[1.15, 1.25, 0.2, 16]} position={[3.2, 0.18, 1.0]} color={0xb89670} />
        <InkCylinder args={[0.08, 0.08, 1.2, 10]} position={[2.55, 0.85, 0.4]} color={0x70553e} />
        <InkCylinder args={[0.08, 0.08, 1.2, 10]} position={[3.85, 0.85, 0.4]} color={0x70553e} />
        <InkCylinder args={[0.08, 0.08, 1.2, 10]} position={[2.55, 0.85, 1.6]} color={0x70553e} />
        <InkCylinder args={[0.08, 0.08, 1.2, 10]} position={[3.85, 0.85, 1.6]} color={0x70553e} />
        <InkCone args={[1.35, 0.75, 16]} position={[3.2, 1.75, 1.0]} color={0xc96951} />

        {/* Birla Planetarium Dome (Kotturpuram / NE Guindy edge -> world 6.4, 0, 23.4) */}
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
        <InkBox args={[2.9, 0.3, 2.9]} position={[-1.9, 9.35, -2.0]} color={0xf2efe6} />

        <InkBox args={[3.0, 9.2, 3.0]} position={[1.9, 6.2, 0.6]} material={BUILDING_MATERIALS.creamWin} />
        <InkBox args={[2.4, 0.4, 2.4]} position={[1.9, 11.0, 0.6]} color={0x5c6b7a} />
        <InkCylinder args={[0.05, 0.05, 1.1, 10]} position={[1.9, 11.7, 0.6]} color={0x373a42} />

        <InkBox args={[2.6, 6.4, 2.6]} position={[-1.8, 4.8, 2.4]} material={BUILDING_MATERIALS.sandWin} />
      </group>

      {/* 7. TIDEL PARK & OMR TECH HUB (Twin Angled Navy-Glass Ribbon Towers) */}
      <group position={[17.2, 0, 28.0]} {...makeHandlers(7)}>
        <InkBox args={[7.8, 0.18, 9.0]} position={[0, 0.09, 0]} color={0xe3e7ec} />
        {/* Twin Modern Ribbon-Glass Towers angled slightly like the reference image */}
        <InkBox
          args={[3.2, 7.4, 3.2]}
          position={[-1.7, 3.88, -1.6]}
          rotation={[0, 0.18, 0]}
          material={BUILDING_MATERIALS.ribbonBlueGlass}
        />
        <InkBox
          args={[3.3, 0.28, 3.3]}
          position={[-1.7, 7.72, -1.6]}
          rotation={[0, 0.18, 0]}
          color={0xf2f0ea}
        />

        <InkBox
          args={[3.4, 8.6, 3.4]}
          position={[1.7, 4.48, 1.4]}
          rotation={[0, 0.18, 0]}
          material={BUILDING_MATERIALS.ribbonBlueGlass}
        />
        <InkBox
          args={[3.5, 0.3, 3.5]}
          position={[1.7, 8.92, 1.4]}
          rotation={[0, 0.18, 0]}
          color={0xf2f0ea}
        />

        {/* Curved Glass Atrium Rotunda */}
        <InkCylinder
          args={[2.1, 2.2, 3.8, 28]}
          position={[0.2, 2.08, -0.1]}
          material={BUILDING_MATERIALS.techGlassWin}
        />
        <mesh position={[0.2, 4.02, -0.1]} rotation={[-Math.PI / 2, 0, 0]} material={TECH_ACCENT_MAT}>
          <ringGeometry args={[1.65, 1.98, 28]} />
        </mesh>
      </group>

      {/* 8. CHENNAI CENTRAL STATION (Park Town · North-Central) */}
      <group position={[-8.0, 0, -28.0]} {...makeHandlers(8)}>
        <InkBox args={[14.4, 2.9, 3.2]} position={[0, 1.45, 0.2]} material={BUILDING_MATERIALS.terracottaWin} />
        <InkBox args={[4.4, 1.7, 0.9]} position={[0, 0.85, 2.05]} color={0xf7f4ec} />
        <InkBox args={[2.4, 1.2, 3.4]} position={[-5.4, 3.4, 0.2]} color={PALETTE.terracotta} />
        <InkCone args={[1.2, 1.1, 4]} position={[-5.4, 4.55, 0.2]} rotation={[0, Math.PI / 4, 0]} color={0xf7f4ec} />

        <InkBox args={[2.4, 1.2, 3.4]} position={[5.4, 3.4, 0.2]} color={PALETTE.terracotta} />
        <InkCone args={[1.2, 1.1, 4]} position={[5.4, 4.55, 0.2]} rotation={[0, Math.PI / 4, 0]} color={0xf7f4ec} />

        {/* Iconic Central White Clock Tower with Working Clock Hands */}
        <InkBox args={[2.2, 3.4, 2.2]} position={[0, 4.2, 0.4]} color={0xf7f5ef} />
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

        <InkBox args={[18.8, 0.25, 2.1]} position={[0, 0.16, -2.3]} color={0xd9d0be} />
        <InkBox args={[17.2, 0.16, 2.0]} position={[0, 2.1, -2.3]} color={0xeae3d3} />
        {[-6.8, -2.3, 2.3, 6.8].map((px) => (
          <InkCylinder key={px} args={[0.07, 0.07, 1.9, 10]} position={[px, 1.15, -2.3]} color={0x5e646e} />
        ))}

        <InkBox args={[1.3, 0.55, 6.4]} position={[0, 2.75, -4.6]} color={0x6d7582} />
      </group>

      {/* 9. TAMBARAM AIRPORT (South-West Aviation Hub) */}
      <group position={[-34.5, 0, 31.2]} {...makeHandlers(9)}>
        <mesh position={[0, 0.03, 0]} receiveShadow>
          <boxGeometry args={[11.2, 0.04, 18.6]} />
          <meshStandardMaterial color={0xaec495} roughness={0.92} />
        </mesh>
        <InkBox args={[3.8, 0.08, 17.6]} position={[-2.0, 0.06, 0]} color={0x464b54} />
        <mesh position={[0.8, 0.07, 1.5]} receiveShadow>
          <boxGeometry args={[2.6, 0.06, 1.8]} />
          <meshStandardMaterial color={0x666c75} roughness={0.9} />
        </mesh>
        <InkBox args={[4.2, 0.09, 13.6]} position={[3.0, 0.06, -0.4]} color={0xded9cc} />
        {[-6.4, -4.4, -2.4, -0.4, 1.6, 3.6, 5.6].map((rz) => (
          <mesh key={rz} position={[-2.0, 0.11, rz]}>
            <boxGeometry args={[0.16, 0.01, 1.0]} />
            <meshStandardMaterial color={0xf5f2e8} roughness={0.85} />
          </mesh>
        ))}
        {[-8.1, 8.1].map((tz) =>
          [-1.2, -0.4, 0.4, 1.2].map((kx) => (
            <mesh key={`${tz}_${kx}`} position={[-2.0 + kx, 0.11, tz]}>
              <boxGeometry args={[0.28, 0.01, 0.9]} />
              <meshStandardMaterial color={0xf5f2e8} roughness={0.85} />
            </mesh>
          ))
        )}
        {[-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((lz) =>
          [-3.75, -0.25].map((lx) => (
            <mesh key={`rl_${lz}_${lx}`} position={[lx, 0.15, lz]} material={LAMP_BULB_MAT}>
              <sphereGeometry args={[0.1, 8, 8]} />
            </mesh>
          ))
        )}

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

      {/* 10. RIPON BUILDING HERITAGE CIVIC HALL (Park Town · Clickable) */}
      <group position={[-20.5, 0, -27.8]} {...makeHandlers(10)}>
        <InkBox args={[5.8, 2.4, 3.4]} position={[0, 1.2, 0]} color={0xfaf8f2} />
        <InkBox args={[1.6, 2.8, 1.6]} position={[0, 2.6, 0]} color={0xfaf8f2} />
        <InkCone args={[0.95, 1.2, 16]} position={[0, 4.6, 0]} color={0xc8644c} />
      </group>

      {/* 11. SEMMOZHI POONGA BOTANICAL PARK (Nungambakkam · Clickable) */}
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
        {[0, 1.57, 3.14, 4.71].map((a, idx) => (
          <InkCylinder
            key={idx}
            args={[0.06, 0.06, 1.15, 10]}
            position={[Math.cos(a) * 0.85, 0.75, Math.sin(a) * 0.85]}
            color={0xf7f5ef}
          />
        ))}
      </group>

      {/* 12. NAPIER BRIDGE (Marina Cooum Mouth · Bowstring Arches & Checkerboard Deck) */}
      <group position={[24.0, 0, -18.5]} {...makeHandlers(12)}>
        <InkBox args={[3.4, 0.2, 5.2]} position={[0, 0.12, 0]} color={0xd9d3c6} />
        <mesh position={[0, 0.23, 0]} receiveShadow>
          <boxGeometry args={[2.7, 0.02, 5.1]} />
          <meshStandardMaterial map={napierCheckerTex} roughness={0.85} />
        </mesh>
        {/* Twin White Bowstring Arches + Steel Suspender Hangers */}
        {[-1.48, 1.48].map((ax) => (
          <group key={ax} position={[ax, 0.24, 0]}>
            <mesh rotation={[0, Math.PI / 2, 0]} castShadow>
              <torusGeometry args={[2.25, 0.13, 12, 28, Math.PI]} />
              <meshStandardMaterial color={0xf7f5ef} roughness={0.65} />
            </mesh>
            {[-1.4, -0.7, 0, 0.7, 1.4].map((hz) => {
              const h = Math.sqrt(Math.max(0.1, 2.25 * 2.25 - hz * hz));
              return (
                <mesh key={hz} position={[0, h * 0.5, hz]}>
                  <cylinderGeometry args={[0.03, 0.03, h, 8]} />
                  <meshStandardMaterial color={0xe6e2d8} roughness={0.6} />
                </mesh>
              );
            })}
            <mesh position={[0, 0.08, 0]} material={LAMP_BULB_MAT}>
              <boxGeometry args={[0.08, 0.08, 4.4]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 13. CHEPAUK CRICKET STADIUM (Triplicane / Chepauk · Floodlit Oval) */}
      <group position={[17.2, 0, -5.8]} {...makeHandlers(13)}>
        {/* Oval Tiered Bowl */}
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
        {/* Lush Green Outfield & Pitch (above stand rim top y=1.775) */}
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
        {/* 4 Corner Floodlight Towers */}
        {[
          [-3.4, -3.9],
          [3.4, -3.9],
          [-3.4, 3.9],
          [3.4, 3.9],
        ].map(([fx, fz], idx) => (
          <group key={idx} position={[fx, 0, fz]}>
            <InkCylinder args={[0.1, 0.14, 4.4, 10]} position={[0, 2.2, 0]} color={0x5c6470} />
            <mesh
              position={[0, 4.45, 0]}
              rotation={[0, Math.atan2(-fx, -fz), 0]}
              material={LAMP_BULB_MAT}
            >
              <boxGeometry args={[0.85, 0.42, 0.14]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 14. SANTHOME BASILICA (Santhome · East Coast Neo-Gothic Cathedral) */}
      <group position={[27.6, 0, 13.6]} {...makeHandlers(14)}>
        <InkBox args={[3.4, 0.2, 5.4]} position={[0, 0.1, 0]} color={0xe6dfd0} />
        <InkBox args={[2.6, 2.3, 4.6]} position={[0, 1.35, 0]} material={BUILDING_MATERIALS.creamWin} />
        <InkBox args={[1.3, 3.2, 1.3]} position={[0, 2.9, 1.5]} color={0xfaf8f2} />
        <InkCone args={[0.78, 3.1, 12]} position={[0, 6.0, 1.5]} color={0xf5f2ea} />
        {/* Twin Flanking Pinnacles */}
        {[-0.9, 0.9].map((px) => (
          <group key={px} position={[px, 2.6, 1.75]}>
            <InkBox args={[0.42, 1.1, 0.42]} position={[0, 0.4, 0]} color={0xfaf8f2} />
            <InkCone args={[0.3, 0.9, 8]} position={[0, 1.4, 0]} color={0xf5f2ea} />
          </group>
        ))}
        {/* Golden Cross Spire */}
        <InkCylinder args={[0.03, 0.03, 0.55, 8]} position={[0, 7.7, 1.5]} color={PALETTE.templeGold} />
      </group>

      {/* 15. LIC BUILDING (Anna Salai / Mount Road · Classic 1959 Modernist Tower) */}
      <group position={[3.6, 0, 7.2]} {...makeHandlers(15)}>
        {/* Wide Podium Base */}
        <InkBox args={[5.6, 1.3, 4.8]} position={[0, 0.65, 0]} material={BUILDING_MATERIALS.creamWin} />
        {/* Tall Modernist Slab Tower */}
        <InkBox args={[4.4, 8.2, 1.85]} position={[0, 5.4, 0]} material={BUILDING_MATERIALS.ribbonBlueGlass} />
        {/* Vertical Sun-Breaker Concrete Fins */}
        {[-1.8, -0.9, 0, 0.9, 1.8].map((fx) => (
          <InkBox key={fx} args={[0.14, 8.2, 2.02]} position={[fx, 5.4, 0]} color={0xf2efe6} />
        ))}
        {/* Rooftop Crown & Glowing Night Beacon */}
        <InkBox args={[4.6, 0.35, 2.05]} position={[0, 9.65, 0]} color={0xf2efe6} />
        <mesh position={[0, 10.1, 0]} material={LAMP_BULB_MAT}>
          <boxGeometry args={[2.2, 0.48, 0.38]} />
        </mesh>
      </group>

      {/* VALLUVAR KOTTAM CHARIOT MONUMENT (Nungambakkam) */}
      <group position={[-20.5, 0, -6.0]}>
        <InkBox args={[4.4, 0.6, 3.8]} position={[0, 0.3, 0]} color={0xe3d8c3} />
        <InkBox args={[2.2, 1.4, 2.2]} position={[0, 1.3, 0]} color={0xd9c7a6} />
        <InkCone args={[1.35, 1.6, 4]} position={[0, 2.8, 0]} rotation={[0, Math.PI / 4, 0]} color={0xc9a977} />
      </group>

      {/* MARINA BEACH FOOD STALLS */}
      {MARINA_FOOD_STALLS.map((st, idx) => (
        <group key={idx} position={[st.x, 0, st.z]}>
          <InkBox args={[0.75, 0.55, 0.95]} position={[0, 0.28, 0]} color={0xf4efe4} />
          <InkBox args={[0.92, 0.14, 1.1]} position={[0, 0.82, 0]} color={st.awningColor} />
          <mesh position={[0, 0.65, 0]} material={LAMP_BULB_MAT}>
            <sphereGeometry args={[0.07, 6, 6]} />
          </mesh>
        </group>
      ))}

      {/* MTC BUS STOP SHELTERS */}
      {MTC_BUS_STOPS.map((bs, idx) => (
        <group key={idx} position={[bs.x, 0, bs.z]} rotation={[0, bs.rotY, 0]}>
          <InkBox args={[1.6, 0.08, 0.72]} position={[0, 0.04, 0]} color={0xd9d2c4} />
          <InkBox args={[1.45, 0.62, 0.08]} position={[0, 0.4, -0.28]} color={0x5c89b5} />
          <InkBox args={[1.68, 0.1, 0.78]} position={[0, 0.78, -0.02]} color={0x1d6fa5} />
          <InkBox args={[0.08, 0.95, 0.08]} position={[0.92, 0.48, 0]} color={0xf5c43d} />
        </group>
      ))}

      {/* DENSE INSTANCED URBAN BUILDINGS + TERRACOTTA/FLAT ROOFS + WATER TANKS */}
      <instancedMesh
        ref={denseWallRef}
        args={[undefined, undefined, denseBuildings.length]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={0xffffff} roughness={0.78} metalness={0.03} />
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
        ref={denseTankRef}
        args={[undefined, BUILDING_MATERIALS.waterTankBlack, tankBuildings.length]}
        castShadow
      >
        <cylinderGeometry args={[0.14, 0.14, 0.24, 12]} />
      </instancedMesh>

      {/* INSTANCED COCONUT PALMS WITH ARCHED FRONDS */}
      <instancedMesh
        ref={palmTrunkRef}
        args={[undefined, undefined, palmTrees.length]}
        castShadow
      >
        <cylinderGeometry args={[0.06, 0.12, 2.35, 10]} />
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

      {/* INSTANCED LUSH NEEM / SHADE TREES */}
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
        args={[undefined, undefined, neemTrees.length]}
        castShadow
      >
        <icosahedronGeometry args={[0.88, 1]} />
        <meshStandardMaterial color={0xffffff} roughness={0.84} />
      </instancedMesh>

      {/* STREETLAMPS */}
      {STREETLAMP_POSITIONS.map(([lx, lz], idx) => (
        <group key={idx} position={[lx, 0, lz]}>
          <mesh position={[0, 0.9, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.06, 1.8, 8]} />
            <meshStandardMaterial color={0x373a42} roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.85, 0]} material={LAMP_BULB_MAT}>
            <sphereGeometry args={[0.14, 10, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
