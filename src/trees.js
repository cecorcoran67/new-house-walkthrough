import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { colliders } from './builder.js';

// High-craft procedural tropical trees: branching furrowed-bark trunks, curved ringed palms
// with hanging coconuts, and crisp alpha-cutout botanical leaf-sprig & pinnate frond canopies
// with baked canopy AO + sunlit vertex shading. Designed for GPU instancing across the estate
// and coast, plus extra-dense hero trees around the house.

function makeCanvasTex(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let cachedMats = null;
export function getTreeMaterials() {
  if (cachedMats) return cachedMats;

  // 1. Furrowed tropical hardwood bark (warm grey-brown ridges, dark fissures, subtle lichen)
  const barkTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    const r = makeRng(4109);
    ctx.fillStyle = '#4e3c2e';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      const x = r() * w;
      const bw = 2 + r() * 6;
      const shade = r();
      ctx.fillStyle = shade < 0.35 ? '#2c2017' : shade < 0.75 ? '#5f4a39' : '#74604d';
      ctx.fillRect(x, 0, bw, h);
    }
    // Organic broken vertical bark cracks & knot grain
    for (let i = 0; i < 420; i++) {
      const x = r() * w;
      const y = r() * h;
      const lh = 12 + r() * 44;
      ctx.fillStyle = r() < 0.55 ? 'rgba(22,15,10,0.48)' : 'rgba(136,118,96,0.22)';
      ctx.fillRect(x, y, 1.5 + r() * 2.5, lh);
    }
    // Subtle pale tropical bark lichen flecks
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = 'rgba(135,146,118,0.22)';
      ctx.beginPath();
      ctx.ellipse(r() * w, r() * h, 2 + r() * 5, 1.5 + r() * 3.5, r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeat: true });
  barkTex.repeat.set(1, 2.5);

  // 2. Ringed palm bark (horizontal leaf-scar rings in warm sandy grey-brown)
  const palmBarkTex = makeCanvasTex(128, 256, (ctx, w, h) => {
    const r = makeRng(7213);
    ctx.fillStyle = '#6c5844';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 10) {
      ctx.fillStyle = 'rgba(34,25,18,0.52)';
      ctx.fillRect(0, y, w, 2.6);
      ctx.fillStyle = 'rgba(164,142,116,0.28)';
      ctx.fillRect(0, y + 2.8, w, 2.2);
    }
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(40,30,22,0.18)' : 'rgba(176,156,130,0.14)';
      ctx.fillRect(r() * w, r() * h, 3 + r() * 8, 2);
    }
  }, { repeat: true });
  palmBarkTex.repeat.set(1, 4);

  // 3. Crisp alpha-cutout broadleaf sprig cluster (high-value neutral botanical leaves so vertex & instance tints shine)
  const leafTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    const r = makeRng(9041);
    ctx.clearRect(0, 0, w, h);

    // Fine woody twigs radiating inside the cluster
    ctx.strokeStyle = 'rgba(84,72,48,0.85)';
    ctx.lineWidth = 3;
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.52);
      ctx.quadraticCurveTo(
        w * 0.5 + Math.cos(a + 0.2) * 44,
        h * 0.52 + Math.sin(a + 0.2) * 44,
        w * 0.5 + Math.cos(a) * 86,
        h * 0.52 + Math.sin(a) * 86,
      );
      ctx.stroke();
    }

    const drawLeaf = (cx, cy, len, wid, ang, shade) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      const l = Math.round(165 + shade * 85);
      const g = Math.round(188 + shade * 64);
      const b = Math.round(145 + shade * 65);
      ctx.fillStyle = `rgb(${l},${g},${b})`;
      ctx.beginPath();
      ctx.moveTo(-len * 0.45, 0);
      ctx.bezierCurveTo(-len * 0.15, -wid, len * 0.25, -wid * 0.85, len * 0.55, 0);
      ctx.bezierCurveTo(len * 0.25, wid * 0.85, -len * 0.15, wid, -len * 0.45, 0);
      ctx.fill();

      // Subtle midrib highlight for crisp botanical detail
      ctx.strokeStyle = `rgba(245,252,225,${0.2 + shade * 0.25})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-len * 0.35, 0);
      ctx.lineTo(len * 0.42, 0);
      ctx.stroke();
      ctx.restore();
    };

    // Inner darker-layer leaves first, then bright outer sunlit sprig tips
    for (let i = 0; i < 54; i++) {
      const ring = i < 20 ? 0.16 + r() * 0.22 : 0.26 + r() * 0.28;
      const a = r() * Math.PI * 2;
      const cx = w * 0.5 + Math.cos(a) * w * ring * 0.82;
      const cy = h * 0.5 + Math.sin(a) * h * ring * 0.82;
      const len = 30 + r() * 24;
      const wid = len * (0.28 + r() * 0.12);
      const shade = (i < 20 ? 0.15 : 0.45) + r() * 0.55;
      drawLeaf(cx, cy, len, wid, a + (r() - 0.5) * 0.9, shade);
    }
  });

  // 4. Crisp alpha-cutout pinnate palm frond texture (central rachis + 36 arching leaflet pairs)
  const palmFrondTex = makeCanvasTex(256, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // Central rachis stem tapering from base (y = h) to tip (y = 8)
    const stemGrad = ctx.createLinearGradient(0, h, 0, 0);
    stemGrad.addColorStop(0, '#c2c87e');
    stemGrad.addColorStop(0.5, '#a8c26e');
    stemGrad.addColorStop(1, '#8fb05c');
    ctx.fillStyle = stemGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 5.5, h);
    ctx.lineTo(w * 0.5 + 5.5, h);
    ctx.lineTo(w * 0.5 + 1.4, 8);
    ctx.lineTo(w * 0.5 - 1.4, 8);
    ctx.closePath();
    ctx.fill();

    // 36 pairs of slender pointed pinnate leaflets fanning outward & forward
    const pairs = 36;
    for (let i = 1; i <= pairs; i++) {
      const t = i / (pairs + 1); // 0 = base, 1 = tip
      const y = h - 18 - t * (h - 32);
      const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const len = (w * 0.48) * (0.24 + 0.76 * envelope);
      const wid = 6.2 * (0.65 + 0.45 * envelope);
      const sweep = 18 + t * 26;

      for (const side of [-1, 1]) {
        const bright = 0.75 + 0.25 * Math.sin(i * 1.7 + side);
        const rCol = Math.round(145 * bright);
        const gCol = Math.round(212 * bright);
        const bCol = Math.round(118 * bright);
        ctx.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, y);
        ctx.quadraticCurveTo(
          w * 0.5 + side * len * 0.55,
          y - sweep * 0.75 - wid,
          w * 0.5 + side * len,
          y - sweep,
        );
        ctx.quadraticCurveTo(
          w * 0.5 + side * len * 0.52,
          y - sweep * 0.35 + wid * 0.75,
          w * 0.5,
          y + wid * 0.55,
        );
        ctx.closePath();
        ctx.fill();
      }
    }
  });

  cachedMats = {
    bark: new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.94, metalness: 0 }),
    palmBark: new THREE.MeshStandardMaterial({ map: palmBarkTex, roughness: 0.92, metalness: 0 }),
    leaf: new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.8,
      metalness: 0,
      vertexColors: true,
    }),
    palmFrond: new THREE.MeshStandardMaterial({
      map: palmFrondTex,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.74,
      metalness: 0,
      vertexColors: true,
    }),
  };
  return cachedMats;
}

/**
 * Builds a tapered organic multi-ring tube along a 3D polyline of points.
 * Emits non-indexed BufferGeometry with position, normal, and uv attributes.
 */
function buildBranchTube(points, rStart, rEnd, radialSegs = 6, rootFlare = 1.0) {
  const rings = [];
  const up = new THREE.Vector3(0, 1, 0);
  const alt = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i < points.length; i++) {
    const t = i / (points.length - 1);
    const p = points[i];
    const tangent = new THREE.Vector3();
    if (i === 0) tangent.subVectors(points[1], points[0]);
    else if (i === points.length - 1) tangent.subVectors(points[i], points[i - 1]);
    else tangent.subVectors(points[i + 1], points[i - 1]);
    tangent.normalize();

    const ref = Math.abs(tangent.dot(up)) > 0.92 ? alt : up;
    const binorm = new THREE.Vector3().crossVectors(tangent, ref).normalize();
    const norm = new THREE.Vector3().crossVectors(binorm, tangent).normalize();

    const flare = i === 0 ? rootFlare : i === 1 ? 1 + (rootFlare - 1) * 0.25 : 1;
    const radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85)) * flare;
    const ring = [];
    for (let s = 0; s <= radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Slight organic root buttress fluting right at the ground ring
      const flute = i === 0 && rootFlare > 1.05 ? 1 + 0.14 * Math.sin(a * 4) : 1;
      const nx = norm.x * ca + binorm.x * sa;
      const ny = norm.y * ca + binorm.y * sa;
      const nz = norm.z * ca + binorm.z * sa;
      ring.push({
        pos: [p.x + nx * radius * flute, p.y + ny * radius * flute, p.z + nz * radius * flute],
        norm: [nx, ny, nz],
        u: s / radialSegs,
        v: t,
      });
    }
    rings.push(ring);
  }

  const pos = [];
  const nrm = [];
  const uvs = [];
  const push = (v) => {
    pos.push(v.pos[0], v.pos[1], v.pos[2]);
    nrm.push(v.norm[0], v.norm[1], v.norm[2]);
    uvs.push(v.u, v.v);
  };

  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    for (let s = 0; s < radialSegs; s++) {
      push(a[s]); push(a[s + 1]); push(b[s]);
      push(a[s + 1]); push(b[s + 1]); push(b[s]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Builds a subtly bowed leaf-sprig tuft card centered at (cx, cy, cz) with soft baked canopy AO
 * and warm top-down sunlight vertex shading so foliage looks rich and volumetric from every angle.
 */
function buildLeafCard(cx, cy, cz, size, rx, ry, rz, shade) {
  // 2x2 subdivided slightly domed card (8 triangles, catches light smoothly instead of flat cardboard)
  const g = new THREE.PlaneGeometry(size, size, 2, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const d2 = (x * x + y * y) / Math.max(0.0001, size * size * 0.5);
    p.setZ(i, (0.14 - d2 * 0.22) * size);
  }
  g.rotateX(rx);
  g.rotateY(ry);
  g.rotateZ(rz);
  g.translate(cx, cy, cz);

  // Soft hemispherical outward/upward normal blend so cards don't flash black when viewed edge-on
  g.computeVertexNormals();
  const n = g.attributes.normal;
  const nonIdx = g.toNonIndexed();
  const np = nonIdx.attributes.position;
  const nn = nonIdx.attributes.normal;
  const cols = new Float32Array(np.count * 3);
  for (let i = 0; i < np.count; i++) {
    // Soften normal slightly upward toward the sky for lush foliage shading
    const nx = nn.getX(i) * 0.55;
    const ny = nn.getY(i) * 0.55 + 0.45;
    const nz = nn.getZ(i) * 0.55;
    const inv = 1 / Math.hypot(nx, ny, nz);
    nn.setXYZ(i, nx * inv, ny * inv, nz * inv);

    const vy = np.getY(i);
    const lift = THREE.MathUtils.clamp((vy - (cy - size * 0.5)) / Math.max(0.01, size), 0, 1);
    const s = shade * (0.86 + lift * 0.24);
    cols[i * 3] = Math.min(1.2, s * 0.96);
    cols[i * 3 + 1] = Math.min(1.2, s * 1.04);
    cols[i * 3 + 2] = Math.min(1.2, s * 0.84);
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.dispose();
  return nonIdx;
}

/**
 * Generates a complete branching broadleaf tree (unit height = 1.0) with flared roots, primary &
 * secondary limbs, and volumetric multi-angle botanical leaf-sprig clusters.
 */
function buildBroadleafGeos({ seed = 101, wide = true, detail = 'instanced' }) {
  const r = makeRng(seed);
  const trunkGeos = [];
  const leafGeos = [];
  const isHero = detail === 'hero';
  const segs = isHero ? 8 : 6;
  const limbSegs = isHero ? 6 : 5;

  // Gently curving main trunk rising to fork height
  const forkY = wide ? 0.36 : 0.4;
  const leanX = (r() - 0.5) * 0.05;
  const leanZ = (r() - 0.5) * 0.05;
  const trunkPts = [
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(leanX * 0.35, forkY * 0.32, leanZ * 0.35),
    new THREE.Vector3(leanX * 0.8, forkY * 0.68, leanZ * 0.75),
    new THREE.Vector3(leanX, forkY, leanZ),
  ];
  const baseR = wide ? 0.044 : 0.038;
  trunkGeos.push(buildBranchTube(trunkPts, baseR, baseR * 0.62, segs, 1.55));

  // Primary spreading limbs + secondary branches + canopy tufts
  const branchTips = [];
  const limbCount = isHero ? 6 : 5;
  for (let i = 0; i < limbCount; i++) {
    const a = (i / limbCount) * Math.PI * 2 + (r() - 0.5) * 0.45;
    const reach = (wide ? 0.28 : 0.21) + r() * (wide ? 0.1 : 0.07);
    const tipY = (wide ? 0.68 : 0.76) + r() * 0.14;
    const midY = forkY + (tipY - forkY) * 0.55;
    const start = trunkPts[trunkPts.length - 1].clone();
    start.y -= 0.02 + r() * 0.04;
    const mid = new THREE.Vector3(
      start.x + Math.cos(a) * reach * 0.52,
      midY,
      start.z + Math.sin(a) * reach * 0.52,
    );
    const tip = new THREE.Vector3(
      start.x + Math.cos(a) * reach,
      tipY,
      start.z + Math.sin(a) * reach,
    );
    trunkGeos.push(buildBranchTube([start, mid, tip], baseR * 0.5, baseR * 0.16, limbSegs));
    branchTips.push({ pos: tip, rad: wide ? 0.21 : 0.18, high: 0.78 });

    // Secondary outward & upward fork
    const forkCount = isHero ? 2 : 1;
    for (let f = 0; f < forkCount; f++) {
      const fa = a + (f === 0 ? 0.55 : -0.55) + (r() - 0.5) * 0.3;
      const fr = reach * (0.48 + r() * 0.24);
      const fy = tipY + (f === 0 ? 0.08 : -0.02) + r() * 0.06;
      const fTip = new THREE.Vector3(mid.x + Math.cos(fa) * fr, fy, mid.z + Math.sin(fa) * fr);
      trunkGeos.push(buildBranchTube([mid, fTip], baseR * 0.28, baseR * 0.09, 4));
      branchTips.push({ pos: fTip, rad: wide ? 0.19 : 0.16, high: 0.92 });
    }
  }

  // Central upper crown leader branch
  const topTip = new THREE.Vector3(leanX + (r() - 0.5) * 0.04, wide ? 0.84 : 0.92, leanZ + (r() - 0.5) * 0.04);
  trunkGeos.push(buildBranchTube([trunkPts[trunkPts.length - 1], topTip], baseR * 0.45, baseR * 0.12, limbSegs));
  branchTips.push({ pos: topTip, rad: wide ? 0.25 : 0.22, high: 1.08 });

  // Populate lush layered leaf-sprig cards around every branch tip
  const cardsPerTip = isHero ? 6 : 3;
  for (const b of branchTips) {
    for (let c = 0; c < cardsPerTip; c++) {
      const ca = (c / cardsPerTip) * Math.PI * 2 + r() * 0.8;
      const dist = (0.18 + r() * 0.55) * b.rad;
      const ox = b.pos.x + Math.cos(ca) * dist;
      const oy = b.pos.y + (r() - 0.32) * b.rad * 0.72;
      const oz = b.pos.z + Math.sin(ca) * dist;
      const sz = b.rad * (1.28 + r() * 0.52);

      // Canopy AO + sunlit top gradient
      const heightNorm = THREE.MathUtils.clamp((oy - forkY) / (1.0 - forkY), 0, 1);
      const outNorm = THREE.MathUtils.clamp(Math.hypot(ox, oz) / 0.42, 0, 1);
      const shade = 0.46 + heightNorm * 0.44 + outNorm * 0.18 + (r() - 0.5) * 0.1;

      const rx = (r() - 0.5) * 1.15;
      const ry = ca + (r() - 0.5) * 1.1;
      const rz = (r() - 0.5) * 0.9;
      leafGeos.push(buildLeafCard(ox, oy, oz, sz, rx, ry, rz, shade));
    }
    // Add one flatter umbrella crown-top card so aerial & helicopter views look dense and lush
    const topCard = buildLeafCard(
      b.pos.x,
      b.pos.y + b.rad * 0.34,
      b.pos.z,
      b.rad * 1.6,
      -Math.PI / 2 + (r() - 0.5) * 0.35,
      r() * Math.PI * 2,
      (r() - 0.5) * 0.35,
      Math.min(1.12, 0.88 + b.high * 0.18),
    );
    leafGeos.push(topCard);
  }

  return {
    trunkGeo: mergeGeometries(trunkGeos),
    foliageGeo: mergeGeometries(leafGeos),
  };
}

/**
 * Generates a realistic curved ringed coconut palm (unit height = 1.0) with a cluster of
 * coconuts tucked under the crownshaft and 14 arched drooping pinnate fronds in 3 tiers.
 */
function buildPalmGeos() {
  const r = makeRng(3301);
  const trunkGeos = [];
  const frondGeos = [];

  // Gently sweeping curved palm trunk (0 -> 0.94 height)
  const pts = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const sway = Math.sin(t * Math.PI * 0.85) * 0.055 + t * t * 0.035;
    pts.push(new THREE.Vector3(sway, t * 0.94, Math.sin(t * Math.PI) * 0.02));
  }
  trunkGeos.push(buildBranchTube(pts, 0.025, 0.013, 7, 1.45));

  const top = pts[pts.length - 1];
  // Cluster of 5 coconuts tucked right under the fronds
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const nut = new THREE.IcosahedronGeometry(0.019, 1).toNonIndexed();
    nut.scale(0.88, 1.12, 0.88);
    nut.translate(top.x + Math.cos(a) * 0.022, top.y - 0.024, top.z + Math.sin(a) * 0.022);
    trunkGeos.push(nut);
  }

  // 14 arched, V-folded pinnate palm fronds in 3 natural tiers (rising, horizontal, drooping)
  const tiers = [
    { count: 4, len: 0.28, pitch: 0.58, droop: 0.55, shade: 1.08, yOff: 0.015 },
    { count: 6, len: 0.36, pitch: 0.16, droop: 0.95, shade: 0.94, yOff: 0.0 },
    { count: 4, len: 0.34, pitch: -0.22, droop: 1.25, shade: 0.72, yOff: -0.015 },
  ];

  for (const tier of tiers) {
    const phase = r() * Math.PI * 2;
    for (let i = 0; i < tier.count; i++) {
      const yaw = phase + (i / tier.count) * Math.PI * 2 + (r() - 0.5) * 0.22;
      const segs = 6;
      const halfW = 0.092;
      const pos = [];
      const nrm = [];
      const uvs = [];
      const col = [];

      const rings = [];
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const dist = t * tier.len;
        const rise = Math.sin(tier.pitch) * dist - tier.droop * t * t * tier.len * 0.52;
        const w = halfW * (0.45 + 0.55 * Math.sin(t * Math.PI * 0.88 + 0.15));
        const foldDrop = w * 0.24; // subtle V-trough down the leaflet blades
        rings.push([
          { x: -w, y: rise - foldDrop, z: dist, u: 0, v: t },
          { x: 0, y: rise, z: dist, u: 0.5, v: t },
          { x: w, y: rise - foldDrop, z: dist, u: 1, v: t },
        ]);
      }

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const emit = (pt) => {
        const rx = pt.x * cosY + pt.z * sinY + top.x;
        const ry = pt.y + top.y + tier.yOff;
        const rz = -pt.x * sinY + pt.z * cosY + top.z;
        pos.push(rx, ry, rz);
        nrm.push(0, 1, 0);
        uvs.push(pt.u, pt.v);
        const s = tier.shade * (0.85 + (1 - pt.v) * 0.22);
        col.push(Math.min(1.15, s * 0.94), Math.min(1.15, s * 1.05), Math.min(1.15, s * 0.82));
      };

      for (let s = 0; s < segs; s++) {
        const a = rings[s];
        const b = rings[s + 1];
        // Left blade strip
        emit(a[0]); emit(a[1]); emit(b[0]);
        emit(a[1]); emit(b[1]); emit(b[0]);
        // Right blade strip
        emit(a[1]); emit(a[2]); emit(b[1]);
        emit(a[2]); emit(b[2]); emit(b[1]);
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      frondGeos.push(g);
    }
  }

  return {
    trunkGeo: mergeGeometries(trunkGeos),
    foliageGeo: mergeGeometries(frondGeos),
  };
}

let cachedArchetypes = null;
export function getTreeArchetypes() {
  if (cachedArchetypes) return cachedArchetypes;
  cachedArchetypes = {
    wide: buildBroadleafGeos({ seed: 1031, wide: true, detail: 'instanced' }),
    tall: buildBroadleafGeos({ seed: 2087, wide: false, detail: 'instanced' }),
    palm: buildPalmGeos(),
  };
  return cachedArchetypes;
}

/**
 * High-detail architectural hero tree (for the house lot & immediately across the street).
 * Merged into just 2 meshes (branching furrowed bark trunk + dense botanical leaf canopy).
 */
export function buildHeroTree(parent, x, y, z, h = 7) {
  const mats = getTreeMaterials();
  const seed = Math.abs(Math.round(x * 73 + z * 131 + h * 19)) || 17;
  const { trunkGeo, foliageGeo } = buildBroadleafGeos({ seed, wide: h >= 8, detail: 'hero' });

  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  grp.rotation.y = (seed % 360) * (Math.PI / 180);
  grp.scale.setScalar(h);

  const trunk = new THREE.Mesh(trunkGeo, mats.bark);
  trunk.castShadow = trunk.receiveShadow = true;

  // Give each hero tree a rich individual tropical green tint via a lightweight material clone
  const tint = new THREE.Color().setHSL(0.28 + ((seed % 11) / 11) * 0.045, 0.44, 0.42 + ((seed % 5) / 5) * 0.08);
  const foliageMat = mats.leaf.clone();
  foliageMat.color.copy(tint);
  const foliage = new THREE.Mesh(foliageGeo, foliageMat);
  foliage.castShadow = foliage.receiveShadow = true;

  grp.add(trunk, foliage);
  parent.add(grp);

  // Trunk collider matching original site tree collision behavior
  const tr = Math.max(0.22, h * 0.036);
  colliders.push({ x0: x - tr, y0: y, z0: z - tr, x1: x + tr, y1: y + h * 0.45, z1: z + tr });
  return grp;
}

/**
 * Populates GPU-instanced multi-species tropical trees across the Los Reyes estate.
 * Splits instances across wide rain-trees, tall tropical oaks, and accent palms with organic tint variety.
 */
export function buildInstancedForest(scene, trees, gradeY, rnd) {
  const mats = getTreeMaterials();
  const arch = getTreeArchetypes();
  const buckets = { wide: [], tall: [], palm: [] };

  for (const t of trees) {
    const pick = rnd();
    if (pick < 0.12 && t.h >= 6.5) buckets.palm.push(t);
    else if (pick < 0.58) buckets.wide.push(t);
    else buckets.tall.push(t);
  }

  const o = new THREE.Object3D();
  const col = new THREE.Color();

  const populate = (list, geoPair, trunkMat, leafMat, isPalm) => {
    if (!list.length) return;
    const trunks = new THREE.InstancedMesh(geoPair.trunkGeo, trunkMat, list.length);
    const crowns = new THREE.InstancedMesh(geoPair.foliageGeo, leafMat, list.length);
    trunks.castShadow = trunks.receiveShadow = true;
    crowns.castShadow = crowns.receiveShadow = true;

    list.forEach((t, i) => {
      const lean = isPalm ? (rnd() - 0.5) * 0.16 : (rnd() - 0.5) * 0.04;
      const spread = isPalm ? 1.0 : 0.88 + rnd() * 0.28;
      o.position.set(t.x, gradeY, t.z);
      o.rotation.set(lean, rnd() * Math.PI * 2, lean * 0.5);
      o.scale.set(t.h * spread, t.h, t.h * spread);
      o.updateMatrix();
      trunks.setMatrixAt(i, o.matrix);
      crowns.setMatrixAt(i, o.matrix);

      if (isPalm) {
        col.setHSL(0.26 + rnd() * 0.05, 0.48 + rnd() * 0.12, 0.36 + rnd() * 0.1);
      } else if (rnd() < 0.045) {
        // Occasional Costa Rican Corteza Amarilla (golden trumpet tree) accent!
        col.setHSL(0.115 + rnd() * 0.025, 0.78, 0.54 + rnd() * 0.08);
      } else {
        col.setHSL(0.25 + rnd() * 0.075, 0.38 + rnd() * 0.18, 0.32 + rnd() * 0.14);
      }
      crowns.setColorAt(i, col);
    });
    crowns.instanceColor.needsUpdate = true;
    scene.add(trunks, crowns);
  };

  populate(buckets.wide, arch.wide, mats.bark, mats.leaf, false);
  populate(buckets.tall, arch.tall, mats.bark, mats.leaf, false);
  populate(buckets.palm, arch.palm, mats.palmBark, mats.palmFrond, true);
}

/**
 * Populates realistic instanced coconut palms and multi-branched jungle trees along the Pacific coast.
 */
export function buildInstancedCoastTrees(scene, palms, jungle, gradeY, rnd, addObb) {
  const mats = getTreeMaterials();
  const arch = getTreeArchetypes();
  const o = new THREE.Object3D();
  const col = new THREE.Color();

  if (palms.length) {
    const pTrunks = new THREE.InstancedMesh(arch.palm.trunkGeo, mats.palmBark, palms.length);
    const pCrowns = new THREE.InstancedMesh(arch.palm.foliageGeo, mats.palmFrond, palms.length);
    pTrunks.castShadow = pCrowns.castShadow = true;
    palms.forEach((t, i) => {
      o.position.set(t.x, gradeY, t.z);
      o.rotation.set(t.lean, rnd() * Math.PI * 2, t.lean * 0.45);
      o.scale.set(t.h, t.h, t.h);
      o.updateMatrix();
      pTrunks.setMatrixAt(i, o.matrix);
      pCrowns.setMatrixAt(i, o.matrix);
      pCrowns.setColorAt(i, col.setHSL(0.26 + rnd() * 0.05, 0.52, 0.38 + rnd() * 0.1));
      addObb(t.x, t.z, 0.28, 0.28, 0, gradeY, gradeY + 2.2);
    });
    pCrowns.instanceColor.needsUpdate = true;
    scene.add(pTrunks, pCrowns);
  }

  if (jungle.length) {
    const jTrunks = new THREE.InstancedMesh(arch.wide.trunkGeo, mats.bark, jungle.length);
    const jCrowns = new THREE.InstancedMesh(arch.wide.foliageGeo, mats.leaf, jungle.length);
    jTrunks.castShadow = jCrowns.castShadow = true;
    jungle.forEach((t, i) => {
      const spread = 0.92 + rnd() * 0.28;
      o.position.set(t.x, gradeY, t.z);
      o.rotation.set(0, rnd() * Math.PI * 2, 0);
      o.scale.set(t.h * spread, t.h, t.h * spread);
      o.updateMatrix();
      jTrunks.setMatrixAt(i, o.matrix);
      jCrowns.setMatrixAt(i, o.matrix);
      jCrowns.setColorAt(i, col.setHSL(0.27 + rnd() * 0.06, 0.46, 0.28 + rnd() * 0.12));
    });
    jCrowns.instanceColor.needsUpdate = true;
    scene.add(jTrunks, jCrowns);
  }
}
