import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import map from './map.json';
import { M, colorMat, drawnMaterial } from './materials.js';
import { addObb, setFence, insideFence, pointInPolygon, solidAt } from './obstacles.js';
import { H } from './house.js';
import { helipadPrecinct } from './heli.js';
import { christmasPrecinct, christmasRoads, buildChristmasVillage } from './christmas.js';
import { chinatownPrecinct, chinatownRoads, buildChinatown } from './chinatown.js';
import { buildCoast } from './coast.js';
import { buildInstancedForest } from './trees.js';

// The Los Reyes neighbourhood around the house: real streets, boundary and landscape from
// OpenStreetMap (see scripts/build-map.mjs), with stand-in houses and trees. Everything is
// merged or instanced so the whole estate costs only a handful of draw calls.

const G = H.grade;
const pairs = (a) => Array.from({ length: a.length / 2 }, (_, i) => [a[i * 2], a[i * 2 + 1]]);
let seed = 20261114;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (list) => list[Math.floor(rnd() * list.length)];

export const LOT = pairs(map.lot); // street-left, street-right, rear-right, rear-left
export const ROADS = [...map.roads.map((r) => ({ name: r.n, w: r.w, pts: pairs(r.p) })), ...christmasRoads(), ...chinatownRoads()];
const LOTS = map.lots.map((l) => ({ vacant: !!l.v, pts: pairs(l.p) }));
export const AREAS = map.areas.map((a) => ({ kind: a.k, pts: pairs(a.p) }));
AREAS.push(helipadPrecinct(), christmasPrecinct(), chinatownPrecinct());
export const FENCE = pairs(map.boundary);

// ---- Road lookup -------------------------------------------------------------------------
const RCELL = 40;
const roadGrid = new Map();
const rkey = (i, j) => (i + 4096) * 8192 + (j + 4096);
for (const road of ROADS) {
  for (let k = 0; k < road.pts.length - 1; k++) {
    const [ax, az] = road.pts[k];
    const [bx, bz] = road.pts[k + 1];
    const seg = { ax, az, dx: bx - ax, dz: bz - az, road };
    for (let i = Math.floor(Math.min(ax, bx) / RCELL); i <= Math.floor(Math.max(ax, bx) / RCELL); i++) {
      for (let j = Math.floor(Math.min(az, bz) / RCELL); j <= Math.floor(Math.max(az, bz) / RCELL); j++) {
        if (!roadGrid.has(rkey(i, j))) roadGrid.set(rkey(i, j), []);
        roadGrid.get(rkey(i, j)).push(seg);
      }
    }
  }
}

/** Closest street within ~40 m: { road, d (to the centre line), x, z (nearest point on it) } or null. */
export function nearestRoad(x, z) {
  let best = null;
  const ci = Math.floor(x / RCELL);
  const cj = Math.floor(z / RCELL);
  for (let i = ci - 1; i <= ci + 1; i++) {
    for (let j = cj - 1; j <= cj + 1; j++) {
      for (const s of roadGrid.get(rkey(i, j)) || []) {
        const len2 = s.dx * s.dx + s.dz * s.dz || 1;
        const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / len2));
        const px = s.ax + t * s.dx;
        const pz = s.az + t * s.dz;
        const d = Math.hypot(x - px, z - pz);
        if (!best || d < best.d) best = { road: s.road, d, x: px, z: pz };
      }
    }
  }
  return best;
}

/** Name of the street under (x, z), or '' when off the tarmac. */
export function streetAt(x, z) {
  const r = nearestRoad(x, z);
  return r && r.d < r.road.w / 2 + 0.6 ? r.road.name || 'Street' : '';
}

// ---- Flat geometry helpers ---------------------------------------------------------------
// Coplanar layers (verge, tarmac, markings) are separated with polygon offset, not height,
// so they never z-fight at a distance.
const layerMat = (color, layer, roughness = 0.95) => new THREE.MeshStandardMaterial({
  color, roughness, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 4,
});

function tri(out, ax, az, bx, bz, cx, cz) {
  // Wind so the face points up
  if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 0) out.push(ax, 0, az, bx, 0, bz, cx, 0, cz);
  else out.push(ax, 0, az, cx, 0, cz, bx, 0, bz);
}

function ribbon(out, pts, half) {
  for (let k = 0; k < pts.length; k++) {
    const [x, z] = pts[k];
    // Round join at every vertex
    for (let s = 0; s < 10; s++) {
      const a0 = (s / 10) * Math.PI * 2;
      const a1 = ((s + 1) / 10) * Math.PI * 2;
      tri(out, x, z, x + Math.cos(a0) * half, z + Math.sin(a0) * half, x + Math.cos(a1) * half, z + Math.sin(a1) * half);
    }
    if (k === pts.length - 1) break;
    const [x2, z2] = pts[k + 1];
    const len = Math.hypot(x2 - x, z2 - z) || 1;
    const nx = (-(z2 - z) / len) * half;
    const nz = ((x2 - x) / len) * half;
    tri(out, x + nx, z + nz, x - nx, z - nz, x2 - nx, z2 - nz);
    tri(out, x + nx, z + nz, x2 - nx, z2 - nz, x2 + nx, z2 + nz);
  }
}

function flatMesh(scene, positions, mat, y) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(positions.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function polygonFill(out, pts) {
  const flatPts = pts.map(([x, z]) => new THREE.Vector2(x, z));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flatPts, [])) {
    tri(out, pts[a][0], pts[a][1], pts[b][0], pts[b][1], pts[c][0], pts[c][1]);
  }
}

// ---- Streets and landscape ---------------------------------------------------------------
function buildRoads(scene) {
  const verge = [];
  const tarmac = [];
  const lines = [];
  for (const r of ROADS) {
    ribbon(verge, r.pts, r.w / 2 + 0.55);
    ribbon(tarmac, r.pts, r.w / 2);
    if (r.w >= 7) ribbon(lines, r.pts, 0.07);
  }
  flatMesh(scene, verge, layerMat(0xb9b2a4, 2), G + 0.02);
  flatMesh(scene, tarmac, layerMat(0x5b5a58, 3), G + 0.03);
  flatMesh(scene, lines, layerMat(0xd9b23a, 4, 0.7), G + 0.035);
}

export const AREA_COLOR = { golf: 0x6fa24f, park: 0x5c9447, pitch: 0x86b061, water: 0x3d7fae, wood: 0x35592d, sand: 0xe6d4a0, snow: 0xeef3f8, plaza: 0x9c9286 };
function buildAreas(scene) {
  const byKind = {};
  for (const a of AREAS) polygonFill((byKind[a.kind] ||= []), a.pts);
  for (const [kind, positions] of Object.entries(byKind)) {
    flatMesh(scene, positions, layerMat(AREA_COLOR[kind], 1, kind === 'water' ? 0.15 : 0.95), G + 0.01);
  }
}

// Perimeter wall, opened wherever a street passes through (a barrier arm marks each gate;
// the fence itself still stops you there).
function buildFence(scene) {
  setFence(FENCE);
  const walls = [];
  const arms = [];
  const wallBox = (ax, az, bx, bz, t, y0, y1) => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.3) return null;
    const geo = new THREE.BoxGeometry(len, y1 - y0, t);
    geo.rotateY(Math.atan2(-(bz - az), bx - ax));
    geo.translate((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2);
    return geo;
  };
  for (let i = 0; i < FENCE.length; i++) {
    const [ax, az] = FENCE[i];
    const [bx, bz] = FENCE[(i + 1) % FENCE.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    // Parameter ranges of this stretch that are crossed by a street
    const gaps = [];
    for (const r of ROADS) {
      for (let k = 0; k < r.pts.length - 1; k++) {
        const [cx, cz] = r.pts[k];
        const ex = r.pts[k + 1][0] - cx;
        const ez = r.pts[k + 1][1] - cz;
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-6) continue;
        const t = ((cx - ax) * ez - (cz - az) * ex) / den;
        const u = ((cx - ax) * dz - (cz - az) * dx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const sin = Math.abs(den) / (len * Math.hypot(ex, ez));
        const half = Math.min(14, (r.w / 2 + 0.9) / Math.max(sin, 0.2)) / len;
        gaps.push([t - half, t + half]);
      }
    }
    gaps.sort((p, q) => p[0] - q[0]);
    let from = 0;
    const at = (t) => [ax + dx * t, az + dz * t];
    for (const [g0, g1] of [...gaps, [1, 1]]) {
      if (g0 > from) walls.push(wallBox(...at(from), ...at(Math.min(g0, 1)), 0.3, G, G + 2.4));
      if (g0 < 1 && g1 > from) arms.push(wallBox(...at(Math.max(g0, from, 0)), ...at(Math.min(g1, 1)), 0.12, G + 0.95, G + 1.1));
      from = Math.max(from, g1);
    }
  }
  const add = (geos, mat) => {
    const mesh = new THREE.Mesh(mergeGeometries(geos.filter(Boolean)), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  };
  add(walls, colorMat(0xe4dccd, 0.9));
  if (arms.length) add(arms, colorMat(0xc23a2a, 0.6));
}

// ---- Stand-in houses ---------------------------------------------------------------------
const WALLS = [0xf2ede4, 0xe9e0d0, 0xe6d8c3, 0xd9d4cc, 0xf5f1ea, 0xe0c9ad];
const ROOFS = [0x8c5644, 0x774d3d, 0x85614f, 0x5e5a57, 0x92604a, 0x6a4a3d];
export const houses = [];

function inAnyArea(x, z) {
  return AREAS.some((a) => pointInPolygon(x, z, a.pts));
}
const inSurveyedLot = (x, z) => pointInPolygon(x, z, LOT) || LOTS.some((l) => pointInPolygon(x, z, l.pts));

// Corners, edge midpoints and centre of a turned rectangle
function footprint(x, z, w, d, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const out = [];
  for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) out.push([x + u * w * c + v * d * s, z - u * w * s + v * d * c]);
  return out;
}

function addHouse(x, z, w, d, angle) {
  // Which long side faces the street, so the glazing goes on the front
  const road = nearestRoad(x, z);
  const front = road && (road.x - x) * Math.sin(angle) + (road.z - z) * Math.cos(angle) < 0 ? -1 : 1;
  const h = rnd() < 0.35 ? 6.2 : 3.3;
  houses.push({ x, z, w, d, angle, h, front, wall: pick(WALLS), roof: pick(ROOFS), r: Math.hypot(w, d) / 2 });
  addObb(x, z, w / 2, d / 2, angle, G, G + h);
}

function placeHouses() {
  // The house's own sector is surveyed lot by lot: one house per built lot, sized to the lot.
  for (const lot of LOTS) {
    if (lot.vacant) continue;
    const n = lot.pts.length;
    const cx = lot.pts.reduce((s, p) => s + p[0], 0) / n;
    const cz = lot.pts.reduce((s, p) => s + p[1], 0) / n;
    let long = [1, 0];
    let best = 0;
    lot.pts.forEach((p, i) => {
      const q = lot.pts[(i + 1) % n];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len > best) [best, long] = [len, [(q[0] - p[0]) / len, (q[1] - p[1]) / len]];
    });
    const along = lot.pts.map((p) => (p[0] - cx) * long[0] + (p[1] - cz) * long[1]);
    const across = lot.pts.map((p) => -(p[0] - cx) * long[1] + (p[1] - cz) * long[0]);
    const w = Math.min(24, (Math.max(...along) - Math.min(...along)) * 0.55);
    const d = Math.min(18, (Math.max(...across) - Math.min(...across)) * 0.55);
    addHouse(cx, cz, w, d, Math.atan2(-long[1], long[0]));
  }

  // Elsewhere, line the residential streets with houses wherever there is room.
  for (const road of ROADS) {
    if (road.w < 6) continue;
    let next = 14 + rnd() * 10;
    let walked = 0;
    for (let k = 0; k < road.pts.length - 1; k++) {
      const [ax, az] = road.pts[k];
      const dx = road.pts[k + 1][0] - ax;
      const dz = road.pts[k + 1][1] - az;
      const len = Math.hypot(dx, dz);
      for (; next < walked + len; next += 25 + rnd() * 6) {
        const t = (next - walked) / len;
        for (const side of [1, -1]) {
          const w = 15 + rnd() * 6;
          const d = 11 + rnd() * 5;
          const off = (road.w / 2 + 6 + rnd() * 3 + d / 2) * side;
          const x = ax + dx * t - (dz / len) * off;
          const z = az + dz * t + (dx / len) * off;
          const angle = Math.atan2(-dz, dx);
          if (rnd() < 0.22) continue; // empty lot
          const pts = footprint(x, z, w + 3, d + 3, angle);
          if (pts.some(([px, pz]) => !insideFence(px, pz) || inSurveyedLot(px, pz) || inAnyArea(px, pz))) continue;
          if (pts.some(([px, pz]) => {
            const r = nearestRoad(px, pz);
            return r && r.d < r.road.w / 2 + 3;
          })) continue;
          if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < (h.r + Math.hypot(w, d) / 2) * 0.85)) continue;
          addHouse(x, z, w, d, angle);
        }
      }
      walked += len;
    }
  }
}

function hipRoof() {
  const b = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5]];
  const r = [[-0.22, 1, 0], [0.22, 1, 0]];
  const faces = [
    [b[3], b[2], r[1]], [b[3], r[1], r[0]],
    [b[1], b[0], r[0]], [b[1], r[0], r[1]],
    [b[2], b[1], r[1]], [b[0], b[3], r[0]],
  ];
  // Planar slope UVs so terracotta barrel-tile courses run cleanly down every roof slope
  const uvs = [
    [0, 0, 4, 0, 3.1, 2], [0, 0, 3.1, 2, 0.9, 2],
    [0, 0, 4, 0, 3.1, 2], [0, 0, 3.1, 2, 0.9, 2],
    [0, 0, 2.5, 0, 1.25, 2], [0, 0, 2.5, 0, 1.25, 2],
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(2), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.flat(), 2));
  geo.computeVertexNormals();
  return geo;
}

function makeHouseTextures() {
  // Fine Mediterranean plaster stucco with subtle vertical AO under eaves & plinth
  const stucco = drawnMaterial(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#dcd8d1');
    g.addColorStop(0.14, '#f7f5f1');
    g.addColorStop(0.88, '#f0ece6');
    g.addColorStop(1, '#cfc8be');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) {
      const px = (i * 89) % w;
      const py = (i * 151) % h;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.14)' : 'rgba(90,78,65,0.065)';
      ctx.fillRect(px, py, 5, 3);
    }
  }, { material: { roughness: 0.9 } });

  // Spanish terracotta barrel-tile roof texture (greyscale-tinted so per-instance roof colors shine!)
  const roofTile = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cfcfcf';
    ctx.fillRect(0, 0, w, h);
    const cols = 12;
    const rows = 8;
    const cw = w / cols;
    const rh = h / rows;
    for (let c = 0; c < cols; c++) {
      const grad = ctx.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
      grad.addColorStop(0, '#8f8f8f');
      grad.addColorStop(0.32, '#efefef');
      grad.addColorStop(0.68, '#d4d4d4');
      grad.addColorStop(1, '#7a7a7a');
      ctx.fillStyle = grad;
      ctx.fillRect(c * cw, 0, cw, h);
    }
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(0, y, w, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(0, y + 3, w, 2);
    }
  }, { material: { roughness: 0.82 } });

  // Modern dark-bronze multi-pane window with subtle golden-hour sky reflection & warm interior hint
  const windowMat = drawnMaterial(256, 192, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#364a60');
    g.addColorStop(0.42, '#5a6e7d');
    g.addColorStop(0.68, '#b58d5e');
    g.addColorStop(1, '#6f4e32');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Warm interior soft drape & light accent
    const warm = ctx.createRadialGradient(w * 0.5, h * 0.62, 6, w * 0.5, h * 0.62, w * 0.48);
    warm.addColorStop(0, 'rgba(255, 224, 160, 0.58)');
    warm.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, w, h);
    // Subtle diagonal glass highlight
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w * 0.42, 0); ctx.lineTo(w * 0.16, h); ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    // Crisp bronze outer frame & mullions
    ctx.strokeStyle = '#2a2623';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h * 0.58); ctx.lineTo(w, h * 0.58);
    ctx.stroke();
  }, {
    material: {
      roughness: 0.16,
      metalness: 0.25,
      emissive: new THREE.Color(0x52391d),
      emissiveIntensity: 0.35,
    },
  });
  windowMat.map.wrapS = windowMat.map.wrapT = THREE.ClampToEdgeWrapping;
  windowMat.map.repeat.set(1, 1);

  // Contemporary cedar-slatted sectional garage door
  const garageMat = drawnMaterial(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#5c412d';
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 12; r++) {
      const y = (r * h) / 12;
      const sh = (r % 3) * 6;
      ctx.fillStyle = `rgb(${98 + sh},${71 + sh},${50 + sh})`;
      ctx.fillRect(6, y + 1, w - 12, h / 12 - 2);
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(6, y + h / 12 - 2, w - 12, 2);
    }
    ctx.strokeStyle = '#2d2824';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
  }, { material: { roughness: 0.72 } });
  garageMat.map.wrapS = garageMat.map.wrapT = THREE.ClampToEdgeWrapping;
  garageMat.map.repeat.set(1, 1);

  // Warm recessed entry doorway
  const entryMat = drawnMaterial(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2e2621';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#6c472c';
    ctx.fillRect(16, 16, w - 32, h - 20);
    // Frosted sidelight strip
    ctx.fillStyle = '#f2cc8f';
    ctx.fillRect(w - 28, 22, 10, h - 34);
    ctx.strokeStyle = '#3b2516';
    ctx.lineWidth = 4;
    for (let y = 52; y < h - 30; y += 44) {
      ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(w - 34, y); ctx.stroke();
    }
  }, { material: { roughness: 0.65 } });
  entryMat.map.wrapS = entryMat.map.wrapT = THREE.ClampToEdgeWrapping;
  entryMat.map.repeat.set(1, 1);

  return {
    stucco,
    roofTile,
    windowMat,
    garageMat,
    entryMat,
    plinth: colorMat(0x7d766d, 0.94),
    trim: colorMat(0xebe4d8, 0.84),
    bronze: colorMat(0x2a2724, 0.45, 0.55),
    sconce: new THREE.MeshStandardMaterial({
      color: 0xffecc0, emissive: new THREE.Color(0xffbe66), emissiveIntensity: 1.4, roughness: 0.25,
    }),
  };
}

function instanced(scene, geo, mat, count, castShadow = true) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function buildHouses(scene) {
  placeHouses();
  const hm = makeHouseTextures();
  const n = houses.length;
  const box = new THREE.BoxGeometry(1, 1, 1);

  const walls = instanced(scene, box, hm.stucco, n);
  const plinths = instanced(scene, box, hm.plinth, n);
  const fascias = instanced(scene, box, hm.trim, n * 2);
  const roofs = instanced(scene, hipRoof(), hm.roofTile, n);
  const windows = instanced(scene, box, hm.windowMat, n * 14, false);
  const garages = instanced(scene, box, hm.garageMat, n, false);
  const entries = instanced(scene, box, hm.entryMat, n, false);
  const canopies = instanced(scene, box, hm.bronze, n * 3);
  const sconces = instanced(scene, box, hm.sconce, n, false);

  const o = new THREE.Object3D();
  const color = new THREE.Color();
  let wi = 0;
  let fi = 0;
  let ci = 0;

  const placeRel = (h, lx, ly, lz, sx, sy, sz, rotExtra = 0) => {
    const c = Math.cos(h.angle);
    const s = Math.sin(h.angle);
    o.position.set(h.x + lx * c + lz * s, G + ly, h.z - lx * s + lz * c);
    o.rotation.set(0, h.angle + rotExtra, 0);
    o.scale.set(sx, sy, sz);
    o.updateMatrix();
  };

  houses.forEach((h, i) => {
    // 1. Textured stucco body + stone foundation plinth
    placeRel(h, 0, h.h / 2, 0, h.w, h.h, h.d);
    walls.setMatrixAt(i, o.matrix);
    walls.setColorAt(i, color.setHex(h.wall));

    placeRel(h, 0, 0.28, 0, h.w + 0.22, 0.56, h.d + 0.22);
    plinths.setMatrixAt(i, o.matrix);

    // 2. Crisp overhanging soffit fascia band & Spanish terracotta barrel-tile hip roof
    placeRel(h, 0, h.h - 0.08, 0, h.w + 1.35, 0.22, h.d + 1.35);
    fascias.setMatrixAt(fi++, o.matrix);

    placeRel(h, 0, h.h + 0.02, 0, h.w + 1.48, 1.65 + h.d * 0.095, h.d + 1.48);
    roofs.setMatrixAt(i, o.matrix);
    roofs.setColorAt(i, color.setHex(h.roof));

    const fz = (h.d / 2 + 0.04) * h.front;
    // 3. Modern wood-slatted garage door on one front bay + recessed entry door & portico canopy
    const sideSign = (Math.abs(Math.round(h.x * 5 + h.z * 3)) % 2 ? 1 : -1);
    const garageX = sideSign * Math.min(h.w * 0.26, 4.4);
    const entryX = -sideSign * Math.min(h.w * 0.14, 2.2);
    const gW = Math.min(4.8, h.w * 0.34);

    placeRel(h, garageX, 1.28, fz, gW, 2.38, 0.14);
    garages.setMatrixAt(i, o.matrix);

    placeRel(h, entryX, 1.24, fz, 1.45, 2.32, 0.14);
    entries.setMatrixAt(i, o.matrix);

    // Sleek cantilevered architectural entry canopy + warm porch sconce
    placeRel(h, entryX, 2.52, (h.d / 2 + 0.72) * h.front, 2.35, 0.14, 1.45);
    canopies.setMatrixAt(ci++, o.matrix);
    placeRel(h, entryX + 0.92 * -sideSign, 1.98, (h.d / 2 + 0.14) * h.front, 0.16, 0.34, 0.14);
    sconces.setMatrixAt(i, o.matrix);

    // 4. Distinct multi-pane front & side windows
    // Ground-floor living window opposite the garage
    const winX = -sideSign * Math.min(h.w * 0.34, 5.2);
    if (Math.abs(winX - entryX) > 1.7) {
      placeRel(h, winX, 1.65, fz, Math.min(2.8, h.w * 0.2), 1.42, 0.14);
      windows.setMatrixAt(wi++, o.matrix);
    }

    // Two-story residences get a sleek second-floor balcony slab, bronze railing & 3 balanced upper windows
    if (h.h > 5) {
      placeRel(h, 0, 3.15, (h.d / 2 + 0.65) * h.front, h.w * 0.56, 0.18, 1.35);
      fascias.setMatrixAt(fi++, o.matrix);
      placeRel(h, 0, 4.05, (h.d / 2 + 1.26) * h.front, h.w * 0.56, 0.08, 0.08);
      canopies.setMatrixAt(ci++, o.matrix);
      for (const ux of [-h.w * 0.32, 0, h.w * 0.32]) {
        placeRel(h, ux, 4.55, fz, Math.min(2.6, h.w * 0.21), 1.55, 0.14);
        windows.setMatrixAt(wi++, o.matrix);
      }
    }

    // Side & rear elevation windows so houses look finished from every angle
    for (const sx of [-1, 1]) {
      const wx = sx * (h.w / 2 + 0.04);
      placeRel(h, wx, 1.68, 0, Math.min(2.2, h.d * 0.26), 1.32, 0.14, Math.PI / 2);
      windows.setMatrixAt(wi++, o.matrix);
      if (h.h > 5) {
        placeRel(h, wx, 4.55, 0, Math.min(2.2, h.d * 0.26), 1.32, 0.14, Math.PI / 2);
        windows.setMatrixAt(wi++, o.matrix);
      }
    }
    const bz = -(h.d / 2 + 0.04) * h.front;
    for (const bx of [-h.w * 0.24, h.w * 0.24]) {
      placeRel(h, bx, 1.68, bz, Math.min(2.6, h.w * 0.22), 1.38, 0.14);
      windows.setMatrixAt(wi++, o.matrix);
      if (h.h > 5) {
        placeRel(h, bx, 4.55, bz, Math.min(2.6, h.w * 0.22), 1.48, 0.14);
        windows.setMatrixAt(wi++, o.matrix);
      }
    }
  });

  windows.count = wi;
  fascias.count = fi;
  canopies.count = ci;
  return hm;
}

// ---- Trees -------------------------------------------------------------------------------
function buildTrees(scene) {
  const trees = [];
  const nearHome = (x, z) => x > -16 && x < 19 && z > -29 && z < 23;
  const plant = (x, z, h = 6 + rnd() * 5) => {
    if (nearHome(x, z) || !insideFence(x, z) || solidAt(x, z, 2, G, G + 3)) return;
    const r = nearestRoad(x, z);
    if (r && r.d < r.road.w / 2 + 2.5) return;
    trees.push({ x, z, h, r: h * (0.28 + rnd() * 0.1) });
    addObb(x, z, 0.3, 0.3, 0, G, G + 2.5);
  };
  // Garden trees behind and beside each house
  for (const h of houses) {
    const back = -(h.d / 2 + 3 + rnd() * 4) * h.front;
    const side = (rnd() - 0.5) * h.w * 1.3;
    plant(h.x + Math.sin(h.angle) * back + Math.cos(h.angle) * side, h.z + Math.cos(h.angle) * back - Math.sin(h.angle) * side);
    if (rnd() < 0.5) {
      const s2 = (h.w / 2 + 2.5) * (rnd() < 0.5 ? 1 : -1);
      plant(h.x + Math.cos(h.angle) * s2, h.z - Math.sin(h.angle) * s2, 5 + rnd() * 3);
    }
  }
  // Woodland, parks and the rough around the golf holes
  const density = { wood: 260, park: 320, golf: 900 }; // square metres per tree
  for (const a of AREAS) {
    if (!density[a.kind]) continue;
    const xs = a.pts.map((p) => p[0]);
    const zs = a.pts.map((p) => p[1]);
    const x0 = Math.min(...xs);
    const z0 = Math.min(...zs);
    const w = Math.max(...xs) - x0;
    const d = Math.max(...zs) - z0;
    for (let n = Math.min(1800, (w * d) / density[a.kind]); n > 0; n--) {
      const x = x0 + rnd() * w;
      const z = z0 + rnd() * d;
      if (pointInPolygon(x, z, a.pts)) plant(x, z, a.kind === 'wood' ? 8 + rnd() * 7 : undefined);
    }
  }

  buildInstancedForest(scene, trees, G, rnd);
  return trees.length;
}

// ---- The lot's own edges -------------------------------------------------------------------
// The lot is not square to the house, so its side walls and rear hedge are turned boxes.
function edge(scene, [ax, az], [bx, bz], inset, thick, height, mat) {
  const len = Math.hypot(bx - ax, bz - az);
  const angle = Math.atan2(-(bz - az), bx - ax);
  // Shift toward the lot's interior, which lies to the right of each edge as the lot is listed
  const cx = (ax + bx) / 2 + ((bz - az) / len) * inset;
  const cz = (az + bz) / 2 - ((bx - ax) / len) * inset;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, height, thick), mat);
  mesh.position.set(cx, G + height / 2, cz);
  mesh.rotation.y = angle;
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  addObb(cx, cz, len / 2, thick / 2, angle, G, G + height);
}

function buildLotEdges(scene) {
  const [frontL, frontR, rearR, rearL] = LOT;
  const along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  edge(scene, along(frontR, rearR, 0.06), rearR, 0.1, 0.16, 1.9, M.stucco); // carport-side party wall
  edge(scene, rearL, along(rearL, frontL, 0.88), 0.1, 0.16, 1.9, M.stucco); // far-side party wall
  edge(scene, rearR, rearL, 0.4, 0.7, 1.6, M.plantDark); // rear hedge
}

/** One driveway bay per stand-in house, between the front wall and the street. */
export function driveways() {
  const spots = [];
  for (const h of houses) {
    const drive = (h.d / 2 + 4.6) * h.front;
    const k = Math.abs(Math.round(h.x * 5 + h.z * 3));
    const side = (k % 2 ? 1 : -1) * Math.min(h.w * 0.28, 5);
    const x = h.x + Math.sin(h.angle) * drive + Math.cos(h.angle) * side;
    const z = h.z + Math.cos(h.angle) * drive - Math.sin(h.angle) * side;
    if (pointInPolygon(x, z, LOT)) continue; // the house's own drive already has its cars
    if (!insideFence(x, z) || Math.hypot(x - 6, z - 12) < 20) continue;
    const road = nearestRoad(x, z);
    if (road && road.d < road.road.w / 2 + 1.4) continue;
    const heading = Math.atan2(h.front * Math.cos(h.angle), -h.front * Math.sin(h.angle));
    spots.push({ x, z, heading });
  }
  return spots;
}

export function buildWorld(scene) {
  buildRoads(scene);
  buildAreas(scene);
  buildFence(scene);
  buildLotEdges(scene);
  const houseMats = buildHouses(scene);
  const trees = buildTrees(scene);
  const christmas = buildChristmasVillage(scene);
  const chinatown = buildChinatown(scene);
  buildCoast(scene);
  const setNight = (on) => {
    houseMats.windowMat.emissive.setHex(on ? 0xffbe66 : 0x52391d);
    houseMats.windowMat.emissiveIntensity = on ? 1.35 : 0.35;
    houseMats.sconce.emissiveIntensity = on ? 2.8 : 1.4;
    christmas.setNight(on);
    chinatown.setNight(on);
  };
  return { houses: houses.length, trees, roads: ROADS.length, christmas, chinatown, setNight };
}

export const attribution = map.attribution;
