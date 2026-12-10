import type * as THREE from 'three';

export type TimeMode = 'manual' | 'cycle' | 'live';

export type TimePhase =
  | 'Dawn'
  | 'Morning'
  | 'Midday'
  | 'Afternoon'
  | 'Golden Hour'
  | 'Dusk'
  | 'Night';

export type LandmarkCategory =
  | 'cultural'
  | 'commercial'
  | 'nature'
  | 'transport'
  | 'technology';

export interface LandmarkDef {
  id: number;
  name: string;
  neighborhood: string;
  category: LandmarkCategory;
  description: string;
  googleMapsUrl: string;
  anchor: [number, number, number];
  focusTarget: [number, number, number];
  cameraPos: [number, number, number];
}

export interface RoadNode {
  id: string;
  x: number;
  z: number;
}

export interface RoadEdge {
  id: string;
  from: string;
  to: string;
  isRoundabout?: boolean;
  laneOffset?: number;
}

export type VehicleType = 'auto' | 'sedan' | 'hatchback' | 'bus';

export type SelectedEntity =
  | { kind: 'landmark'; landmark: LandmarkDef }
  | {
      kind: 'vehicle';
      entityId: string;
      label: string;
      vehicleType: VehicleType;
      neighborhood: string;
      speedKmh: number;
    }
  | {
      kind: 'train';
      entityId: string;
      label: string;
      statusText: string;
    }
  | {
      kind: 'metro';
      entityId: string;
      label: string;
      line: 'Blue Line' | 'Green Line';
      statusText: string;
    }
  | {
      kind: 'plane';
      entityId: string;
      label: string;
      phaseText: string;
      altitudeM: number;
    };

export type CameraCommand =
  | { type: 'overview'; nonce: number }
  | { type: 'explore'; nonce: number }
  | { type: 'snapNorth'; nonce: number }
  | { type: 'zoom'; factor: number; nonce: number }
  | { type: 'flyTo'; target: [number, number, number]; position: [number, number, number]; nonce: number }
  | { type: 'follow'; entityId: string; nonce: number }
  | { type: 'unfollow'; nonce: number };

export interface LiveEntityTelemetry {
  speedKmh: number;
  location: string;
  detail?: string;
}

export interface SimStats {
  vehicleCount: number;
  pedestrianCount: number;
  metroCount: number;
  trainStatus: string;
  planePhase: string;
}

export interface SimRegistry {
  getEntityWorldPos: (entityId: string, out: THREE.Vector3) => boolean;
  getEntityTelemetry: (entityId: string) => LiveEntityTelemetry | null;
  getRandomVehicle: () => {
    entityId: string;
    label: string;
    vehicleType: VehicleType;
    speedKmh: number;
  } | null;
  stats: SimStats;
}

export interface DragState {
  downX: number;
  downY: number;
  moved: boolean;
}
