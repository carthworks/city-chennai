import * as THREE from 'three';

export const PALETTE = {
  ink: 0x26262a,
  slabTop: 0xf4efdf,
  slabEarth: 0xd2b08b,
  slabRim: 0xc59d74,
  sand: 0xf2deaa,
  sandWet: 0xe3ca8d,
  waterDay: 0x4fc0cf,
  grass: 0x99c47e,
  grassPark: 0x85b66a,
  road: 0x484d57,
  roadLine: 0xf5f2e8,
  sidewalk: 0xe2dac8,
  hill: 0xc2d1b9,
  hillBack: 0xb2c4a9,
  cloud: 0xfcfaf4,
  cream: 0xf7f5ef,
  peach: 0xf0cbb0,
  sage: 0xc1d6b9,
  sandWall: 0xede0c4,
  slate: 0xb9cad6,
  terracotta: 0xd47152,
  templeGold: 0xe8bd58,
  templePink: 0xe39481,
  templeTeal: 0x62b4a8,
  glassTech: 0x26547c,
  railSteel: 0x4c5058,
  railSleeper: 0x8a725a,
};

interface EmissiveEntry {
  mat: THREE.MeshStandardMaterial;
  dayIntensity: number;
  nightIntensity: number;
  monsoonFloor: number;
  dayEmissive?: THREE.Color;
  nightEmissive?: THREE.Color;
}

function createDashedRoadTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#484d57';
  ctx.fillRect(0, 0, w, h);

  // Crisp light curb edges
  ctx.fillStyle = '#d4d0c5';
  ctx.fillRect(0, 0, 5, h);
  ctx.fillRect(w - 5, 0, 5, h);

  // Dashed center lane markers
  ctx.fillStyle = '#f5f2e8';
  const dashH = 38;
  const gap = 26;
  for (let y = 10; y < h; y += dashH + gap) {
    ctx.fillRect(w * 0.5 - 3, y, 6, dashH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export const ROAD_DASH_TEX = createDashedRoadTexture();

export const ROAD_MAT = new THREE.MeshStandardMaterial({
  color: PALETTE.road,
  roughness: 0.88,
  metalness: 0.03,
});

export const CLOUD_MAT = new THREE.MeshStandardMaterial({
  color: PALETTE.cloud,
  roughness: 0.92,
});

const ROAD_DRY_COLOR = new THREE.Color(PALETTE.road);
const ROAD_WET_COLOR = new THREE.Color(0x2b313a);

class NightMaterialRegistry {
  private entries: EmissiveEntry[] = [];

  register(
    mat: THREE.MeshStandardMaterial,
    dayIntensity: number,
    nightIntensity: number,
    nightHex?: number,
    monsoonFloor = 0
  ): THREE.MeshStandardMaterial {
    const dayEmissive = mat.emissive.clone();
    const nightEmissive =
      nightHex !== undefined ? new THREE.Color(nightHex) : mat.emissive.clone();
    this.entries.push({
      mat,
      dayIntensity,
      nightIntensity,
      monsoonFloor,
      dayEmissive,
      nightEmissive,
    });
    return mat;
  }

  updateNightFactor(t: number): void {
    const clamped = Math.max(0, Math.min(1, t));
    for (const e of this.entries) {
      e.mat.emissiveIntensity =
        e.dayIntensity + (e.nightIntensity - e.dayIntensity) * clamped;
      if (e.dayEmissive && e.nightEmissive) {
        e.mat.emissive.lerpColors(e.dayEmissive, e.nightEmissive, clamped);
      }
    }
  }

  updateEnvironment(
    nightFactor: number,
    monsoonFactor: number,
    cloudTint: THREE.Color
  ): void {
    const nf = Math.max(0, Math.min(1, nightFactor));
    const mf = Math.max(0, Math.min(1, monsoonFactor));

    for (const e of this.entries) {
      const effective = Math.max(nf, mf * e.monsoonFloor);
      e.mat.emissiveIntensity =
        e.dayIntensity + (e.nightIntensity - e.dayIntensity) * effective;
      if (e.dayEmissive && e.nightEmissive) {
        e.mat.emissive.lerpColors(e.dayEmissive, e.nightEmissive, effective);
      }
    }

    ROAD_MAT.color.lerpColors(ROAD_DRY_COLOR, ROAD_WET_COLOR, mf);
    ROAD_MAT.roughness = 0.88 + (0.24 - 0.88) * mf;
    ROAD_MAT.metalness = 0.02 + (0.28 - 0.02) * mf;

    CLOUD_MAT.color.copy(cloudTint);
    sharedInkLineMat.opacity = 0.65 - nf * 0.16;
  }
}

export const nightMaterials = new NightMaterialRegistry();

export const sharedInkLineMat = new THREE.LineBasicMaterial({
  color: PALETTE.ink,
  transparent: true,
  opacity: 0.65,
});

function createWindowTextures(
  cols: number,
  rows: number,
  baseHex: string,
  paneHex: string,
  litHex: string
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 128;
  const h = 128;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = w;
  diffCanvas.height = h;
  const dctx = diffCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const ectx = emCanvas.getContext('2d')!;

  dctx.fillStyle = baseHex;
  dctx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  const padX = w / cols;
  const padY = h / rows;
  const winW = padX * 0.56;
  const winH = padY * 0.54;

  let seed = cols * 31 + rows * 17;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * padX + (padX - winW) * 0.5;
      const y = r * padY + (padY - winH) * 0.5;

      dctx.fillStyle = paneHex;
      dctx.fillRect(x, y, winW, winH);

      if (nextRand() > 0.24) {
        ectx.fillStyle = litHex;
        ectx.fillRect(x, y, winW, winH);
      }
    }
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap };
}

function createRibbonGlassTextures(
  bandHex: string,
  stripeHex: string,
  litHex: string
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 128;
  const h = 256;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = w;
  diffCanvas.height = h;
  const dctx = diffCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const ectx = emCanvas.getContext('2d')!;

  dctx.fillStyle = stripeHex;
  dctx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  const floors = 12;
  const step = h / floors;
  for (let i = 0; i < floors; i++) {
    const y = i * step + 2;
    const bh = step * 0.66;
    dctx.fillStyle = bandHex;
    dctx.fillRect(0, y, w, bh);

    // Subtle mullions
    dctx.fillStyle = 'rgba(255,255,255,0.14)';
    for (let x = 16; x < w; x += 32) {
      dctx.fillRect(x, y, 2, bh);
    }

    if (i % 2 === 0 || i % 3 === 0) {
      ectx.fillStyle = litHex;
      ectx.fillRect(2, y + 1, w - 4, bh - 2);
    }
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap };
}

function createTempleWallTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const stripes = 12;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f7f4ec' : '#c9563c';
    ctx.fillRect(i * sw, 0, sw + 0.5, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createTempleGopuramTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 128;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = w;
  diffCanvas.height = h;
  const dctx = diffCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const ectx = emCanvas.getContext('2d')!;

  // Warm sandstone stucco base
  dctx.fillStyle = '#efe6d5';
  dctx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Stepped horizontal cornice bands (kapota)
  dctx.fillStyle = '#faf6ec';
  dctx.fillRect(0, 0, w, 12);
  dctx.fillRect(0, h - 14, w, 14);
  dctx.fillStyle = '#d4c5aa';
  dctx.fillRect(0, 12, w, 5);
  dctx.fillRect(0, h - 18, w, 4);

  // Subtle warm golden uplight along lower cornice & niche recesses
  ectx.fillStyle = '#ffd17a';
  ectx.fillRect(0, h - 16, w, 10);

  // Alternating colorful Dravidian stucco shrine niches (kutas & salas)
  const shrineColors = ['#c94f38', '#e5a93c', '#3d9b94', '#d97762', '#3c8c5c'];
  const cols = 8;
  const cellW = w / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * cellW;
    const hue = shrineColors[i % shrineColors.length];

    // Sandstone pilaster frame between niches
    dctx.fillStyle = '#e7dac2';
    dctx.fillRect(x, 18, 4, h - 36);
    dctx.fillRect(x + cellW - 4, 18, 4, h - 36);

    // Sculpted niche body
    const nx = x + 5;
    const nw = cellW - 10;
    dctx.fillStyle = hue;
    dctx.fillRect(nx, 24, nw, h - 44);

    // Kudu horseshoe arch & dark doorway shadow
    dctx.fillStyle = '#2d231c';
    dctx.fillRect(nx + 4, 46, nw - 8, h - 72);
    dctx.beginPath();
    dctx.arc(x + cellW * 0.5, 46, (nw - 8) * 0.5, Math.PI, 0);
    dctx.fill();

    // Small golden kalasam highlight & stucco crown above each shrine
    dctx.fillStyle = '#f2cc63';
    dctx.fillRect(x + cellW * 0.5 - 3, 18, 6, 7);
    dctx.fillRect(nx + 2, 22, nw - 4, 3);

    // Warm night arch glow
    ectx.fillStyle = '#ffb85c';
    ectx.fillRect(nx + 5, 50, nw - 10, h - 78);
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;

  return { map, emissiveMap };
}

function makeTempleGopuramMat(): THREE.MeshStandardMaterial {
  const { map, emissiveMap } = createTempleGopuramTextures();
  const mat = new THREE.MeshStandardMaterial({
    map,
    emissiveMap,
    emissive: new THREE.Color('#ffcf7a'),
    emissiveIntensity: 0,
    roughness: 0.78,
    metalness: 0.04,
  });
  return nightMaterials.register(mat, 0, 0.72, undefined, 0.15);
}

function makeToneMat(
  hex: number,
  withWindows: boolean,
  cols = 4,
  rows = 5,
  litHex = '#ffd782'
): THREE.MeshStandardMaterial {
  if (!withWindows) {
    return new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.78,
      metalness: 0.04,
    });
  }
  const baseCss = '#' + new THREE.Color(hex).getHexString();
  const { map, emissiveMap } = createWindowTextures(
    cols,
    rows,
    baseCss,
    '#4d5a68',
    litHex
  );
  const mat = new THREE.MeshStandardMaterial({
    map,
    emissiveMap,
    emissive: new THREE.Color(litHex),
    emissiveIntensity: 0,
    roughness: 0.75,
    metalness: 0.08,
  });
  return nightMaterials.register(mat, 0, 1.35, undefined, 0.25);
}

function makeRibbonGlassMat(): THREE.MeshStandardMaterial {
  const { map, emissiveMap } = createRibbonGlassTextures(
    '#274b6d',
    '#eae7df',
    '#7ae3ff'
  );
  const mat = new THREE.MeshStandardMaterial({
    map,
    emissiveMap,
    emissive: new THREE.Color('#7ae3ff'),
    emissiveIntensity: 0,
    roughness: 0.35,
    metalness: 0.28,
  });
  return nightMaterials.register(mat, 0, 1.25, undefined, 0.35);
}

export const BUILDING_MATERIALS = {
  cream: makeToneMat(PALETTE.cream, false),
  peach: makeToneMat(PALETTE.peach, false),
  sage: makeToneMat(PALETTE.sage, false),
  sand: makeToneMat(PALETTE.sandWall, false),
  slate: makeToneMat(PALETTE.slate, false),
  terracotta: makeToneMat(PALETTE.terracotta, false),

  whiteSmooth: new THREE.MeshStandardMaterial({
    color: 0xf7f5ef,
    roughness: 0.75,
    metalness: 0.04,
  }),
  terracottaRoof: new THREE.MeshStandardMaterial({
    color: 0xd9784c,
    roughness: 0.82,
    metalness: 0.03,
  }),
  waterTankBlack: new THREE.MeshStandardMaterial({
    color: 0x262a31,
    roughness: 0.6,
    metalness: 0.15,
  }),
  templeStripeWall: new THREE.MeshStandardMaterial({
    map: createTempleWallTexture(),
    roughness: 0.82,
  }),
  templeGopuramTier: makeTempleGopuramMat(),
  ribbonBlueGlass: makeRibbonGlassMat(),

  creamWin: makeToneMat(PALETTE.cream, true, 4, 5, '#ffd782'),
  peachWin: makeToneMat(PALETTE.peach, true, 4, 4, '#ffd782'),
  sageWin: makeToneMat(PALETTE.sage, true, 4, 4, '#ffe099'),
  sandWin: makeToneMat(PALETTE.sandWall, true, 4, 5, '#ffd782'),
  slateWin: makeToneMat(PALETTE.slate, true, 5, 6, '#ffe5a3'),
  terracottaWin: makeToneMat(PALETTE.terracotta, true, 4, 4, '#ffd782'),
  techGlassWin: makeToneMat(PALETTE.glassTech, true, 6, 6, '#90f2ff'),
  trainCoachWin: makeToneMat(0x4b749f, true, 6, 2, '#ffe39a'),
};

export const LAMP_BULB_MAT = nightMaterials.register(
  new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: new THREE.Color(0xffc966),
    emissiveIntensity: 0.08,
    roughness: 0.4,
  }),
  0.08,
  2.4,
  undefined,
  0.45
);

export const TECH_ACCENT_MAT = nightMaterials.register(
  new THREE.MeshStandardMaterial({
    color: 0x62d4e8,
    emissive: new THREE.Color(0x3ad8ff),
    emissiveIntensity: 0.1,
    roughness: 0.35,
  }),
  0.1,
  2.0,
  undefined,
  0.35
);

export const HEADLIGHT_MAT = nightMaterials.register(
  new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: new THREE.Color(0xfff1a8),
    emissiveIntensity: 0.15,
    roughness: 0.2,
  }),
  0.15,
  2.8,
  undefined,
  0.78
);

export const TAILLIGHT_MAT = nightMaterials.register(
  new THREE.MeshStandardMaterial({
    color: 0xe64545,
    emissive: new THREE.Color(0xff2e2e),
    emissiveIntensity: 0.1,
    roughness: 0.3,
  }),
  0.1,
  2.2,
  undefined,
  0.78
);

export const LIGHTHOUSE_BEAM_MAT = new THREE.MeshBasicMaterial({
  color: 0xfff2b2,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  side: THREE.DoubleSide,
});
