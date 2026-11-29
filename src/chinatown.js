import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { colorMat, drawnMaterial } from './materials.js';
import { addObb, pointInPolygon } from './obstacles.js';
import { H } from './house.js';

// Drive-through Chinatown district inside Los Reyes Condominio (east of Avenida de los Geranios,
// south of Calle de Las Puertas). Features twin 4-pillar imperial Paifang archways, overhead
// glowing red silk lantern canopies, a towering 3-tier octagonal Pagoda plaza with golden
// guardian lions, 9 detailed Chinese shophouses with vertical bilingual signs, a koi pond
// with swimming koi and red arched moon bridge, and a lush perimeter bamboo grove.

const G = H.grade;

export const CHINATOWN = {
  cx: 192,
  cz: 192,
  westGate: { x: 134, z: 192 },
  northGate: { x: 192, z: 134 },
  ringR: 18.5,
};

// Chamfered granite-paved Chinatown precinct inside [126..258, 126..258]
const CHINATOWN_POLY = [
  [136, 126],
  [248, 126],
  [258, 138],
  [258, 246],
  [246, 258],
  [138, 258],
  [126, 246],
  [126, 138],
];

export function chinatownPrecinct() {
  return { kind: 'plaza', pts: CHINATOWN_POLY };
}

/** Drive-through Chinatown roads appended to ROADS (w = 5.8 < 6 so traffic bots stay out). */
export function chinatownRoads() {
  const { cx, cz, ringR } = CHINATOWN;
  const ring = [];
  const N = 24;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    ring.push([+(cx + Math.cos(a) * ringR).toFixed(2), +(cz + Math.sin(a) * ringR).toFixed(2)]);
  }
  return [
    { name: 'Chinatown', w: 5.8, pts: [[110, cz], [134, cz], [156, cz], [cx - ringR, cz]] },
    { name: 'Chinatown', w: 5.8, pts: ring },
    { name: 'Chinatown', w: 5.8, pts: [[cx, cz - ringR], [cx, 156], [cx, 134], [cx, 105]] },
  ];
}

export function inChinatown(x, z) {
  if (x < 118 || x > 262 || z < 114 || z > 262) return false;
  if (Math.abs(z - CHINATOWN.cz) < 7.5 && x >= 120 && x <= 192) return true;
  if (Math.abs(x - CHINATOWN.cx) < 7.5 && z >= 116 && z <= 192) return true;
  return pointInPolygon(x, z, CHINATOWN_POLY);
}

// ---- Batching helper ----------------------------------------------------------------------
function makeBatcher() {
  const buckets = new Map();
  const add = (geo, mat, cast = true) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const n = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    let b = buckets.get(mat);
    if (!b) buckets.set(mat, (b = { mat, geos: [], cast }));
    b.geos.push(g);
  };
  const flush = (parent) => {
    for (const { mat, geos, cast } of buckets.values()) {
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
  };
  return { add, flush };
}

function placed(geo, x, y, z, ry = 0, rx = 0, rz = 0) {
  if (rx) geo.rotateX(rx);
  if (rz) geo.rotateZ(rz);
  if (ry) geo.rotateY(ry);
  geo.translate(x, y, z);
  return geo;
}

// ---- Materials & Procedural Chinese Architectural Textures --------------------------------
function makeBrickWallMat(hex) {
  const c = new THREE.Color(hex);
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const mat = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = `rgb(${clamp(r - 35)},${clamp(g - 32)},${clamp(b - 30)})`;
    ctx.fillRect(0, 0, w, h);
    const rows = 12;
    const cols = 6;
    const rh = h / rows;
    const cw = w / cols;
    for (let row = 0; row < rows; row++) {
      for (let col = -1; col <= cols; col++) {
        const x = col * cw + (row % 2 ? cw * 0.5 : 0);
        const y = row * rh;
        const sh = ((row * 17 + col * 29) % 16) - 8;
        ctx.fillStyle = `rgb(${clamp(r + sh)},${clamp(g + sh)},${clamp(b + sh)})`;
        ctx.fillRect(x + 2, y + 2, cw - 3, rh - 3);
      }
    }
  }, { material: { roughness: 0.86 } });
  mat.map.repeat.set(1.8, 1.4);
  return mat;
}

function makeLatticeWindowMat(warm = true) {
  const mat = drawnMaterial(256, 192, (ctx, w, h) => {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.62);
    if (warm) {
      bg.addColorStop(0, '#fff2c2');
      bg.addColorStop(0.5, '#f2a944');
      bg.addColorStop(1, '#993d18');
    } else {
      bg.addColorStop(0, '#ffe6b0');
      bg.addColorStop(0.55, '#d6782a');
      bg.addColorStop(1, '#6b2312');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Traditional Chinese wooden lattice screen
    ctx.strokeStyle = '#3b1510';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.lineWidth = 4;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo((w * i) / 4, 8); ctx.lineTo((w * i) / 4, h - 8); ctx.stroke();
    }
    for (let j = 1; j < 3; j++) {
      ctx.beginPath(); ctx.moveTo(8, (h * j) / 3); ctx.lineTo(w - 8, (h * j) / 3); ctx.stroke();
    }
    ctx.strokeStyle = '#5c1e14';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.24, 0, Math.PI * 2);
    ctx.stroke();
  }, {
    material: {
      emissive: new THREE.Color(0xff9c38),
      emissiveIntensity: 0.95,
      roughness: 0.22,
    },
  });
  mat.emissiveMap = mat.map;
  mat.map.wrapS = mat.map.wrapT = THREE.ClampToEdgeWrapping;
  mat.map.repeat.set(1, 1);
  return mat;
}

function makeVerticalSignMat(zh, en, bg = '#8c1016', fg = '#ffd866') {
  const mat = drawnMaterial(160, 448, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = [...zh];
    const step = Math.min(72, (h - 120) / Math.max(1, chars.length));
    ctx.font = `700 ${Math.round(step * 0.78)}px "PingFang SC", "Hiragino Sans", "Noto Sans CJK SC", serif`;
    chars.forEach((ch, i) => {
      ctx.fillText(ch, w / 2, 68 + i * step);
    });
    ctx.fillStyle = '#fff5dc';
    let sz = 21;
    do {
      ctx.font = `700 ${sz}px system-ui, sans-serif`;
      if (ctx.measureText(en).width <= w - 44) break;
      sz -= 1;
    } while (sz > 12);
    ctx.fillText(en, w / 2, h - 42);
  }, {
    material: {
      emissive: new THREE.Color(fg),
      emissiveIntensity: 0.42,
      roughness: 0.35,
    },
  });
  mat.emissiveMap = mat.map;
  mat.map.wrapS = mat.map.wrapT = THREE.ClampToEdgeWrapping;
  mat.map.repeat.set(1, 1);
  return mat;
}

function makePlaqueMat(title, sub) {
  const mat = drawnMaterial(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#7e0f15';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f2c144';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe078';
    let sz = 44;
    do {
      ctx.font = `700 ${sz}px Georgia, "PingFang SC", serif`;
      if (ctx.measureText(title).width <= w - 64) break;
      sz -= 2;
    } while (sz > 22);
    ctx.fillText(title, w / 2, h * 0.42);
    ctx.fillStyle = '#fff3d4';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(sub, w / 2, h * 0.76);
  }, {
    material: {
      emissive: new THREE.Color(0xffb538),
      emissiveIntensity: 0.38,
      roughness: 0.35,
    },
  });
  mat.emissiveMap = mat.map;
  mat.map.wrapS = mat.map.wrapT = THREE.ClampToEdgeWrapping;
  mat.map.repeat.set(1, 1);
  return mat;
}

function makeMaterials() {
  const vermilion = colorMat(0xb81a1f, 0.42, 0.12);
  const crimsonDark = colorMat(0x7d1016, 0.52);
  const gold = colorMat(0xe5b83c, 0.24, 0.78);
  const jade = colorMat(0x1b6e52, 0.35, 0.18);
  const darkWood = colorMat(0x3a2015, 0.8);
  const cream = colorMat(0xf2e6cf, 0.84);
  const bamboo = colorMat(0x4c8a38, 0.72);
  const bambooLeaf = colorMat(0x2f6b29, 0.85);
  const iron = colorMat(0x222428, 0.45, 0.65);

  // Glazed Chinese ceramic roof tile texture (jade green ribs)
  const jadeRoof = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#14523d';
    ctx.fillRect(0, 0, w, h);
    const cols = 12;
    const cw = w / cols;
    for (let c = 0; c < cols; c++) {
      const g = ctx.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
      g.addColorStop(0, '#0c3b2b');
      g.addColorStop(0.35, '#2d9470');
      g.addColorStop(0.7, '#1d6e52');
      g.addColorStop(1, '#0a3023');
      ctx.fillStyle = g;
      ctx.fillRect(c * cw, 0, cw, h);
    }
    for (let y = 0; y < h; y += 28) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, y, w, 3);
    }
  }, { material: { roughness: 0.32, metalness: 0.15 } });
  jadeRoof.map.repeat.set(2, 1.5);

  // Imperial golden-yellow glazed roof tile texture
  const goldRoof = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#a87518';
    ctx.fillRect(0, 0, w, h);
    const cols = 12;
    const cw = w / cols;
    for (let c = 0; c < cols; c++) {
      const g = ctx.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
      g.addColorStop(0, '#7d530e');
      g.addColorStop(0.35, '#f2ca52');
      g.addColorStop(0.7, '#d49d2a');
      g.addColorStop(1, '#6b440a');
      ctx.fillStyle = g;
      ctx.fillRect(c * cw, 0, cw, h);
    }
    for (let y = 0; y < h; y += 28) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, y, w, 3);
    }
  }, { material: { roughness: 0.28, metalness: 0.32 } });
  goldRoof.map.repeat.set(2, 1.5);

  // Carved granite stone masonry
  const stone = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6c665f';
    ctx.fillRect(0, 0, w, h);
    const pal = ['#a39c92', '#8e877e', '#b2aba0', '#969087'];
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = pal[(r * 3 + c) % pal.length];
        ctx.fillRect(c * 64 + (r % 2 ? 20 : 0) - 16, r * 42 + 2, 60, 38);
      }
    }
  }, { material: { roughness: 0.9 } });

  const lanternRed = new THREE.MeshStandardMaterial({
    color: 0xff3b2f,
    emissive: new THREE.Color(0xff2b14),
    emissiveIntensity: 1.85,
    roughness: 0.38,
  });
  const lanternGold = new THREE.MeshStandardMaterial({
    color: 0xffdf78,
    emissive: new THREE.Color(0xffb830),
    emissiveIntensity: 1.7,
    roughness: 0.28,
  });
  const koiOrange = colorMat(0xf05a1e, 0.25);
  const koiWhite = colorMat(0xf7f5f0, 0.28);
  const pondWater = new THREE.MeshStandardMaterial({
    color: 0x1d6c7a, roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.88,
  });

  const latticeWarm = makeLatticeWindowMat(true);
  const latticeDeep = makeLatticeWindowMat(false);
  const signs = [];

  return {
    vermilion, crimsonDark, gold, jade, darkWood, cream, bamboo, bambooLeaf, iron,
    jadeRoof, goldRoof, stone, lanternRed, lanternGold, koiOrange, koiWhite, pondWater,
    latticeWarm, latticeDeep, signs,
  };
}

// ---- Architectural Builders ---------------------------------------------------------------

function addHangingLantern(batch, mats, x, y, z, scale = 1) {
  const s = scale;
  batch.add(placed(new THREE.CylinderGeometry(0.015 * s, 0.015 * s, 0.35 * s, 5), x, y + 0.32 * s, z), mats.iron, false);
  batch.add(placed(new THREE.CylinderGeometry(0.14 * s, 0.14 * s, 0.06 * s, 10), x, y + 0.19 * s, z), mats.gold, false);
  batch.add(placed(new THREE.SphereGeometry(0.26 * s, 10, 8).scale(1, 0.85, 1), x, y, z), mats.lanternRed, false);
  batch.add(placed(new THREE.CylinderGeometry(0.13 * s, 0.13 * s, 0.06 * s, 10), x, y - 0.19 * s, z), mats.gold, false);
  batch.add(placed(new THREE.ConeGeometry(0.055 * s, 0.26 * s, 6), x, y - 0.34 * s, z), mats.gold, false);
}

function addPaifang(parent, batch, mats, x, z, rotY) {
  const g = new THREE.Group();
  g.position.set(x, G, z);
  g.rotation.y = rotY;
  parent.add(g);

  const part = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = shadow;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  const innerZ = 4.5;
  const outerZ = 7.1;
  const colSpecs = [
    [-outerZ, 5.2],
    [-innerZ, 6.7],
    [innerZ, 6.7],
    [outerZ, 5.2],
  ];
  for (const [pz, h] of colSpecs) {
    part(new THREE.BoxGeometry(1.1, 0.85, 1.1), mats.stone, 0, 0.425, pz);
    part(new THREE.CylinderGeometry(0.32, 0.38, h, 14), mats.vermilion, 0, h / 2 + 0.55, pz);
    part(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 14), mats.gold, 0, 0.95, pz);
    part(new THREE.BoxGeometry(0.95, 0.35, 0.95), mats.gold, 0, h + 0.4, pz);
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    addObb(x + pz * s, z + pz * c, 0.6, 0.6, rotY, G, G + h);
  }

  part(new THREE.BoxGeometry(0.72, 0.55, innerZ * 2 + 0.9), mats.vermilion, 0, 5.75, 0);
  part(new THREE.BoxGeometry(0.84, 0.22, innerZ * 2 + 1.1), mats.jade, 0, 6.18, 0);
  part(new THREE.BoxGeometry(0.76, 0.45, innerZ * 2 + 0.8), mats.gold, 0, 6.65, 0);

  for (const side of [-1, 1]) {
    const mz = side * ((innerZ + outerZ) / 2);
    const bayW = outerZ - innerZ;
    part(new THREE.BoxGeometry(0.58, 0.42, bayW + 0.5), mats.vermilion, 0, 4.8, mz);
    part(new THREE.BoxGeometry(2.1, 0.28, bayW + 1.3), mats.jadeRoof, 0, 5.45, mz);
    part(new THREE.BoxGeometry(1.5, 0.26, bayW + 0.9), mats.goldRoof, 0, 5.72, mz);
    part(new THREE.ConeGeometry(0.24, 0.72, 6), mats.gold, 0, 5.95, side * (outerZ + 0.65), side * 0.65);
    part(new THREE.SphereGeometry(0.32, 10, 8).scale(1, 0.88, 1), mats.lanternRed, 0, 4.1, mz, 0, 0, 0, false);
    part(new THREE.ConeGeometry(0.08, 0.34, 6), mats.gold, 0, 3.68, mz, 0, 0, 0, false);
  }

  part(new THREE.BoxGeometry(2.85, 0.34, innerZ * 2 + 2.4), mats.jadeRoof, 0, 7.25, 0);
  part(new THREE.BoxGeometry(2.1, 0.36, innerZ * 2 + 1.6), mats.goldRoof, 0, 7.62, 0);
  part(new THREE.BoxGeometry(0.55, 0.32, innerZ * 2 + 1.2), mats.gold, 0, 7.98, 0);
  for (const side of [-1, 1]) {
    part(new THREE.ConeGeometry(0.32, 0.95, 6), mats.gold, 0, 8.18, side * (innerZ + 1.0), side * 0.58);
    part(new THREE.SphereGeometry(0.34, 10, 8).scale(1, 0.88, 1), mats.lanternRed, 0, 5.05, side * 3.1, 0, 0, 0, false);
    part(new THREE.ConeGeometry(0.08, 0.34, 6), mats.gold, 0, 4.6, side * 3.1, 0, 0, 0, false);
  }

  const plaqueMat = makePlaqueMat('唐人街 · CHINATOWN', 'LOS REYES · WELCOME');
  mats.signs.push(plaqueMat);
  part(new THREE.BoxGeometry(0.66, 1.32, 5.2), [
    plaqueMat, plaqueMat, mats.gold, mats.gold, mats.gold, mats.gold,
  ], 0, 6.45, 0, 0, 0, 0, false);
}

function addLanternString(batch, mats, x, z, rotY, halfSpan = 4.4, apex = 5.45) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const toW = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];

  for (const side of [-1, 1]) {
    const [px, pz] = toW(0, side * halfSpan);
    batch.add(placed(new THREE.CylinderGeometry(0.08, 0.11, 4.2, 8), px, G + 2.1, pz), mats.vermilion);
    batch.add(placed(new THREE.SphereGeometry(0.16, 8, 6), px, G + 4.3, pz), mats.gold);
  }
  const count = 9;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const lz = -halfSpan + t * halfSpan * 2;
    const py = G + 4.25 + Math.sin(t * Math.PI) * (apex - 4.25);
    const [wx, wz] = toW(0, lz);
    addHangingLantern(batch, mats, wx, py - 0.18, wz, i === 4 ? 1.15 : 0.9);
  }
  const [ax, az] = toW(0, -halfSpan);
  const [bx, bz] = toW(0, halfSpan);
  const len = Math.hypot(bx - ax, bz - az);
  batch.add(placed(new THREE.CylinderGeometry(0.025, 0.025, len, 5), x, G + apex - 0.35, z, rotY, Math.PI / 2), mats.iron, false);
}

function addCentralPagoda(parent, batch, mats) {
  const { cx, cz } = CHINATOWN;

  batch.add(placed(new THREE.CylinderGeometry(12.6, 12.9, 0.28, 36), cx, G + 0.14, cz), mats.stone);
  batch.add(placed(new THREE.CylinderGeometry(11.9, 12.1, 0.34, 36), cx, G + 0.17, cz), mats.cream);
  batch.add(placed(new THREE.CylinderGeometry(7.2, 7.6, 0.72, 8), cx, G + 0.5, cz), mats.stone);
  batch.add(placed(new THREE.CylinderGeometry(6.2, 6.5, 0.45, 8), cx, G + 1.05, cz), mats.stone);

  addObb(cx, cz, 9.2, 9.2, 0, G, G + 12);
  addObb(cx, cz, 9.2, 9.2, Math.PI / 4, G, G + 12);

  const tiers = [
    { y: 1.28, h: 3.7, r: 4.9, roofR: 6.8, roofH: 1.85 },
    { y: 6.1, h: 3.1, r: 3.75, roofR: 5.5, roofH: 1.65 },
    { y: 10.2, h: 2.6, r: 2.7, roofR: 4.3, roofH: 1.75 },
  ];

  for (const tier of tiers) {
    batch.add(placed(new THREE.CylinderGeometry(tier.r, tier.r, tier.h, 8), cx, G + tier.y + tier.h / 2, cz), mats.cream);
    batch.add(placed(new THREE.CylinderGeometry(tier.r + 0.06, tier.r + 0.06, tier.h * 0.48, 8), cx, G + tier.y + tier.h * 0.52, cz), mats.latticeWarm, false);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = cx + Math.cos(a) * (tier.r + 0.12);
      const pz = cz + Math.sin(a) * (tier.r + 0.12);
      batch.add(placed(new THREE.CylinderGeometry(0.18, 0.2, tier.h, 8), px, G + tier.y + tier.h / 2, pz), mats.vermilion);
      const lx = cx + Math.cos(a) * (tier.roofR - 0.35);
      const lz = cz + Math.sin(a) * (tier.roofR - 0.35);
      addHangingLantern(batch, mats, lx, G + tier.y + tier.h - 0.35, lz, 0.85);
      batch.add(placed(new THREE.ConeGeometry(0.16, 0.62, 5), lx, G + tier.y + tier.h + 0.35, lz, -a, 0, 0.55), mats.gold);
    }
    batch.add(placed(new THREE.ConeGeometry(tier.roofR, tier.roofH, 8), cx, G + tier.y + tier.h + tier.roofH * 0.48, cz), mats.jadeRoof);
    batch.add(placed(new THREE.ConeGeometry(tier.roofR * 0.78, tier.roofH * 0.88, 8), cx, G + tier.y + tier.h + tier.roofH * 0.62, cz), mats.goldRoof);
  }

  const spire = new THREE.Group();
  spire.position.set(cx, G + 14.8, cz);
  const mkSpire = (geo, mat, y) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    spire.add(m);
  };
  mkSpire(new THREE.CylinderGeometry(0.12, 0.22, 2.2, 10), mats.gold, 1.1);
  mkSpire(new THREE.SphereGeometry(0.45, 12, 10), mats.lanternGold, 0.45);
  mkSpire(new THREE.SphereGeometry(0.32, 12, 10), mats.lanternGold, 1.25);
  mkSpire(new THREE.OctahedronGeometry(0.42, 0), mats.lanternGold, 2.35);
  parent.add(spire);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const lx = cx + Math.cos(a) * 10.2;
    const lz = cz + Math.sin(a) * 10.2;
    const ry = -a + Math.PI / 2;
    batch.add(placed(new THREE.BoxGeometry(1.3, 1.1, 1.3), lx, G + 0.72, lz, ry), mats.stone);
    batch.add(placed(new THREE.BoxGeometry(0.72, 0.85, 0.95), lx, G + 1.65, lz, ry), mats.gold);
    batch.add(placed(new THREE.SphereGeometry(0.44, 10, 8), lx + Math.cos(a) * 0.18, G + 2.22, lz + Math.sin(a) * 0.18), mats.gold);
  }

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const lx = cx + Math.cos(a) * 11.4;
    const lz = cz + Math.sin(a) * 11.4;
    batch.add(placed(new THREE.CylinderGeometry(0.1, 0.14, 3.1, 8), lx, G + 1.7, lz), mats.vermilion);
    batch.add(placed(new THREE.ConeGeometry(0.42, 0.28, 6), lx, G + 3.55, lz), mats.jadeRoof);
    batch.add(placed(new THREE.SphereGeometry(0.24, 9, 8), lx, G + 3.22, lz), mats.lanternRed, false);
  }

  return spire;
}

function addShophouse(parent, mats, cfg, idx) {
  const { x, z, angle, zh, en, wallHex, signBg = '#8c1016', tall = false } = cfg;
  const W = 7.2;
  const D = 5.6;
  const H1 = 3.2;
  const H2 = tall ? 3.0 : 2.5;
  const plinthH = 0.45;
  const wallMat = makeBrickWallMat(wallHex);
  const winMat = idx % 2 === 0 ? mats.latticeWarm : mats.latticeDeep;

  const g = new THREE.Group();
  g.position.set(x, G, z);
  g.rotation.y = angle;
  parent.add(g);

  const part = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = shadow;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  part(new THREE.BoxGeometry(W + 0.3, plinthH, D + 0.3), mats.stone, 0, plinthH / 2, 0);
  part(new THREE.BoxGeometry(2.2, 0.24, 0.55), mats.stone, 0, 0.12, D / 2 + 0.34);

  part(new THREE.BoxGeometry(W, H1, D), wallMat, 0, plinthH + H1 / 2, 0);
  part(new THREE.BoxGeometry(W - 0.12, H2, D - 0.12), mats.cream, 0, plinthH + H1 + H2 / 2, 0);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      part(new THREE.CylinderGeometry(0.16, 0.18, H1 + H2, 8), mats.vermilion, sx * (W / 2 - 0.04), plinthH + (H1 + H2) / 2, sz * (D / 2 - 0.04));
    }
  }
  part(new THREE.BoxGeometry(W + 1.15, 0.18, 1.35), mats.jadeRoof, 0, plinthH + H1 + 0.08, D / 2 + 0.42, 0.22);
  part(new THREE.BoxGeometry(W + 1.2, 0.1, 0.12), mats.gold, 0, plinthH + H1 - 0.06, D / 2 + 1.05);

  part(new THREE.BoxGeometry(1.65, 2.35, 0.16), mats.darkWood, 0, plinthH + 1.18, D / 2 + 0.05);
  part(new THREE.BoxGeometry(1.42, 2.15, 0.18), mats.crimsonDark, 0, plinthH + 1.15, D / 2 + 0.08);
  part(new THREE.BoxGeometry(0.08, 2.15, 0.2), mats.gold, 0, plinthH + 1.15, D / 2 + 0.1);
  for (const sx of [-2.15, 2.15]) {
    part(new THREE.BoxGeometry(1.9, 1.55, 0.16), mats.darkWood, sx, plinthH + 1.62, D / 2 + 0.04);
    part(new THREE.BoxGeometry(1.72, 1.38, 0.18), [
      mats.darkWood, mats.darkWood, mats.darkWood, mats.darkWood, winMat, mats.darkWood,
    ], sx, plinthH + 1.62, D / 2 + 0.07, 0, 0, 0, false);
  }

  const balY = plinthH + H1 + 0.22;
  part(new THREE.BoxGeometry(W + 0.2, 0.16, 0.95), mats.darkWood, 0, balY, D / 2 + 0.48);
  part(new THREE.BoxGeometry(W + 0.24, 0.1, 0.1), mats.vermilion, 0, balY + 0.85, D / 2 + 0.92);
  for (let i = 0; i <= 10; i++) {
    const rx = -W / 2 + (i / 10) * W;
    part(new THREE.BoxGeometry(0.08, 0.82, 0.08), mats.vermilion, rx, balY + 0.44, D / 2 + 0.92);
  }
  for (const ux of [-2.1, 0, 2.1]) {
    part(new THREE.BoxGeometry(1.45, 1.48, 0.16), mats.darkWood, ux, balY + 1.05, D / 2 + 0.02);
    part(new THREE.BoxGeometry(1.28, 1.32, 0.18), [
      mats.darkWood, mats.darkWood, mats.darkWood, mats.darkWood, winMat, mats.darkWood,
    ], ux, balY + 1.05, D / 2 + 0.05, 0, 0, 0, false);
  }

  for (const sx of [-1, 1]) {
    const wx = sx * (W / 2 + 0.03);
    part(new THREE.BoxGeometry(0.16, 1.35, 1.65), [
      winMat, winMat, mats.darkWood, mats.darkWood, mats.darkWood, mats.darkWood,
    ], wx, plinthH + 1.65, 0, 0, 0, 0, false);
    part(new THREE.BoxGeometry(0.16, 1.25, 1.45), [
      winMat, winMat, mats.darkWood, mats.darkWood, mats.darkWood, mats.darkWood,
    ], wx, balY + 1.05, 0, 0, 0, 0, false);
  }

  const roofBase = plinthH + H1 + H2;
  const roofH = 1.95;
  part(new THREE.BoxGeometry(W + 1.7, 0.24, D + 1.7), mats.jadeRoof, 0, roofBase + 0.12, 0);
  part(new THREE.ConeGeometry(Math.hypot(W, D) * 0.54, roofH, 4), mats.jadeRoof, 0, roofBase + roofH / 2 + 0.18, 0, 0, Math.PI / 4);
  part(new THREE.BoxGeometry(W * 0.58, 0.26, 0.34), mats.gold, 0, roofBase + roofH + 0.22, 0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      part(new THREE.ConeGeometry(0.18, 0.65, 5), mats.gold, sx * (W / 2 + 0.8), roofBase + 0.42, sz * (D / 2 + 0.8), sz * 0.45, 0, -sx * 0.45);
    }
    part(new THREE.SphereGeometry(0.24, 9, 8).scale(1, 0.86, 1), mats.lanternRed, sx * 1.15, plinthH + H1 - 0.35, D / 2 + 0.88, 0, 0, 0, false);
    part(new THREE.ConeGeometry(0.06, 0.24, 5), mats.gold, sx * 1.15, plinthH + H1 - 0.66, D / 2 + 0.88, 0, 0, 0, false);
  }

  const signMat = makeVerticalSignMat(zh, en, signBg, '#ffd866');
  mats.signs.push(signMat);
  const signSide = idx % 2 === 0 ? 1 : -1;
  part(new THREE.BoxGeometry(0.14, 0.1, 1.35), mats.iron, signSide * (W / 2 - 0.3), balY + 1.5, D / 2 + 0.68);
  part(new THREE.BoxGeometry(0.14, 0.1, 1.35), mats.iron, signSide * (W / 2 - 0.3), balY + 0.2, D / 2 + 0.68);
  part(new THREE.BoxGeometry(0.16, 2.95, 1.02), [
    signMat, signMat, mats.gold, mats.gold, mats.gold, mats.gold,
  ], signSide * (W / 2 - 0.3), balY + 0.82, D / 2 + 1.38, 0, 0, 0, false);

  addObb(x, z, W / 2 + 0.35, D / 2 + 0.55, angle, G, G + roofBase + 1.5);
}

function addKoiPond(parent, batch, mats, x, z) {
  const rx = 11.5;
  const rz = 8.2;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.04, 0.32, 28), mats.stone);
  rim.scale.set(rx + 0.7, 1, rz + 0.7);
  rim.position.set(x, G + 0.14, z);
  rim.receiveShadow = true;
  parent.add(rim);

  const water = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.26, 28), mats.pondWater);
  water.scale.set(rx, 1, rz);
  water.position.set(x, G + 0.18, z);
  water.receiveShadow = true;
  parent.add(water);

  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const t = (i + 0.5) / segs;
    const bz = z - rz * 0.95 + t * rz * 1.9;
    const archY = G + 0.32 + Math.sin(t * Math.PI) * 1.65;
    const slope = Math.cos(t * Math.PI) * 0.36;
    batch.add(placed(new THREE.BoxGeometry(2.6, 0.18, (rz * 1.9) / segs + 0.12), x, archY, bz, 0, -slope), mats.darkWood);
    for (const sx of [-1.22, 1.22]) {
      batch.add(placed(new THREE.BoxGeometry(0.12, 0.85, 0.12), x + sx, archY + 0.45, bz), mats.vermilion);
      batch.add(placed(new THREE.BoxGeometry(0.16, 0.12, (rz * 1.9) / segs + 0.15), x + sx, archY + 0.88, bz, 0, -slope), mats.vermilion);
    }
  }
  addObb(x, z, rx * 0.82, rz * 0.82, 0, G, G + 2.5);

  const koi = [];
  for (let i = 0; i < 8; i++) {
    const kg = new THREE.Group();
    const mat = i % 3 === 0 ? mats.koiWhite : mats.koiOrange;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6).scale(1.8, 0.5, 0.65), mat);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), mat);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -0.42;
    kg.add(body, tail);
    parent.add(kg);
    koi.push({
      g: kg,
      cx: x + (i % 2 === 0 ? -4.2 : 4.2),
      cz: z + ((i % 4) - 1.5) * 1.4,
      r: 2.0 + (i % 3) * 0.85,
      ang: (i / 8) * Math.PI * 2,
      spd: (0.42 + (i % 3) * 0.14) * (i % 2 === 0 ? 1 : -1),
    });
  }
  return koi;
}

function addBambooCluster(batch, mats, x, z, rnd) {
  const stalks = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < stalks; i++) {
    const ox = (rnd() - 0.5) * 1.4;
    const oz = (rnd() - 0.5) * 1.4;
    const h = 5.0 + rnd() * 4.5;
    batch.add(placed(new THREE.CylinderGeometry(0.055, 0.08, h, 6), x + ox, G + h / 2, z + oz, 0, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.1), mats.bamboo);
    batch.add(placed(new THREE.SphereGeometry(0.85 + rnd() * 0.45, 7, 6).scale(1.2, 0.55, 1.2), x + ox, G + h - 0.2, z + oz), mats.bambooLeaf);
  }
}

// ---- Main Builder -------------------------------------------------------------------------
export function buildChinatown(scene) {
  const root = new THREE.Group();
  root.name = 'Chinatown';
  scene.add(root);

  const mats = makeMaterials();
  const batch = makeBatcher();
  let seed = 8882026;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  addPaifang(root, batch, mats, CHINATOWN.westGate.x, CHINATOWN.cz, 0);
  addPaifang(root, batch, mats, CHINATOWN.cx, CHINATOWN.northGate.z, Math.PI / 2);

  [144, 154, 164].forEach((x) => addLanternString(batch, mats, x, CHINATOWN.cz, 0));
  [144, 154, 164].forEach((z) => addLanternString(batch, mats, CHINATOWN.cx, z, Math.PI / 2));

  const spire = addCentralPagoda(root, batch, mats);

  const shops = [
    { x: 147, z: 180.5, angle: 0, zh: '金龍點心', en: 'DIM SUM', wallHex: 0x9c3528, signBg: '#8c1016', tall: true },
    { x: 161, z: 179.8, angle: 0.08, zh: '翡翠茶樓', en: 'TEA HOUSE', wallHex: 0x2a5746, signBg: '#164d3a' },
    { x: 147, z: 203.5, angle: Math.PI, zh: '龍騰麵館', en: 'NOODLES', wallHex: 0xb5864c, signBg: '#8c1016', tall: true },
    { x: 161, z: 204.2, angle: Math.PI - 0.08, zh: '絲綢燈籠', en: 'LANTERNS', wallHex: 0x872323, signBg: '#6b1218' },
    { x: 180.5, z: 147, angle: Math.PI / 2, zh: '仁愛堂藥', en: 'HERBALIST', wallHex: 0x3b4d63, signBg: '#1d3a5c' },
    { x: 203.5, z: 147, angle: -Math.PI / 2, zh: '御膳餃子', en: 'DUMPLINGS', wallHex: 0xa13224, signBg: '#8c1016', tall: true },
    { x: 203.8, z: 161, angle: -Math.PI / 2 + 0.08, zh: '金龍餅家', en: 'BAKERY', wallHex: 0xc2975b, signBg: '#7a1c14' },
    { x: 176, z: 217.5, angle: Math.PI - 0.55, zh: '幸運超市', en: 'MARKET', wallHex: 0x265445, signBg: '#164d3a', tall: true },
    { x: 216, z: 179, angle: -Math.PI / 2 - 0.45, zh: '竹林小館', en: 'BAMBOO BISTRO', wallHex: 0x8f2424, signBg: '#7d1016', tall: true },
  ];
  shops.forEach((s, i) => addShophouse(root, mats, s, i));

  const koi = addKoiPond(root, batch, mats, 224, 218);

  const clearBamboo = (bx, bz) => {
    if (!pointInPolygon(bx, bz, CHINATOWN_POLY)) return false;
    if (Math.abs(bz - CHINATOWN.cz) < 17 && bx < 210) return false;
    if (Math.abs(bx - CHINATOWN.cx) < 17 && bz < 210) return false;
    if (Math.hypot(bx - CHINATOWN.cx, bz - CHINATOWN.cz) < 33) return false;
    if (Math.hypot(bx - 224, bz - 218) < 14.5) return false;
    return true;
  };
  let clusters = 0;
  for (let tries = 0; tries < 400 && clusters < 48; tries++) {
    const bx = 129 + rnd() * 126;
    const bz = 129 + rnd() * 126;
    if (!clearBamboo(bx, bz)) continue;
    addBambooCluster(batch, mats, bx, bz, rnd);
    addObb(bx, bz, 0.55, 0.55, 0, G, G + 4);
    clusters++;
  }

  batch.flush(root);

  const lightSpecs = [
    [CHINATOWN.cx, G + 8.8, CHINATOWN.cz, 0xffaa4c, 95, 45],
    [CHINATOWN.westGate.x, G + 5.8, CHINATOWN.cz, 0xff7c3b, 44, 26],
    [CHINATOWN.cx, G + 5.8, CHINATOWN.northGate.z, 0xff7c3b, 44, 26],
    [154, G + 5.2, CHINATOWN.cz, 0xff8c42, 38, 25],
    [CHINATOWN.cx, G + 5.2, 154, 0xff8c42, 38, 25],
    [224, G + 4.0, 218, 0xffb85c, 28, 22],
  ];
  const lights = lightSpecs.map(([lx, ly, lz, hex, intensity, dist]) => {
    const l = new THREE.PointLight(hex, intensity, dist, 1.45);
    l.position.set(lx, ly, lz);
    l.visible = false;
    l.userData.baseIntensity = intensity;
    l.userData.baseDist = dist;
    root.add(l);
    return l;
  });

  let nightMode = false;
  function setNight(on) {
    nightMode = !!on;
    const mult = nightMode ? 2.4 : 1;
    const dMult = nightMode ? 1.45 : 1;
    for (const l of lights) {
      l.intensity = l.userData.baseIntensity * mult;
      l.distance = l.userData.baseDist * dMult;
    }
    mats.lanternRed.emissiveIntensity = nightMode ? 2.8 : 1.85;
    mats.lanternGold.emissiveIntensity = nightMode ? 2.6 : 1.7;
    mats.latticeWarm.emissiveIntensity = nightMode ? 1.65 : 0.95;
    mats.latticeDeep.emissiveIntensity = nightMode ? 1.55 : 0.95;
    for (const sm of mats.signs) sm.emissiveIntensity = nightMode ? 0.95 : 0.42;
  }

  let phase = 0;
  function update(dt, playerPos) {
    const dist = Math.hypot(playerPos.x - CHINATOWN.cx, playerPos.z - CHINATOWN.cz);
    const active = dist < 145;
    for (const l of lights) l.visible = active;
    if (!active) return;

    phase += dt;
    spire.rotation.y = phase * 0.45;
    const pulse = 1 + 0.14 * Math.sin(phase * 2.2);
    mats.lanternRed.emissiveIntensity = (nightMode ? 2.8 : 1.85) * pulse;

    for (const f of koi) {
      f.ang += f.spd * dt;
      const fx = f.cx + Math.cos(f.ang) * f.r;
      const fz = f.cz + Math.sin(f.ang) * f.r * 0.72;
      const tx = -Math.sin(f.ang) * f.r * Math.sign(f.spd);
      const tz = Math.cos(f.ang) * f.r * 0.72 * Math.sign(f.spd);
      f.g.position.set(fx, G + 0.25, fz);
      f.g.rotation.y = Math.atan2(-tz, tx) + Math.sin(phase * 8 + f.ang) * 0.08;
    }
  }

  return { root, update, setNight };
}
