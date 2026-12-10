import type { LandmarkCategory, LandmarkDef, RoadEdge, RoadNode } from '../types';

export const ISLAND_HALF_SIZE = 42;

export const ROUNDABOUT_CENTER = {
  x: -15.5,
  z: 26.5,
  radius: 4.0,
};

export interface RiverBridgeSpec {
  id: string;
  river: 'cooum' | 'adyar';
  x: number;
  z: number;
  length: number;
}

export const RIVER_BRIDGES: RiverBridgeSpec[] = [
  // Cooum River (z = -18.5)
  { id: 'cooum_irr', river: 'cooum', x: -27, z: -18.5, length: 4.8 },
  { id: 'cooum_gst', river: 'cooum', x: -15.5, z: -18.5, length: 4.8 },
  { id: 'cooum_anna', river: 'cooum', x: -1.5, z: -18.5, length: 4.8 },
  { id: 'cooum_roy', river: 'cooum', x: 10.5, z: -18.5, length: 4.8 },
  { id: 'cooum_marina', river: 'cooum', x: 24, z: -18.5, length: 4.8 },

  // Adyar River (z = +18.8)
  { id: 'adyar_irr', river: 'adyar', x: -27, z: 18.8, length: 5.6 },
  { id: 'adyar_kath', river: 'adyar', x: -15.5, z: 18.8, length: 5.6 },
  { id: 'adyar_omr', river: 'adyar', x: 10.5, z: 18.8, length: 5.6 },
  { id: 'adyar_santhome', river: 'adyar', x: 24, z: 18.8, length: 5.6 },
];

export const CATEGORY_META: Record<
  LandmarkCategory,
  { label: string; color: string; count: number }
> = {
  cultural: { label: 'Heritage', color: '#e36414', count: 6 },
  commercial: { label: 'Commerce', color: '#eab308', count: 3 },
  nature: { label: 'Coast & Parks', color: '#10b981', count: 3 },
  transport: { label: 'Transit Hubs', color: '#0ea5e9', count: 2 },
  technology: { label: 'Tech Corridor', color: '#6366f1', count: 1 },
};

// Geographically faithful Chennai orientation:
// -Z = North (Park Town, Chennai Central, Ripon, High Court)
// +Z = South (Guindy, Kathipara, Adyar River, TIDEL Park, Besant Nagar)
// +X = East (Marina Beach, Mylapore, Bay of Bengal)
// -X = West (T. Nagar, Kodambakkam, Inner Ring Rd)
export const CHENNAI_LANDMARKS: LandmarkDef[] = [
  {
    id: 1,
    name: 'Kapaleeshwarar Temple',
    neighborhood: 'Mylapore · East',
    category: 'cultural',
    description:
      '7th-century Dravidian temple in coastal Mylapore with a sculpted 7-tier Raja Gopuram, golden Kodimaram, pillared mandapam, and sacred Teppakulam tank.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Kapaleeshwarar+Temple,+Mylapore,+Chennai',
    anchor: [17.2, 9.2, 8.0],
    focusTarget: [17.2, 2.2, 8.0],
    cameraPos: [25.5, 13.0, 19.0],
  },
  {
    id: 2,
    name: 'Marina Beach & Lighthouse',
    neighborhood: 'Marina · East Coast',
    category: 'nature',
    description:
      'Golden Bay of Bengal shoreline stretching south of the Cooum estuary with coconut palms, colorful umbrellas, and the Marina Lighthouse.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Chennai+Lighthouse,+Marina+Beach,+Chennai',
    anchor: [28.5, 10.6, 7.5],
    focusTarget: [28.5, 2.4, 7.5],
    cameraPos: [10, 18, 22],
  },
  {
    id: 3,
    name: 'T. Nagar Bazaar',
    neighborhood: 'T. Nagar · Central-West',
    category: 'commercial',
    description:
      'Bustling shopping heartland west of Anna Salai, packed with silk emporiums, striped awnings, and dense pedestrian lanes.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Ranganathan+Street,+T.+Nagar,+Chennai',
    anchor: [-8.5, 6.2, 8.0],
    focusTarget: [-8.5, 1.5, 8.0],
    cameraPos: [5, 16, 22],
  },
  {
    id: 4,
    name: 'Guindy National Park',
    neighborhood: 'Guindy · South-Central',
    category: 'nature',
    description:
      'Lush urban wildlife reserve south of the Adyar River between Kathipara and OMR, featuring neem groves, a forest pond, and pavilion.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Guindy+National+Park,+Chennai',
    anchor: [-0.4, 5.4, 28.0],
    focusTarget: [-0.4, 1.0, 28.0],
    cameraPos: [12, 17, 44],
  },
  {
    id: 5,
    name: 'Kathipara Junction',
    neighborhood: 'Guindy · South-West',
    category: 'cultural',
    description:
      'Chennai’s iconic South-West cloverleaf roundabout linking GST Road and Anna Salai just south of the Adyar River.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Kathipara+Flyover,+Guindy,+Chennai',
    anchor: [-15.5, 5.6, 26.5],
    focusTarget: [-15.5, 1.2, 26.5],
    cameraPos: [-2, 16, 42],
  },
  {
    id: 6,
    name: 'Express Avenue & Anna Salai',
    neighborhood: 'Royapettah · Central',
    category: 'commercial',
    description:
      'High-rise retail podium and commercial skyline along Anna Salai just south of the Cooum River, glowing warmly at night.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Express+Avenue,+Royapettah,+Chennai',
    anchor: [4.6, 11.4, -5.8],
    focusTarget: [4.6, 3.2, -5.8],
    cameraPos: [19, 18, 11],
  },
  {
    id: 7,
    name: 'TIDEL Park & OMR Tech Hub',
    neighborhood: 'Taramani / OMR · South-East',
    category: 'technology',
    description:
      'Twin curved glass-and-steel IT towers along the Old Mahabalipuram Road corridor south of the Adyar River.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=TIDEL+Park,+Taramani,+Chennai',
    anchor: [17.2, 9.2, 28.0],
    focusTarget: [17.2, 2.6, 28.0],
    cameraPos: [32, 17, 42],
  },
  {
    id: 8,
    name: 'Chennai Central Station',
    neighborhood: 'Park Town · North',
    category: 'transport',
    description:
      'Terracotta Indo-Saracenic terminus in North Chennai facing Poonamallee High Road north of the Cooum River, beside Ripon Building.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Puratchi+Thalaivar+Dr.+M.G.R.+Central+Railway+Station,+Chennai',
    anchor: [-8.0, 8.6, -28.0],
    focusTarget: [-8.0, 2.0, -28.5],
    cameraPos: [7, 17, -11],
  },
  {
    id: 9,
    name: 'Tambaram Airport',
    neighborhood: 'Tambaram · South-West',
    category: 'transport',
    description:
      'South-West aviation hub and runway serving flights climbing past Kathipara, Guindy National Park, and Marina Beach.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Air+Force+Station+Tambaram,+Chennai',
    anchor: [-34.5, 7.6, 30.5],
    focusTarget: [-34.5, 1.5, 31.0],
    cameraPos: [-16, 16, 46],
  },
  {
    id: 10,
    name: 'Ripon Building',
    neighborhood: 'Park Town · North',
    category: 'cultural',
    description:
      '1913 all-white Indo-Saracenic seat of the Greater Chennai Corporation standing beside Chennai Central Station.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Ripon+Building,+Park+Town,+Chennai',
    anchor: [-20.5, 6.8, -27.8],
    focusTarget: [-20.5, 2.0, -27.8],
    cameraPos: [-9, 14, -14],
  },
  {
    id: 11,
    name: 'Semmozhi Poonga',
    neighborhood: 'Nungambakkam · Central',
    category: 'nature',
    description:
      'Lush botanical garden at the Cathedral Road junction with manicured flowerbeds, shaded walking rings, and a central gazebo.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Semmozhi+Poonga,+Cathedral+Road,+Chennai',
    anchor: [-8.5, 4.8, -5.8],
    focusTarget: [-8.5, 1.0, -5.8],
    cameraPos: [4, 14, 7],
  },
  {
    id: 12,
    name: 'Napier Bridge',
    neighborhood: 'Marina · Cooum Mouth',
    category: 'cultural',
    description:
      'Iconic 1869 bowstring-arch bridge spanning the Cooum estuary at Marina Beach, famed for its black-and-white chessboard deck.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Napier+Bridge,+Chennai',
    anchor: [24.0, 5.2, -18.5],
    focusTarget: [24.0, 1.0, -18.5],
    cameraPos: [36, 13, -7],
  },
  {
    id: 13,
    name: 'Chepauk Stadium',
    neighborhood: 'Triplicane · Chepauk',
    category: 'cultural',
    description:
      'Historic M. A. Chidambaram cricket ground in Chepauk with tiered stands, lush oval outfield, and blazing night floodlight towers.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=M.+A.+Chidambaram+Stadium,+Chepauk,+Chennai',
    anchor: [17.2, 6.8, -5.8],
    focusTarget: [17.2, 1.5, -5.8],
    cameraPos: [30, 17, 7],
  },
  {
    id: 14,
    name: 'Santhome Basilica',
    neighborhood: 'Santhome · East Coast',
    category: 'cultural',
    description:
      'Soaring white neo-Gothic cathedral along the Mylapore coastline overlooking the Bay of Bengal and Santhome shore.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Santhome+Cathedral+Basilica,+Mylapore,+Chennai',
    anchor: [27.6, 8.8, 13.6],
    focusTarget: [27.6, 2.2, 13.6],
    cameraPos: [14, 15, 25],
  },
  {
    id: 15,
    name: 'LIC Building',
    neighborhood: 'Anna Salai · Mount Road',
    category: 'commercial',
    description:
      'Chennai’s classic 1959 modernist skyscraper on Mount Road featuring vertical sun-breaker fins and a glowing crown beacon.',
    googleMapsUrl:
      'https://www.google.com/maps/search/?api=1&query=LIC+Building,+Anna+Salai,+Chennai',
    anchor: [3.6, 11.2, 7.2],
    focusTarget: [3.6, 3.8, 7.2],
    cameraPos: [17, 17, 20],
  },
];

export interface MarinaStallSpec {
  x: number;
  z: number;
  awningColor: number;
}

export const MARINA_FOOD_STALLS: MarinaStallSpec[] = [
  { x: 27.2, z: -12.2, awningColor: 0xe05d44 },
  { x: 27.6, z: -9.4, awningColor: 0x3d8bc9 },
  { x: 27.2, z: -6.4, awningColor: 0xe6aa3a },
  { x: 27.7, z: -3.5, awningColor: 0x4ca168 },
  { x: 27.2, z: -0.6, awningColor: 0xd96857 },
  { x: 27.6, z: 2.2, awningColor: 0x5299b8 },
  { x: 27.2, z: 4.8, awningColor: 0xe39b3b },
  { x: 27.5, z: 10.4, awningColor: 0xc9524c },
];

export interface MtcBusStopSpec {
  x: number;
  z: number;
  rotY: number;
}

export const MTC_BUS_STOPS: MtcBusStopSpec[] = [
  { x: -8.0, z: -22.2, rotY: 0 },
  { x: 0.3, z: -6.5, rotY: Math.PI / 2 },
  { x: -13.7, z: 8.0, rotY: -Math.PI / 2 },
  { x: 25.8, z: -1.5, rotY: Math.PI / 2 },
  { x: -15.5, z: 32.8, rotY: 0 },
  { x: 12.2, z: 28.0, rotY: Math.PI / 2 },
];

export const METRO_VIADUCTS = {
  blue: {
    x: -15.5,
    deckY: 3.65,
    trainY: 4.06,
    zMin: -24.5,
    zMax: 38.5,
    trackOffset: 0.52,
    stations: [-24, 21.5],
  },
  green: {
    z: 1.5,
    deckY: 4.8,
    trainY: 5.21,
    xMin: -38.5,
    xMax: 24.5,
    trackOffset: 0.52,
    stations: [-1.5],
  },
} as const;

export const METRO_SPLINES = {
  blue: {
    points: [
      [-15.5, 3.65, 37.5],
      [-15.5, 3.65, 24.5],
      [-15.0, 3.65, 11.5],
      [-15.5, 3.65, -2.5],
      [-13.0, 3.65, -14.5],
      [-8.0, 3.65, -22.5],
      [11.5, 3.65, -23.5],
    ] as [number, number, number][],
    trainOffsetY: 0.42,
    stationsU: [0.22, 0.72],
  },
  green: {
    points: [
      [-36.5, 4.8, 2.8],
      [-21.0, 4.8, 1.8],
      [-2.0, 4.8, 1.5],
      [11.5, 4.8, 1.4],
      [23.2, 4.8, 1.5],
    ] as [number, number, number][],
    trainOffsetY: 0.42,
    stationsU: [0.54],
  },
};

export interface DenseBuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  wallColor: number;
  hasTerracottaRoof: boolean;
  roofColor: number;
  hasWaterTank: boolean;
  tankOffsetX: number;
  tankOffsetZ: number;
}

interface ExclusionBox {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export function generateDenseCityBuildings(): DenseBuildingSpec[] {
  const rand = seededRand(9207);

  // Exclusion zones: roads (+1.95 margin), rivers, rail, airport, parks & all landmarks
  const exclusions: ExclusionBox[] = [
    // N-S roads
    { x0: -29.0, x1: -25.0, z0: -42, z1: 42 },
    { x0: -17.5, x1: -13.5, z0: -42, z1: 42 },
    { x0: -3.5, x1: 0.5, z0: -26, z1: 16.5 },
    { x0: 8.5, x1: 12.5, z0: -42, z1: 42 },
    { x0: 22.0, x1: 26.2, z0: -42, z1: 42 },

    // E-W roads
    { x0: -42, x1: 26, z0: -26.0, z1: -22.0 },
    { x0: -42, x1: 26, z0: -15.0, z1: -11.0 },
    { x0: -42, x1: 26, z0: -0.5, z1: 3.5 },
    { x0: -42, x1: 26, z0: 12.5, z1: 16.5 },
    { x0: -29, x1: -19, z0: 24.5, z1: 28.5 },
    { x0: -42, x1: 26, z0: 34.0, z1: 38.0 },

    // Kathipara roundabout circle bounding box
    { x0: -21.2, x1: -9.8, z0: 20.8, z1: 32.2 },

    // Cooum & Adyar Rivers
    { x0: -42, x1: 36, z0: -21.2, z1: -15.6 },
    { x0: -42, x1: 36, z0: 16.0, z1: 21.8 },

    // North East-West Railway Corridor
    { x0: -42, x1: 31.5, z0: -36.8, z1: -29.8 },

    // Hero Landmarks & Parks
    { x0: 11.8, x1: 22.4, z0: 2.9, z1: 13.1 }, // Kapaleeshwarar Temple
    { x0: -13.6, x1: -3.4, z0: 2.9, z1: 13.1 }, // T. Nagar Bazaar
    { x0: -9.2, x1: 8.6, z0: 22.0, z1: 34.0 }, // Guindy National Park + Birla Planetarium
    { x0: 0.4, x1: 9.0, z0: -11.2, z1: -0.4 }, // Express Avenue & Skyline
    { x0: 12.6, x1: 22.0, z0: 23.0, z1: 33.4 }, // TIDEL Park
    { x0: -16.2, x1: 0.2, z0: -30.5, z1: -25.2 }, // Chennai Central
    { x0: -24.2, x1: -16.8, z0: -30.5, z1: -25.2 }, // Ripon Building
    { x0: -42.0, x1: -28.0, z0: 21.5, z1: 42.0 }, // Tambaram Airport
    { x0: -14.2, x1: -2.8, z0: -11.4, z1: 0.0 }, // Semmozhi Poonga Park
    { x0: 12.6, x1: 22.0, z0: -11.0, z1: -0.5 }, // Chepauk Stadium
    { x0: 0.6, x1: 6.8, z0: 4.2, z1: 10.2 }, // LIC Building (Mount Road)
    { x0: -23.0, x1: -18.0, z0: -8.5, z1: -3.5 }, // Valluvar Kottam
  ];

  const wallColors = [
    0xf7f5ef, 0xf3eee3, 0xeee8dc, 0xf2d9c6, 0xebccb4, 0xd8e3d2, 0xe7dfd1,
    0xdde4e9,
  ];
  const roofColors = [0xd9784c, 0xcf6a47, 0xe08d63, 0xc95e3d];

  const placed: DenseBuildingSpec[] = [];

  const overlaps = (x0: number, x1: number, z0: number, z1: number): boolean => {
    for (const ex of exclusions) {
      if (x0 < ex.x1 && x1 > ex.x0 && z0 < ex.z1 && z1 > ex.z0) {
        return true;
      }
    }
    for (const b of placed) {
      const bx0 = b.x - b.w * 0.5 - 0.32;
      const bx1 = b.x + b.w * 0.5 + 0.32;
      const bz0 = b.z - b.d * 0.5 - 0.32;
      const bz1 = b.z + b.d * 0.5 + 0.32;
      if (x0 < bx1 && x1 > bx0 && z0 < bz1 && z1 > bz0) {
        return true;
      }
    }
    return false;
  };

  // Candidate grid across the city blocks (east stop x <= 21.8 stays west of Kamarajar Salai)
  for (let gx = -39.2; gx <= 21.6; gx += 2.65) {
    for (let gz = -39.4; gz <= 39.4; gz += 2.55) {
      if (rand() < 0.14) continue; // natural courtyards / breathing room
      const x = gx + (rand() - 0.5) * 0.45;
      const z = gz + (rand() - 0.5) * 0.45;
      const w = 1.45 + rand() * 0.85;
      const d = 1.45 + rand() * 0.85;

      const x0 = x - w * 0.5;
      const x1 = x + w * 0.5;
      const z0 = z - d * 0.5;
      const z1 = z + d * 0.5;

      if (x0 < -40.8 || x1 > 22.0 || z0 < -40.8 || z1 > 40.8) continue;
      if (overlaps(x0, x1, z0, z1)) continue;

      const isCentral = Math.abs(x) < 15 && Math.abs(z) < 16;
      const h = (isCentral ? 2.2 : 1.5) + rand() * (isCentral ? 3.2 : 2.3);
      const hasTerracottaRoof = rand() < 0.44;
      const hasWaterTank = rand() < 0.58;

      placed.push({
        x,
        z,
        w,
        d,
        h,
        wallColor: wallColors[Math.floor(rand() * wallColors.length)],
        hasTerracottaRoof,
        roofColor: roofColors[Math.floor(rand() * roofColors.length)],
        hasWaterTank,
        tankOffsetX: (rand() - 0.5) * w * 0.45,
        tankOffsetZ: (rand() - 0.5) * d * 0.45,
      });
    }
  }

  return placed;
}

// Road Grid Coordinates (North -Z -> South +Z, West -X -> East +X):
// N-S avenues: x = -27, -15.5, -1.5 (Anna Salai), 10.5 (OMR/Royapettah), 24 (Kamarajar Salai)
// E-W streets: z = -24 (Poonamallee High Rd), -13 (Cooum South Bank), 1.5 (Cathedral Rd), 14.5 (Adyar North Bank), 26.5 (Kathipara W), 36 (South Velachery-OMR)
export const ROAD_NODES: RoadNode[] = [
  // Row 0: North of Cooum (z = -24, Poonamallee High Rd)
  { id: 'P_1', x: -27, z: -24 },
  { id: 'P_2', x: -15.5, z: -24 },
  { id: 'P_3', x: -1.5, z: -24 },
  { id: 'P_4', x: 10.5, z: -24 },
  { id: 'P_5', x: 24, z: -24 },

  // Row 1: South of Cooum (z = -13)
  { id: 'CS_1', x: -27, z: -13 },
  { id: 'CS_2', x: -15.5, z: -13 },
  { id: 'CS_3', x: -1.5, z: -13 },
  { id: 'CS_4', x: 10.5, z: -13 },
  { id: 'CS_5', x: 24, z: -13 },

  // Row 2: Cathedral Rd / Central (z = 1.5)
  { id: 'CT_1', x: -27, z: 1.5 },
  { id: 'CT_2', x: -15.5, z: 1.5 },
  { id: 'CT_3', x: -1.5, z: 1.5 },
  { id: 'CT_4', x: 10.5, z: 1.5 },
  { id: 'CT_5', x: 24, z: 1.5 },

  // Row 3: North of Adyar River (z = 14.5)
  { id: 'AN_1', x: -27, z: 14.5 },
  { id: 'AN_2', x: -15.5, z: 14.5 },
  { id: 'AN_3', x: -1.5, z: 14.5 },
  { id: 'AN_4', x: 10.5, z: 14.5 },
  { id: 'AN_5', x: 24, z: 14.5 },

  // Kathipara Junction Roundabout at (-15.5, 26.5), radius 4.0
  { id: 'K_W_LINK', x: -27, z: 26.5 },
  { id: 'RB_N', x: -15.5, z: 22.5 },
  { id: 'RB_NE', x: -12.67, z: 23.67 },
  { id: 'RB_E', x: -11.5, z: 26.5 },
  { id: 'RB_SE', x: -12.67, z: 29.33 },
  { id: 'RB_S', x: -15.5, z: 30.5 },
  { id: 'RB_SW', x: -18.33, z: 29.33 },
  { id: 'RB_W', x: -19.5, z: 26.5 },
  { id: 'RB_NW', x: -18.33, z: 23.67 },

  // Row 4: South Velachery - OMR - Besant Nagar (z = 36)
  { id: 'S_1', x: -27, z: 36 },
  { id: 'S_2', x: -15.5, z: 36 },
  { id: 'S_4', x: 10.5, z: 36 },
  { id: 'S_5', x: 24, z: 36 },
];

function bidir(a: string, b: string, prefix: string): RoadEdge[] {
  return [
    { id: `${prefix}_f`, from: a, to: b, laneOffset: 0.65 },
    { id: `${prefix}_r`, from: b, to: a, laneOffset: 0.65 },
  ];
}

export const ROAD_EDGES: RoadEdge[] = [
  // Poonamallee High Rd (z = -24)
  ...bidir('P_1', 'P_2', 'p12'),
  ...bidir('P_2', 'P_3', 'p23'),
  ...bidir('P_3', 'P_4', 'p34'),
  ...bidir('P_4', 'P_5', 'p45'),

  // Cooum South Bank Rd (z = -13)
  ...bidir('CS_1', 'CS_2', 'cs12'),
  ...bidir('CS_2', 'CS_3', 'cs23'),
  ...bidir('CS_3', 'CS_4', 'cs34'),
  ...bidir('CS_4', 'CS_5', 'cs45'),

  // Cathedral Rd (z = 1.5)
  ...bidir('CT_1', 'CT_2', 'ct12'),
  ...bidir('CT_2', 'CT_3', 'ct23'),
  ...bidir('CT_3', 'CT_4', 'ct34'),
  ...bidir('CT_4', 'CT_5', 'ct45'),

  // Adyar North Bank Rd (z = 14.5)
  ...bidir('AN_1', 'AN_2', 'an12'),
  ...bidir('AN_2', 'AN_3', 'an23'),
  ...bidir('AN_3', 'AN_4', 'an34'),
  ...bidir('AN_4', 'AN_5', 'an45'),

  // West Kathipara link (z = 26.5)
  ...bidir('K_W_LINK', 'RB_W', 'kw_rbw'),

  // South Velachery - OMR - Besant Nagar (z = 36)
  ...bidir('S_1', 'S_2', 's12'),
  ...bidir('S_2', 'S_4', 's24'),
  ...bidir('S_4', 'S_5', 's45'),

  // N-S Inner Ring Rd (x = -27)
  ...bidir('P_1', 'CS_1', 'ns1_a'),
  ...bidir('CS_1', 'CT_1', 'ns1_b'),
  ...bidir('CT_1', 'AN_1', 'ns1_c'),
  ...bidir('AN_1', 'K_W_LINK', 'ns1_d'),
  ...bidir('K_W_LINK', 'S_1', 'ns1_e'),

  // N-S GST / Kathipara Axis (x = -15.5)
  ...bidir('P_2', 'CS_2', 'ns2_a'),
  ...bidir('CS_2', 'CT_2', 'ns2_b'),
  ...bidir('CT_2', 'AN_2', 'ns2_c'),
  ...bidir('AN_2', 'RB_N', 'ns2_d'),
  ...bidir('RB_S', 'S_2', 'ns2_e'),

  // N-S Anna Salai (x = -1.5, terminates at Adyar North Bank above Guindy Park)
  ...bidir('P_3', 'CS_3', 'ns3_a'),
  ...bidir('CS_3', 'CT_3', 'ns3_b'),
  ...bidir('CT_3', 'AN_3', 'ns3_c'),

  // N-S Royapettah High Rd / OMR (x = 10.5)
  ...bidir('P_4', 'CS_4', 'ns4_a'),
  ...bidir('CS_4', 'CT_4', 'ns4_b'),
  ...bidir('CT_4', 'AN_4', 'ns4_c'),
  ...bidir('AN_4', 'S_4', 'ns4_d'),

  // N-S Kamarajar Salai / Marina Beach Rd (x = 24)
  ...bidir('P_5', 'CS_5', 'ns5_a'),
  ...bidir('CS_5', 'CT_5', 'ns5_b'),
  ...bidir('CT_5', 'AN_5', 'ns5_c'),
  ...bidir('AN_5', 'S_5', 'ns5_d'),

  // Kathipara Roundabout clockwise loop (Indian left-hand traffic)
  { id: 'rb_1', from: 'RB_N', to: 'RB_NE', isRoundabout: true, laneOffset: 0.12 },
  { id: 'rb_2', from: 'RB_NE', to: 'RB_E', isRoundabout: true, laneOffset: 0.12 },
  { id: 'rb_3', from: 'RB_E', to: 'RB_SE', isRoundabout: true, laneOffset: 0.12 },
  { id: 'rb_4', from: 'RB_SE', to: 'RB_S', isRoundabout: true, laneOffset: 0.12 },
  { id: 'rb_5', from: 'RB_S', to: 'RB_SW', isRoundabout: true, laneOffset: 0.12 },
  { id: 'rb_6', from: 'RB_SW', to: 'RB_W', isRoundabout: true, laneOffset: 0.12 },
  { id: 'rb_7', from: 'RB_W', to: 'RB_NW', isRoundabout: true, laneOffset: 0.12 },
  { id: 'rb_8', from: 'RB_NW', to: 'RB_N', isRoundabout: true, laneOffset: 0.12 },
];

export interface FillerBuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  tone: 'cream' | 'peach' | 'sage' | 'sand' | 'slate' | 'terracotta';
  hasWindows?: boolean;
  roofType?: 'flat' | 'parapet' | 'gable';
}

export const FILLER_BUILDINGS: FillerBuildingSpec[] = [
  // North-West Kilpauk / Anna Nagar (x: -36..-29, z: -28..-20)
  { x: -33.2, z: -25.2, w: 3.4, d: 2.8, h: 3.6, tone: 'cream', hasWindows: true, roofType: 'parapet' },
  { x: -33.0, z: -21.8, w: 3.2, d: 2.4, h: 2.8, tone: 'peach', hasWindows: true, roofType: 'gable' },

  // North-East Fort St. George / High Court / George Town (x: 1..22, z: -29..-25.8)
  { x: 3.6, z: -28.0, w: 3.8, d: 2.8, h: 3.4, tone: 'terracotta', hasWindows: true, roofType: 'parapet' },
  { x: 8.2, z: -28.0, w: 3.2, d: 2.8, h: 4.2, tone: 'cream', hasWindows: true, roofType: 'parapet' },
  { x: 14.5, z: -27.8, w: 3.6, d: 3.0, h: 3.8, tone: 'sand', hasWindows: true, roofType: 'parapet' },
  { x: 19.6, z: -27.8, w: 3.4, d: 2.8, h: 3.2, tone: 'cream', hasWindows: true, roofType: 'gable' },

  // North-West Egmore / Kilpauk (x: -25..-17.5, z: -11..-1)
  { x: -23.5, z: -9.6, w: 2.8, d: 2.8, h: 4.0, tone: 'cream', hasWindows: true, roofType: 'parapet' },
  { x: -19.2, z: -9.5, w: 2.6, d: 2.6, h: 3.2, tone: 'peach', hasWindows: true, roofType: 'gable' },
  { x: -23.4, z: -3.2, w: 3.0, d: 2.6, h: 3.6, tone: 'sand', hasWindows: true, roofType: 'parapet' },
  { x: -19.0, z: -3.0, w: 2.6, d: 2.8, h: 4.5, tone: 'slate', hasWindows: true, roofType: 'flat' },

  // Triplicane / Chepauk (x: 12.5..22, z: -11..-1)
  { x: 14.5, z: -9.6, w: 2.8, d: 2.8, h: 4.6, tone: 'cream', hasWindows: true, roofType: 'parapet' },
  { x: 19.8, z: -9.4, w: 2.8, d: 2.8, h: 3.6, tone: 'peach', hasWindows: true, roofType: 'gable' },
  { x: 14.8, z: -3.0, w: 3.0, d: 2.6, h: 4.2, tone: 'sand', hasWindows: true, roofType: 'parapet' },
  { x: 20.0, z: -3.2, w: 2.6, d: 2.8, h: 5.0, tone: 'cream', hasWindows: true, roofType: 'flat' },

  // Kodambakkam / West Mambalam (x: -25..-17.5, z: 3.5..12.5)
  { x: -23.6, z: 5.0, w: 2.8, d: 2.8, h: 3.8, tone: 'peach', hasWindows: true, roofType: 'gable' },
  { x: -19.0, z: 5.2, w: 2.6, d: 2.6, h: 4.4, tone: 'cream', hasWindows: true, roofType: 'parapet' },
  { x: -23.4, z: 10.6, w: 2.8, d: 2.6, h: 3.2, tone: 'sage', hasWindows: true, roofType: 'flat' },
  { x: -19.2, z: 10.8, w: 2.6, d: 2.6, h: 4.0, tone: 'sand', hasWindows: true, roofType: 'parapet' },

  // Alwarpet / Luz (x: 1..8.5, z: 3.5..12.5)
  { x: 2.2, z: 5.2, w: 2.8, d: 2.8, h: 4.8, tone: 'cream', hasWindows: true, roofType: 'parapet' },
  { x: 6.8, z: 5.4, w: 2.8, d: 2.6, h: 5.4, tone: 'slate', hasWindows: true, roofType: 'flat' },
  { x: 2.4, z: 10.6, w: 2.8, d: 2.6, h: 3.8, tone: 'peach', hasWindows: true, roofType: 'gable' },
  { x: 6.8, z: 10.8, w: 2.6, d: 2.6, h: 4.4, tone: 'sand', hasWindows: true, roofType: 'parapet' },

  // Far West Koyambedu / Vadapalani (x: -36..-29, z: -11..12)
  { x: -33.2, z: -8.8, w: 3.4, d: 3.0, h: 4.2, tone: 'cream', hasWindows: true, roofType: 'parapet' },
  { x: -33.0, z: -2.6, w: 3.2, d: 2.8, h: 3.6, tone: 'sand', hasWindows: true, roofType: 'flat' },
  { x: -33.2, z: 5.2, w: 3.4, d: 2.8, h: 4.6, tone: 'peach', hasWindows: true, roofType: 'parapet' },
  { x: -33.0, z: 10.6, w: 3.0, d: 2.6, h: 3.4, tone: 'sage', hasWindows: true, roofType: 'gable' },

  // South-West Kathipara edge (Tambaram Airport sits west of x = -28.5)
  { x: -23.6, z: 23.6, w: 2.8, d: 2.4, h: 3.8, tone: 'peach', hasWindows: true, roofType: 'parapet' },
  { x: -23.4, z: 31.8, w: 2.8, d: 2.6, h: 4.4, tone: 'slate', hasWindows: true, roofType: 'flat' },

  // South-West Velachery / Madipakkam (z = 38.2..40.2)
  { x: -22.5, z: 39.2, w: 3.6, d: 2.2, h: 3.2, tone: 'cream', hasWindows: true, roofType: 'parapet' },
  { x: -10.5, z: 39.2, w: 3.4, d: 2.2, h: 3.8, tone: 'sand', hasWindows: true, roofType: 'flat' },
  { x: 2.5, z: 39.2, w: 3.4, d: 2.2, h: 3.4, tone: 'peach', hasWindows: true, roofType: 'gable' },
  { x: 16.5, z: 39.2, w: 3.6, d: 2.2, h: 4.2, tone: 'slate', hasWindows: true, roofType: 'parapet' },
];

export interface TreeSpec {
  x: number;
  z: number;
  type: 'palm' | 'neem';
  scale: number;
  rotY: number;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function generateChennaiTrees(): TreeSpec[] {
  const rand = seededRand(5150);
  const trees: TreeSpec[] = [];

  // 1. Marina Beach & Elliot's Beach coconut palms (east of Kamarajar Salai)
  for (let z = -36; z <= 37; z += 4.0) {
    // Skip Cooum (-18.5) & Adyar (18.8) river mouths, Lighthouse (7.5) & Santhome Basilica (13.6)
    if (Math.abs(z - -18.5) < 2.8) continue;
    if (Math.abs(z - 18.8) < 3.4) continue;
    if (Math.abs(z - 7.5) < 2.2) continue;
    if (Math.abs(z - 13.6) < 2.8) continue;
    trees.push({
      x: 26.8 + (rand() - 0.5) * 0.7,
      z: z + (rand() - 0.5) * 0.8,
      type: 'palm',
      scale: 0.9 + rand() * 0.35,
      rotY: rand() * Math.PI * 2,
    });
    if (rand() > 0.35) {
      trees.push({
        x: 28.6 + rand() * 1.4,
        z: z + 1.2 + (rand() - 0.5) * 0.8,
        type: 'palm',
        scale: 0.8 + rand() * 0.35,
        rotY: rand() * Math.PI * 2,
      });
    }
  }

  // 2. Guindy National Park dense forest canopy (South-Central: x: -8.2..7.5, z: 22.5..33.4)
  for (let i = 0; i < 62; i++) {
    const x = -8.0 + rand() * 15.2;
    const z = 22.8 + rand() * 10.4;
    // Leave forest pond (-2.8, 27.5), timber pavilion (2.8, 29.0) & Birla Planetarium (6.4, 23.4) clear
    if (Math.hypot(x - -2.8, z - 27.5) < 2.6) continue;
    if (Math.hypot(x - 2.8, z - 29.0) < 2.0) continue;
    if (Math.hypot(x - 6.4, z - 23.4) < 2.6) continue;
    trees.push({
      x,
      z,
      type: rand() > 0.78 ? 'palm' : 'neem',
      scale: 0.85 + rand() * 0.45,
      rotY: rand() * Math.PI * 2,
    });
  }

  // 3. Semmozhi Poonga circular park ring (-8.5, -5.8)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = 4.6 + (rand() - 0.5) * 0.35;
    trees.push({
      x: -8.5 + Math.cos(a) * r,
      z: -5.8 + Math.sin(a) * r,
      type: i % 3 === 0 ? 'palm' : 'neem',
      scale: 0.78 + rand() * 0.25,
      rotY: rand() * Math.PI * 2,
    });
  }

  // 4. Riverbank palms along Cooum & Adyar
  for (let x = -38; x <= 21; x += 6.2) {
    if (Math.abs(x - -27) < 2.0 || Math.abs(x - -15.5) < 2.0 || Math.abs(x - -1.5) < 2.0 || Math.abs(x - 10.5) < 2.0) {
      continue;
    }
    trees.push({
      x: x + (rand() - 0.5) * 1.0,
      z: 16.0 + (rand() - 0.5) * 0.4,
      type: rand() > 0.45 ? 'palm' : 'neem',
      scale: 0.82 + rand() * 0.25,
      rotY: rand() * Math.PI * 2,
    });
  }

  // 5. Avenue & park corner shade trees
  const avenueSpots: [number, number][] = [
    [-13.2, -22.2],
    [-2.8, -22.2],
    [0.4, -22.2],
    [12.4, -22.2],
    [22.0, -22.2],
    [-13.2, -11.0],
    [-3.2, -11.0],
    [0.4, -11.0],
    [12.4, -11.0],
    [22.0, 2.8],
    [12.4, 2.8],
    [-3.2, 12.8],
    [-13.2, 12.8],
    [22.0, 23.0],
    [12.4, 23.0],
    [-19.8, 33.4],
    [-11.2, 33.4],
  ];
  for (const [x, z] of avenueSpots) {
    trees.push({
      x,
      z,
      type: rand() > 0.55 ? 'palm' : 'neem',
      scale: 0.82 + rand() * 0.25,
      rotY: rand() * Math.PI * 2,
    });
  }

  return trees;
}

export const STREETLAMP_POSITIONS: [number, number][] = [
  // Kathipara Roundabout perimeter
  [-15.5, 21.1],
  [-10.1, 26.5],
  [-15.5, 31.9],
  [-20.9, 26.5],
  // Kamarajar Salai / Marina Beach Promenade
  [25.5, -22],
  [25.5, -8],
  [25.5, 7.5],
  [25.5, 25],
  // Anna Salai (x = -1.5)
  [-3.2, -21],
  [0.2, -8],
  [-3.2, 6],
  [0.2, 12.5],
  // OMR / Royapettah High Rd (x = 10.5)
  [12.2, -21],
  [12.2, -7],
  [12.2, 8],
  [12.2, 26],
  // GST / Inner avenues (x = -15.5)
  [-13.8, -21],
  [-13.8, -7],
  [-13.8, 8],
  // Bridges & E-W corridors
  [-21, -22.4],
  [-8, -22.4],
  [5, -22.4],
  [17, -22.4],
  [-21, 3.2],
  [-8, 3.2],
  [5, 3.2],
  [17, 3.2],
  [-8, 16.2],
  [5, 16.2],
  [17, 16.2],
  [0, 34.4],
  [17, 34.4],
];

export interface PedestrianPath {
  points: [number, number][];
  closed: boolean;
}

export const PEDESTRIAN_PATHS: PedestrianPath[] = [
  // Marina Beach Promenade (north of Adyar River, south of Cooum River)
  {
    points: [
      [26.2, -14.5],
      [26.2, 14.8],
      [29.8, 14.8],
      [29.8, -14.5],
    ],
    closed: true,
  },
  // Elliot's Beach Promenade (Besant Nagar, south of Adyar)
  {
    points: [
      [26.2, 22.8],
      [26.2, 37.5],
      [29.8, 37.5],
      [29.8, 22.8],
    ],
    closed: true,
  },
  // Semmozhi Poonga circular park loop (-8.5, -5.8)
  {
    points: [
      [-8.5, -9.4],
      [-5.9, -8.4],
      [-4.9, -5.8],
      [-5.9, -3.2],
      [-8.5, -2.2],
      [-11.1, -3.2],
      [-12.1, -5.8],
      [-11.1, -8.4],
    ],
    closed: true,
  },
  // Chennai Central Station concourse & platforms (-8.0, -28.0)
  {
    points: [
      [-14.8, -30.5],
      [-1.2, -30.5],
      [-1.2, -25.6],
      [-14.8, -25.6],
    ],
    closed: true,
  },
  // T. Nagar Bazaar shopping sidewalks (-8.5, 8.0)
  {
    points: [
      [-12.8, 3.4],
      [-4.2, 3.4],
      [-4.2, 12.6],
      [-12.8, 12.6],
    ],
    closed: true,
  },
  // Kapaleeshwarar Temple & Mylapore Mada streets (17.2, 8.0)
  {
    points: [
      [12.4, 3.4],
      [22.0, 3.4],
      [22.0, 12.6],
      [12.4, 12.6],
    ],
    closed: true,
  },
  // Express Avenue & Anna Salai sidewalks (4.6, -5.8)
  {
    points: [
      [0.8, -10.5],
      [8.6, -10.5],
      [8.6, -1.2],
      [0.8, -1.2],
    ],
    closed: true,
  },
  // TIDEL Park OMR campus plaza (17.2, 28.0)
  {
    points: [
      [13.4, 23.4],
      [21.0, 23.4],
      [21.0, 32.6],
      [13.4, 32.6],
    ],
    closed: true,
  },
  // Guindy National Park forest trail (-0.4, 28.0)
  {
    points: [
      [-7.2, 23.6],
      [6.6, 23.6],
      [6.6, 32.6],
      [-7.2, 32.6],
    ],
    closed: true,
  },
];

export const CHENNAI_TOUR_STOPS: { landmarkId: number; caption: string }[] = [
  {
    landmarkId: 8,
    caption:
      'Begin at Chennai’s 1873 terracotta railway terminus with its working clock tower.',
  },
  {
    landmarkId: 12,
    caption:
      'Cross the Cooum estuary over Chennai’s iconic 1869 chessboard bowstring bridge.',
  },
  {
    landmarkId: 2,
    caption:
      'Sweep down the golden Bay of Bengal shoreline past Marina’s lighthouse and surf.',
  },
  {
    landmarkId: 1,
    caption:
      'Visit 7th-century Mylapore’s 7-tier Dravidian Raja Gopuram and sacred lotus Teppakulam.',
  },
  {
    landmarkId: 13,
    caption:
      'Glide above M. A. Chidambaram Stadium — Chennai’s historic home of cricket.',
  },
  {
    landmarkId: 3,
    caption:
      'Dive into the colorful shopping heartland of Ranganathan Street and silk emporiums.',
  },
  {
    landmarkId: 7,
    caption:
      'Head south across the Adyar River to Chennai’s glass-and-steel IT corridor.',
  },
  {
    landmarkId: 9,
    caption:
      'Finish on the south-west runway watching flights climb over Guindy National Park.',
  },
];
