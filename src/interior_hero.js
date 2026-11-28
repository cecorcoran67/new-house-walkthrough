import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M, drawnMaterial } from './materials.js';
import { box, deco, cylinder, addCollider, downlight, ledStrip } from './builder.js';

// Photorealistic sculpted interior furniture, cabinetry, appliances, lighting, botanicals,
// and baked soft ambient-occlusion contact shadows for the Living Room, Dining Area, and Kitchen.

const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);

const IM = {
  brass: std({ color: 0xc9a86a, roughness: 0.24, metalness: 0.92 }),
  bronze: std({ color: 0x3b3129, roughness: 0.34, metalness: 0.80 }),
  matteBlack: std({ color: 0x16171a, roughness: 0.42, metalness: 0.35 }),
  reveal: std({ color: 0x110c09, roughness: 0.92, metalness: 0.0 }),
  travertine: phys({ color: 0xe6ddd0, roughness: 0.52, metalness: 0.02, clearcoat: 0.12 }),
  stoneware: phys({ color: 0xf0ebe2, roughness: 0.32, clearcoat: 0.25 }),
  stonewareSand: phys({ color: 0xd9cfc0, roughness: 0.42, clearcoat: 0.15 }),
  stonewareCharcoal: phys({ color: 0x2d2e32, roughness: 0.38, clearcoat: 0.2 }),
  terracotta: std({ color: 0xb66343, roughness: 0.82 }),
  pillowTerra: std({ color: 0x9c573c, roughness: 0.92 }),
  pillowOat: std({ color: 0xe8dfd2, roughness: 0.94 }),
  pillowCharcoal: std({ color: 0x3a3b40, roughness: 0.92 }),
  pillowOlive: std({ color: 0x5c644c, roughness: 0.90 }),
  throwBlanket: std({ color: 0xd9cbb8, roughness: 0.95 }),
  linenMat: std({ color: 0xc7bba9, roughness: 0.94 }),
  napkin: std({ color: 0xf2ece2, roughness: 0.92 }),
  satinSteel: phys({ color: 0xcbd0d6, roughness: 0.22, metalness: 0.94, clearcoat: 0.18 }),
  darkSteelBrushed: phys({ color: 0x25282d, roughness: 0.32, metalness: 0.84 }),
  ovenGlass: phys({ color: 0x0a0c10, roughness: 0.06, metalness: 0.25, clearcoat: 1.0, clearcoatRoughness: 0.04, transparent: true, opacity: 0.72 }),
  wineGlass: phys({ color: 0x12171e, roughness: 0.05, metalness: 0.12, transparent: true, opacity: 0.42, depthWrite: false }),
  crystal: phys({ color: 0xf4f9fc, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.28, clearcoat: 1.0, clearcoatRoughness: 0.02, side: THREE.DoubleSide, depthWrite: false }),
  smokedGlass: phys({ color: 0x3b3530, roughness: 0.08, metalness: 0.08, transparent: true, opacity: 0.46, clearcoat: 0.9, side: THREE.DoubleSide, depthWrite: false }),
  amberGlass: phys({ color: 0xc97b2b, roughness: 0.10, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false }),
  castIron: phys({ color: 0x202226, roughness: 0.56, metalness: 0.48 }),
  soil: std({ color: 0x261d16, roughness: 0.98 }),
  leafA: phys({ color: 0x2f5a2c, roughness: 0.44, clearcoat: 0.22, clearcoatRoughness: 0.35, side: THREE.DoubleSide }),
  leafB: phys({ color: 0x3e6e36, roughness: 0.42, clearcoat: 0.20, clearcoatRoughness: 0.35, side: THREE.DoubleSide }),
  leafC: phys({ color: 0x517d44, roughness: 0.46, clearcoat: 0.16, clearcoatRoughness: 0.4, side: THREE.DoubleSide }),
  stem: std({ color: 0x4b3828, roughness: 0.88 }),
  orange: phys({ color: 0xd96b1f, roughness: 0.48, clearcoat: 0.25 }),
  lemon: phys({ color: 0xe5c438, roughness: 0.46, clearcoat: 0.25 }),
  apple: phys({ color: 0x7da33b, roughness: 0.32, clearcoat: 0.45 }),
  coffeeBean: std({ color: 0x2c1a11, roughness: 0.65 }),
  wineBottle: phys({ color: 0x162a18, roughness: 0.12, clearcoat: 0.8 }),
  warmGlow: std({ color: 0xfff0d4, emissive: 0xffc680, emissiveIntensity: 2.2 }),
  softLed: std({ color: 0xffe8c2, emissive: 0xffb96e, emissiveIntensity: 1.55 }),
  candleFlame: std({ color: 0xffe6a3, emissive: 0xff9b30, emissiveIntensity: 3.5 }),
  oliveOil: phys({ color: 0x7b7f2b, roughness: 0.12, transparent: true, opacity: 0.82 }),
};

// Shared soft ambient-occlusion contact shadow texture
const shadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  g.addColorStop(0, 'rgba(18,14,10,0.44)');
  g.addColorStop(0.55, 'rgba(18,14,10,0.22)');
  g.addColorStop(0.85, 'rgba(18,14,10,0.06)');
  g.addColorStop(1, 'rgba(18,14,10,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  return t;
})();

function contactShadow(parent, cx, cz, w, d, opacity = 0.72, y = 0.008) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      map: shadowTex, transparent: true, opacity, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(cx, y, cz);
  parent.add(m);
  return m;
}

const addMesh = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = cast && !mat.transparent;
  m.receiveShadow = true;
  parent.add(m);
  return m;
};

/** Beveled rounded box centered at origin — replaces hard 90-degree CG bricks! */
function roundedBoxGeo(w, h, d, r = 0.025, segs = 3) {
  const rr = Math.min(r, w * 0.42, h * 0.42, d * 0.42);
  const iw = Math.max(0.002, w - 2 * rr);
  const ih = Math.max(0.002, h - 2 * rr);
  const id = Math.max(0.002, d - 2 * rr);
  const s = new THREE.Shape();
  s.moveTo(-iw / 2, -ih / 2);
  s.lineTo(iw / 2, -ih / 2);
  s.lineTo(iw / 2, ih / 2);
  s.lineTo(-iw / 2, ih / 2);
  s.closePath();
  let geo = new THREE.ExtrudeGeometry(s, {
    depth: id,
    bevelEnabled: true,
    bevelThickness: rr,
    bevelSize: rr,
    bevelSegments: segs,
    curveSegments: 6,
  });
  geo.translate(0, 0, -id / 2);
  // Planar world-scale UVs so PBR wool/walnut/marble maps tile cleanly on rounded cushions
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, z, y);
    else if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, x, z);
    else uv.setXY(i, x, y);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Organic plump throw pillow geometry (puffed cushion with subtly pinched corners). */
function makePillowGeo(w = 0.44, h = 0.42, t = 0.14) {
  const geo = new THREE.SphereGeometry(0.5, 16, 12);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * 2;
    let y = p.getY(i) * 2;
    let z = p.getZ(i) * 2;
    // Square out the sphere in XY while keeping plumpness in Z
    const sx = Math.sign(x) * Math.pow(Math.abs(x), 0.72);
    const sy = Math.sign(y) * Math.pow(Math.abs(y), 0.72);
    const edge = Math.min(1, Math.hypot(sx, sy));
    const puff = 1 - 0.35 * edge * edge;
    p.setXYZ(i, sx * (w / 2), sy * (h / 2), z * (t / 2) * puff);
  }
  geo.computeVertexNormals();
  return geo;
}

const PILLOW_GEO = makePillowGeo(0.44, 0.42, 0.14);

const DIR_YAW = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 };

// ============================================================================
// SCULPTED PLUSH CHANNEL-TUFTED SOFA & ACCENT ARMCHAIR
// ============================================================================
function heroSofa(parent, x, z, dir, len, mat, { depth = 0.98, pillows = [], blanket = false } = {}) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = DIR_YAW[dir];

  // Grounding contact shadow underneath
  const alongX = dir === 'n' || dir === 's';
  contactShadow(parent, x, z, (alongX ? len : depth) + 0.35, (alongX ? depth : len) + 0.35, 0.68, 0.015);

  // Recessed walnut plinth base + 4 tapered walnut legs with brushed-brass ferrules
  addMesh(g, roundedBoxGeo(len - 0.12, 0.055, depth - 0.12, 0.012, 2), M.walnut, 0, 0.105, 0);
  const lx = len / 2 - 0.14;
  const lz = depth / 2 - 0.14;
  for (const sx of [-lx, lx]) {
    for (const sz of [-lz, lz]) {
      addMesh(g, new THREE.CylinderGeometry(0.022, 0.015, 0.10, 10), M.walnut, sx, 0.05, sz);
      addMesh(g, new THREE.CylinderGeometry(0.016, 0.015, 0.024, 10), IM.brass, sx, 0.012, sz);
    }
  }

  // Softly upholstered base apron deck
  addMesh(g, roundedBoxGeo(len, 0.27, depth, 0.045, 4), mat, 0, 0.255, 0);

  // Softly rounded track arms (left & right)
  const armW = 0.20;
  for (const side of [-1, 1]) {
    addMesh(g, roundedBoxGeo(armW, 0.34, depth - 0.02, 0.055, 4), mat, side * (len / 2 - armW / 2), 0.51, 0);
  }

  // Outer smooth back shell (so the back looks sleek from dining/kitchen!)
  addMesh(g, roundedBoxGeo(len - 0.02, 0.50, 0.12, 0.04, 3), mat, 0, 0.61, -depth / 2 + 0.06);

  // Plush sculpted channel-tufted backrest cushions (gently reclined, deeply rounded ribs!)
  const innerW = len - 2 * armW;
  const backRibs = Math.max(4, Math.round(len / 0.26));
  const ribW = (len - 0.06) / backRibs;
  const backGeo = roundedBoxGeo(ribW - 0.010, 0.49, 0.20, 0.052, 4);
  for (let i = 0; i < backRibs; i++) {
    const rx = -len / 2 + 0.03 + (i + 0.5) * ribW;
    addMesh(g, backGeo, mat, rx, 0.625, -depth / 2 + 0.155, -0.14, 0, 0);
  }

  // Deep pillowed channel seat cushions
  const seatCount = Math.max(2, Math.round(innerW / 0.62));
  const sw = (innerW - 0.02) / seatCount;
  const seatD = depth - 0.23;
  const seatGeo = roundedBoxGeo(sw - 0.014, 0.175, seatD, 0.055, 4);
  for (let i = 0; i < seatCount; i++) {
    const sx = -innerW / 2 + 0.01 + (i + 0.5) * sw;
    addMesh(g, seatGeo, mat, sx, 0.445, 0.085);
  }

  // Plump styled throw pillows nestled naturally in the corners
  for (const [px, py, pz, ry, rx, rz, pMat] of pillows) {
    addMesh(g, PILLOW_GEO, pMat, px, py, pz, rx, ry, rz);
  }

  // Optional draped woven throw blanket casually folded cleanly over the left arm & seat
  if (blanket) {
    const pts = [
      new THREE.Vector3(-len / 2 - 0.024, 0.34, 0.14),
      new THREE.Vector3(-len / 2 - 0.022, 0.62, 0.14),
      new THREE.Vector3(-len / 2 + 0.09, 0.702, 0.14),
      new THREE.Vector3(-len / 2 + 0.215, 0.655, 0.15),
      new THREE.Vector3(-len / 2 + 0.25, 0.548, 0.18),
      new THREE.Vector3(-len / 2 + 0.44, 0.546, 0.24),
    ];
    const bw = 0.46;
    const curve = new THREE.CatmullRomCurve3(pts);
    const sampled = curve.getPoints(22);
    const positions = [];
    const indices = [];
    for (let i = 0; i < sampled.length; i++) {
      const p = sampled[i];
      const wave = Math.sin(i * 0.65) * 0.008;
      positions.push(p.x, p.y, p.z - bw / 2 + wave);
      positions.push(p.x, p.y, p.z + bw / 2 - wave);
    }
    for (let i = 0; i < sampled.length - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    bGeo.setIndex(indices);
    bGeo.computeVertexNormals();
    const bMat = IM.throwBlanket.clone();
    bMat.side = THREE.DoubleSide;
    addMesh(g, bGeo, bMat);
  }

  parent.add(g);
  addCollider(
    x - (alongX ? len / 2 : depth / 2), 0, z - (alongX ? depth / 2 : len / 2),
    x + (alongX ? len / 2 : depth / 2), 0.85, z + (alongX ? depth / 2 : len / 2),
  );
}

// ============================================================================
// REAL SCULPTED BOTANICAL TREES & PLANTS (Curved Trunks + Organic Broad Leaves)
// ============================================================================
function makeLeafGeo(len = 0.22, wid = 0.11, curl = 0.03) {
  const geo = new THREE.BufferGeometry();
  const pos = [];
  const idx = [];
  const segs = 6;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = Math.sin(t * Math.PI) * wid * (0.8 + 0.35 * Math.sin(t * Math.PI * 0.7));
    const y = -curl * t * t;
    const z = t * len;
    const midLift = 0.012 * Math.sin(t * Math.PI);
    pos.push(-w, y + midLift, z, 0, y, z, w, y + midLift, z);
  }
  for (let i = 0; i < segs; i++) {
    const r = i * 3;
    idx.push(r, r + 1, r + 4, r, r + 4, r + 3);
    idx.push(r + 1, r + 2, r + 5, r + 1, r + 5, r + 4);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const LEAF_LARGE = makeLeafGeo(0.24, 0.115, 0.04);
const LEAF_MED = makeLeafGeo(0.16, 0.075, 0.025);
const LEAF_SMALL = makeLeafGeo(0.085, 0.038, 0.012);

/** Sculpted architectural indoor fiddle-leaf fig / olive tree in a fluted limestone planter. */
function heroIndoorTree(parent, x, y, z, height = 1.85, potMat = IM.travertine) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (y < 0.05) contactShadow(parent, x, z, 0.72, 0.72, 0.55, 0.009);

  // Fluted tapered travertine planter pot
  const potH = height * 0.24;
  const potR = height * 0.12;
  addMesh(g, new THREE.CylinderGeometry(potR, potR * 0.78, potH, 22), potMat, 0, potH / 2, 0);
  for (let f = 0; f < 16; f++) {
    const a = (f / 16) * Math.PI * 2;
    addMesh(g, new THREE.CylinderGeometry(0.010, 0.008, potH * 0.94, 6), potMat,
      Math.cos(a) * (potR * 0.92), potH / 2, Math.sin(a) * (potR * 0.92));
  }
  // Rim lip + dark potting soil bed
  addMesh(g, new THREE.TorusGeometry(potR * 0.96, 0.012, 8, 22), potMat, 0, potH - 0.005, 0, Math.PI / 2, 0, 0);
  addMesh(g, new THREE.CylinderGeometry(potR * 0.90, potR * 0.90, 0.02, 18), IM.soil, 0, potH - 0.025, 0);

  // 3 graceful curving woody trunks/stems branching upward
  const leafMats = [IM.leafA, IM.leafB, IM.leafC];
  const branches = [
    [[0, potH - 0.02, 0], [0.05, potH + height * 0.26, 0.03], [-0.02, potH + height * 0.55, 0.08], [0.06, height * 0.94, 0.04]],
    [[0, potH - 0.02, 0], [-0.06, potH + height * 0.22, -0.04], [-0.14, potH + height * 0.48, -0.09], [-0.18, height * 0.82, -0.11]],
    [[0, potH - 0.02, 0], [0.03, potH + height * 0.24, -0.05], [0.15, potH + height * 0.45, -0.10], [0.22, height * 0.76, -0.06]],
  ];
  let seed = 31;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const leafGeo = height > 1.2 ? LEAF_LARGE : height > 0.65 ? LEAF_MED : LEAF_SMALL;

  branches.forEach((pts, bi) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    addMesh(g, new THREE.TubeGeometry(curve, 14, 0.014 - bi * 0.002, 7, false), IM.stem);
    const leavesOnBranch = height > 1.2 ? 15 : 9;
    for (let i = 0; i < leavesOnBranch; i++) {
      const t = 0.36 + (i / leavesOnBranch) * 0.64;
      const p = curve.getPoint(t);
      const a = i * 2.399 + bi * 2.1; // golden angle phyllotaxis!
      const tilt = 0.25 + rnd() * 0.55;
      const sc = (0.75 + rnd() * 0.55) * (height > 1.2 ? 1.0 : 0.88);
      const lm = addMesh(g, leafGeo, leafMats[(i + bi) % 3], p.x, p.y, p.z, tilt, a, (rnd() - 0.5) * 0.35);
      lm.scale.setScalar(sc);
    }
  });

  parent.add(g);
  if (y < 0.05) addCollider(x - potR, y, z - potR, x + potR, y + 1.2, z + potR);
}

/** Compact ceramic vase with sculptural organic leafy branches (for console, dining, island). */
function heroVaseArrangement(parent, x, y, z, scale = 1, vaseMat = IM.stoneware) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const pts = [
    new THREE.Vector2(0.055 * scale, 0),
    new THREE.Vector2(0.088 * scale, 0.07 * scale),
    new THREE.Vector2(0.080 * scale, 0.16 * scale),
    new THREE.Vector2(0.036 * scale, 0.23 * scale),
    new THREE.Vector2(0.042 * scale, 0.26 * scale),
  ];
  addMesh(g, new THREE.LatheGeometry(pts, 20), vaseMat);

  const leafMats = [IM.leafA, IM.leafB, IM.leafC];
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + 0.3;
    const h = (0.44 + (b % 3) * 0.08) * scale;
    const spread = (0.14 + (b % 2) * 0.06) * scale;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.20 * scale, 0),
      new THREE.Vector3(Math.cos(a) * spread * 0.45, 0.26 * scale + h * 0.45, Math.sin(a) * spread * 0.45),
      new THREE.Vector3(Math.cos(a) * spread, 0.26 * scale + h, Math.sin(a) * spread),
    ]);
    addMesh(g, new THREE.TubeGeometry(curve, 8, 0.004 * scale, 5, false), IM.stem);
    for (let k = 0; k < 5; k++) {
      const p = curve.getPoint(0.35 + k * 0.15);
      const lm = addMesh(g, LEAF_SMALL, leafMats[(b + k) % 3], p.x, p.y, p.z, 0.3 + k * 0.1, a + k * 1.9, 0);
      lm.scale.setScalar(scale * (0.8 + k * 0.08));
    }
  }
  parent.add(g);
}

// ============================================================================
// ARTISAN COFFEE TABLE + STYLING (Books, Travertine Tray, Espresso, Candle)
// ============================================================================
function heroCoffeeTable(parent, x0, z0, x1, z1, h = 0.38) {
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const w = x1 - x0;
  const d = z1 - z0;
  contactShadow(parent, cx, cz, w + 0.26, d + 0.26, 0.62, 0.015);

  // Thick beveled solid walnut slab top
  addMesh(parent, roundedBoxGeo(w, 0.056, d, 0.014, 3), M.walnut, cx, h - 0.028, cz);
  // Sculptural matte-black recessed steel sled legs + cross-stretcher
  const legW = w * 0.72;
  for (const sz of [z0 + 0.14, z1 - 0.14]) {
    addMesh(parent, roundedBoxGeo(legW, 0.036, 0.045, 0.008, 2), IM.matteBlack, cx, 0.02, sz);
    for (const sx of [cx - legW / 2 + 0.022, cx + legW / 2 - 0.022]) {
      addMesh(parent, roundedBoxGeo(0.042, h - 0.056, 0.045, 0.008, 2), IM.matteBlack, sx, (h - 0.056) / 2, sz);
    }
  }
  addMesh(parent, roundedBoxGeo(0.035, 0.032, d - 0.28, 0.006, 2), IM.matteBlack, cx, 0.06, cz);

  // Styled hardcover architecture coffee-table books
  const book1 = drawnMaterial(256, 192, (ctx, bw, bh) => {
    ctx.fillStyle = '#e5ddd0';
    ctx.fillRect(0, 0, bw, bh);
    ctx.fillStyle = '#24211e';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText('TROPICAL', 26, 78);
    ctx.fillText('MODERNISM', 26, 112);
    ctx.fillStyle = '#9c573c';
    ctx.fillRect(26, 134, 96, 6);
  }, { material: { roughness: 0.75 } });
  const book2 = drawnMaterial(256, 192, (ctx, bw, bh) => {
    ctx.fillStyle = '#2a2b2e';
    ctx.fillRect(0, 0, bw, bh);
    ctx.fillStyle = '#e5d8c4';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('ARCHITECTURAL', 22, 84);
    ctx.fillText('LIGHT', 22, 118);
  }, { material: { roughness: 0.72 } });
  addMesh(parent, new THREE.BoxGeometry(0.32, 0.028, 0.24), book2, cx - 0.34, h + 0.014, cz + 0.14, 0, 0.12, 0);
  addMesh(parent, new THREE.BoxGeometry(0.28, 0.024, 0.21), book1, cx - 0.33, h + 0.040, cz + 0.15, 0, -0.08, 0);

  // Honed travertine round serving tray + stoneware espresso cups + glowing amber votive candle
  const tx = cx + 0.26, tz = cz - 0.08;
  addMesh(parent, new THREE.CylinderGeometry(0.22, 0.21, 0.016, 28), IM.travertine, tx, h + 0.008, tz);
  addMesh(parent, new THREE.TorusGeometry(0.212, 0.010, 8, 28), IM.travertine, tx, h + 0.018, tz, Math.PI / 2, 0, 0);
  // Two handmade ceramic espresso cups on saucers
  for (const [ox, oz] of [[-0.07, 0.06], [0.05, 0.09]]) {
    addMesh(parent, new THREE.CylinderGeometry(0.046, 0.032, 0.008, 16), IM.stoneware, tx + ox, h + 0.020, tz + oz);
    addMesh(parent, new THREE.CylinderGeometry(0.032, 0.024, 0.054, 16), IM.stoneware, tx + ox, h + 0.050, tz + oz);
  }
  // Amber glass votive candle with soft glowing wick
  addMesh(parent, new THREE.CylinderGeometry(0.044, 0.040, 0.088, 18), IM.amberGlass, tx + 0.04, h + 0.060, tz - 0.07, 0, 0, 0, false);
  addMesh(parent, new THREE.CylinderGeometry(0.034, 0.034, 0.052, 14), IM.stoneware, tx + 0.04, h + 0.042, tz - 0.07);
  addMesh(parent, new THREE.SphereGeometry(0.013, 10, 8), IM.candleFlame, tx + 0.04, h + 0.078, tz - 0.07, 0, 0, 0, false);

  // Sculptural ceramic bowl on front-left
  const bowlPts = [
    new THREE.Vector2(0.05, 0), new THREE.Vector2(0.11, 0.03),
    new THREE.Vector2(0.13, 0.075), new THREE.Vector2(0.118, 0.078), new THREE.Vector2(0.04, 0.018),
  ];
  addMesh(parent, new THREE.LatheGeometry(bowlPts, 22), IM.stonewareCharcoal, cx - 0.14, h, cz - 0.22);

  addCollider(x0, 0, z0, x1, h, z1);
}

// ============================================================================
// FLOATING FLUTED WALNUT MEDIA CONSOLE + OLED TV WITH GALLERY ARTWORK
// ============================================================================
function heroMediaWall(parent) {
  // Floating fluted walnut console (x = -3.48..-3.02, z = -6.2..-3.0, y = 0.28..0.63)
  box(parent, -3.48, 0.28, -6.2, -3.03, 0.61, -3.0, M.walnut);
  // Crisp honed dark stone top cap with micro-overhang
  addMesh(parent, roundedBoxGeo(0.49, 0.036, 3.22, 0.008, 2), IM.stonewareCharcoal, -3.24, 0.628, -4.60);
  // 5 vertical drawer bays with crisp recessed shadow-gap reveals + subtle recessed fluted slats
  for (let i = 0; i <= 5; i++) {
    const gz = -6.2 + i * (3.2 / 5);
    deco(parent, -3.032, 0.285, gz - 0.006, -3.016, 0.608, gz + 0.006, IM.reveal);
  }
  // Subtle horizontal black finger-pull shadow groove under top slab
  deco(parent, -3.035, 0.592, -6.19, -3.016, 0.612, -3.01, IM.reveal);
  // Warm recessed LED under-glow strip lighting the honed floor under the floating console
  deco(parent, -3.38, 0.268, -6.12, -3.12, 0.280, -3.08, IM.softLed);
  contactShadow(parent, -3.25, -4.6, 0.65, 3.35, 0.58, 0.009);

  // Sleek soundbar centered on console top
  addMesh(parent, roundedBoxGeo(0.11, 0.058, 1.18, 0.014, 3), IM.matteBlack, -3.16, 0.675, -4.70);
  addMesh(parent, new THREE.BoxGeometry(0.006, 0.012, 0.05), IM.warmGlow, -3.103, 0.675, -4.70, 0, 0, 0, false);

  // Sculpted vase arrangement + stacked books on console ends
  heroVaseArrangement(parent, -3.22, 0.646, -3.32, 1.05, IM.travertine);
  addMesh(parent, new THREE.BoxGeometry(0.24, 0.03, 0.30), IM.stonewareSand, -3.22, 0.661, -5.82);
  addMesh(parent, new THREE.SphereGeometry(0.055, 16, 12), IM.brass, -3.22, 0.725, -5.82);

  // Ultra-slim 85" OLED TV (z = -5.75..-3.65, y = 1.24..2.38) with subtle anodized frame & art gallery display
  const tvArt = drawnMaterial(512, 288, (ctx, w, h) => {
    // Serene golden-hour Pacific coastal architectural photograph (ambient OLED Art Mode)
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.64);
    sky.addColorStop(0, '#1d2b3a');
    sky.addColorStop(0.45, '#546478');
    sky.addColorStop(0.78, '#c2926e');
    sky.addColorStop(1, '#efc69c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.64);
    // Glowing low sun reflection
    const sunG = ctx.createRadialGradient(w * 0.58, h * 0.58, 4, w * 0.58, h * 0.58, 110);
    sunG.addColorStop(0, 'rgba(255,244,218,0.95)');
    sunG.addColorStop(0.35, 'rgba(244,186,126,0.45)');
    sunG.addColorStop(1, 'rgba(244,186,126,0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(0, 0, w, h);
    // Distant silhouetted volcanic headlands
    ctx.fillStyle = '#252932';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.64);
    ctx.quadraticCurveTo(w * 0.18, h * 0.48, w * 0.38, h * 0.62);
    ctx.quadraticCurveTo(w * 0.75, h * 0.55, w, h * 0.61);
    ctx.lineTo(w, h * 0.66);
    ctx.lineTo(0, h * 0.66);
    ctx.closePath();
    ctx.fill();
    // Calm reflective ocean shimmer
    const sea = ctx.createLinearGradient(0, h * 0.64, 0, h);
    sea.addColorStop(0, '#4d464a');
    sea.addColorStop(0.4, '#2a303a');
    sea.addColorStop(1, '#141920');
    ctx.fillStyle = sea;
    ctx.fillRect(0, h * 0.64, w, h * 0.36);
    for (let i = 0; i < 42; i++) {
      const ry = h * 0.65 + (i / 42) * h * 0.32;
      const rw = 12 + (i / 42) * 85;
      ctx.fillStyle = `rgba(255,214,162,${0.32 - i * 0.006})`;
      ctx.fillRect(w * 0.58 - rw / 2 + Math.sin(i * 1.7) * 6, ry, rw, 2);
    }
  }, { material: { roughness: 0.08, metalness: 0.15, emissive: 0x30261e, emissiveIntensity: 0.45 } });

  // Wall mount shadow bracket + subtle warm bias backlight panel behind TV
  deco(parent, -3.48, 1.32, -5.65, -3.445, 2.30, -3.75, IM.softLed);
  // Thin anodized dark frame
  deco(parent, -3.455, 1.24, -5.75, -3.42, 2.38, -3.65, IM.matteBlack);
  // Crisp glass OLED display face facing +x
  addMesh(parent, new THREE.BoxGeometry(0.008, 1.10, 2.06), tvArt, -3.416, 1.81, -4.70);
}

// ============================================================================
// SCULPTED CURVED-BACK DINING CHAIR & ARCHITECTURAL DINING TABLE
// ============================================================================
/** Solid beveled curved backrest geometry wrapping cleanly around the -z back of a chair or stool. */
function curvedBackrestGeo(rOuter, rInner, height, halfAngle = Math.PI * 0.36, bevel = 0.014) {
  // Annular arc around -Y; after rotateX(+PI/2), shape -Y maps cleanly to world -Z (chair back)
  const a0 = -Math.PI / 2 - halfAngle;
  const a1 = -Math.PI / 2 + halfAngle;
  const s = new THREE.Shape();
  s.absarc(0, 0, rOuter, a0, a1, false);
  s.absarc(0, 0, rInner, a1, a0, true);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.02, height - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: Math.min(bevel, (rOuter - rInner) * 0.35),
    bevelSegments: 3,
    curveSegments: 22,
  });
  geo.translate(0, 0, -(height - 2 * bevel) / 2);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const DINING_BACK_GEO = curvedBackrestGeo(0.245, 0.200, 0.33, Math.PI * 0.36, 0.016);
const STOOL_BACK_GEO = curvedBackrestGeo(0.220, 0.192, 0.16, Math.PI * 0.34, 0.010);

function heroDiningChair(parent, x, z, dir) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = DIR_YAW[dir];
  contactShadow(parent, x, z, 0.56, 0.56, 0.45, 0.009);

  // 4 tapered splayed walnut legs + slim matte-black cross-brace
  const legs = [
    [-0.20, -0.19, 0.06, 0.06], [0.20, -0.19, -0.06, 0.06],
    [-0.19, 0.19, 0.06, -0.06], [0.19, 0.19, -0.06, -0.06],
  ];
  for (const [lx, lz, rz, rx] of legs) {
    addMesh(g, new THREE.CylinderGeometry(0.016, 0.011, 0.44, 10), M.walnut, lx, 0.215, lz, rx, 0, rz);
  }
  addMesh(g, new THREE.BoxGeometry(0.36, 0.018, 0.018), IM.matteBlack, 0, 0.415, 0);
  addMesh(g, new THREE.BoxGeometry(0.018, 0.018, 0.34), IM.matteBlack, 0, 0.415, 0);

  // Plush rounded bouclé seat pad
  addMesh(g, roundedBoxGeo(0.46, 0.072, 0.44, 0.028, 3), M.fabricCream, 0, 0.46, 0.01);

  // Solid sculpted beveled wrap-around upholstered backrest on the -z rear side!
  addMesh(g, DINING_BACK_GEO, M.fabricCream, 0, 0.72, -0.01);
  // Two graceful walnut rear support posts linking legs to backrest
  for (const sx of [-0.17, 0.17]) {
    addMesh(g, new THREE.CylinderGeometry(0.013, 0.015, 0.34, 8), M.walnut, sx, 0.54, -0.21, -0.08, 0, 0);
  }

  parent.add(g);
  addCollider(x - 0.24, 0, z - 0.24, x + 0.24, 0.88, z + 0.24);
}

/** Stemmed transparent crystal wine glass via LatheGeometry. */
const WINE_GLASS_GEO = new THREE.LatheGeometry([
  new THREE.Vector2(0.032, 0),
  new THREE.Vector2(0.032, 0.004),
  new THREE.Vector2(0.005, 0.008),
  new THREE.Vector2(0.004, 0.095),
  new THREE.Vector2(0.034, 0.125),
  new THREE.Vector2(0.040, 0.165),
  new THREE.Vector2(0.033, 0.205),
], 16);

function placeSetting(parent, x, y, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  // Woven linen placemat
  addMesh(g, roundedBoxGeo(0.42, 0.004, 0.30, 0.002, 1), IM.linenMat, 0, 0.002, 0, 0, 0, 0, false);
  // Layered stoneware dinner plate + salad plate + folded napkin
  addMesh(g, new THREE.CylinderGeometry(0.128, 0.105, 0.014, 24), IM.stoneware, 0, 0.011, 0);
  addMesh(g, new THREE.CylinderGeometry(0.092, 0.075, 0.016, 22), IM.stonewareSand, 0, 0.022, 0);
  addMesh(g, roundedBoxGeo(0.11, 0.014, 0.16, 0.005, 2), IM.napkin, 0, 0.034, 0);
  // Brushed-brass cutlery (fork left, knife right)
  addMesh(g, new THREE.BoxGeometry(0.010, 0.004, 0.16), IM.brass, -0.155, 0.006, 0.01, 0, 0, 0, false);
  addMesh(g, new THREE.BoxGeometry(0.012, 0.004, 0.18), IM.brass, 0.155, 0.006, 0.0, 0, 0, 0, false);
  // Crystal wine glass
  addMesh(g, WINE_GLASS_GEO, IM.crystal, 0.145, 0.004, -0.105, 0, 0, 0, false);
  parent.add(g);
}

function heroDining(parent) {
  // Architectural chamfered solid walnut dining table: x=-2.20..-1.00, z=-1.55..1.35, h=0.76
  const x0 = -2.20, x1 = -1.00, z0 = -1.55, z1 = 1.35, h = 0.76;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  contactShadow(parent, cx, cz, 1.55, 3.25, 0.56, 0.009);

  addMesh(parent, roundedBoxGeo(x1 - x0, 0.058, z1 - z0, 0.012, 3), M.walnut, cx, h - 0.029, cz);
  // Sculptural matte-black architectural trapezoidal steel trestle legs + central stretcher
  for (const lz of [-0.95, 0.75]) {
    addMesh(parent, roundedBoxGeo(0.76, 0.04, 0.08, 0.008, 2), IM.matteBlack, cx, 0.02, lz);
    addMesh(parent, roundedBoxGeo(0.68, 0.04, 0.08, 0.008, 2), IM.matteBlack, cx, h - 0.075, lz);
    addMesh(parent, roundedBoxGeo(0.055, 0.70, 0.08, 0.008, 2), IM.matteBlack, cx - 0.34, 0.36, lz, 0, 0, -0.10);
    addMesh(parent, roundedBoxGeo(0.055, 0.70, 0.08, 0.008, 2), IM.matteBlack, cx + 0.34, 0.36, lz, 0, 0, 0.10);
  }
  addMesh(parent, roundedBoxGeo(0.05, 0.05, 1.72, 0.008, 2), IM.matteBlack, cx, 0.24, cz);
  addCollider(x0, 0, z0, x1, h, z1);

  // 8 sculpted curved-back dining chairs + properly INSET place settings (zero overhang!)
  for (const z of [-1.05, -0.10, 0.85]) {
    heroDiningChair(parent, -2.58, z, 'e');
    heroDiningChair(parent, -0.62, z, 'w');
    placeSetting(parent, -1.96, h, z, Math.PI / 2);
    placeSetting(parent, -1.24, h, z, -Math.PI / 2);
  }
  heroDiningChair(parent, -1.60, -1.88, 's');
  heroDiningChair(parent, -1.60, 1.68, 'n');
  placeSetting(parent, -1.60, h, -1.30, 0);
  placeSetting(parent, -1.60, h, 1.10, Math.PI);

  // Dining centerpiece: sculpted ceramic vessel with branching greenery + 2 glass hurricane candles
  heroVaseArrangement(parent, -1.60, h, -0.10, 1.12, IM.travertine);
  for (const cz2 of [-0.62, 0.42]) {
    addMesh(parent, new THREE.CylinderGeometry(0.072, 0.068, 0.20, 20, 1, true), IM.crystal, -1.60, h + 0.10, cz2, 0, 0, 0, false);
    addMesh(parent, new THREE.CylinderGeometry(0.074, 0.074, 0.012, 20), IM.brass, -1.60, h + 0.006, cz2);
    addMesh(parent, new THREE.CylinderGeometry(0.044, 0.044, 0.12, 16), IM.stoneware, -1.60, h + 0.066, cz2);
    addMesh(parent, new THREE.SphereGeometry(0.014, 10, 8), IM.candleFlame, -1.60, h + 0.138, cz2, 0, 0, 0, false);
  }

  // Sculptural linear matte-black & brushed-brass chandelier suspended above the dining table
  const chY = 2.18;
  addMesh(parent, roundedBoxGeo(0.10, 0.025, 1.40, 0.006, 2), IM.matteBlack, cx, 2.988, cz);
  for (const sz of [-0.65, 0.45]) {
    addMesh(parent, new THREE.CylinderGeometry(0.005, 0.005, 3.0 - chY, 8), IM.matteBlack, cx, (3.0 + chY) / 2, sz);
  }
  addMesh(parent, roundedBoxGeo(0.055, 0.048, 1.75, 0.010, 2), IM.brass, cx, chY, cz);
  addMesh(parent, new THREE.BoxGeometry(0.032, 0.012, 1.68), IM.warmGlow, cx, chY - 0.026, cz, 0, 0, 0, false);
}

// ============================================================================
// SCULPTED KITCHEN STOOL & RIBBED SMOKED-GLASS PENDANT
// ============================================================================
function heroCounterStool(parent, x, z, dir) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = DIR_YAW[dir];
  contactShadow(parent, x, z, 0.48, 0.48, 0.46, 0.009);

  // 4 slender tapered walnut legs
  const pts = [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]];
  for (const [lx, lz] of pts) {
    addMesh(g, new THREE.CylinderGeometry(0.015, 0.011, 0.67, 10), M.walnut, lx, 0.335, lz);
    addMesh(g, new THREE.CylinderGeometry(0.012, 0.011, 0.022, 10), IM.brass, lx, 0.011, lz);
  }
  // Matte-black wrap footrest bars
  addMesh(g, new THREE.BoxGeometry(0.35, 0.014, 0.014), IM.matteBlack, 0, 0.22, 0.17);
  addMesh(g, new THREE.BoxGeometry(0.35, 0.014, 0.014), IM.matteBlack, 0, 0.22, -0.17);
  addMesh(g, new THREE.BoxGeometry(0.014, 0.014, 0.35), IM.matteBlack, -0.17, 0.22, 0);
  addMesh(g, new THREE.BoxGeometry(0.014, 0.014, 0.35), IM.matteBlack, 0.17, 0.22, 0);

  // Sculpted walnut seat pan + plush cream bouclé seat cushion
  addMesh(g, roundedBoxGeo(0.41, 0.028, 0.40, 0.010, 2), M.walnut, 0, 0.675, 0);
  addMesh(g, roundedBoxGeo(0.39, 0.056, 0.38, 0.024, 3), M.fabricCream, 0, 0.715, 0);

  // Solid sculpted curved bentwood walnut backrest wrapping around the -z back
  addMesh(g, STOOL_BACK_GEO, M.walnut, 0, 0.89, -0.01);
  for (const sx of [-0.15, 0.15]) {
    addMesh(g, new THREE.CylinderGeometry(0.012, 0.013, 0.22, 8), M.walnut, sx, 0.78, -0.185, -0.06, 0, 0);
  }

  parent.add(g);
  addCollider(x - 0.20, 0, z - 0.20, x + 0.20, 0.85, z + 0.20);
}

function heroPendant(parent, x, z, ceilingY = 3.0, dropTo = 1.94) {
  // Ceiling rose canopy + slim matte-black braided cord
  addMesh(parent, new THREE.CylinderGeometry(0.048, 0.048, 0.022, 16), IM.matteBlack, x, ceilingY - 0.011, z);
  const cordLen = ceilingY - dropTo - 0.30;
  addMesh(parent, new THREE.CylinderGeometry(0.005, 0.005, cordLen, 8), IM.matteBlack, x, dropTo + 0.30 + cordLen / 2, z);
  // Brushed brass socket collar
  addMesh(parent, new THREE.CylinderGeometry(0.036, 0.042, 0.085, 16), IM.brass, x, dropTo + 0.26, z);
  // Fluted smoked-glass bell cylinder shade
  addMesh(parent, new THREE.CylinderGeometry(0.068, 0.082, 0.24, 20, 1, true), IM.smokedGlass, x, dropTo + 0.11, z, 0, 0, 0, false);
  addMesh(parent, new THREE.TorusGeometry(0.082, 0.004, 6, 20), IM.brass, x, dropTo - 0.01, z, Math.PI / 2, 0, 0);
  // Warm glowing frosted tubular filament bulb inside
  addMesh(parent, new THREE.CylinderGeometry(0.020, 0.020, 0.13, 12), IM.warmGlow, x, dropTo + 0.12, z, 0, 0, 0, false);
}

/** Sculpted gooseneck pull-down kitchen faucet with lever handle. */
function heroFaucet(parent, x, y, z, dir = 'w', mat = IM.matteBlack) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = DIR_YAW[dir];
  // Deck base escutcheon + vertical body + side mixer lever
  addMesh(g, new THREE.CylinderGeometry(0.026, 0.030, 0.024, 14), mat, 0, 0.012, 0);
  addMesh(g, new THREE.CylinderGeometry(0.018, 0.020, 0.16, 12), mat, 0, 0.09, 0);
  addMesh(g, new THREE.CylinderGeometry(0.007, 0.007, 0.085, 8), IM.brass, 0.042, 0.085, 0, 0, 0, -Math.PI / 2 + 0.25);
  // High-arc gooseneck tube curving forward (+z in local frame)
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.15, 0),
    new THREE.Vector3(0, 0.34, 0.01),
    new THREE.Vector3(0, 0.40, 0.10),
    new THREE.Vector3(0, 0.34, 0.19),
    new THREE.Vector3(0, 0.26, 0.20),
  ]);
  addMesh(g, new THREE.TubeGeometry(curve, 18, 0.011, 10, false), mat);
  // Pull-down spray nozzle tip
  addMesh(g, new THREE.CylinderGeometry(0.015, 0.017, 0.05, 12), mat, 0, 0.245, 0.20);
  parent.add(g);
}

/** Real sunken undermount stainless steel sink framed cleanly by 4 marble counter strips. */
function recessedSink(parent, cx0, cz0, cx1, cz1, sx0, sz0, sx1, sz1, yBot, yTop) {
  // 4 surrounding Calacatta marble strips leaving a true open rectangular cutout for the sink!
  deco(parent, cx0, yBot, cz0, sx0, yTop, cz1, M.marble);
  deco(parent, sx1, yBot, cz0, cx1, yTop, cz1, M.marble);
  deco(parent, sx0, yBot, cz0, sx1, yTop, sz0, M.marble);
  deco(parent, sx0, yBot, sz1, sx1, yTop, cz1, M.marble);

  // Recessed brushed stainless steel basin walls + floor + drain strainer (sunk 18cm deep!)
  const depth = 0.18;
  const wallT = 0.014;
  const basinFloor = yTop - depth;
  deco(parent, sx0, basinFloor, sz0, sx1, basinFloor + 0.012, sz1, IM.satinSteel);
  deco(parent, sx0, basinFloor, sz0, sx0 + wallT, yTop - 0.004, sz1, IM.satinSteel);
  deco(parent, sx1 - wallT, basinFloor, sz0, sx1, yTop - 0.004, sz1, IM.satinSteel);
  deco(parent, sx0, basinFloor, sz0, sx1, yTop - 0.004, sz0 + wallT, IM.satinSteel);
  deco(parent, sx0, basinFloor, sz1 - wallT, sx1, yTop - 0.004, sz1, IM.satinSteel);
  // Dark drain basket center
  const dcx = (sx0 + sx1) / 2, dcz = (sz0 + sz1) / 2;
  addMesh(parent, new THREE.CylinderGeometry(0.048, 0.048, 0.008, 16), IM.matteBlack, dcx, basinFloor + 0.013, dcz);
  addMesh(parent, new THREE.TorusGeometry(0.048, 0.006, 6, 16), IM.satinSteel, dcx, basinFloor + 0.017, dcz, Math.PI / 2, 0, 0);
}

// ============================================================================
// HIGH-DETAIL ITALIAN DUAL-BOILER ESPRESSO MACHINE & BURR GRINDER
// ============================================================================
function heroEspressoStation(parent, x, y, z) {
  // Espresso machine facing -z (into the kitchen)
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Satin stainless + matte-black chassis + lower drip tray deck
  addMesh(g, roundedBoxGeo(0.36, 0.34, 0.30, 0.014, 3), IM.matteBlack, 0, 0.21, 0.02);
  addMesh(g, roundedBoxGeo(0.37, 0.06, 0.36, 0.010, 2), IM.satinSteel, 0, 0.03, -0.02);
  // Perforated stainless drip tray grate
  addMesh(g, new THREE.BoxGeometry(0.31, 0.008, 0.14), IM.darkSteelBrushed, 0, 0.064, -0.12);
  // Brushed stainless front faceplate + dual analog pressure gauges
  addMesh(g, new THREE.BoxGeometry(0.32, 0.28, 0.015), IM.satinSteel, 0, 0.22, -0.128);
  for (const gx of [-0.085, 0.085]) {
    addMesh(g, new THREE.CylinderGeometry(0.024, 0.024, 0.014, 16), M.chrome, gx, 0.30, -0.136, Math.PI / 2, 0, 0);
    addMesh(g, new THREE.CylinderGeometry(0.019, 0.019, 0.016, 14), IM.stoneware, gx, 0.30, -0.138, Math.PI / 2, 0, 0);
  }
  // Protruding chrome E61 group head + locked portafilter with walnut handle
  addMesh(g, new THREE.CylinderGeometry(0.040, 0.040, 0.075, 16), M.chrome, 0, 0.22, -0.155);
  addMesh(g, new THREE.CylinderGeometry(0.036, 0.032, 0.032, 16), M.chrome, 0, 0.172, -0.155);
  addMesh(g, new THREE.CylinderGeometry(0.014, 0.011, 0.12, 10), M.walnut, 0.03, 0.170, -0.225, Math.PI / 2, 0, -0.28);
  // Articulated chrome steam wand + stainless milk frothing pitcher
  const wand = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.11, 0.23, -0.135),
    new THREE.Vector3(-0.13, 0.18, -0.165),
    new THREE.Vector3(-0.11, 0.11, -0.160),
  ]);
  addMesh(g, new THREE.TubeGeometry(wand, 10, 0.005, 6, false), M.chrome);
  addMesh(g, new THREE.CylinderGeometry(0.034, 0.044, 0.095, 14), IM.satinSteel, -0.11, 0.112, -0.13);
  // Top cup-warmer rail + 2 stacked white porcelain espresso cups
  addMesh(g, new THREE.BoxGeometry(0.34, 0.008, 0.24), IM.satinSteel, 0, 0.382, 0.02);
  addMesh(g, new THREE.CylinderGeometry(0.026, 0.022, 0.048, 12), IM.stoneware, -0.07, 0.41, 0.04);
  addMesh(g, new THREE.CylinderGeometry(0.026, 0.022, 0.048, 12), IM.stoneware, 0.02, 0.41, 0.04);
  parent.add(g);

  // Matching conical burr coffee grinder right beside the espresso machine (x - 0.34)
  const gr = new THREE.Group();
  gr.position.set(x - 0.34, y, z + 0.02);
  addMesh(gr, roundedBoxGeo(0.14, 0.22, 0.18, 0.014, 2), IM.matteBlack, 0, 0.11, 0);
  addMesh(gr, new THREE.CylinderGeometry(0.068, 0.045, 0.16, 18), IM.smokedGlass, 0, 0.30, 0, 0, 0, 0, false);
  addMesh(gr, new THREE.CylinderGeometry(0.060, 0.044, 0.09, 16), IM.coffeeBean, 0, 0.265, 0);
  addMesh(gr, new THREE.CylinderGeometry(0.072, 0.072, 0.014, 18), IM.matteBlack, 0, 0.384, 0);
  parent.add(gr);
}

// ============================================================================
// PHOTOREALISTIC LIVING ROOM & DINING ENTRY POINT
// ============================================================================
export function furnishHeroLiving(p) {
  // Woven wool area rug with crisp soft bevel & warm border
  contactShadow(p, -0.20, -5.10, 5.45, 4.75, 0.32, 0.007);
  addMesh(p, roundedBoxGeo(5.30, 0.016, 4.65, 0.006, 2), M.rug, -0.20, 0.008, -5.10, 0, 0, 0, false);

  // Sculpted channel-tufted luxury sofas with plump throw pillows & draped throw blanket
  heroSofa(p, -1.12, -3.20, 'n', 2.92, M.fabricGray, {
    depth: 0.98,
    blanket: true,
    pillows: [
      [-1.10, 0.63, -0.22, 0.42, -0.18, 0.12, IM.pillowTerra],
      [-0.78, 0.61, -0.24, 0.15, -0.22, -0.06, IM.pillowOat],
      [1.06, 0.63, -0.21, -0.45, -0.18, -0.10, IM.pillowOlive],
      [0.74, 0.61, -0.24, -0.18, -0.22, 0.08, IM.pillowOat],
    ],
  });
  heroSofa(p, 1.78, -5.30, 'w', 2.66, M.fabricGray, {
    depth: 0.98,
    pillows: [
      [-0.95, 0.63, -0.22, 0.38, -0.18, 0.10, IM.pillowOat],
      [-0.64, 0.61, -0.24, 0.10, -0.22, -0.05, IM.pillowCharcoal],
      [0.92, 0.63, -0.21, -0.42, -0.18, -0.12, IM.pillowTerra],
    ],
  });

  // Two plush cream bouclé accent armchairs facing the lounge
  heroSofa(p, -1.75, -7.15, 's', 0.94, M.fabricCream, {
    depth: 0.88,
    pillows: [[0.14, 0.60, -0.18, -0.26, -0.20, -0.08, IM.pillowTerra]],
  });
  heroSofa(p, -0.50, -7.15, 's', 0.94, M.fabricCream, {
    depth: 0.88,
    pillows: [[-0.14, 0.60, -0.18, 0.28, -0.20, 0.08, IM.pillowOlive]],
  });

  // Sculpted walnut coffee table with books, travertine tray, espresso cups & glowing votive
  heroCoffeeTable(p, -1.62, -5.82, -0.22, -4.78, 0.38);

  // Floating fluted media console + soundbar + 85" OLED TV with coastal gallery screen
  heroMediaWall(p);

  // Dramatic 1.9m sculpted indoor Fiddle-Leaf Fig / Olive Tree by the terrace glass opening
  heroIndoorTree(p, 2.48, 0, -7.38, 1.92, IM.travertine);

  // Luxury walnut dining room, curved-back chairs, crystal glassware & linear brass chandelier
  heroDining(p);

  // Architectural cove lighting along slat wall + warm recessed ceiling downlights
  ledStrip(p, -3.46, 3.0, -8.0, -3.42, -2.5);
  for (const x of [-2, 0.3, 2]) for (const z of [-1.2, 1.4]) downlight(p, x, 3.0, z);
}

// ============================================================================
// PHOTOREALISTIC CHEF'S KITCHEN ENTRY POINT
// ============================================================================
export function furnishHeroKitchen(p) {
  // ---- 1. WATERFALL CALACATTA MARBLE ISLAND (x = 3.72..5.05, z = -7.80..-4.30)
  contactShadow(p, 4.45, -6.05, 1.55, 3.85, 0.56, 0.009);
  // Recessed dark toe-kick plinth + walnut island carcass (split around the sunken prep sink bay so zero wood pokes into the basin!)
  deco(p, 4.02, 0, -7.65, 4.88, 0.09, -4.45, IM.matteBlack);
  box(p, 3.95, 0.09, -7.70, 4.95, 0.90, -6.94, M.walnut, { collide: false });
  box(p, 3.95, 0.09, -6.32, 4.95, 0.90, -4.40, M.walnut, { collide: false });
  // Lower cabinet under the sink bay + slim side skirt panels flanking the sunken basin
  box(p, 3.95, 0.09, -6.94, 4.95, 0.74, -6.32, M.walnut, { collide: false });
  box(p, 3.95, 0.74, -6.94, 4.22, 0.90, -6.32, M.walnut, { collide: false });
  box(p, 4.80, 0.74, -6.94, 4.95, 0.90, -6.32, M.walnut, { collide: false });
  addCollider(3.95, 0, -7.70, 4.95, 0.96, -4.40);
  // Crisp vertical panel shadow-gap reveals on both long faces of the walnut island
  for (let i = 0; i <= 5; i++) {
    const rz = -7.68 + i * (3.26 / 5);
    deco(p, 3.942, 0.095, rz - 0.006, 3.955, 0.895, rz + 0.006, IM.reveal);
    deco(p, 4.945, 0.095, rz - 0.006, 4.958, 0.895, rz + 0.006, IM.reveal);
  }
  // Calacatta marble countertop with REAL 18cm-deep recessed undermount prep sink!
  recessedSink(p, 3.72, -7.80, 5.05, -4.30, 4.24, -6.92, 4.78, -6.34, 0.90, 0.965);
  // Mitered north waterfall marble end panel
  deco(p, 3.72, 0, -7.80, 5.05, 0.90, -7.73, M.marble);
  // Sculpted matte-black & brushed-brass gooseneck pull-down island faucet
  heroFaucet(p, 4.86, 0.965, -6.63, 'w', IM.matteBlack);

  // 4 sculpted curved-back walnut & bouclé counter stools + 4 ribbed smoked-glass & brass pendants
  for (const z of [-7.20, -6.40, -5.60, -4.80]) {
    heroCounterStool(p, 3.44, z, 'e');
    heroPendant(p, 4.42, z, 3.0, 1.94);
  }

  // Island culinary styling: travertine pedestal fruit bowl, walnut butcher block, olive oil & greenery
  // Pedestal bowl with oranges, lemons & green apples
  const fx = 4.44, fz = -5.45;
  addMesh(p, new THREE.CylinderGeometry(0.08, 0.09, 0.055, 18), IM.travertine, fx, 0.992, fz);
  addMesh(p, new THREE.CylinderGeometry(0.185, 0.11, 0.075, 22), IM.travertine, fx, 1.055, fz);
  const fruits = [
    [-0.06, 1.095, 0.04, 0.040, IM.orange], [0.05, 1.098, 0.05, 0.042, IM.orange],
    [-0.02, 1.115, -0.05, 0.038, IM.apple], [0.08, 1.095, -0.04, 0.035, IM.lemon],
    [-0.09, 1.092, -0.05, 0.035, IM.lemon], [0.01, 1.135, 0.01, 0.039, IM.orange],
  ];
  for (const [ox, oy, oz, r, fm] of fruits) {
    addMesh(p, new THREE.SphereGeometry(r, 14, 12), fm, fx + ox, oy, fz + oz);
  }
  // End-grain walnut cutting board + olive oil bottle + ceramic salt cellar
  addMesh(p, roundedBoxGeo(0.36, 0.028, 0.48, 0.008, 2), M.walnut, 4.48, 0.979, -4.78, 0, 0.05, 0);
  addMesh(p, new THREE.CylinderGeometry(0.032, 0.038, 0.22, 14), IM.oliveOil, 4.62, 1.08, -5.06, 0, 0, 0, false);
  addMesh(p, new THREE.CylinderGeometry(0.012, 0.014, 0.06, 10), IM.brass, 4.62, 1.21, -5.06);
  addMesh(p, new THREE.CylinderGeometry(0.042, 0.040, 0.065, 14), IM.stonewareCharcoal, 4.52, 1.025, -4.96);
  // Sculpted ceramic vase with olive sprigs on north island end
  heroVaseArrangement(p, 4.46, 0.965, -7.42, 0.95, IM.stonewareSand);

  // ---- 2. WINDOW SINK & INDUCTION COOKTOP RUN (x = 3.15..7.30, z = -9.38..-8.76)
  deco(p, 3.18, 0, -9.36, 7.28, 0.09, -8.86, IM.matteBlack);
  // Split walnut base cabinetry cleanly around the sunken double-sink bay (x = 5.00..5.86)
  box(p, 3.15, 0.09, -9.38, 5.00, 0.90, -8.78, M.walnut, { collide: false });
  box(p, 5.86, 0.09, -9.38, 7.30, 0.90, -8.78, M.walnut, { collide: false });
  box(p, 5.00, 0.09, -9.38, 5.86, 0.73, -8.78, M.walnut, { collide: false });
  box(p, 5.00, 0.73, -8.85, 5.86, 0.90, -8.78, M.walnut, { collide: false });
  addCollider(3.15, 0, -9.38, 7.30, 0.94, -8.78);
  // Crisp drawer bank seams + matte-black horizontal bar pulls along the run
  for (let i = 0; i < 6; i++) {
    const bx = 3.18 + i * 0.68;
    deco(p, bx - 0.005, 0.095, -8.784, bx + 0.005, 0.895, -8.772, IM.reveal);
    if (i < 5) {
      for (const py of [0.36, 0.63]) {
        deco(p, bx + 0.01, py - 0.004, -8.784, bx + 0.67, py + 0.004, -8.772, IM.reveal);
        addMesh(p, new THREE.BoxGeometry(0.22, 0.012, 0.024), IM.matteBlack, bx + 0.34, py + 0.16, -8.764);
      }
    }
  }
  // Calacatta marble top with REAL sunken undermount double sink + low backsplash to window sill
  recessedSink(p, 3.15, -9.38, 7.30, -8.76, 5.02, -9.28, 5.84, -8.86, 0.90, 0.945);
  deco(p, 3.15, 0.945, -9.38, 7.30, 1.055, -9.355, M.marble);
  heroFaucet(p, 5.43, 0.945, -9.32, 's', IM.satinSteel);
  // Dish soap pump dispenser
  addMesh(p, new THREE.CylinderGeometry(0.032, 0.034, 0.14, 14), IM.amberGlass, 5.98, 1.015, -9.22, 0, 0, 0, false);
  addMesh(p, new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8), IM.matteBlack, 5.98, 1.10, -9.22);

  // Flush 5-burner ceramic glass induction cooktop (x = 3.60..4.50, z = -9.28..-8.82)
  const cooktopMat = drawnMaterial(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0d0f13';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(210,218,230,0.42)';
    ctx.lineWidth = 3;
    for (const [cx, cy, r] of [[115, 86, 48], [115, 184, 38], [256, 128, 60], [396, 86, 44], [396, 184, 42]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Red illuminated touch control slider bar
    ctx.fillStyle = '#ef4444';
    for (let i = 0; i < 6; i++) ctx.fillRect(190 + i * 22, 224, 14, 6);
  }, { material: { roughness: 0.07, metalness: 0.25 } });
  addMesh(p, new THREE.BoxGeometry(0.88, 0.010, 0.48), cooktopMat, 4.05, 0.950, -9.05);

  // Matte cast-iron Dutch oven pot with brushed brass lid knob resting naturally on cooktop
  addMesh(p, new THREE.CylinderGeometry(0.125, 0.115, 0.11, 22), IM.castIron, 3.82, 1.01, -9.12);
  addMesh(p, new THREE.CylinderGeometry(0.128, 0.128, 0.018, 22), IM.castIron, 3.82, 1.07, -9.12);
  addMesh(p, new THREE.CylinderGeometry(0.022, 0.014, 0.028, 12), IM.brass, 3.82, 1.092, -9.12);
  // Walnut knife block + 2 terracotta fresh herb pots by the terrace window
  addMesh(p, roundedBoxGeo(0.12, 0.22, 0.20, 0.010, 2), M.walnut, 6.45, 1.05, -9.18, 0.22, 0.18, 0);
  heroIndoorTree(p, 6.90, 0.945, -9.16, 0.42, IM.terracotta);
  heroIndoorTree(p, 3.35, 0.945, -9.16, 0.36, IM.stoneware);

  // ---- 3. TALL APPLIANCE & PANTRY WALL (x = 7.30..7.90, z = -9.38..-3.50)
  deco(p, 7.34, 0, -9.36, 7.88, 0.08, -3.52, IM.matteBlack);
  box(p, 7.30, 0.08, -9.38, 7.90, 2.46, -3.50, M.walnut);
  // Crisp floor-to-ceiling vertical pantry bay shadow reveals + slim bronze pulls
  for (const rz of [-8.72, -8.04, -7.36, -6.68, -5.86, -3.80]) {
    deco(p, 7.292, 0.085, rz - 0.006, 7.305, 2.455, rz + 0.006, IM.reveal);
  }
  for (const pz of [-8.64, -7.96, -7.28]) {
    addMesh(p, new THREE.BoxGeometry(0.024, 0.48, 0.014), IM.bronze, 7.286, 1.18, pz);
  }

  // Dual Built-in Wall Ovens (z = -6.62..-5.94, lower y = 0.72..1.35, upper y = 1.39..2.02)
  const ovenDisplay = drawnMaterial(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#0c0e12';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('12:30  ·  375°F', w / 2, h / 2);
  }, { material: { roughness: 0.15, emissive: 0x1e293b, emissiveIntensity: 0.5 } });

  for (const [oy0, oy1] of [[0.72, 1.35], [1.39, 2.02]]) {
    const ocy = (oy0 + oy1) / 2;
    // Brushed dark-steel perimeter bezel
    deco(p, 7.265, oy0, -6.62, 7.302, oy1, -5.94, IM.darkSteelBrushed);
    // Warm-lit dark oven cavity with visible stainless oven racks behind smoked glass!
    deco(p, 7.282, oy0 + 0.06, -6.54, 7.302, oy1 - 0.14, -6.02, IM.matteBlack);
    for (const ry of [oy0 + 0.18, oy0 + 0.30]) {
      deco(p, 7.274, ry, -6.52, 7.284, ry + 0.008, -6.04, IM.satinSteel);
    }
    // Glossy smoked glass door panel
    addMesh(p, new THREE.BoxGeometry(0.012, (oy1 - oy0) - 0.18, 0.56), IM.ovenGlass, 7.262, ocy - 0.03, -6.28);
    // Digital touch control header
    addMesh(p, new THREE.BoxGeometry(0.010, 0.085, 0.54), ovenDisplay, 7.260, oy1 - 0.065, -6.28);
    // Tubular stainless oven door handle with end standoffs
    addMesh(p, new THREE.CylinderGeometry(0.011, 0.011, 0.56, 12), IM.satinSteel, 7.228, oy1 - 0.14, -6.28, Math.PI / 2, 0, 0);
    for (const hz of [-6.50, -6.06]) {
      addMesh(p, new THREE.BoxGeometry(0.038, 0.016, 0.016), IM.satinSteel, 7.246, oy1 - 0.14, hz);
    }
  }

  // Integrated Sub-Zero Side-by-Side Refrigerator & Freezer (z = -5.80..-3.85, y = 0.08..2.12)
  // Left & Right brushed stainless steel doors with crisp dark vertical seam
  deco(p, 7.258, 0.08, -5.80, 7.302, 2.12, -4.84, IM.satinSteel);
  deco(p, 7.258, 0.08, -4.81, 7.302, 2.12, -3.85, IM.satinSteel);
  deco(p, 7.260, 0.08, -4.84, 7.302, 2.12, -4.81, IM.reveal);
  // Matching tall tubular stainless handles on BOTH doors!
  for (const hz of [-4.93, -4.72]) {
    addMesh(p, new THREE.CylinderGeometry(0.014, 0.014, 0.92, 12), M.chrome, 7.216, 1.24, hz);
    for (const hy of [0.84, 1.64]) {
      addMesh(p, new THREE.BoxGeometry(0.044, 0.020, 0.020), M.chrome, 7.238, hy, hz);
    }
  }
  // Recessed ice/water dispenser alcove on left door
  deco(p, 7.254, 1.06, -5.54, 7.272, 1.44, -5.24, IM.matteBlack);
  deco(p, 7.248, 1.06, -5.54, 7.260, 1.085, -5.24, IM.satinSteel);
  addMesh(p, new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8), M.chrome, 7.252, 1.38, -5.39);
  // Top louvered stainless compressor grille (Sub-Zero signature!)
  deco(p, 7.260, 2.15, -5.80, 7.302, 2.38, -3.85, IM.darkSteelBrushed);
  for (let i = 0; i < 6; i++) {
    deco(p, 7.252, 2.175 + i * 0.034, -5.76, 7.264, 2.188 + i * 0.034, -3.89, IM.satinSteel);
  }
  // Warm LED soffit cove strip above tall wall
  ledStrip(p, 7.02, 2.46, -9.32, 7.30, -3.52);

  // ---- 4. ARTISAN COFFEE & WINE BAR (x = 3.30..6.50, z = -3.12..-2.60)
  deco(p, 3.32, 0, -3.08, 6.48, 0.08, -2.62, IM.matteBlack);
  box(p, 3.30, 0.08, -3.10, 6.50, 0.90, -2.60, M.walnut);
  for (const bx of [4.24, 4.98, 5.74]) {
    deco(p, bx - 0.005, 0.085, -3.106, bx + 0.005, 0.895, -3.094, IM.reveal);
    addMesh(p, new THREE.BoxGeometry(0.20, 0.012, 0.022), IM.bronze, bx + 0.36, 0.78, -3.112);
  }

  // Built-in under-counter illuminated glass-front wine chiller (x = 3.44..4.14, y = 0.10..0.86)
  deco(p, 3.44, 0.10, -3.112, 4.14, 0.86, -3.02, IM.matteBlack);
  deco(p, 3.48, 0.80, -3.095, 4.10, 0.82, -3.07, IM.softLed);
  for (let r = 0; r < 4; r++) {
    const ry = 0.22 + r * 0.155;
    deco(p, 3.48, ry, -3.09, 4.10, ry + 0.016, -2.86, M.walnut);
    for (let b = 0; b < 4; b++) {
      addMesh(p, new THREE.CylinderGeometry(0.030, 0.032, 0.20, 10), IM.wineBottle,
        3.58 + b * 0.145, ry + 0.048, -2.96, Math.PI / 2, 0, 0);
    }
  }
  addMesh(p, new THREE.BoxGeometry(0.66, 0.72, 0.012), IM.wineGlass, 3.79, 0.48, -3.114);
  addMesh(p, new THREE.CylinderGeometry(0.009, 0.009, 0.56, 10), IM.satinSteel, 4.08, 0.48, -3.14);

  // Calacatta marble coffee bar counter + full-height veined marble backsplash
  deco(p, 3.30, 0.90, -3.13, 6.50, 0.945, -2.60, M.marble);
  deco(p, 3.30, 0.945, -2.63, 6.50, 2.40, -2.60, M.marble);

  // Italian Dual-Boiler Espresso Machine + Conical Burr Grinder on the coffee bar
  heroEspressoStation(p, 5.76, 0.945, -2.82);

  // Two thick floating walnut shelves with warm recessed LED under-shelf strips & curated styling!
  for (const sy of [1.46, 1.92]) {
    addMesh(p, roundedBoxGeo(2.86, 0.046, 0.26, 0.006, 2), M.walnut, 4.90, sy + 0.023, -2.74);
    // Warm LED strip tucked underneath each floating shelf washing the Calacatta backsplash!
    deco(p, 3.52, sy - 0.006, -2.67, 6.28, sy + 0.002, -2.64, IM.softLed);
  }
  // Lower shelf (y = 1.506): Chemex carafe, ribbed glass coffee canisters, stacked stoneware mugs & plates
  // Chemex glass pour-over carafe with walnut collar
  const chemex = new THREE.LatheGeometry([
    new THREE.Vector2(0.058, 0), new THREE.Vector2(0.070, 0.05),
    new THREE.Vector2(0.028, 0.13), new THREE.Vector2(0.062, 0.21),
  ], 18);
  addMesh(p, chemex, IM.crystal, 4.65, 1.506, -2.74, 0, 0, 0, false);
  addMesh(p, new THREE.CylinderGeometry(0.034, 0.034, 0.042, 14), M.walnut, 4.65, 1.635, -2.74);
  // 3 ribbed glass canisters filled with roasted beans & matcha
  for (let i = 0; i < 3; i++) {
    const cx = 5.15 + i * 0.18;
    const h = 0.14 + (i % 2) * 0.04;
    addMesh(p, new THREE.CylinderGeometry(0.050, 0.050, h, 16), IM.smokedGlass, cx, 1.506 + h / 2, -2.74, 0, 0, 0, false);
    addMesh(p, new THREE.CylinderGeometry(0.042, 0.042, h * 0.65, 14), i === 2 ? IM.leafB : IM.coffeeBean, cx, 1.506 + h * 0.34, -2.74);
    addMesh(p, new THREE.CylinderGeometry(0.052, 0.052, 0.018, 16), M.walnut, cx, 1.506 + h + 0.008, -2.74);
  }
  // Stacked stoneware dinner plates + artisan mugs
  for (let s = 0; s < 4; s++) {
    addMesh(p, new THREE.CylinderGeometry(0.115, 0.095, 0.016, 20), s % 2 ? IM.stoneware : IM.stonewareSand, 3.85, 1.514 + s * 0.018, -2.74);
  }
  for (let m = 0; m < 4; m++) {
    addMesh(p, new THREE.CylinderGeometry(0.038, 0.034, 0.088, 14), m % 2 ? IM.stoneware : IM.stonewareCharcoal, 4.18 + m * 0.105, 1.550, -2.74);
  }
  addMesh(p, new THREE.CylinderGeometry(0.046, 0.056, 0.18, 16), IM.travertine, 5.98, 1.596, -2.74);

  // Upper shelf (y = 1.966): Framed minimalist botanical print, sculpted ceramic vessels, cookbooks & trailing plant
  const miniPrint = drawnMaterial(192, 240, (ctx, w, h) => {
    ctx.fillStyle = '#f4efe6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#332e2a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.85);
    ctx.quadraticCurveTo(w * 0.45, h * 0.5, w * 0.58, h * 0.18);
    ctx.stroke();
    ctx.fillStyle = '#6c7c5a';
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.ellipse(w * (0.42 + (k % 2) * 0.20), h * (0.28 + k * 0.10), 22, 10, (k % 2 ? 0.5 : -0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }, { material: { roughness: 0.7 } });
  addMesh(p, new THREE.BoxGeometry(0.28, 0.34, 0.020), M.walnut, 4.12, 2.136, -2.67, -0.10, 0, 0);
  addMesh(p, new THREE.BoxGeometry(0.25, 0.31, 0.022), miniPrint, 4.12, 2.136, -2.672, -0.10, 0, 0);
  // Sculpted matte vessels + cookbooks leaning upright
  heroVaseArrangement(p, 4.82, 1.966, -2.74, 0.72, IM.stonewareCharcoal);
  addMesh(p, new THREE.CylinderGeometry(0.068, 0.048, 0.22, 18), IM.terracotta, 5.38, 2.076, -2.74);
  for (let k = 0; k < 4; k++) {
    addMesh(p, new THREE.BoxGeometry(0.032, 0.24 + (k % 2) * 0.03, 0.19),
      [IM.pillowOat, IM.stonewareCharcoal, IM.pillowTerra, IM.travertine][k],
      5.76 + k * 0.038, 2.09, -2.74);
  }
  // Trailing green pothos cascading gently over the left end of the upper shelf
  heroIndoorTree(p, 3.64, 1.966, -2.74, 0.38, IM.stoneware);

  for (const x of [4, 5.5, 7]) for (const z of [-8, -5.5]) downlight(p, x, 3.0, z);
}
