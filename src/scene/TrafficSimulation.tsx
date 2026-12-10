import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  METRO_SPLINES,
  PEDESTRIAN_PATHS,
  ROAD_EDGES,
  ROAD_NODES,
  ROUNDABOUT_CENTER,
} from '../data/chennaiLayout';
import type {
  DragState,
  SelectedEntity,
  SimRegistry,
  VehicleType,
} from '../types';
import {
  BUILDING_MATERIALS,
  HEADLIGHT_MAT,
  TAILLIGHT_MAT,
} from './materials';
import { InkBox, InkCone, InkCylinder } from './InkPrimitives';

interface TrafficSimulationProps {
  simRegistryRef: React.MutableRefObject<SimRegistry>;
  dragStateRef: React.MutableRefObject<DragState>;
  monsoonFactorRef: React.MutableRefObject<number>;
  nightFactorRef: React.MutableRefObject<number>;
  onSelectEntity: (entity: SelectedEntity) => void;
}

interface VehicleAgent {
  id: string;
  label: string;
  type: VehicleType;
  typeIndex: number; // index within its type's InstancedMesh
  edgeIdx: number;
  t: number; // 0..1 along current edge
  baseSpeed: number; // units / sec
  currentSpeed: number;
  color: THREE.Color;
  worldPos: THREE.Vector3;
  yaw: number;
  nightThreshold: number;
  activeScale: number;
}

interface PedAgent {
  pathIdx: number;
  segIdx: number;
  t: number;
  speed: number;
  lateralOffset: number;
  phase: number;
  color: THREE.Color;
  pantsColor: THREE.Color;
  skinColor: THREE.Color;
  umbrellaColor: THREE.Color;
  umbrellaDelay: number;
  umbrellaTilt: number;
  nightThreshold: number;
}

interface BuiltEdge {
  id: string;
  from: string;
  to: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  length: number;
  fx: number;
  fz: number;
  laneOffset: number;
  isRoundabout: boolean;
  nextEdges: number[];
}

const VEHICLE_COUNTS: Record<VehicleType, number> = {
  auto: 28,
  sedan: 28,
  hatchback: 24,
  bus: 14,
};

const TOTAL_VEHICLES =
  VEHICLE_COUNTS.auto +
  VEHICLE_COUNTS.sedan +
  VEHICLE_COUNTS.hatchback +
  VEHICLE_COUNTS.bus;

const TOTAL_WHEELS =
  VEHICLE_COUNTS.auto * 3 +
  VEHICLE_COUNTS.sedan * 4 +
  VEHICLE_COUNTS.hatchback * 4 +
  VEHICLE_COUNTS.bus * 4;

const PEDESTRIAN_COUNT = 340;

function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function getNeighborhoodAt(x: number, z: number): string {
  if (x > 22 && z < 18) return 'Marina / Kamarajar Salai';
  if (x > 22) return "Besant Nagar / Elliot's";
  if (z < -20 && x < -15) return 'Park Town / Ripon';
  if (z < -20 && x < 2) return 'Park Town / Chennai Central';
  if (z < -20) return 'George Town / Fort';
  if (z > 19 && x < -10) return 'Kathipara / Guindy';
  if (z > 19 && x < 10) return 'Guindy National Park';
  if (z > 19) return 'Taramani / OMR';
  if (x > 10 && z > 0) return 'Mylapore';
  if (x > 0 && z <= 0) return 'Royapettah / Anna Salai';
  if (x <= 0 && z > 0) return 'T. Nagar';
  return 'Nungambakkam';
}

function getRoadLabel(edgeId: string): string {
  if (edgeId.startsWith('p')) return 'Poonamallee High Rd';
  if (edgeId.startsWith('cs')) return 'Cooum South Bank Rd';
  if (edgeId.startsWith('ct')) return 'Cathedral Rd';
  if (edgeId.startsWith('an')) return 'Adyar North Bank Rd';
  if (edgeId.startsWith('s')) return 'Velachery–OMR Rd';
  if (edgeId.startsWith('ns1')) return 'Inner Ring Rd';
  if (edgeId.startsWith('ns2')) return 'GST Road';
  if (edgeId.startsWith('ns3')) return 'Anna Salai';
  if (edgeId.startsWith('ns4')) return 'OMR / Royapettah High Rd';
  if (edgeId.startsWith('ns5')) return 'Kamarajar Salai';
  if (edgeId.startsWith('rb') || edgeId.startsWith('kw_rbw')) {
    return 'Kathipara Roundabout';
  }
  return '';
}

export function TrafficSimulation({
  simRegistryRef,
  dragStateRef,
  monsoonFactorRef,
  nightFactorRef,
  onSelectEntity,
}: TrafficSimulationProps) {
  // Vehicle InstancedMesh refs
  const autoBodyRef = useRef<THREE.InstancedMesh>(null);
  const autoRoofRef = useRef<THREE.InstancedMesh>(null);
  const sedanBodyRef = useRef<THREE.InstancedMesh>(null);
  const sedanCabinRef = useRef<THREE.InstancedMesh>(null);
  const hatchBodyRef = useRef<THREE.InstancedMesh>(null);
  const hatchCabinRef = useRef<THREE.InstancedMesh>(null);
  const busBodyRef = useRef<THREE.InstancedMesh>(null);
  const busRoofRef = useRef<THREE.InstancedMesh>(null);
  const wheelTireRef = useRef<THREE.InstancedMesh>(null);
  const wheelHubRef = useRef<THREE.InstancedMesh>(null);
  const headlightRef = useRef<THREE.InstancedMesh>(null);
  const taillightRef = useRef<THREE.InstancedMesh>(null);

  // Pedestrian InstancedMesh refs
  const pedBodyRef = useRef<THREE.InstancedMesh>(null);
  const pedLegsRef = useRef<THREE.InstancedMesh>(null);
  const pedHeadRef = useRef<THREE.InstancedMesh>(null);
  const pedHairRef = useRef<THREE.InstancedMesh>(null);
  const pedUmbrellaCanopyRef = useRef<THREE.InstancedMesh>(null);
  const pedUmbrellaStickRef = useRef<THREE.InstancedMesh>(null);

  // Train car refs (locomotive + 3 coaches)
  const trainCarRefs = useRef<(THREE.Group | null)[]>([]);
  const trainStateRef = useRef({
    dir: 1, // 1 = Eastbound (+X) on z = -31.8, -1 = Westbound (-X) on z = -34.2
    x: -36,
    speed: 6.5,
    dwellTimer: 0,
    stoppedAtStation: false,
    worldPos: new THREE.Vector3(-36, 0.5, -31.8),
    statusText: 'Approaching Chennai Central',
  });

  // 4 Articulated CMRL Metro Trains following curved Blue & Green splines
  const metroCurves = useMemo(() => {
    const blue = new THREE.CatmullRomCurve3(
      METRO_SPLINES.blue.points.map((p) => new THREE.Vector3(...p)),
      false,
      'catmullrom',
      0.5
    );
    const green = new THREE.CatmullRomCurve3(
      METRO_SPLINES.green.points.map((p) => new THREE.Vector3(...p)),
      false,
      'catmullrom',
      0.5
    );
    return {
      blue,
      green,
      blueLen: blue.getLength(),
      greenLen: green.getLength(),
    };
  }, []);

  const metroUpperRef = useRef<THREE.InstancedMesh>(null);
  const metroWinRef = useRef<THREE.InstancedMesh>(null);
  const metroSkirtRef = useRef<THREE.InstancedMesh>(null);
  const metroHeadlightRef = useRef<THREE.InstancedMesh>(null);

  const metroStatesRef = useRef([
    {
      id: 'metro-blue-0',
      label: 'CMRL Blue Line #01',
      line: 'Blue Line' as const,
      laneOffset: -0.5,
      u: 0.18,
      dir: 1,
      speed: 7.4,
      dwell: 0,
      lastStation: -1,
      stationsU: [...METRO_SPLINES.blue.stationsU],
      worldPos: new THREE.Vector3(-15.5, 4.07, 25),
      statusText: 'Northbound · Kathipara → Central',
    },
    {
      id: 'metro-blue-1',
      label: 'CMRL Blue Line #02',
      line: 'Blue Line' as const,
      laneOffset: 0.5,
      u: 0.82,
      dir: -1,
      speed: 7.4,
      dwell: 0,
      lastStation: -1,
      stationsU: [...METRO_SPLINES.blue.stationsU],
      worldPos: new THREE.Vector3(-8.0, 4.07, -22.5),
      statusText: 'Southbound · Central → Kathipara',
    },
    {
      id: 'metro-green-0',
      label: 'CMRL Green Line #01',
      line: 'Green Line' as const,
      laneOffset: 0.5,
      u: 0.22,
      dir: 1,
      speed: 7.6,
      dwell: 0,
      lastStation: -1,
      stationsU: [...METRO_SPLINES.green.stationsU],
      worldPos: new THREE.Vector3(-22, 5.22, 2.0),
      statusText: 'Eastbound · Koyambedu → Marina',
    },
    {
      id: 'metro-green-1',
      label: 'CMRL Green Line #02',
      line: 'Green Line' as const,
      laneOffset: -0.5,
      u: 0.8,
      dir: -1,
      speed: 7.6,
      dwell: 0,
      lastStation: -1,
      stationsU: [...METRO_SPLINES.green.stationsU],
      worldPos: new THREE.Vector3(12, 5.22, 0.5),
      statusText: 'Westbound · Marina → Koyambedu',
    },
  ]);

  // Tambaram Airport Aeroplane ref, spline & state
  const planeRef = useRef<THREE.Group>(null);
  const planeCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-36.5, 0.58, 38.8),
          new THREE.Vector3(-36.5, 0.58, 30.8),
          new THREE.Vector3(-36.5, 1.05, 22.8),
          new THREE.Vector3(-27.0, 6.8, 10.0),
          new THREE.Vector3(-7.0, 14.5, -5.0),
          new THREE.Vector3(24.0, 19.2, -13.0),
          new THREE.Vector3(38.0, 19.8, 6.0),
          new THREE.Vector3(21.0, 17.5, 33.0),
          new THREE.Vector3(-15.0, 10.5, 45.5),
          new THREE.Vector3(-36.5, 4.2, 44.5),
          new THREE.Vector3(-36.5, 1.25, 41.6),
        ],
        true,
        'catmullrom',
        0.45
      ),
    []
  );
  const planeStateRef = useRef({
    u: 0.18,
    worldPos: new THREE.Vector3(-27, 6.8, 10),
    prevYaw: 0,
    bank: 0,
    phaseText: 'Climbing over Chennai',
    altitudeM: 220,
  });

  // Build road graph edges with adjacency
  const edges = useMemo<BuiltEdge[]>(() => {
    const nodeMap = new Map(ROAD_NODES.map((n) => [n.id, n]));
    const built: BuiltEdge[] = ROAD_EDGES.map((e) => {
      const a = nodeMap.get(e.from)!;
      const b = nodeMap.get(e.to)!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.max(0.001, Math.hypot(dx, dz));
      return {
        id: e.id,
        from: e.from,
        to: e.to,
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        length: len,
        fx: dx / len,
        fz: dz / len,
        laneOffset: e.laneOffset ?? 0.65,
        isRoundabout: Boolean(e.isRoundabout),
        nextEdges: [],
      };
    });

    for (let i = 0; i < built.length; i++) {
      const cur = built[i];
      const candidates: number[] = [];
      const nonUTurn: number[] = [];
      for (let j = 0; j < built.length; j++) {
        if (built[j].from === cur.to) {
          candidates.push(j);
          if (built[j].to !== cur.from) {
            nonUTurn.push(j);
          }
        }
      }
      cur.nextEdges = nonUTurn.length > 0 ? nonUTurn : candidates;
    }
    return built;
  }, []);

  // Initialize vehicle & pedestrian agents deterministically
  const { vehicles, byType } = useMemo(() => {
    const rand = seeded(8821);
    const list: VehicleAgent[] = [];
    const grouped: Record<VehicleType, VehicleAgent[]> = {
      auto: [],
      sedan: [],
      hatchback: [],
      bus: [],
    };

    const sedanColors = [0xf8fafc, 0xdc4c4c, 0x2b6cb0, 0x2f855a, 0xcbd5e1, 0xe06d53];
    const hatchColors = [0x4fa3d1, 0xeab308, 0xd95d39, 0x48a98a, 0x8c96b8];
    const busColors = [0x1d6fa5, 0xd94f3d, 0x2d8a63];

    const spawnType = (type: VehicleType, count: number, prefix: string) => {
      for (let i = 0; i < count; i++) {
        const edgeIdx = Math.floor(rand() * edges.length);
        const t = rand();
        let hex = 0xfacc15;
        let baseSpeed = 4.6 + rand() * 1.8;
        if (type === 'auto') {
          hex = rand() > 0.25 ? 0xfacc15 : 0xf5b82e;
          baseSpeed = 4.4 + rand() * 1.4;
        } else if (type === 'sedan') {
          hex = sedanColors[i % sedanColors.length];
          baseSpeed = 5.4 + rand() * 1.8;
        } else if (type === 'hatchback') {
          hex = hatchColors[i % hatchColors.length];
          baseSpeed = 5.1 + rand() * 1.6;
        } else if (type === 'bus') {
          hex = busColors[i % busColors.length];
          baseSpeed = 3.7 + rand() * 0.9;
        }

        const stayNight =
          (type === 'auto' && i < 10) ||
          (type === 'sedan' && i < 9) ||
          (type === 'hatchback' && i < 8) ||
          (type === 'bus' && i < 5);

        const agent: VehicleAgent = {
          id: `${type}-${i}`,
          label: `${prefix} #${String(i + 1).padStart(2, '0')}`,
          type,
          typeIndex: i,
          edgeIdx,
          t,
          baseSpeed,
          currentSpeed: baseSpeed,
          color: new THREE.Color(hex),
          worldPos: new THREE.Vector3(),
          yaw: 0,
          nightThreshold: stayNight
            ? 2.0
            : 0.25 + (((i * 37) % 100) / 100) * 0.55,
          activeScale: 1,
        };
        list.push(agent);
        grouped[type].push(agent);
      }
    };

    spawnType('auto', VEHICLE_COUNTS.auto, 'Chennai Auto-Rickshaw');
    spawnType('sedan', VEHICLE_COUNTS.sedan, 'City Sedan');
    spawnType('hatchback', VEHICLE_COUNTS.hatchback, 'Compact Hatchback');
    spawnType('bus', VEHICLE_COUNTS.bus, 'MTC City Bus');

    return { vehicles: list, byType: grouped };
  }, [edges]);

  const pedestrians = useMemo<PedAgent[]>(() => {
    const rand = seeded(3317);
    const colors = [
      0xe07a5f, 0x6b9ac4, 0xf2cc8f, 0x81b29a, 0xf4f1de, 0xc88d9c, 0x95b8d1,
    ];
    const pantsPalette = [
      0x1e293b, 0x334155, 0x4b5563, 0xf3efe4, 0x7c2d12, 0x14532d,
    ];
    const skinPalette = [0xe8b896, 0xd8a27c, 0xc48b66, 0xf0c9a8];
    const umbrellaPalette = [
      0x1e293b, 0xe11d48, 0xeab308, 0x2563eb,
      0x0d9488, 0xdb2777, 0xf97316, 0x16a34a,
    ];
    const list: PedAgent[] = [];
    for (let i = 0; i < PEDESTRIAN_COUNT; i++) {
      const pathIdx = i % PEDESTRIAN_PATHS.length;
      const path = PEDESTRIAN_PATHS[pathIdx];
      const segIdx = Math.floor(rand() * path.points.length);
      const umbHex = umbrellaPalette[Math.floor(rand() * umbrellaPalette.length)];
      list.push({
        pathIdx,
        segIdx,
        t: rand(),
        speed: 1.05 + rand() * 0.65,
        lateralOffset: (rand() - 0.5) * 0.85,
        phase: rand() * Math.PI * 2,
        color: new THREE.Color(colors[i % colors.length]),
        pantsColor: new THREE.Color(pantsPalette[i % pantsPalette.length]),
        skinColor: new THREE.Color(skinPalette[i % skinPalette.length]),
        umbrellaColor: new THREE.Color(umbHex),
        umbrellaDelay: rand() * 0.38,
        umbrellaTilt: 0.06 + rand() * 0.12,
        nightThreshold: i % 5 === 0 ? 2.0 : 0.2 + rand() * 0.6,
      });
    }
    return list;
  }, []);

  // Apply static instance colors once on mount
  useEffect(() => {
    const applyColors = (
      mesh: THREE.InstancedMesh | null,
      list: VehicleAgent[]
    ) => {
      if (!mesh) return;
      list.forEach((v, idx) => mesh.setColorAt(idx, v.color));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    applyColors(autoBodyRef.current, byType.auto);
    applyColors(sedanBodyRef.current, byType.sedan);
    applyColors(hatchBodyRef.current, byType.hatchback);
    applyColors(busBodyRef.current, byType.bus);

    if (pedBodyRef.current) {
      pedestrians.forEach((p, idx) => pedBodyRef.current!.setColorAt(idx, p.color));
      if (pedBodyRef.current.instanceColor) {
        pedBodyRef.current.instanceColor.needsUpdate = true;
      }
    }
    if (pedLegsRef.current) {
      pedestrians.forEach((p, idx) => pedLegsRef.current!.setColorAt(idx, p.pantsColor));
      if (pedLegsRef.current.instanceColor) {
        pedLegsRef.current.instanceColor.needsUpdate = true;
      }
    }
    if (pedHeadRef.current) {
      pedestrians.forEach((p, idx) => pedHeadRef.current!.setColorAt(idx, p.skinColor));
      if (pedHeadRef.current.instanceColor) {
        pedHeadRef.current.instanceColor.needsUpdate = true;
      }
    }
    if (pedUmbrellaCanopyRef.current) {
      pedestrians.forEach((p, idx) =>
        pedUmbrellaCanopyRef.current!.setColorAt(idx, p.umbrellaColor)
      );
      if (pedUmbrellaCanopyRef.current.instanceColor) {
        pedUmbrellaCanopyRef.current.instanceColor.needsUpdate = true;
      }
    }
    if (metroSkirtRef.current) {
      const c = new THREE.Color();
      metroStatesRef.current.forEach((m, idx) => {
        c.setHex(m.line === 'Blue Line' ? 0x1e5fa8 : 0x2c8a5b);
        for (let k = 0; k < 4; k++) {
          metroSkirtRef.current!.setColorAt(idx * 4 + k, c);
        }
      });
      if (metroSkirtRef.current.instanceColor) {
        metroSkirtRef.current.instanceColor.needsUpdate = true;
      }
    }

    // Ensure animated clickable InstancedMeshes never skip raycast hits due to origin-only bounding spheres
    const citySphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 85);
    [
      autoBodyRef.current,
      sedanBodyRef.current,
      hatchBodyRef.current,
      busBodyRef.current,
      metroUpperRef.current,
      metroWinRef.current,
      metroSkirtRef.current,
    ].forEach((m) => {
      if (m) m.boundingSphere = citySphere;
    });
  }, [byType, pedestrians]);

  // Expose live lookup & stats to CameraRig / App
  useEffect(() => {
    simRegistryRef.current = {
      getEntityWorldPos: (entityId: string, out: THREE.Vector3) => {
        if (entityId === 'train-express') {
          out.copy(trainStateRef.current.worldPos);
          return true;
        }
        if (entityId === 'plane-tambaram') {
          out.copy(planeStateRef.current.worldPos);
          return true;
        }
        const metro = metroStatesRef.current.find((m) => m.id === entityId);
        if (metro) {
          out.copy(metro.worldPos);
          return true;
        }
        const v = vehicles.find((item) => item.id === entityId);
        if (!v) return false;
        out.copy(v.worldPos);
        return true;
      },
      getEntityTelemetry: (entityId: string) => {
        if (entityId === 'train-express') {
          const tr = trainStateRef.current;
          return {
            speedKmh: tr.statusText.includes('Boarding') ? 0 : 58,
            location: getNeighborhoodAt(tr.worldPos.x, tr.worldPos.z),
            detail: tr.statusText,
          };
        }
        if (entityId === 'plane-tambaram') {
          const ps = planeStateRef.current;
          const speedKmh = ps.phaseText.includes('Runway')
            ? 110
            : ps.phaseText.includes('Climbing')
            ? 245
            : 285;
          return {
            speedKmh,
            location: getNeighborhoodAt(ps.worldPos.x, ps.worldPos.z),
            detail: `ALT ${Math.max(15, Math.round(ps.worldPos.y * 18))} m · ${ps.phaseText}`,
          };
        }
        const metro = metroStatesRef.current.find((m) => m.id === entityId);
        if (metro) {
          return {
            speedKmh: 46,
            location: getNeighborhoodAt(metro.worldPos.x, metro.worldPos.z),
            detail: `CMRL ${metro.line}`,
          };
        }
        const v = vehicles.find((item) => item.id === entityId);
        if (!v) return null;
        const hood = getNeighborhoodAt(v.worldPos.x, v.worldPos.z);
        const road = getRoadLabel(edges[v.edgeIdx]?.id ?? '');
        const firstSeg = hood.split(' / ')[0];
        return {
          speedKmh: Math.round(v.currentSpeed * 7.5),
          location: road && !hood.includes(road) ? `${firstSeg} · ${road}` : hood,
        };
      },
      getRandomVehicle: () => {
        if (vehicles.length === 0) return null;
        const active = vehicles.filter((v) => v.activeScale > 0.25);
        const pool = active.length > 0 ? active : vehicles;
        const idx = Math.floor(Math.random() * pool.length);
        const v = pool[idx];
        return {
          entityId: v.id,
          label: v.label,
          vehicleType: v.type,
          speedKmh: Math.round(v.currentSpeed * 7.5),
        };
      },
      stats: {
        vehicleCount: TOTAL_VEHICLES,
        pedestrianCount: PEDESTRIAN_COUNT,
        metroCount: 4,
        trainStatus: trainStateRef.current.statusText,
        planePhase: planeStateRef.current.phaseText,
      },
    };
  }, [simRegistryRef, vehicles, edges]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const wheelDummy = useMemo(() => {
    const o = new THREE.Object3D();
    o.rotation.order = 'YXZ';
    return o;
  }, []);
  const lightDummy = useMemo(() => new THREE.Object3D(), []);
  const zeroMatrix = useMemo(() => new THREE.Matrix4().makeScale(0, 0, 0), []);
  const umbDummy = useMemo(() => {
    const o = new THREE.Object3D();
    o.rotation.order = 'YXZ';
    return o;
  }, []);
  const planePoint = useMemo(() => new THREE.Vector3(), []);
  const planeTangent = useMemo(() => new THREE.Vector3(), []);
  const metroPt = useMemo(() => new THREE.Vector3(), []);
  const metroTan = useMemo(() => new THREE.Vector3(), []);
  const metroDummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const elapsed = clock.getElapsedTime();
    const night = nightFactorRef.current;

    // Fade non-night vehicles smoothly into parks/depots at dusk; keep 32 active overnight
    let activeVehicleCount = 0;
    const edgeOccupancy = new Map<number, VehicleAgent[]>();
    for (const v of vehicles) {
      const fade = THREE.MathUtils.clamp((v.nightThreshold - night) / 0.14, 0, 1);
      v.activeScale = fade * fade * (3 - 2 * fade);
      if (v.activeScale > 0.1) activeVehicleCount++;
      if (v.activeScale <= 0.05) continue;

      let arr = edgeOccupancy.get(v.edgeIdx);
      if (!arr) {
        arr = [];
        edgeOccupancy.set(v.edgeIdx, arr);
      }
      arr.push(v);
    }

    let totalLightIdx = 0;
    let totalWheelIdx = 0;

    for (const v of vehicles) {
      if (v.activeScale <= 0.01) {
        if (v.type === 'auto') {
          autoBodyRef.current?.setMatrixAt(v.typeIndex, zeroMatrix);
          autoRoofRef.current?.setMatrixAt(v.typeIndex, zeroMatrix);
        } else if (v.type === 'sedan') {
          sedanBodyRef.current?.setMatrixAt(v.typeIndex, zeroMatrix);
          sedanCabinRef.current?.setMatrixAt(v.typeIndex, zeroMatrix);
        } else if (v.type === 'hatchback') {
          hatchBodyRef.current?.setMatrixAt(v.typeIndex, zeroMatrix);
          hatchCabinRef.current?.setMatrixAt(v.typeIndex, zeroMatrix);
        } else {
          busBodyRef.current?.setMatrixAt(v.typeIndex, zeroMatrix);
          busRoofRef.current?.setMatrixAt(v.typeIndex, zeroMatrix);
        }

        const wheelsToClear = v.type === 'auto' ? 3 : 4;
        for (let w = 0; w < wheelsToClear; w++) {
          wheelTireRef.current?.setMatrixAt(totalWheelIdx, zeroMatrix);
          wheelHubRef.current?.setMatrixAt(totalWheelIdx, zeroMatrix);
          totalWheelIdx++;
        }

        headlightRef.current?.setMatrixAt(totalLightIdx, zeroMatrix);
        taillightRef.current?.setMatrixAt(totalLightIdx, zeroMatrix);
        totalLightIdx++;
        continue;
      }

      const edge = edges[v.edgeIdx];
      // Check nearest vehicle ahead on the same edge
      let targetSpeed = v.baseSpeed;
      const peers = edgeOccupancy.get(v.edgeIdx);
      if (peers && peers.length > 1) {
        for (const other of peers) {
          if (other === v) continue;
          const distAlong = (other.t - v.t) * edge.length;
          if (distAlong > 0 && distAlong < 2.1) {
            targetSpeed = Math.min(targetSpeed, other.currentSpeed * 0.72);
          }
        }
      }
      v.currentSpeed += (targetSpeed - v.currentSpeed) * Math.min(1, dt * 6);
      v.t += (v.currentSpeed * dt) / edge.length;

      if (v.t >= 1) {
        const overflow = (v.t - 1) * edge.length;
        const nextList = edge.nextEdges;
        if (nextList.length > 0) {
          const pick =
            nextList[
              Math.floor(
                ((v.typeIndex * 7 + Math.floor(elapsed * 3)) % nextList.length)
              )
            ];
          v.edgeIdx = pick;
          const newEdge = edges[pick];
          v.t = Math.min(0.95, overflow / newEdge.length);
        } else {
          v.t = 0;
        }
      }

      const curEdge = edges[v.edgeIdx];
      // Indian left-hand traffic offset: left vector = (fz, -fx)
      const lx = curEdge.fz * curEdge.laneOffset;
      const lz = -curEdge.fx * curEdge.laneOffset;

      let px = curEdge.ax + (curEdge.bx - curEdge.ax) * v.t + lx;
      let pz = curEdge.az + (curEdge.bz - curEdge.az) * v.t + lz;
      let yaw = Math.atan2(curEdge.fx, curEdge.fz);

      // Smooth arc projection around Kathipara roundabout center
      if (curEdge.isRoundabout) {
        const rx = px - ROUNDABOUT_CENTER.x;
        const rz = pz - ROUNDABOUT_CENTER.z;
        const len = Math.max(0.001, Math.hypot(rx, rz));
        const targetR = ROUNDABOUT_CENTER.radius;
        const nx = rx / len;
        const nz = rz / len;
        px = ROUNDABOUT_CENTER.x + nx * targetR;
        pz = ROUNDABOUT_CENTER.z + nz * targetR;
        // Clockwise tangent in XZ: (-nz, nx)
        yaw = Math.atan2(-nz, nx);
      }

      v.worldPos.set(px, 0.25, pz);
      v.yaw = yaw;
      const vs = v.activeScale;

      // Update per-type chassis + cabin matrices (raised cleanly onto tires)
      if (v.type === 'auto') {
        dummy.position.set(px, 0.25, pz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(vs);
        dummy.updateMatrix();
        autoBodyRef.current?.setMatrixAt(v.typeIndex, dummy.matrix);

        dummy.position.set(px, 0.44, pz);
        dummy.updateMatrix();
        autoRoofRef.current?.setMatrixAt(v.typeIndex, dummy.matrix);
      } else if (v.type === 'sedan') {
        dummy.position.set(px, 0.24, pz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(vs);
        dummy.updateMatrix();
        sedanBodyRef.current?.setMatrixAt(v.typeIndex, dummy.matrix);

        dummy.position.set(px, 0.42, pz);
        dummy.updateMatrix();
        sedanCabinRef.current?.setMatrixAt(v.typeIndex, dummy.matrix);
      } else if (v.type === 'hatchback') {
        dummy.position.set(px, 0.23, pz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(vs);
        dummy.updateMatrix();
        hatchBodyRef.current?.setMatrixAt(v.typeIndex, dummy.matrix);

        dummy.position.set(px, 0.4, pz);
        dummy.updateMatrix();
        hatchCabinRef.current?.setMatrixAt(v.typeIndex, dummy.matrix);
      } else {
        dummy.position.set(px, 0.42, pz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(vs);
        dummy.updateMatrix();
        busBodyRef.current?.setMatrixAt(v.typeIndex, dummy.matrix);

        dummy.position.set(px, 0.7, pz);
        dummy.updateMatrix();
        busRoofRef.current?.setMatrixAt(v.typeIndex, dummy.matrix);
      }

      // Wheels (3 wheels for auto, 4 wheels for cars & buses)
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const wScale =
        v.type === 'bus'
          ? 1.24
          : v.type === 'auto'
          ? 0.85
          : v.type === 'hatchback'
          ? 0.92
          : 0.98;
      const wy = 0.06 + 0.09 * wScale;
      const wheelOffsets: [number, number][] =
        v.type === 'auto'
          ? [
              [0, 0.24],
              [-0.19, -0.2],
              [0.19, -0.2],
            ]
          : v.type === 'bus'
          ? [
              [-0.28, 0.48],
              [0.28, 0.48],
              [-0.28, -0.48],
              [0.28, -0.48],
            ]
          : v.type === 'hatchback'
          ? [
              [-0.21, 0.23],
              [0.21, 0.23],
              [-0.21, -0.23],
              [0.21, -0.23],
            ]
          : [
              [-0.23, 0.28],
              [0.23, 0.28],
              [-0.23, -0.28],
              [0.23, -0.28],
            ];

      for (const [lxLocal, lzLocal] of wheelOffsets) {
        const wx = px + lxLocal * cosY + lzLocal * sinY;
        const wz = pz - lxLocal * sinY + lzLocal * cosY;
        wheelDummy.position.set(wx, wy, wz);
        wheelDummy.rotation.set(0, yaw, Math.PI / 2);
        wheelDummy.scale.setScalar(wScale * vs);
        wheelDummy.updateMatrix();
        wheelTireRef.current?.setMatrixAt(totalWheelIdx, wheelDummy.matrix);
        wheelHubRef.current?.setMatrixAt(totalWheelIdx, wheelDummy.matrix);
        totalWheelIdx++;
      }

      // Headlight & taillight strips
      const halfLen = v.type === 'bus' ? 0.72 : v.type === 'auto' ? 0.32 : 0.44;
      const fx = sinY;
      const fz = cosY;

      lightDummy.position.set(px + fx * halfLen, 0.26, pz + fz * halfLen);
      lightDummy.rotation.set(0, yaw, 0);
      lightDummy.scale.set((v.type === 'bus' ? 1.2 : 0.8) * vs, vs, vs);
      lightDummy.updateMatrix();
      headlightRef.current?.setMatrixAt(totalLightIdx, lightDummy.matrix);

      lightDummy.position.set(px - fx * halfLen, 0.26, pz - fz * halfLen);
      lightDummy.updateMatrix();
      taillightRef.current?.setMatrixAt(totalLightIdx, lightDummy.matrix);

      totalLightIdx++;
    }

    const markDirty = (m: THREE.InstancedMesh | null) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    };
    markDirty(autoBodyRef.current);
    markDirty(autoRoofRef.current);
    markDirty(sedanBodyRef.current);
    markDirty(sedanCabinRef.current);
    markDirty(hatchBodyRef.current);
    markDirty(hatchCabinRef.current);
    markDirty(busBodyRef.current);
    markDirty(busRoofRef.current);
    markDirty(wheelTireRef.current);
    markDirty(wheelHubRef.current);
    markDirty(headlightRef.current);
    markDirty(taillightRef.current);

    // Update Chennai Central Express Train (East-West across Park Town)
    const tr = trainStateRef.current;
    const stationX = -8.0;

    if (tr.dwellTimer > 0) {
      tr.dwellTimer -= dt;
      tr.speed = 0;
      tr.statusText = 'Boarding at Chennai Central';
      if (tr.dwellTimer <= 0) {
        tr.stoppedAtStation = true;
      }
    } else {
      const distToStation = (stationX - tr.x) * tr.dir;
      let desiredSpeed = 7.4;
      if (!tr.stoppedAtStation && distToStation > 0 && distToStation < 9) {
        desiredSpeed = Math.max(0.8, (distToStation / 9) * 7.4);
        tr.statusText = 'Arriving at Chennai Central';
        if (distToStation < 0.25) {
          tr.x = stationX;
          tr.dwellTimer = 3.2;
          desiredSpeed = 0;
        }
      } else {
        tr.statusText =
          tr.dir === 1
            ? 'Eastbound Express · Park Town'
            : 'Westbound Express · Park Town';
      }

      tr.speed += (desiredSpeed - tr.speed) * Math.min(1, dt * 4);
      tr.x += tr.dir * tr.speed * dt;

      // Completely inside tunnel -> switch track & reverse
      if (tr.dir === 1 && tr.x > 31.0) {
        tr.dir = -1;
        tr.x = 31.0;
        tr.stoppedAtStation = false;
      } else if (tr.dir === -1 && tr.x < -41.0) {
        tr.dir = 1;
        tr.x = -41.0;
        tr.stoppedAtStation = false;
      }
    }

    const trackZ = tr.dir === 1 ? -31.8 : -34.2;
    tr.worldPos.set(tr.x, 0.65, trackZ);

    const carSpacing = 2.45;
    for (let c = 0; c < 4; c++) {
      const car = trainCarRefs.current[c];
      if (!car) continue;
      const carX = tr.x - tr.dir * c * carSpacing;
      car.position.set(carX, 0.56, trackZ);
      car.rotation.y = tr.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      car.visible = carX >= -37.2 && carX <= 27.2;
    }

    // Update 4 Articulated CMRL Metro Trains along curved Blue & Green splines
    metroStatesRef.current.forEach((m, idx) => {
      const isBlue = m.line === 'Blue Line';
      const curve = isBlue ? metroCurves.blue : metroCurves.green;
      const curveLen = isBlue ? metroCurves.blueLen : metroCurves.greenLen;

      if (m.dwell > 0) {
        m.dwell -= dt;
        m.statusText = `Boarding · ${m.line}`;
      } else {
        m.u += (m.dir * m.speed * dt) / curveLen;
        if (m.dir === 1 && m.u >= 0.91) {
          m.u = 0.91;
          m.dir = -1;
          m.lastStation = -1;
        } else if (m.dir === -1 && m.u <= 0.09) {
          m.u = 0.09;
          m.dir = 1;
          m.lastStation = -1;
        }

        for (const st of m.stationsU) {
          if (Math.abs(m.u - st) < 0.008 && m.lastStation !== st) {
            m.u = st;
            m.dwell = 1.6;
            m.lastStation = st;
            break;
          }
        }
        m.statusText = isBlue
          ? m.dir === 1
            ? 'Northbound · Kathipara → Central'
            : 'Southbound · Central → Kathipara'
          : m.dir === 1
          ? 'Eastbound · Koyambedu → Marina'
          : 'Westbound · Marina → Koyambedu';
      }

      const carStep = 1.68 / curveLen;
      for (let c = 0; c < 4; c++) {
        const uCar = THREE.MathUtils.clamp(m.u - m.dir * c * carStep, 0.015, 0.985);
        curve.getPointAt(uCar, metroPt);
        curve.getTangentAt(uCar, metroTan);
        metroTan.y = 0;
        if (metroTan.lengthSq() > 0.0001) metroTan.normalize();

        const rx = -metroTan.z;
        const rz = metroTan.x;
        const px = metroPt.x + rx * m.laneOffset;
        const py = metroPt.y + METRO_SPLINES.blue.trainOffsetY;
        const pz = metroPt.z + rz * m.laneOffset;

        if (c === 0) {
          m.worldPos.set(px, py, pz);
        }

        const yaw = Math.atan2(metroTan.x * m.dir, metroTan.z * m.dir);
        const instIdx = idx * 4 + c;

        metroDummy.position.set(px, py + 0.14, pz);
        metroDummy.rotation.set(0, yaw, 0);
        metroDummy.scale.setScalar(1);
        metroDummy.updateMatrix();
        metroUpperRef.current?.setMatrixAt(instIdx, metroDummy.matrix);

        metroDummy.position.set(px, py + 0.06, pz);
        metroDummy.updateMatrix();
        metroWinRef.current?.setMatrixAt(instIdx, metroDummy.matrix);

        metroDummy.position.set(px, py - 0.09, pz);
        metroDummy.updateMatrix();
        metroSkirtRef.current?.setMatrixAt(instIdx, metroDummy.matrix);

        if (c === 0) {
          metroDummy.position.set(
            px + Math.sin(yaw) * 0.76,
            py - 0.05,
            pz + Math.cos(yaw) * 0.76
          );
          metroDummy.updateMatrix();
          metroHeadlightRef.current?.setMatrixAt(idx, metroDummy.matrix);
        }
      }
    });
    markDirty(metroUpperRef.current);
    markDirty(metroWinRef.current);
    markDirty(metroSkirtRef.current);
    markDirty(metroHeadlightRef.current);

    // Update Tambaram Airport Aeroplane along closed 3D flight spline
    const ps = planeStateRef.current;
    const cycleSeconds = 34;
    ps.u = (ps.u + dt / cycleSeconds) % 1;
    planeCurve.getPointAt(ps.u, planePoint);
    planeCurve.getTangentAt(ps.u, planeTangent);

    planePoint.y = Math.max(0.56, planePoint.y);
    ps.worldPos.copy(planePoint);

    const yaw = Math.atan2(planeTangent.x, planeTangent.z);
    let dyaw = yaw - ps.prevYaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    ps.prevYaw = yaw;

    const targetBank =
      planePoint.y < 1.2
        ? 0
        : THREE.MathUtils.clamp(-dyaw / Math.max(0.001, dt) * 0.45, -0.45, 0.45);
    ps.bank += (targetBank - ps.bank) * Math.min(1, dt * 4);
    const pitch =
      planePoint.y < 0.7
        ? 0
        : -Math.asin(THREE.MathUtils.clamp(planeTangent.y, -0.55, 0.55));

    ps.altitudeM = Math.max(0, Math.round((planePoint.y - 0.58) * 35));
    if (planePoint.y < 1.3 && planePoint.z > 22 && planePoint.z < 40) {
      ps.phaseText =
        planeTangent.y >= 0
          ? 'Taking Off · Tambaram Runway'
          : 'Touchdown · Tambaram Runway';
    } else if (planeTangent.y > 0.08) {
      ps.phaseText = 'Climbing over Guindy & City';
    } else if (planeTangent.y < -0.06) {
      ps.phaseText = 'Final Approach · Tambaram';
    } else {
      ps.phaseText = 'Cruising over Marina & Bay';
    }

    if (planeRef.current) {
      planeRef.current.position.copy(planePoint);
      planeRef.current.rotation.order = 'YXZ';
      planeRef.current.rotation.set(pitch, yaw, ps.bank);
    }

    // Update 340 Pedestrians (+ staggered rain umbrellas & quieter night count)
    const rain = monsoonFactorRef.current;
    const showUmbrellas = rain > 0.005;
    if (pedUmbrellaCanopyRef.current) {
      pedUmbrellaCanopyRef.current.visible = showUmbrellas;
    }
    if (pedUmbrellaStickRef.current) {
      pedUmbrellaStickRef.current.visible = showUmbrellas;
    }

    let activePedCount = 0;
    for (let i = 0; i < pedestrians.length; i++) {
      const p = pedestrians[i];
      const pFade = THREE.MathUtils.clamp((p.nightThreshold - night) / 0.14, 0, 1);
      const pedScale = pFade * pFade * (3 - 2 * pFade);
      if (pedScale > 0.1) activePedCount++;

      if (pedScale <= 0.01) {
        pedBodyRef.current?.setMatrixAt(i, zeroMatrix);
        pedLegsRef.current?.setMatrixAt(i, zeroMatrix);
        pedHeadRef.current?.setMatrixAt(i, zeroMatrix);
        pedHairRef.current?.setMatrixAt(i, zeroMatrix);
        if (showUmbrellas) {
          pedUmbrellaCanopyRef.current?.setMatrixAt(i, zeroMatrix);
          pedUmbrellaStickRef.current?.setMatrixAt(i, zeroMatrix);
        }
        continue;
      }

      const path = PEDESTRIAN_PATHS[p.pathIdx];
      const pts = path.points;
      const a = pts[p.segIdx];
      const b = pts[(p.segIdx + 1) % pts.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const segLen = Math.max(0.01, Math.hypot(dx, dz));

      const walkSpeed = p.speed * (1 + 0.22 * rain);
      p.t += (walkSpeed * dt) / segLen;
      if (p.t >= 1) {
        p.t -= 1;
        p.segIdx = (p.segIdx + 1) % pts.length;
      }

      const nx = -dz / segLen;
      const nz = dx / segLen;
      const px = a[0] + dx * p.t + nx * p.lateralOffset;
      const pz = a[1] + dz * p.t + nz * p.lateralOffset;
      const bob = Math.abs(Math.sin(elapsed * 8 + p.phase)) * 0.04;
      const torsoRoll = Math.sin(elapsed * 8 + p.phase) * 0.06;
      const pedYaw = Math.atan2(dx, dz);

      dummy.position.set(px, 0.095 + bob * 0.45, pz);
      dummy.rotation.set(0, pedYaw, -torsoRoll * 0.5);
      dummy.scale.setScalar(pedScale);
      dummy.updateMatrix();
      pedLegsRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 0.255 + bob, pz);
      dummy.rotation.set(0, pedYaw, torsoRoll);
      dummy.scale.setScalar(pedScale);
      dummy.updateMatrix();
      pedBodyRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 0.4 + bob, pz);
      dummy.rotation.set(0, pedYaw, 0);
      dummy.updateMatrix();
      pedHeadRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 0.415 + bob, pz);
      dummy.updateMatrix();
      pedHairRef.current?.setMatrixAt(i, dummy.matrix);

      if (showUmbrellas) {
        const open = THREE.MathUtils.clamp(
          (rain - p.umbrellaDelay) / Math.max(0.01, 1 - p.umbrellaDelay),
          0,
          1
        );
        const ease = open * open * (3 - 2 * open);

        if (ease <= 0.001) {
          pedUmbrellaCanopyRef.current?.setMatrixAt(i, zeroMatrix);
          pedUmbrellaStickRef.current?.setMatrixAt(i, zeroMatrix);
        } else {
          const handX = px + Math.cos(pedYaw) * 0.045;
          const handZ = pz - Math.sin(pedYaw) * 0.045;
          const sway = Math.sin(elapsed * 4 + p.phase) * 0.07 * ease;

          umbDummy.position.set(handX, 0.43 + 0.1 * ease + bob, handZ);
          umbDummy.rotation.set(p.umbrellaTilt * ease, pedYaw, sway);
          umbDummy.scale.set(
            ease * pedScale,
            (0.24 + 0.34 * ease) * pedScale,
            ease * pedScale
          );
          umbDummy.updateMatrix();
          pedUmbrellaCanopyRef.current?.setMatrixAt(i, umbDummy.matrix);

          umbDummy.position.set(handX, 0.34 + 0.1 * ease + bob, handZ);
          umbDummy.scale.set(pedScale, ease * pedScale, pedScale);
          umbDummy.updateMatrix();
          pedUmbrellaStickRef.current?.setMatrixAt(i, umbDummy.matrix);
        }
      }
    }

    markDirty(pedBodyRef.current);
    markDirty(pedLegsRef.current);
    markDirty(pedHeadRef.current);
    markDirty(pedHairRef.current);
    if (showUmbrellas) {
      markDirty(pedUmbrellaCanopyRef.current);
      markDirty(pedUmbrellaStickRef.current);
    }

    simRegistryRef.current.stats.vehicleCount = activeVehicleCount;
    simRegistryRef.current.stats.pedestrianCount = activePedCount;
    simRegistryRef.current.stats.trainStatus = tr.statusText;
    simRegistryRef.current.stats.planePhase = ps.phaseText;
  });

  const handleVehicleClick = (type: VehicleType, labelPrefix: string) => {
    return (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (dragStateRef.current.moved || e.instanceId === undefined) return;
      const agent = byType[type][e.instanceId];
      if (!agent) return;
      onSelectEntity({
        kind: 'vehicle',
        entityId: agent.id,
        label: `${labelPrefix} #${String(agent.typeIndex + 1).padStart(2, '0')}`,
        vehicleType: type,
        neighborhood: getNeighborhoodAt(agent.worldPos.x, agent.worldPos.z),
        speedKmh: Math.round(agent.currentSpeed * 7.5),
      });
    };
  };

  const handleTrainClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (dragStateRef.current.moved) return;
    onSelectEntity({
      kind: 'train',
      entityId: 'train-express',
      label: 'Chennai Central Express',
      statusText: trainStateRef.current.statusText,
    });
  };

  const handleMetroClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (dragStateRef.current.moved || e.instanceId === undefined) return;
    const idx = Math.floor(e.instanceId / 4);
    const m = metroStatesRef.current[idx];
    if (!m) return;
    onSelectEntity({
      kind: 'metro',
      entityId: m.id,
      label: m.label,
      line: m.line,
      statusText: m.statusText,
    });
  };

  const handlePlaneClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (dragStateRef.current.moved) return;
    onSelectEntity({
      kind: 'plane',
      entityId: 'plane-tambaram',
      label: 'Tambaram Airliner VT-MAA',
      phaseText: planeStateRef.current.phaseText,
      altitudeM: planeStateRef.current.altitudeM,
    });
  };

  const pointerCursor = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      document.body.style.cursor = 'auto';
    },
  };

  return (
    <group>
      {/* AUTO-RICKSHAWS (Yellow-and-black Chennai autos) */}
      <instancedMesh
        ref={autoBodyRef}
        args={[undefined, undefined, VEHICLE_COUNTS.auto]}
        castShadow
        onClick={handleVehicleClick('auto', 'Chennai Auto-Rickshaw')}
        {...pointerCursor}
      >
        <boxGeometry args={[0.38, 0.24, 0.62]} />
        <meshStandardMaterial color={0xffffff} roughness={0.75} />
      </instancedMesh>
      <instancedMesh
        ref={autoRoofRef}
        args={[undefined, undefined, VEHICLE_COUNTS.auto]}
        castShadow
      >
        <boxGeometry args={[0.36, 0.18, 0.44]} />
        <meshStandardMaterial color={0x282b30} roughness={0.85} />
      </instancedMesh>

      {/* SEDANS */}
      <instancedMesh
        ref={sedanBodyRef}
        args={[undefined, undefined, VEHICLE_COUNTS.sedan]}
        castShadow
        onClick={handleVehicleClick('sedan', 'City Sedan')}
        {...pointerCursor}
      >
        <boxGeometry args={[0.46, 0.2, 0.88]} />
        <meshStandardMaterial color={0xffffff} roughness={0.65} />
      </instancedMesh>
      <instancedMesh
        ref={sedanCabinRef}
        args={[undefined, undefined, VEHICLE_COUNTS.sedan]}
        castShadow
      >
        <boxGeometry args={[0.4, 0.16, 0.48]} />
        <meshStandardMaterial color={0x3a424d} roughness={0.5} />
      </instancedMesh>

      {/* HATCHBACKS */}
      <instancedMesh
        ref={hatchBodyRef}
        args={[undefined, undefined, VEHICLE_COUNTS.hatchback]}
        castShadow
        onClick={handleVehicleClick('hatchback', 'Compact Hatchback')}
        {...pointerCursor}
      >
        <boxGeometry args={[0.42, 0.2, 0.72]} />
        <meshStandardMaterial color={0xffffff} roughness={0.7} />
      </instancedMesh>
      <instancedMesh
        ref={hatchCabinRef}
        args={[undefined, undefined, VEHICLE_COUNTS.hatchback]}
        castShadow
      >
        <boxGeometry args={[0.36, 0.16, 0.44]} />
        <meshStandardMaterial color={0x46515c} roughness={0.55} />
      </instancedMesh>

      {/* MTC CITY BUSES */}
      <instancedMesh
        ref={busBodyRef}
        args={[undefined, undefined, VEHICLE_COUNTS.bus]}
        castShadow
        onClick={handleVehicleClick('bus', 'MTC City Bus')}
        {...pointerCursor}
      >
        <boxGeometry args={[0.56, 0.46, 1.44]} />
        <meshStandardMaterial color={0xffffff} roughness={0.7} />
      </instancedMesh>
      <instancedMesh
        ref={busRoofRef}
        args={[undefined, undefined, VEHICLE_COUNTS.bus]}
        castShadow
      >
        <boxGeometry args={[0.52, 0.1, 1.38]} />
        <meshStandardMaterial color={0xf2ece0} roughness={0.85} />
      </instancedMesh>

      {/* VEHICLE WHEELS (Dark Rubber Tires + Alloy Silver Hubcaps) */}
      <instancedMesh
        ref={wheelTireRef}
        args={[undefined, undefined, TOTAL_WHEELS]}
        castShadow
      >
        <cylinderGeometry args={[0.09, 0.09, 0.065, 14]} />
        <meshStandardMaterial color={0x1e2128} roughness={0.88} />
      </instancedMesh>
      <instancedMesh
        ref={wheelHubRef}
        args={[undefined, undefined, TOTAL_WHEELS]}
      >
        <cylinderGeometry args={[0.048, 0.048, 0.072, 12]} />
        <meshStandardMaterial color={0xdce3ec} roughness={0.35} metalness={0.55} />
      </instancedMesh>

      {/* VEHICLE HEADLIGHTS & TAILLIGHTS */}
      <instancedMesh
        ref={headlightRef}
        args={[undefined, HEADLIGHT_MAT, TOTAL_VEHICLES]}
      >
        <boxGeometry args={[0.28, 0.07, 0.05]} />
      </instancedMesh>
      <instancedMesh
        ref={taillightRef}
        args={[undefined, TAILLIGHT_MAT, TOTAL_VEHICLES]}
      >
        <boxGeometry args={[0.28, 0.07, 0.05]} />
      </instancedMesh>

      {/* CHENNAI CENTRAL EXPRESS TRAIN (Locomotive + 3 Coaches) */}
      {[0, 1, 2, 3].map((carIdx) => (
        <group
          key={carIdx}
          ref={(el) => {
            trainCarRefs.current[carIdx] = el;
          }}
          onClick={handleTrainClick}
          {...pointerCursor}
        >
          {carIdx === 0 ? (
            <>
              <InkBox args={[0.92, 0.72, 2.15]} position={[0, 0, 0]} color={0xd45b43} />
              <InkBox args={[0.88, 0.14, 1.8]} position={[0, 0.43, -0.05]} color={0xf5cc60} />
              {/* Front Headlamp */}
              <mesh position={[0, 0.05, 1.09]} material={HEADLIGHT_MAT}>
                <boxGeometry args={[0.45, 0.14, 0.05]} />
              </mesh>
            </>
          ) : (
            <>
              <InkBox
                args={[0.88, 0.68, 2.15]}
                position={[0, 0, 0]}
                material={BUILDING_MATERIALS.trainCoachWin}
              />
              <InkBox args={[0.86, 0.1, 2.05]} position={[0, 0.39, 0]} color={0xeae3d3} />
            </>
          )}
        </group>
      ))}

      {/* 4 ARTICULATED CURVED CMRL METRO TRAINS (16 coaches batched into 4 InstancedMeshes) */}
      <instancedMesh
        ref={metroUpperRef}
        args={[undefined, undefined, 16]}
        frustumCulled={false}
        castShadow
        onClick={handleMetroClick}
        {...pointerCursor}
      >
        <boxGeometry args={[0.66, 0.3, 1.48]} />
        <meshStandardMaterial color={0xf7f5ef} roughness={0.75} metalness={0.04} />
      </instancedMesh>
      <instancedMesh
        ref={metroWinRef}
        args={[undefined, BUILDING_MATERIALS.trainCoachWin, 16]}
        frustumCulled={false}
        castShadow
        onClick={handleMetroClick}
        {...pointerCursor}
      >
        <boxGeometry args={[0.68, 0.16, 1.38]} />
      </instancedMesh>
      <instancedMesh
        ref={metroSkirtRef}
        args={[undefined, undefined, 16]}
        frustumCulled={false}
        castShadow
        onClick={handleMetroClick}
        {...pointerCursor}
      >
        <boxGeometry args={[0.66, 0.14, 1.48]} />
        <meshStandardMaterial color={0xffffff} roughness={0.78} metalness={0.04} />
      </instancedMesh>
      <instancedMesh ref={metroHeadlightRef} args={[undefined, HEADLIGHT_MAT, 4]}>
        <boxGeometry args={[0.42, 0.1, 0.04]} />
      </instancedMesh>

      {/* TAMBARAM AIRPORT AEROPLANE */}
      <group ref={planeRef} onClick={handlePlaneClick} {...pointerCursor}>
        {/* Fuselage + Nose */}
        <InkCylinder
          args={[0.24, 0.24, 2.2, 20]}
          position={[0, 0, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          color={0xf7f5ef}
        />
        <InkCone
          args={[0.24, 0.65, 20]}
          position={[0, 0, 1.42]}
          rotation={[Math.PI / 2, 0, 0]}
          color={0xf7f5ef}
        />
        {/* Swept Main Wings */}
        <InkBox args={[3.1, 0.07, 0.62]} position={[0, -0.04, 0.1]} color={0xeae6dc} />
        {/* Underwing Twin Jet Engines */}
        {[-0.75, 0.75].map((ex) => (
          <InkCylinder
            key={ex}
            args={[0.1, 0.1, 0.45, 16]}
            position={[ex, -0.15, 0.22]}
            rotation={[Math.PI / 2, 0, 0]}
            color={0x4a5568}
          />
        ))}
        {/* Tailplane + Vertical Stabilizer */}
        <InkBox args={[1.15, 0.06, 0.34]} position={[0, 0.06, -0.95]} color={0xeae6dc} />
        <InkBox args={[0.08, 0.62, 0.48]} position={[0, 0.36, -0.92]} color={0xd45b43} />
        {/* Landing Light & Wingtip Navigation Beacons */}
        <mesh position={[0, -0.12, 1.35]} material={HEADLIGHT_MAT}>
          <sphereGeometry args={[0.06, 6, 6]} />
        </mesh>
        <mesh position={[-1.56, -0.02, 0.0]} material={TAILLIGHT_MAT}>
          <sphereGeometry args={[0.055, 6, 6]} />
        </mesh>
        <mesh position={[1.56, -0.02, 0.0]}>
          <meshStandardMaterial
            color={0x48bb78}
            emissive={0x48bb78}
            emissiveIntensity={1.6}
          />
          <sphereGeometry args={[0.055, 6, 6]} />
        </mesh>
      </group>

      {/* INSTANCED PEDESTRIANS (Two-tone Shirt & Trouser/Veshti + Head + Hair + Umbrellas) */}
      <instancedMesh
        ref={pedLegsRef}
        args={[undefined, undefined, PEDESTRIAN_COUNT]}
        castShadow
      >
        <cylinderGeometry args={[0.068, 0.082, 0.17, 7]} />
        <meshStandardMaterial color={0xffffff} roughness={0.9} />
      </instancedMesh>
      <instancedMesh
        ref={pedBodyRef}
        args={[undefined, undefined, PEDESTRIAN_COUNT]}
        castShadow
      >
        <cylinderGeometry args={[0.074, 0.056, 0.16, 7]} />
        <meshStandardMaterial color={0xffffff} roughness={0.85} />
      </instancedMesh>
      <instancedMesh
        ref={pedHeadRef}
        args={[undefined, undefined, PEDESTRIAN_COUNT]}
        castShadow
      >
        <sphereGeometry args={[0.065, 7, 7]} />
        <meshStandardMaterial color={0xffffff} roughness={0.82} />
      </instancedMesh>
      <instancedMesh
        ref={pedHairRef}
        args={[undefined, undefined, PEDESTRIAN_COUNT]}
      >
        <sphereGeometry args={[0.068, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
        <meshStandardMaterial color={0x1d1b20} roughness={0.85} />
      </instancedMesh>
      <instancedMesh
        ref={pedUmbrellaCanopyRef}
        args={[undefined, undefined, PEDESTRIAN_COUNT]}
        visible={false}
        castShadow
      >
        <sphereGeometry args={[0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
        <meshStandardMaterial
          color={0xffffff}
          roughness={0.45}
          metalness={0.08}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      <instancedMesh
        ref={pedUmbrellaStickRef}
        args={[undefined, undefined, PEDESTRIAN_COUNT]}
        visible={false}
      >
        <cylinderGeometry args={[0.011, 0.011, 0.34, 6]} />
        <meshStandardMaterial color={0x1f2937} roughness={0.6} metalness={0.3} />
      </instancedMesh>
    </group>
  );
}
