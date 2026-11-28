import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M, drawnMaterial } from './materials.js';

// High-detail procedural driveway vehicles (+x = nose, +y = up, +z = right side):
//   - assembleGolfCart : Resort Club Car / E-Z-GO electric golf cart with clear fold-down windshield & twin golf bags
//   - assembleC8       : Mid-engine Chevrolet Corvette C8 Stingray (transparent rear engine bay with LT2 V8)
//   - assembleTahoe    : 2026 Chevrolet Tahoe luxury obsidian SUV
//   - assembleBJ30     : 2025 BAIC BJ30 adventure SUV
//
// Design rule: Every sculpted body hull uses exact zero-bloat extrusion (`bevelEnabled: false` with smooth
// analytic vertex sculpting) and a glass-first greenhouse (flush curved `carGlass` core framed by crisp
// outer pillars and roof panels) so zero windows, grilles, headlamps, or badges are ever buried.

const mat = (opts) => new THREE.MeshStandardMaterial(opts);
const phys = (opts) => new THREE.MeshPhysicalMaterial(opts);

const MAT = {
  glossBlack: phys({ color: 0x101216, roughness: 0.14, metalness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.08 }),
  matteClad: mat({ color: 0x202226, roughness: 0.82, metalness: 0.05 }),
  darkTrim: mat({ color: 0x16181c, roughness: 0.55, metalness: 0.15 }),
  chrome: mat({ color: 0xebeef2, roughness: 0.11, metalness: 0.96 }),
  brushedAlu: mat({ color: 0xc2c7ce, roughness: 0.30, metalness: 0.82 }),
  alloy: mat({ color: 0xd8dde3, roughness: 0.20, metalness: 0.88 }),
  darkAlloy: mat({ color: 0x2c3038, roughness: 0.28, metalness: 0.80 }),
  rotor: mat({ color: 0x8e939a, roughness: 0.36, metalness: 0.86 }),
  caliperRed: phys({ color: 0xd01818, roughness: 0.26, metalness: 0.25, clearcoat: 0.7 }),
  goldEmblem: mat({ color: 0xdcb040, roughness: 0.24, metalness: 0.88 }),
  amber: mat({ color: 0xffa018, emissive: 0xff7700, emissiveIntensity: 0.45, roughness: 0.2 }),
  grilleMesh: mat({ color: 0x0d0e11, roughness: 0.65, metalness: 0.35 }),
  engineRed: phys({ color: 0xc61c1c, roughness: 0.36, metalness: 0.25, clearcoat: 0.4 }),
  engineDark: mat({ color: 0x1b1d22, roughness: 0.55, metalness: 0.5 }),
  carbon: mat({ color: 0x181a1f, roughness: 0.32, metalness: 0.35 }),
  // Golf cart materials
  cartIvory: phys({ color: 0xf4f2ec, roughness: 0.22, metalness: 0.05, clearcoat: 0.85, clearcoatRoughness: 0.14 }),
  cartSeat: mat({ color: 0xdacbb0, roughness: 0.78, metalness: 0.02 }),
  cartSeatDark: mat({ color: 0xbaa889, roughness: 0.84 }),
  cartRubber: mat({ color: 0x1c1d20, roughness: 0.90 }),
  cartGlass: phys({
    color: 0xe6f2f6, roughness: 0.06, metalness: 0.0,
    transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide,
  }),
  hatchGlass: phys({
    color: 0x161c22, roughness: 0.07, metalness: 0.15,
    transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide,
  }),
  bagNavy: mat({ color: 0x1f2d45, roughness: 0.76 }),
  bagGreen: mat({ color: 0x264438, roughness: 0.76 }),
  bagRed: mat({ color: 0x9b2424, roughness: 0.72 }),
  bagTrim: mat({ color: 0xdfd3be, roughness: 0.72 }),
};

const add = (parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
};

const box = (parent, x0, y0, z0, x1, y1, z1, material) =>
  add(parent, new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)),
    material, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

const tube = (parent, pts, radius, material, tubularSegs = 18, radialSegs = 8) => {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  return add(parent, new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false), material);
};

/** License plate canvas texture (clean crisp typography). */
function plateMaterial(text, bg = '#f3f4f7', fg = '#152544', bar = '#1e428a') {
  return drawnMaterial(256, 128, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = bar;
    ctx.fillRect(0, 0, w, 24);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = fg;
    ctx.font = 'bold 58px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 12);
  }, { roughness: 0.35, metalness: 0.1 });
}

/** Smoothly sculpted zero-bloat extrusion along Z centered at z=0. */
function sculptLowerBody(shape, width, {
  steps = 14,
  curveSegments = 20,
  creaseAngle = 0.72,
  deform = null,
} = {}) {
  let geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
    steps,
    curveSegments,
  });
  geo.translate(0, 0, -width / 2);
  if (deform) {
    const pos = geo.attributes.position;
    const hw = width / 2;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const out = deform(x, y, z, hw);
      if (out) pos.setXYZ(i, out[0], out[1], out[2]);
    }
  }
  geo.computeVertexNormals();
  geo = toCreasedNormals(geo, creaseAngle);
  return geo;
}

/** Build a smooth closed quad mesh between cross-section stations along X.
 *  Each station: { x, pts: [[y, zHalf], ...] } ordered from bottom to top on the +z side
 *  (mirrored symmetrically to -z). Optional capFront / capRear close the ends cleanly. */
function loftSymmetric(stations, { capFront = true, capRear = true, crease = 0.75 } = {}) {
  // Build full closed cross-section ring (bottom-center -> +z side -> top-center -> -z side)
  const rings = stations.map((st) => {
    const ring = [];
    const pts = st.pts;
    for (let i = 0; i < pts.length; i++) ring.push([st.x, pts[i][0], pts[i][1]]);
    for (let i = pts.length - 1; i >= 0; i--) {
      if (pts[i][1] > 1e-4) ring.push([st.x, pts[i][0], -pts[i][1]]);
    }
    return ring;
  });

  const nRing = rings[0].length;
  const positions = [];
  const indices = [];

  for (let s = 0; s < rings.length; s++) {
    for (let k = 0; k < nRing; k++) {
      positions.push(...rings[s][k]);
    }
  }
  for (let s = 0; s < rings.length - 1; s++) {
    const a0 = s * nRing;
    const b0 = (s + 1) * nRing;
    for (let k = 0; k < nRing; k++) {
      const k1 = (k + 1) % nRing;
      // Check outward winding: stations go from rear (-x) to front (+x), ring goes bottom -> +z -> top -> -z
      indices.push(a0 + k, a0 + k1, b0 + k1);
      indices.push(a0 + k, b0 + k1, b0 + k);
    }
  }
  if (capRear) {
    const cIdx = positions.length / 3;
    const r0 = rings[0];
    let cy = 0;
    for (const p of r0) cy += p[1];
    positions.push(r0[0][0], cy / nRing, 0);
    for (let k = 0; k < nRing; k++) {
      const k1 = (k + 1) % nRing;
      indices.push(cIdx, k1, k);
    }
  }
  if (capFront) {
    const cIdx = positions.length / 3;
    const last = (rings.length - 1) * nRing;
    const rl = rings[rings.length - 1];
    let cy = 0;
    for (const p of rl) cy += p[1];
    positions.push(rl[0][0], cy / nRing, 0);
    for (let k = 0; k < nRing; k++) {
      const k1 = (k + 1) % nRing;
      indices.push(cIdx, last + k, last + k1);
    }
  }

  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo = toCreasedNormals(geo, crease);
  return geo;
}

/** Build a smooth curved 3D glass pane or body panel from a 2D grid of [x, y, z] control points. */
function makePatch(grid) {
  const rows = grid.length;
  const cols = grid[0].length;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = grid[r][c];
      positions.push(p[0], p[1], p[2]);
      uvs.push(c / (cols - 1), r / (rows - 1));
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i00 = r * cols + c;
      const i10 = i00 + 1;
      const i01 = (r + 1) * cols + c;
      const i11 = i01 + 1;
      indices.push(i00, i10, i11, i00, i11, i01);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a contoured tire + multi-spoke alloy rim + brake rotor + optional red caliper. */
function makeDetailedWheel({
  radius, width, spokes = 5, splitSpokes = false,
  rimMat = MAT.alloy, accentMat = MAT.darkAlloy, tireMat,
  caliper = false, front = false, side = 1,
}) {
  const grp = new THREE.Group();
  const rimR = radius * 0.68;
  const hw = width / 2;

  // Contoured tire profile via LatheGeometry (axis Y -> rotated around X so wheel axis is Z)
  const tirePts = [
    new THREE.Vector2(rimR * 0.96, -hw * 0.90),
    new THREE.Vector2(radius * 0.92, -hw),
    new THREE.Vector2(radius, -hw * 0.78),
    new THREE.Vector2(radius, hw * 0.78),
    new THREE.Vector2(radius * 0.92, hw),
    new THREE.Vector2(rimR * 0.96, hw * 0.90),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 28);
  tireGeo.rotateX(Math.PI / 2);
  add(grp, tireGeo, tireMat);

  // Inner dark barrel (open-ended rim drum + deep recessed backing plate so spokes, rotor & caliper are 100% visible!)
  const barrel = new THREE.CylinderGeometry(rimR * 0.96, rimR * 0.96, width * 0.86, 24, 1, true);
  barrel.rotateX(Math.PI / 2);
  add(grp, barrel, MAT.darkTrim);
  const backDisc = new THREE.CylinderGeometry(rimR * 0.94, rimR * 0.94, 0.02, 22);
  backDisc.rotateX(Math.PI / 2);
  add(grp, backDisc, MAT.grilleMesh, 0, 0, -side * (hw * 0.45));

  // Outer machined rim lip ring
  const lip = new THREE.TorusGeometry(rimR * 0.94, radius * 0.048, 10, 28);
  add(grp, lip, rimMat, 0, 0, side * (hw * 0.84));

  // Brake rotor disc + red caliper (clearly visible behind the spokes!)
  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.74, rimR * 0.74, 0.024, 22);
  rotorGeo.rotateX(Math.PI / 2);
  add(grp, rotorGeo, MAT.rotor, 0, 0, side * (hw * 0.34));

  if (caliper) {
    const cal = new THREE.BoxGeometry(rimR * 0.30, rimR * 0.60, 0.065);
    add(grp, cal, MAT.caliperRed, front ? -rimR * 0.48 : rimR * 0.48, rimR * 0.06, side * (hw * 0.44));
  }

  // Center hub + center cap
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.27, 0.06, 16);
  hubGeo.rotateX(Math.PI / 2);
  add(grp, hubGeo, accentMat, 0, 0, side * (hw * 0.72));
  const capGeo = new THREE.CylinderGeometry(rimR * 0.12, rimR * 0.12, 0.068, 14);
  capGeo.rotateX(Math.PI / 2);
  add(grp, capGeo, rimMat, 0, 0, side * (hw * 0.75));

  // Crisp 3D alloy spokes sitting proudly on the outer face
  const spokeLen = rimR * 0.78;
  const spokeW = splitSpokes ? radius * 0.068 : radius * 0.095;
  for (let i = 0; i < spokes; i++) {
    const baseA = (i / spokes) * Math.PI * 2;
    const offsets = splitSpokes ? [-0.15, 0.15] : [0];
    for (const da of offsets) {
      const a = baseA + da;
      const sg = new THREE.BoxGeometry(spokeW, spokeLen, 0.032);
      const rMid = rimR * 0.54;
      const sp = new THREE.Mesh(sg, rimMat);
      sp.position.set(Math.cos(a) * rMid, Math.sin(a) * rMid, side * (hw * 0.76));
      sp.rotation.z = a - Math.PI / 2;
      grp.add(sp);
    }
  }
  return grp;
}

/** Helper to draw circular or trapezoidal wheel-arch cutout along bottom edge of a 2D side Shape. */
function traceBottomWithArches(shape, xBack, xFront, ySill, wb, wheelR, archGap, squared = false) {
  const ra = wheelR + archGap;
  const xR = -wb / 2;
  const xF = wb / 2;
  const cy = wheelR;
  shape.moveTo(xBack, ySill);

  for (const cx of [xR, xF]) {
    if (squared) {
      const hArch = cy + ra * 0.92;
      shape.lineTo(cx - ra * 1.06, ySill);
      shape.lineTo(cx - ra * 0.96, cy + ra * 0.45);
      shape.lineTo(cx - ra * 0.55, hArch);
      shape.lineTo(cx + ra * 0.55, hArch);
      shape.lineTo(cx + ra * 0.96, cy + ra * 0.45);
      shape.lineTo(cx + ra * 1.06, ySill);
    } else {
      const dy = Math.max(-ra * 0.85, ySill - cy);
      const dx = Math.sqrt(Math.max(0.001, ra * ra - dy * dy));
      const a0 = Math.atan2(dy, -dx);
      const a1 = Math.atan2(dy, dx);
      shape.lineTo(cx - dx, ySill);
      shape.absarc(cx, cy, ra, a0, a1, true);
    }
  }
  shape.lineTo(xFront, ySill);
}

/** Add recessed dark wheel-well backing barrels so you never see through under the fenders. */
function addWheelWells(g, wb, wheelR, archGap, halfW) {
  const ra = wheelR + archGap - 0.01;
  for (const cx of [-wb / 2, wb / 2]) {
    const well = new THREE.CylinderGeometry(ra, ra, halfW * 1.84, 22, 1, false, 0, Math.PI);
    well.rotateX(Math.PI / 2);
    well.rotateZ(Math.PI);
    // Use dark matte closed cylinder tucked inside body
    const inner = new THREE.CylinderGeometry(ra * 0.96, ra * 0.96, halfW * 1.72, 20);
    inner.rotateX(Math.PI / 2);
    add(g, inner, MAT.grilleMesh, cx, wheelR + 0.02, 0);
  }
}

/** Add a sleek contoured side mirror on a gloss-black stalk. */
function addSideMirror(g, x, y, z, side, capMat, size = 1.0) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  add(grp, new THREE.BoxGeometry(0.07 * size, 0.032 * size, 0.08 * size), MAT.glossBlack, 0, -0.01, side * 0.03 * size);
  const cap = new THREE.SphereGeometry(0.085 * size, 14, 10);
  cap.scale(1.15, 0.62, 1.38);
  add(grp, cap, capMat, -0.02 * size, 0.015 * size, side * 0.11 * size);
  // Mirror glass face pointing rearward (-x)
  add(grp, new THREE.BoxGeometry(0.012, 0.085 * size, 0.15 * size), MAT.chrome,
    -0.088 * size, 0.012 * size, side * 0.11 * size);
  g.add(grp);
}

// ============================================================================
// 1. RESORT ELECTRIC GOLF CART (Club Car / E-Z-GO style)
// ============================================================================
export function assembleGolfCart(shared) {
  const s = {
    name: 'golf cart', L: 2.42, W: 1.24, Ht: 1.88, wb: 1.62, wheelR: 0.23,
    top: 8.5, accel: 3.5, engine: 'electric', open: true,
    paint: 0xf4f2ec, metalness: 0.06, env: 0.55,
    eye: [-0.14, 1.24, -0.27],
  };

  const g = new THREE.Group();
  const tail = shared.tailLamp.clone();
  const backup = shared.backupLamp.clone();
  const bodyW = 1.12;
  const hw = bodyW / 2;

  // ---- Black steel chassis & ribbed rubber floorboard
  box(g, -1.10, 0.22, -0.46, 1.04, 0.28, 0.46, MAT.darkTrim);
  box(g, -0.15, 0.28, -0.52, 0.64, 0.32, 0.52, MAT.cartRubber);
  for (let i = 0; i < 7; i++) {
    const rz = -0.42 + i * 0.14;
    box(g, -0.08, 0.32, rz - 0.018, 0.58, 0.332, rz + 0.018, MAT.matteClad);
  }
  // Accelerator & brake pedals
  add(g, new THREE.BoxGeometry(0.02, 0.13, 0.05), MAT.matteClad, 0.50, 0.38, -0.14, 0, 0, -0.45);
  add(g, new THREE.BoxGeometry(0.02, 0.11, 0.09), MAT.matteClad, 0.48, 0.40, -0.25, 0, 0, -0.42);
  // Side rocker scuff guards
  for (const side of [-1, 1]) {
    box(g, -0.56, 0.25, side * 0.53, 0.66, 0.33, side * 0.57, MAT.matteClad);
  }

  // ---- Sculpted ivory front cowl (zero-bloat exact surface!)
  const cowlShape = new THREE.Shape();
  cowlShape.moveTo(0.46, 0.30);
  cowlShape.lineTo(1.06, 0.30);
  cowlShape.quadraticCurveTo(1.19, 0.35, 1.18, 0.56);
  cowlShape.quadraticCurveTo(1.15, 0.78, 0.96, 0.84);
  cowlShape.lineTo(0.56, 0.87);
  cowlShape.lineTo(0.46, 0.84);
  cowlShape.closePath();
  const cowlGeo = sculptLowerBody(cowlShape, bodyW, {
    steps: 12,
    creaseAngle: 0.78,
    deform: (x, y, z, halfW) => {
      const zn = Math.abs(z) / halfW;
      const frontT = Math.max(0, (x - 0.55) / 0.64);
      const sx = x - 0.045 * frontT * zn * zn;
      const sy = y + 0.020 * (1 - zn * zn) * Math.max(0, (y - 0.65) / 0.22);
      const sz = z * (1 - 0.055 * frontT * frontT);
      return [sx, sy, sz];
    },
  });
  add(g, cowlGeo, MAT.cartIvory);

  // ---- Front curved black bumper + proud oval LED headlamps + nose grille emblem
  const fBump = new THREE.BoxGeometry(0.11, 0.11, bodyW + 0.08);
  add(g, fBump, MAT.matteClad, 1.18, 0.35, 0);
  for (const side of [-1, 1]) {
    add(g, new THREE.CylinderGeometry(0.055, 0.055, 0.11, 12), MAT.matteClad, 1.15, 0.35, side * (hw + 0.02));
    // Proud black headlamp bezel + chrome ring + glowing LED oval lens
    const hlX = 1.145;
    const hlZ = side * 0.35;
    const bezel = new THREE.CylinderGeometry(0.068, 0.072, 0.04, 18);
    bezel.rotateZ(Math.PI / 2);
    bezel.scale(1, 0.72, 1.25);
    add(g, bezel, MAT.glossBlack, hlX, 0.58, hlZ, 0, -side * 0.14, 0);
    const lens = new THREE.CylinderGeometry(0.054, 0.054, 0.045, 18);
    lens.rotateZ(Math.PI / 2);
    lens.scale(1, 0.68, 1.22);
    add(g, lens, shared.headlamp, hlX + 0.008, 0.58, hlZ, 0, -side * 0.14, 0);
    // Amber corner accent
    add(g, new THREE.BoxGeometry(0.02, 0.026, 0.04), MAT.amber, hlX - 0.015, 0.58, side * 0.455);
  }
  // Subtle black front grille vent + chrome resort emblem
  add(g, new THREE.BoxGeometry(0.025, 0.055, 0.38), MAT.grilleMesh, 1.175, 0.46, 0);
  add(g, new THREE.CylinderGeometry(0.036, 0.036, 0.016, 16), MAT.chrome, 1.165, 0.64, 0, 0, 0, Math.PI / 2);
  add(g, new THREE.CylinderGeometry(0.026, 0.026, 0.018, 16), MAT.bagGreen, 1.168, 0.64, 0, 0, 0, Math.PI / 2);

  // ---- Dashboard console (cupholders, steering column mount, charge gauge, key switch)
  box(g, 0.43, 0.72, -0.53, 0.60, 0.87, 0.53, MAT.matteClad);
  for (const cz of [-0.41, 0.04, 0.41]) {
    add(g, new THREE.CylinderGeometry(0.042, 0.038, 0.05, 14), MAT.darkTrim, 0.51, 0.865, cz);
  }
  const gaugeMat = drawnMaterial(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#11151b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(14, 18, 78, 28);
    ctx.fillStyle = '#334155';
    ctx.fillRect(96, 18, 18, 28);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 14, 108, 36);
  }, { roughness: 0.3 });
  add(g, new THREE.BoxGeometry(0.012, 0.05, 0.11), gaugeMat, 0.425, 0.80, 0.19);
  add(g, new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10), MAT.chrome, 0.425, 0.80, -0.05, 0, 0, Math.PI / 2);

  // ---- Steering column & raked 3-spoke steering wheel
  const col = new THREE.Group();
  col.position.set(0.42, 0.77, -0.27);
  col.rotation.z = -0.46;
  add(col, new THREE.CylinderGeometry(0.026, 0.032, 0.42, 12), MAT.matteClad, -0.14, 0, 0, 0, 0, Math.PI / 2);
  add(col, new THREE.CylinderGeometry(0.055, 0.065, 0.09, 14), MAT.cartRubber, 0.02, 0, 0, 0, 0, Math.PI / 2);
  const rimFrame = new THREE.Group();
  rimFrame.position.set(-0.28, 0, 0);
  rimFrame.rotation.y = Math.PI / 2;
  const spinner = new THREE.Group();
  add(spinner, new THREE.TorusGeometry(0.155, 0.017, 10, 26), MAT.cartRubber);
  add(spinner, new THREE.CylinderGeometry(0.044, 0.044, 0.032, 16), MAT.matteClad, 0, 0, 0, Math.PI / 2, 0, 0);
  add(spinner, new THREE.CylinderGeometry(0.020, 0.020, 0.036, 12), MAT.chrome, 0, 0, 0, Math.PI / 2, 0, 0);
  for (const a of [0.25, Math.PI - 0.25, -Math.PI / 2]) {
    add(spinner, new THREE.BoxGeometry(0.024, 0.13, 0.016), MAT.matteClad,
      Math.cos(a) * 0.072, Math.sin(a) * 0.072, 0, 0, 0, a - Math.PI / 2);
  }
  rimFrame.add(spinner);
  col.add(rimFrame);
  g.add(col);
  g.userData.steering = spinner;

  // ---- Rear ivory body tub (exact zero-bloat sculpt)
  const rearShape = new THREE.Shape();
  rearShape.moveTo(-1.14, 0.30);
  rearShape.lineTo(-0.14, 0.30);
  rearShape.lineTo(-0.08, 0.65);
  rearShape.lineTo(-0.62, 0.67);
  rearShape.lineTo(-1.08, 0.64);
  rearShape.quadraticCurveTo(-1.17, 0.62, -1.17, 0.44);
  rearShape.closePath();
  const rearGeo = sculptLowerBody(rearShape, bodyW, {
    steps: 10,
    creaseAngle: 0.78,
    deform: (x, y, z, halfW) => {
      const zn = Math.abs(z) / halfW;
      const rearT = Math.max(0, (-0.75 - x) / 0.42);
      return [x + 0.025 * rearT * zn * zn, y, z * (1 - 0.03 * rearT * rearT)];
    },
  });
  add(g, rearGeo, MAT.cartIvory);
  // Subtle black body-side accent rub rail
  for (const side of [-1, 1]) {
    box(g, -1.04, 0.48, side * (hw - 0.01), -0.18, 0.515, side * (hw + 0.018), MAT.matteClad);
  }

  // ---- Contoured pleated tan bench seat & backrest + black hip-restraint hoops
  box(g, -0.58, 0.65, -0.52, 0.04, 0.75, 0.52, MAT.cartSeat);
  add(g, new THREE.CylinderGeometry(0.052, 0.052, 1.04, 14), MAT.cartSeat, 0.04, 0.70, 0, Math.PI / 2, 0, 0);
  for (let i = -3; i <= 3; i++) {
    box(g, -0.54, 0.745, i * 0.14 - 0.008, 0.04, 0.758, i * 0.14 + 0.008, MAT.cartSeatDark);
  }
  box(g, -0.62, 0.75, -0.50, -0.49, 1.13, 0.50, MAT.cartSeat);
  add(g, new THREE.CylinderGeometry(0.056, 0.056, 1.00, 14), MAT.cartSeat, -0.555, 1.13, 0, Math.PI / 2, 0, 0);
  for (const side of [-1, 1]) {
    const zH = side * 0.535;
    tube(g, [
      [-0.48, 0.71, zH],
      [-0.45, 0.90, zH],
      [-0.14, 0.90, zH],
      [-0.08, 0.71, zH],
    ], 0.016, MAT.matteClad, 16, 8);
  }

  // ---- Rear sweater basket + twin golf bags with full club sets
  box(g, -0.78, 0.72, -0.44, -0.60, 0.88, 0.44, MAT.matteClad);
  box(g, -0.76, 0.75, -0.41, -0.62, 0.89, 0.41, MAT.darkTrim);
  box(g, -1.12, 0.64, -0.48, -0.78, 0.69, 0.48, MAT.cartRubber);

  const bagColors = [MAT.bagNavy, MAT.bagGreen];
  const coverColors = [MAT.bagRed, MAT.bagNavy];
  for (let b = 0; b < 2; b++) {
    const bz = b === 0 ? -0.23 : 0.23;
    const bx = -0.94;
    const bag = new THREE.Group();
    bag.position.set(bx, 0.68, bz);
    bag.rotation.z = -0.09;
    add(bag, new THREE.CylinderGeometry(0.112, 0.10, 0.76, 16), bagColors[b], 0, 0.38, 0);
    add(bag, new THREE.CylinderGeometry(0.122, 0.118, 0.045, 16), MAT.bagTrim, 0, 0.76, 0);
    add(bag, new THREE.BoxGeometry(0.085, 0.34, 0.15), MAT.bagTrim, -0.09, 0.25, 0);
    add(bag, new THREE.BoxGeometry(0.075, 0.20, 0.12), bagColors[b], -0.095, 0.54, 0);
    // Strapping buckle around waist of bag
    add(bag, new THREE.TorusGeometry(0.115, 0.012, 6, 18), MAT.matteClad, 0, 0.46, 0, Math.PI / 2, 0, 0);
    // Driver + fairway wood + 4 irons
    for (let c = 0; c < 6; c++) {
      const ca = (c / 6) * Math.PI * 2;
      const len = c === 0 ? 0.33 : c === 1 ? 0.28 : 0.22 + (c % 2) * 0.04;
      const cx = Math.cos(ca) * 0.052;
      const cz = Math.sin(ca) * 0.052;
      add(bag, new THREE.CylinderGeometry(0.0055, 0.0055, len, 6), MAT.chrome, cx, 0.76 + len / 2, cz);
      if (c < 2) {
        // Club headcover
        const hc = new THREE.SphereGeometry(c === 0 ? 0.036 : 0.028, 10, 8);
        hc.scale(1.3, 0.9, 1.0);
        add(bag, hc, coverColors[(b + c) % 2], cx + 0.012, 0.76 + len, cz);
      } else {
        add(bag, new THREE.BoxGeometry(0.034, 0.024, 0.010), MAT.chrome, cx + 0.01, 0.76 + len, cz);
      }
    }
    g.add(bag);
  }
  box(g, -0.82, 1.12, -0.45, -0.77, 1.16, 0.45, MAT.matteClad);

  // ---- Swept canopy struts + molded canopy roof with rainwater drip rail
  for (const side of [-1, 1]) {
    const zS = side * 0.52;
    tube(g, [
      [0.64, 0.82, zS],
      [0.57, 1.28, zS * 0.98],
      [0.48, 1.74, zS * 0.95],
    ], 0.018, MAT.glossBlack, 14, 8);
    tube(g, [
      [-0.96, 0.64, zS],
      [-0.92, 1.24, zS * 0.97],
      [-0.88, 1.74, zS * 0.95],
    ], 0.019, MAT.glossBlack, 14, 8);
  }

  // Clear split fold-down windshield
  const wsH = 0.84;
  const wsW = 0.98;
  const wsGrp = new THREE.Group();
  wsGrp.position.set(0.56, 1.28, 0);
  wsGrp.rotation.z = 0.175;
  add(wsGrp, new THREE.BoxGeometry(0.010, wsH, wsW), MAT.cartGlass);
  add(wsGrp, new THREE.BoxGeometry(0.018, 0.022, wsW + 0.03), MAT.matteClad, 0, 0.02, 0);
  add(wsGrp, new THREE.BoxGeometry(0.020, 0.022, wsW + 0.03), MAT.matteClad, 0, -wsH / 2, 0);
  add(wsGrp, new THREE.BoxGeometry(0.020, 0.022, wsW + 0.03), MAT.matteClad, 0, wsH / 2, 0);
  g.add(wsGrp);

  // Molded canopy roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.08, 1.74);
  roofShape.lineTo(0.76, 1.74);
  roofShape.quadraticCurveTo(0.84, 1.77, 0.72, 1.82);
  roofShape.lineTo(-1.02, 1.83);
  roofShape.quadraticCurveTo(-1.12, 1.80, -1.08, 1.74);
  const roofGeo = sculptLowerBody(roofShape, 1.24, {
    steps: 10,
    creaseAngle: 0.78,
    deform: (x, y, z, halfW) => {
      const zn = Math.abs(z) / halfW;
      return [x, y + 0.035 * (1 - zn * zn), z];
    },
  });
  add(g, roofGeo, MAT.cartIvory);
  // Roof underside liner
  box(g, -0.98, 1.732, -0.54, 0.66, 1.744, 0.54, MAT.cartSeatDark);

  // ---- Rear bumper & LED tail lamps
  add(g, new THREE.BoxGeometry(0.09, 0.09, bodyW + 0.06), MAT.matteClad, -1.18, 0.34, 0);
  for (const side of [-1, 1]) {
    box(g, -1.195, 0.45, side * 0.36 - 0.09, -1.145, 0.56, side * 0.36 + 0.09, MAT.glossBlack);
    box(g, -1.202, 0.47, side * 0.36 - 0.075, -1.16, 0.525, side * 0.36 + 0.075, tail);
    box(g, -1.202, 0.528, side * 0.36 - 0.075, -1.16, 0.550, side * 0.36 + 0.075, MAT.amber);
  }
  box(g, -1.20, 0.47, -0.075, -1.16, 0.54, 0.075, backup);

  // ---- 4 turf alloy wheels
  g.userData.wheels = [];
  for (const [x, z, front] of [
    [0.80, -0.57, true], [0.80, 0.57, true],
    [-0.82, -0.57, false], [-0.82, 0.57, false],
  ]) {
    const w = makeDetailedWheel({
      radius: s.wheelR, width: 0.175, spokes: 6,
      rimMat: MAT.alloy, accentMat: MAT.darkAlloy, tireMat: shared.tire,
      caliper: false, front, side: Math.sign(z),
    });
    w.position.set(x, s.wheelR, z);
    g.add(w);
    g.userData.wheels.push({ grp: w, front });
  }

  return { group: g, spec: s, paint: MAT.cartIvory.clone(), tail, backup };
}

// ============================================================================
// 2. CORVETTE C8 STINGRAY (Mid-Engine Supercar with Visible Red LT2 V8)
// ============================================================================
export function assembleC8(spec, paintwork, shared) {
  const g = new THREE.Group();
  const tail = shared.tailLamp.clone();
  const backup = shared.backupLamp.clone();
  const hx = spec.L / 2;   // 2.315
  const hw = spec.W / 2;   // 0.965
  const wr = spec.wheelR;  // 0.35

  // ---- 1. Sculpted Lower Body Hull (exact zero-bloat profile with wheel arches)
  // Lower body spans sill (0.17) to beltline (0.76 front -> 0.94 rear haunch)
  const lower = new THREE.Shape();
  traceBottomWithArches(lower, -hx + 0.02, hx - 0.04, 0.17, spec.wb, wr, 0.055, false);
  lower.lineTo(hx, 0.34);                        // low sharp arrow nose tip
  lower.quadraticCurveTo(hx - 0.04, 0.52, hx - 0.34, 0.62); // front bumper over-nose
  lower.lineTo(hx - 0.96, 0.78);                 // long low hood to windshield base
  lower.lineTo(-0.35, 0.85);                     // door beltline rising toward mid-engine
  lower.lineTo(-hx + 0.32, 0.96);                // muscular rear haunch crest
  lower.lineTo(-hx + 0.02, 0.93);                // sharp rear deck spoiler edge
  lower.lineTo(-hx, 0.36);                       // vertical rear fascia
  lower.closePath();

  // Exact surface formula so every trim piece aligns to the millimeter!
  const c8Deform = (x, y, z, halfW) => {
    const zn = Math.abs(z) / halfW;
    const frontT = Math.max(0, (x - 0.65) / (hx - 0.65));
    const rearT = Math.max(0, (-1.15 - x) / (hx - 1.15));
    // Pointed arrow nose plan-view sweep
    const arrowPull = 0.20 * frontT * frontT * (zn * zn);
    const rearPull = 0.06 * rearT * rearT * (zn * zn);
    // Subtle rocker tuck-under + muscular rear haunch width flare
    const rockerTuck = y < 0.38 ? (0.38 - y) * 0.18 : 0;
    const rearFlare = Math.exp(-Math.pow((x + spec.wb / 2) / 0.68, 2)) * 0.045 * Math.max(0, (y - 0.35) / 0.55);
    const frontTaper = 0.085 * frontT * frontT;
    const zScale = 1 - frontTaper - rockerTuck + rearFlare;
    // Hood valley vs raised front fender peaks + recessed mid-engine hatch trough!
    let yOff = 0;
    if (x > 0.75 && y > 0.50) {
      // Raised fender shoulders at |z|~0.72*hw, sculpted valley in center
      yOff += 0.042 * Math.sin(zn * Math.PI) * frontT;
      yOff -= 0.028 * (1 - zn * zn) * frontT;
    }
    if (x < -0.35 && x > -hx + 0.16 && y > 0.84) {
      // Recessed central engine bay trough between the two rear flying buttresses!
      const inTrough = Math.max(0, 1 - Math.pow(zn / 0.52, 4));
      yOff -= 0.14 * inTrough;
    }
    return [x - arrowPull + rearPull, y + yOff, z * zScale];
  };

  add(g, sculptLowerBody(lower, spec.W, { steps: 18, creaseAngle: 0.62, deform: c8Deform }), paintwork);
  addWheelWells(g, spec.wb, wr, 0.055, hw);

  // ---- 2. Glass-First Teardrop Canopy Greenhouse (`shared.carGlass` core + crisp outer roof & pillars)
  // Windshield base x=1.24, y=0.77 -> roof front x=0.38, y=1.18 -> roof rear x=-0.42, y=1.17 -> rear cabin wall x=-0.62, y=0.86
  const glassStations = [
    { x: -0.62, pts: [[0.84, 0.79], [1.02, 0.73], [1.14, 0.60]] },
    { x: -0.42, pts: [[0.84, 0.81], [1.04, 0.74], [1.165, 0.60]] },
    { x:  0.38, pts: [[0.80, 0.83], [1.02, 0.74], [1.175, 0.60]] },
    { x:  0.84, pts: [[0.78, 0.84], [0.92, 0.76], [1.00, 0.66]] },
    { x:  1.28, pts: [[0.75, 0.82], [0.78, 0.76], [0.79, 0.68]] },
  ];
  add(g, loftSymmetric(glassStations, { capFront: true, capRear: true, crease: 0.9 }), shared.carGlass);

  // Sculpted painted targa roof panel sitting cleanly on top of the glass canopy (slim so cockpit view stays wide open!)
  const roofStations = [
    { x: -0.46, pts: [[1.195, 0.595], [1.225, 0.54], [1.24, 0.0]] },
    { x: -0.02, pts: [[1.200, 0.605], [1.235, 0.55], [1.25, 0.0]] },
    { x:  0.40, pts: [[1.195, 0.595], [1.225, 0.53], [1.235, 0.0]] },
  ];
  add(g, loftSymmetric(roofStations, { capFront: true, capRear: true, crease: 0.7 }), paintwork);

  // Slim gloss-black A-pillars framing the curved windshield
  for (const side of [-1, 1]) {
    tube(g, [
      [1.26, 0.77, side * 0.79],
      [0.84, 0.99, side * 0.71],
      [0.39, 1.18, side * 0.61],
    ], 0.024, MAT.glossBlack, 12, 8);
    // Painted flying buttresses sweeping back from the B-pillar roof down to the rear haunches!
    const butShape = new THREE.Shape();
    butShape.moveTo(-hx + 0.14, 0.93);
    butShape.lineTo(-0.34, 1.215);
    butShape.lineTo(-0.56, 1.205);
    butShape.lineTo(-0.68, 0.84);
    butShape.lineTo(-hx + 0.14, 0.86);
    butShape.closePath();
    const butGeo = sculptLowerBody(butShape, 0.24, {
      steps: 6,
      creaseAngle: 0.6,
      deform: (x, y, z) => {
        // Angle inward toward the top to follow the canopy tumblehome
        const yT = Math.max(0, (y - 0.84) / 0.38);
        return [x, y, z + side * (0.72 - 0.14 * yT)];
      },
    });
    add(g, butGeo, paintwork);
  }

  // ---- 3. Visible Mid-Engine LT2 V8 Under Clear Tinted Hatch Glass!
  // Dark carbon engine bay floor in the recessed rear trough
  box(g, -hx + 0.22, 0.77, -0.44, -0.58, 0.82, 0.44, MAT.carbon);
  // Crimson LT2 V8 intake plenum + 8 sculpted metallic runners + chrome fuel rails
  box(g, -1.68, 0.82, -0.22, -0.78, 0.90, 0.22, MAT.engineDark);
  box(g, -1.62, 0.89, -0.15, -0.82, 0.96, 0.15, MAT.engineRed);
  for (let r = 0; r < 4; r++) {
    const rx = -1.52 + r * 0.21;
    for (const side of [-1, 1]) {
      add(g, new THREE.CylinderGeometry(0.020, 0.020, 0.17, 10), MAT.brushedAlu,
        rx, 0.915, side * 0.20, Math.PI / 2 - side * 0.35, 0, 0);
    }
  }
  for (const side of [-1, 1]) {
    add(g, new THREE.CylinderGeometry(0.011, 0.011, 0.80, 10), MAT.chrome,
      -1.22, 0.935, side * 0.24, 0, 0, Math.PI / 2);
    // Dark heat-extractor louver slats flanking the hatch window
    for (let l = 0; l < 6; l++) {
      box(g, -1.68 + l * 0.14, 0.94 + l * 0.014, side * 0.44 - 0.05,
        -1.60 + l * 0.14, 0.96 + l * 0.014, side * 0.44 + 0.05, MAT.glossBlack);
    }
  }
  // Sloped clear tinted engine hatch glass window spanning cleanly between the buttresses!
  const hatchGrid = [
    [[-1.84, 0.955, -0.42], [-1.84, 0.975, 0], [-1.84, 0.955, 0.42]],
    [[-1.22, 1.045, -0.45], [-1.22, 1.070, 0], [-1.22, 1.045, 0.45]],
    [[-0.56, 1.155, -0.47], [-0.56, 1.175, 0], [-0.56, 1.155, 0.47]],
  ];
  add(g, makePatch(hatchGrid), MAT.hatchGlass);
  // Gloss-black perimeter frame around hatch glass
  for (const side of [-1, 1]) {
    tube(g, [[-1.84, 0.96, side * 0.43], [-0.56, 1.16, side * 0.47]], 0.016, MAT.glossBlack, 8, 6);
  }
  box(g, -1.86, 0.94, -0.44, -1.81, 0.975, 0.44, MAT.glossBlack);

  // ---- 4. Signature Side Boomerang Intake Scoops & Carbon Side Skirts
  for (const side of [-1, 1]) {
    const zS = side * (hw - 0.01);
    const boom = new THREE.Shape();
    boom.moveTo(-0.34, 0.36);
    boom.lineTo(0.06, 0.56);
    boom.lineTo(-0.24, 0.80);
    boom.lineTo(-0.46, 0.78);
    boom.lineTo(-0.18, 0.56);
    boom.lineTo(-0.52, 0.36);
    boom.closePath();
    const bGeo = new THREE.ExtrudeGeometry(boom, { depth: 0.06, bevelEnabled: false });
    bGeo.translate(0, 0, -0.03);
    add(g, bGeo, MAT.glossBlack, 0, 0, zS);
    // Horizontal intake splitter blade inside scoop
    box(g, -0.40, 0.545, zS - 0.025, 0.02, 0.575, zS + 0.025, MAT.carbon);
    // Carbon side skirt rocker extension
    box(g, -0.96, 0.145, side * (hw - 0.06), 0.94, 0.185, side * (hw + 0.015), MAT.glossBlack);
  }

  // ---- 5. Front Aero Splitter, Twin Intakes, Swept L-Shaped LED Headlamps & Nose Badge
  // Full-width carbon front splitter proud of the arrow nose
  const splitShape = new THREE.Shape();
  splitShape.moveTo(hx - 0.36, -hw * 0.94);
  splitShape.lineTo(hx - 0.10, -hw * 0.86);
  splitShape.lineTo(hx + 0.07, 0);
  splitShape.lineTo(hx - 0.10, hw * 0.86);
  splitShape.lineTo(hx - 0.36, hw * 0.94);
  splitShape.closePath();
  const splitGeo = new THREE.ExtrudeGeometry(splitShape, { depth: 0.032, bevelEnabled: false });
  splitGeo.rotateX(Math.PI / 2);
  add(g, splitGeo, MAT.glossBlack, 0, 0.175, 0);

  for (const side of [-1, 1]) {
    // Swept front radiator intake grilles flanking the center beak
    add(g, new THREE.BoxGeometry(0.12, 0.17, 0.52), MAT.grilleMesh,
      hx - 0.13, 0.27, side * 0.44, 0, -side * 0.24, 0);
    // Horizontal intake splitter vane
    add(g, new THREE.BoxGeometry(0.14, 0.018, 0.52), MAT.glossBlack,
      hx - 0.11, 0.27, side * 0.44, 0, -side * 0.24, 0);
    // Swept-back L-shaped LED headlamp cluster nestled flush into the front fender crest
    const hlGrp = new THREE.Group();
    hlGrp.position.set(hx - 0.50, 0.635, side * 0.67);
    hlGrp.rotation.set(side * 0.08, -side * 0.20, -0.25);
    add(hlGrp, new THREE.BoxGeometry(0.48, 0.026, 0.165), MAT.glossBlack, 0, 0, 0);
    // Razor-sharp white LED DRL signature sweeping along outer & front edge
    add(hlGrp, new THREE.BoxGeometry(0.45, 0.014, 0.036), shared.headlamp, 0.01, 0.014, side * 0.052);
    add(hlGrp, new THREE.BoxGeometry(0.05, 0.015, 0.145), shared.headlamp, 0.21, 0.014, 0);
    // Dual recessed projector lenses inside black housing
    add(hlGrp, new THREE.BoxGeometry(0.10, 0.014, 0.058), shared.headlamp, 0.08, 0.012, -side * 0.02);
    add(hlGrp, new THREE.BoxGeometry(0.10, 0.014, 0.058), shared.headlamp, -0.07, 0.012, -side * 0.02);
    g.add(hlGrp);
  }
  // Crossed-flags emblem on hood nose
  add(g, new THREE.BoxGeometry(0.08, 0.012, 0.075), MAT.goldEmblem, hx - 0.26, 0.578, 0, 0, 0, -0.32);

  // ---- 6. Z51 Pedestal Rear Wing, Quad L-Shaped Tail Lamps, Diffuser & Quad Chrome Exhausts
  // Rear wing airfoil blade + angled endplates + twin stanchions
  add(g, new THREE.BoxGeometry(0.24, 0.034, spec.W * 0.92), MAT.glossBlack, -hx - 0.01, 1.07, 0, 0, 0, 0.10);
  for (const side of [-1, 1]) {
    add(g, new THREE.BoxGeometry(0.29, 0.11, 0.026), MAT.glossBlack, -hx - 0.01, 1.06, side * (hw * 0.92));
    add(g, new THREE.BoxGeometry(0.14, 0.15, 0.038), MAT.glossBlack, -hx + 0.06, 0.99, side * 0.44);
  }
  // Recessed dark rear fascia panel
  box(g, -hx - 0.025, 0.62, -0.84, -hx + 0.03, 0.80, 0.84, MAT.glossBlack);
  for (const side of [-1, 1]) {
    // Dual twin-L red LED tail lamps per side (iconic C8 signature!)
    for (const tz of [side * 0.48, side * 0.70]) {
      box(g, -hx - 0.04, 0.69, tz - 0.085, -hx - 0.01, 0.77, tz + 0.085, tail);
      box(g, -hx - 0.042, 0.66, tz - 0.075, -hx - 0.012, 0.688, tz + 0.04, tail);
    }
    // Slim white backup strip under inner lamp
    box(g, -hx - 0.04, 0.635, side * 0.48 - 0.07, -hx - 0.01, 0.658, side * 0.48 + 0.07, backup);
    // Corner rear heat-extractor vents
    box(g, -hx - 0.022, 0.42, side * 0.68 - 0.14, -hx + 0.02, 0.56, side * 0.68 + 0.14, MAT.grilleMesh);
  }
  // Rear license plate + Stingray emblem
  const c8Plate = plateMaterial('C8-Z51', '#f8fafc', '#991b1b', '#111827');
  add(g, new THREE.BoxGeometry(0.016, 0.14, 0.28), c8Plate, -hx - 0.018, 0.48, 0);
  add(g, new THREE.BoxGeometry(0.016, 0.026, 0.22), MAT.chrome, -hx - 0.026, 0.835, 0);

  // Aggressive 4-fin carbon diffuser + quad outboard chrome exhaust tips
  box(g, -hx - 0.04, 0.15, -0.82, -hx + 0.20, 0.30, 0.82, MAT.glossBlack);
  for (const fz of [-0.36, -0.13, 0.13, 0.36]) {
    box(g, -hx - 0.07, 0.14, fz - 0.015, -hx + 0.08, 0.31, fz + 0.015, MAT.carbon);
  }
  for (const side of [-1, 1]) {
    for (const oz of [0.56, 0.69]) {
      const tip = new THREE.CylinderGeometry(0.048, 0.048, 0.12, 16);
      tip.rotateZ(Math.PI / 2);
      add(g, tip, MAT.chrome, -hx - 0.03, 0.23, side * oz);
      const bore = new THREE.CylinderGeometry(0.036, 0.036, 0.128, 14);
      bore.rotateZ(Math.PI / 2);
      add(g, bore, MAT.grilleMesh, -hx - 0.035, 0.23, side * oz);
    }
  }

  // ---- 7. Side Mirrors
  for (const side of [-1, 1]) {
    addSideMirror(g, 0.82, 0.82, side * (hw - 0.06), side, paintwork, 0.92);
  }

  // ---- 8. Forged Split-5-Spoke Wheels with Red Brembo Calipers
  g.userData.wheels = [];
  for (const [x, front] of [[spec.wb / 2, true], [-spec.wb / 2, false]]) {
    for (const side of [-1, 1]) {
      const w = makeDetailedWheel({
        radius: wr, width: front ? 0.26 : 0.31, spokes: 5, splitSpokes: true,
        rimMat: MAT.alloy, accentMat: MAT.darkAlloy, tireMat: shared.tire,
        caliper: true, front, side,
      });
      w.position.set(x, wr, side * (hw - (front ? 0.12 : 0.13)));
      g.add(w);
      g.userData.wheels.push({ grp: w, front });
    }
  }

  return { group: g, spec, paint: paintwork, tail, backup };
}

// ============================================================================
// 3. 2026 CHEVROLET TAHOE (Full-Size Luxury Black SUV)
// ============================================================================
export function assembleTahoe(spec, paintwork, shared) {
  const g = new THREE.Group();
  const tail = shared.tailLamp.clone();
  const backup = shared.backupLamp.clone();
  const hx = spec.L / 2;   // 2.685
  const hw = spec.W / 2;   // 1.03
  const wr = spec.wheelR;  // 0.43

  // ---- 1. Sculpted Lower Body (sill 0.33 -> tall horizontal beltline 1.28)
  const lower = new THREE.Shape();
  traceBottomWithArches(lower, -hx + 0.03, hx - 0.03, 0.33, spec.wb, wr, 0.075, false);
  lower.lineTo(hx, 0.44);
  lower.lineTo(hx, 1.18);
  lower.quadraticCurveTo(hx - 0.02, 1.27, hx - 0.14, 1.29); // tall bold SUV hood nose
  lower.lineTo(hx - 1.38, 1.31);                             // cowl base
  lower.lineTo(-hx + 0.06, 1.29);                            // crisp horizontal shoulder line
  lower.lineTo(-hx, 1.20);
  lower.lineTo(-hx, 0.38);
  lower.closePath();

  add(g, sculptLowerBody(lower, spec.W, {
    steps: 14,
    creaseAngle: 0.66,
    deform: (x, y, z, halfW) => {
      const zn = Math.abs(z) / halfW;
      const frontT = Math.max(0, (x - (hx - 0.65)) / 0.65);
      const rearT = Math.max(0, ((-hx + 0.45) - x) / 0.45);
      // Slight gentle nose/tail corner wrap (only 4.5cm at outer corners!)
      const xPull = 0.045 * frontT * (zn * zn) - 0.035 * rearT * (zn * zn);
      const tuck = y < 0.50 ? (0.50 - y) * 0.14 : 0;
      const crown = (x > hx - 1.38 && y > 1.24) ? 0.032 * (1 - zn * zn) : 0;
      return [x - xPull, y + crown, z * (1 - tuck - 0.025 * frontT * frontT)];
    },
  }), paintwork);
  addWheelWells(g, spec.wb, wr, 0.075, hw);

  // ---- 2. Glass-First Greenhouse (`shared.carGlass` continuous dark tinted glass core)
  // Windshield base x=1.30, y=1.30 -> roof front x=0.66, y=1.88 -> roof rear x=-2.36, y=1.87 -> rear glass base x=-2.64, y=1.28
  const glassStations = [
    { x: -hx + 0.03, pts: [[1.28, 0.98], [1.56, 0.93], [1.85, 0.87]] },
    { x: -hx + 0.34, pts: [[1.29, 0.99], [1.58, 0.94], [1.87, 0.88]] },
    { x:  0.66,      pts: [[1.30, 0.99], [1.59, 0.94], [1.88, 0.88]] },
    { x:  1.30,      pts: [[1.29, 0.97], [1.31, 0.94], [1.33, 0.88]] },
  ];
  add(g, loftSymmetric(glassStations, { capFront: true, capRear: true, crease: 0.9 }), shared.carGlass);

  // ---- 3. Sculpted Roof Cap, Integrated Rear Spoiler, Pillars & Chrome Window Trim
  const roofStations = [
    { x: -hx - 0.03, pts: [[1.855, 0.88], [1.905, 0.82], [1.915, 0.0]] }, // integrated rear roof spoiler
    { x: -hx + 0.34, pts: [[1.865, 0.89], [1.925, 0.83], [1.945, 0.0]] },
    { x:  0.66,      pts: [[1.875, 0.89], [1.930, 0.83], [1.950, 0.0]] },
  ];
  add(g, loftSymmetric(roofStations, { capFront: true, capRear: true, crease: 0.65 }), paintwork);

  for (const side of [-1, 1]) {
    // Painted A-pillars wrapping cleanly outside windshield edges
    tube(g, [
      [1.30, 1.30, side * 0.97],
      [0.98, 1.60, side * 0.93],
      [0.66, 1.88, side * 0.88],
    ], 0.036, paintwork, 10, 8);
    // Gloss-black B & C pillars dividing the side glass cleanly
    for (const px of [0.16, -0.94]) {
      tube(g, [[px, 1.29, side * 0.99], [px - 0.03, 1.88, side * 0.89]], 0.038, MAT.glossBlack, 6, 8);
    }
    // Sleek body-color D-pillar / rear corner sail panel tucked cleanly to the roofline
    tube(g, [[-hx + 0.12, 1.29, side * 0.96], [-hx + 0.30, 1.855, side * 0.88]], 0.048, paintwork, 6, 8);
    // Crisp chrome beltline window trim strip
    box(g, -hx + 0.12, 1.275, side * 0.985, 1.26, 1.305, side * 1.022, MAT.chrome);
    // Chrome upper window arch trim
    tube(g, [
      [1.26, 1.31, side * 0.98],
      [0.68, 1.87, side * 0.89],
      [-hx + 0.32, 1.86, side * 0.89],
    ], 0.015, MAT.chrome, 16, 6);
    // Brushed-silver roof rails
    tube(g, [
      [0.44, 1.94, side * 0.72],
      [0.36, 1.985, side * 0.72],
      [-hx + 0.42, 1.975, side * 0.72],
      [-hx + 0.32, 1.93, side * 0.72],
    ], 0.022, MAT.brushedAlu, 16, 8);
    // Full-length aluminum-edged running boards
    box(g, -1.08, 0.25, side * (hw - 0.02), 1.08, 0.31, side * (hw + 0.11), MAT.matteClad);
    box(g, -1.07, 0.265, side * (hw + 0.085), 1.07, 0.305, side * (hw + 0.118), MAT.chrome);
    // Chrome door handles
    for (const dx of [0.22, -0.78]) {
      box(g, dx - 0.09, 1.13, side * (hw - 0.01), dx + 0.09, 1.175, side * (hw + 0.032), MAT.chrome);
    }
    // Two-tone side mirrors
    addSideMirror(g, 0.94, 1.31, side * (hw - 0.04), side, paintwork, 1.15);
  }

  // ---- 4. Signature 2026 Tahoe Front Fascia (100% Proud of Nose — Bold & Unmistakable!)
  // Massive tall multi-bar gloss-black grille frame
  box(g, hx - 0.02, 0.56, -0.68, hx + 0.032, 1.17, 0.68, MAT.grilleMesh);
  // Dark-chrome horizontal grille slats (5 crisp bars)
  for (let i = 0; i < 5; i++) {
    const gy = 0.63 + i * 0.115;
    box(g, hx + 0.015, gy, -0.66, hx + 0.045, gy + 0.032, 0.66, MAT.darkAlloy);
  }
  // Chrome perimeter grille border
  box(g, hx + 0.015, 1.16, -0.69, hx + 0.048, 1.195, 0.69, MAT.chrome);
  box(g, hx + 0.015, 0.54, -0.69, hx + 0.048, 0.57, 0.69, MAT.chrome);
  // Iconic Gold Chevrolet Bowtie centered proudly on the grille
  box(g, hx + 0.035, 0.87, -0.145, hx + 0.064, 0.945, 0.145, MAT.goldEmblem);
  box(g, hx + 0.038, 0.85, -0.055, hx + 0.066, 0.965, 0.055, MAT.goldEmblem);

  // Iconic Tahoe C-shaped vertical LED DRLs + stacked projector headlamps + fog lamps (tucked flush into nose corners)
  for (const side of [-1, 1]) {
    // Dark headlamp bezel housing
    box(g, hx - 0.08, 0.72, side * 0.82 - 0.14, hx + 0.005, 1.17, side * 0.82 + 0.14, MAT.glossBlack);
    // Upper horizontal LED brow
    box(g, hx - 0.02, 1.125, side * 0.82 - 0.135, hx + 0.018, 1.165, side * 0.82 + 0.135, shared.headlamp);
    // Tall outer vertical C-DRL blade
    box(g, hx - 0.04, 0.74, side * 0.91 - 0.026, hx + 0.012, 1.155, side * 0.91 + 0.026, shared.headlamp);
    // Lower C-hook LED accent
    box(g, hx - 0.02, 0.74, side * 0.84 - 0.095, hx + 0.015, 0.775, side * 0.84 + 0.085, shared.headlamp);
    // Twin stacked projector pods inside bezel
    for (const py of [0.89, 1.01]) {
      const pod = new THREE.CylinderGeometry(0.042, 0.042, 0.04, 14);
      pod.rotateZ(Math.PI / 2);
      add(g, pod, shared.headlamp, hx + 0.002, py, side * 0.79);
    }
    // Lower bumper fog lamp & intake
    box(g, hx - 0.04, 0.39, side * 0.74 - 0.12, hx + 0.012, 0.50, side * 0.74 + 0.12, MAT.grilleMesh);
    box(g, hx - 0.01, 0.43, side * 0.74 - 0.06, hx + 0.020, 0.47, side * 0.74 + 0.06, shared.headlamp);
  }
  // Lower front air dam + brushed silver skid accent
  box(g, hx - 0.04, 0.32, -0.58, hx + 0.025, 0.48, 0.58, MAT.matteClad);
  box(g, hx - 0.01, 0.34, -0.44, hx + 0.032, 0.40, 0.44, MAT.brushedAlu);

  // ---- 5. Signature Tahoe Rear Fascia (Flush Corner Vertical LED Tail Lamps + Chrome Tailgate Bar)
  // Full-width chrome tailgate accent bar right below the unobstructed rear glass
  box(g, -hx - 0.015, 1.22, -0.82, -hx + 0.03, 1.275, 0.82, MAT.chrome);
  // Gold Chevrolet Bowtie on center tailgate
  box(g, -hx - 0.026, 1.10, -0.10, -hx + 0.01, 1.155, 0.10, MAT.goldEmblem);
  box(g, -hx - 0.028, 1.085, -0.04, -hx + 0.01, 1.17, 0.04, MAT.goldEmblem);
  // Rear wiper resting cleanly on rear glass
  box(g, -hx + 0.01, 1.32, -0.02, -hx + 0.045, 1.35, 0.32, MAT.matteClad);
  // Rear license plate in recessed tailgate pocket
  const tahoePlate = plateMaterial('LR-2026', '#f8fafc', '#111827', '#1d4ed8');
  add(g, new THREE.BoxGeometry(0.016, 0.15, 0.30), tahoePlate, -hx - 0.014, 0.86, 0);

  for (const side of [-1, 1]) {
    // Sleek flush vertical LED tail lamp housing wrapping cleanly around rear corner
    box(g, -hx - 0.022, 0.88, side * 0.90 - 0.08, -hx + 0.08, 1.38, side * 0.90 + 0.08, MAT.glossBlack);
    box(g, -hx - 0.030, 0.90, side * 0.90 - 0.065, -hx + 0.05, 1.36, side * 0.90 + 0.065, tail);
    // White reverse insert in center of vertical tail lamp
    box(g, -hx - 0.034, 1.07, side * 0.90 - 0.05, -hx - 0.01, 1.15, side * 0.90 + 0.05, backup);
    // Lower bumper reflector + rectangular chrome exhaust finisher
    box(g, -hx - 0.024, 0.47, side * 0.72 - 0.09, -hx + 0.01, 0.505, side * 0.72 + 0.09, tail);
    box(g, -hx - 0.04, 0.35, side * 0.64 - 0.09, -hx + 0.08, 0.43, side * 0.64 + 0.09, MAT.chrome);
    box(g, -hx - 0.045, 0.365, side * 0.64 - 0.072, -hx - 0.01, 0.415, side * 0.64 + 0.072, MAT.grilleMesh);
  }
  // Matte-black rear bumper step trim
  box(g, -hx - 0.025, 0.34, -0.96, -hx + 0.04, 0.46, 0.96, MAT.matteClad);

  // ---- 6. 22" 10-Spoke Machined Luxury Alloy Wheels
  g.userData.wheels = [];
  for (const [x, front] of [[spec.wb / 2, true], [-spec.wb / 2, false]]) {
    for (const side of [-1, 1]) {
      const w = makeDetailedWheel({
        radius: wr, width: 0.285, spokes: 10, splitSpokes: false,
        rimMat: MAT.alloy, accentMat: MAT.darkAlloy, tireMat: shared.tire,
        caliper: false, front, side,
      });
      w.position.set(x, wr, side * (hw - 0.135));
      g.add(w);
      g.userData.wheels.push({ grp: w, front });
    }
  }

  return { group: g, spec, paint: paintwork, tail, backup };
}

// ============================================================================
// 4. 2025 BAIC BJ30 (Boxy Adventure SUV with 5-Slot LED Visor & Clad Arches)
// ============================================================================
export function assembleBJ30(spec, paintwork, shared) {
  const g = new THREE.Group();
  const tail = shared.tailLamp.clone();
  const backup = shared.backupLamp.clone();
  const hx = spec.L / 2;   // 2.365
  const hw = spec.W / 2;   // 0.955
  const wr = spec.wheelR;  // 0.375

  // ---- 1. Sculpted Boxy Lower Body (with squared adventure wheel arches)
  const lower = new THREE.Shape();
  traceBottomWithArches(lower, -hx + 0.03, hx - 0.03, 0.30, spec.wb, wr, 0.08, true);
  lower.lineTo(hx, 0.44);
  lower.lineTo(hx, 1.04);
  lower.quadraticCurveTo(hx - 0.02, 1.11, hx - 0.12, 1.13);
  lower.lineTo(hx - 1.10, 1.15);
  lower.lineTo(-hx + 0.05, 1.15);
  lower.lineTo(-hx, 1.08);
  lower.lineTo(-hx, 0.38);
  lower.closePath();

  add(g, sculptLowerBody(lower, spec.W, {
    steps: 12,
    creaseAngle: 0.65,
    deform: (x, y, z, halfW) => {
      const zn = Math.abs(z) / halfW;
      const frontT = Math.max(0, (x - (hx - 0.45)) / 0.45);
      const rearT = Math.max(0, ((-hx + 0.35) - x) / 0.35);
      const xPull = 0.035 * frontT * (zn * zn) - 0.025 * rearT * (zn * zn);
      const tuck = y < 0.44 ? (0.44 - y) * 0.12 : 0;
      const crown = (x > hx - 1.10 && y > 1.10) ? 0.022 * (1 - zn * zn) : 0;
      return [x - xPull, y + crown, z * (1 - tuck - 0.018 * frontT * frontT)];
    },
  }), paintwork);
  addWheelWells(g, spec.wb, wr, 0.08, hw);

  // ---- 2. Glass-First Upright Floating-Roof Greenhouse (`shared.carGlass` core)
  const glassStations = [
    { x: -hx + 0.04, pts: [[1.14, 0.90], [1.44, 0.87], [1.70, 0.83]] },
    { x: -hx + 0.22, pts: [[1.14, 0.91], [1.45, 0.88], [1.71, 0.84]] },
    { x:  0.76,      pts: [[1.15, 0.91], [1.46, 0.88], [1.72, 0.84]] },
    { x:  1.25,      pts: [[1.14, 0.89], [1.16, 0.87], [1.18, 0.83]] },
  ];
  add(g, loftSymmetric(glassStations, { capFront: true, capRear: true, crease: 0.9 }), shared.carGlass);

  // ---- 3. Flat Floating Roof Cap, Gloss-Black Pillars, Signature Vertical C-Pillar Bar & Roof Rack
  const roofStations = [
    { x: -hx - 0.02, pts: [[1.70, 0.835], [1.745, 0.79], [1.755, 0.0]] }, // rear spoiler lip
    { x: -hx + 0.22, pts: [[1.71, 0.845], [1.765, 0.80], [1.780, 0.0]] },
    { x:  0.76,      pts: [[1.72, 0.845], [1.770, 0.80], [1.785, 0.0]] },
  ];
  add(g, loftSymmetric(roofStations, { capFront: true, capRear: true, crease: 0.65 }), paintwork);

  for (const side of [-1, 1]) {
    // Gloss-black A-pillars (floating roof look)
    tube(g, [
      [1.24, 1.15, side * 0.90],
      [1.00, 1.44, side * 0.87],
      [0.76, 1.72, side * 0.84],
    ], 0.032, MAT.glossBlack, 10, 8);
    // Gloss-black B-pillar
    tube(g, [[0.18, 1.14, side * 0.92], [0.16, 1.72, side * 0.85]], 0.036, MAT.glossBlack, 6, 8);
    // Iconic BJ30 thick sculpted body-color C-pillar vertical accent dividing rear door & cargo glass!
    box(g, -1.06, 1.14, side * 0.85, -0.82, 1.72, side * 0.925, paintwork);
    // Gloss-black D-pillar framing the rear glass corners
    tube(g, [[-hx + 0.09, 1.14, side * 0.90], [-hx + 0.20, 1.71, side * 0.84]], 0.036, MAT.glossBlack, 6, 8);

    // Raised matte-black adventure roof rails
    tube(g, [
      [0.54, 1.77, side * 0.68],
      [0.44, 1.835, side * 0.68],
      [-hx + 0.34, 1.83, side * 0.68],
      [-hx + 0.24, 1.765, side * 0.68],
    ], 0.022, MAT.matteClad, 14, 8);

    // Chunky squared trapezoidal matte-black wheel-arch fender flares
    for (const cx of [-spec.wb / 2, spec.wb / 2]) {
      const ra = wr + 0.085;
      const zF = side * (hw + 0.015);
      tube(g, [
        [cx - ra * 1.08, 0.32, zF],
        [cx - ra * 0.95, wr + ra * 0.48, zF],
        [cx - ra * 0.54, wr + ra * 0.95, zF],
        [cx + ra * 0.54, wr + ra * 0.95, zF],
        [cx + ra * 0.95, wr + ra * 0.48, zF],
        [cx + ra * 1.08, 0.32, zF],
      ], 0.036, MAT.matteClad, 18, 6);
    }

    // Thick lower rocker cladding + silver adventure accent bar
    box(g, -0.94, 0.27, side * (hw - 0.02), 0.94, 0.43, side * (hw + 0.038), MAT.matteClad);
    box(g, -0.82, 0.33, side * (hw + 0.025), 0.82, 0.37, side * (hw + 0.048), MAT.brushedAlu);
    // Flush gloss-black door handles
    for (const dx of [0.24, -0.68]) {
      box(g, dx - 0.085, 0.99, side * (hw - 0.01), dx + 0.085, 1.03, side * (hw + 0.025), MAT.glossBlack);
    }
    // Boxy black adventure side mirrors
    addSideMirror(g, 0.90, 1.17, side * (hw - 0.04), side, MAT.glossBlack, 1.05);
  }
  // Twin roof crossbars
  for (const rx of [0.22, -1.22]) {
    box(g, rx - 0.03, 1.82, -0.68, rx + 0.03, 1.855, 0.68, MAT.matteClad);
  }

  // ---- 4. Signature 2025 BJ30 Front Fascia (Gloss-Black 5-Slot LED Visor + Silver Skid Plate)
  // Full-width gloss-black visor panel integrated cleanly into the nose
  box(g, hx - 0.04, 0.78, -0.87, hx + 0.018, 1.04, 0.87, MAT.glossBlack);
  // Iconic 5-slot illuminated LED light-bar motif across the center of the visor!
  for (let i = -2; i <= 2; i++) {
    const sz = i * 0.225;
    box(g, hx + 0.014, 0.985, sz - 0.082, hx + 0.028, 1.010, sz + 0.082, shared.headlamp);
    box(g, hx + 0.014, 0.815, sz - 0.082, hx + 0.028, 0.840, sz + 0.082, shared.headlamp);
    box(g, hx + 0.014, 0.815, sz - 0.082, hx + 0.028, 1.010, sz - 0.064, shared.headlamp);
    box(g, hx + 0.014, 0.815, sz + 0.064, hx + 0.028, 1.010, sz + 0.082, shared.headlamp);
  }
  // Squared C-bracket LED headlamps at both ends of the visor
  for (const side of [-1, 1]) {
    box(g, hx + 0.008, 0.83, side * 0.77 - 0.075, hx + 0.028, 1.00, side * 0.77 + 0.075, shared.headlamp);
    box(g, hx + 0.016, 0.87, side * 0.77 - 0.048, hx + 0.032, 0.96, side * 0.77 + 0.048, MAT.glossBlack);
    const eye = new THREE.CylinderGeometry(0.030, 0.030, 0.03, 12);
    eye.rotateZ(Math.PI / 2);
    add(g, eye, shared.headlamp, hx + 0.024, 0.915, side * 0.77);
  }
  // Crisp BEIJING hood badge above the visor
  const bjWord = drawnMaterial(256, 48, (ctx, w, h) => {
    ctx.fillStyle = '#5a6066';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('B E I J I N G', w / 2, h / 2);
  }, { roughness: 0.25, metalness: 0.6 });
  add(g, new THREE.BoxGeometry(0.015, 0.055, 0.44), bjWord, hx + 0.018, 1.08, 0);

  // Chunky matte-black off-road front bumper + brushed-silver skid plate + fog lamps
  box(g, hx - 0.03, 0.30, -0.92, hx + 0.045, 0.60, 0.92, MAT.matteClad);
  box(g, hx + 0.025, 0.33, -0.56, hx + 0.068, 0.46, 0.56, MAT.brushedAlu);
  box(g, hx + 0.025, 0.49, -0.50, hx + 0.058, 0.58, 0.50, MAT.grilleMesh);
  for (const side of [-1, 1]) {
    box(g, hx + 0.03, 0.45, side * 0.72 - 0.06, hx + 0.055, 0.52, side * 0.72 + 0.06, shared.headlamp);
  }

  // ---- 5. Signature BJ30 Rear Fascia (Vertical D-Shaped LED Tail Lamps + Silver Rear Skid Plate)
  // Gloss-black horizontal trim strip below unobstructed rear glass + rear wiper
  box(g, -hx - 0.016, 1.09, -0.76, -hx + 0.025, 1.155, 0.76, MAT.glossBlack);
  box(g, -hx + 0.02, 1.19, -0.02, -hx + 0.055, 1.218, 0.28, MAT.matteClad);
  const bjPlate = plateMaterial('BJ-30E', '#f8fafc', '#0f172a', '#0f766e');
  add(g, new THREE.BoxGeometry(0.016, 0.145, 0.29), bjPlate, -hx - 0.018, 0.78, 0);

  for (const side of [-1, 1]) {
    // Vertical D-shaped LED tail lamp assemblies flush on rear corners
    box(g, -hx - 0.022, 0.68, side * 0.84 - 0.075, -hx + 0.07, 1.16, side * 0.84 + 0.075, MAT.glossBlack);
    box(g, -hx - 0.032, 0.70, side * 0.84 - 0.058, -hx + 0.04, 1.14, side * 0.84 + 0.058, tail);
    // Inner D cutout & crisp white backup bar
    box(g, -hx - 0.036, 0.84, side * 0.84 - 0.025, -hx - 0.01, 1.00, side * 0.84 + 0.025, MAT.glossBlack);
    box(g, -hx - 0.038, 0.73, side * 0.84 - 0.045, -hx - 0.01, 0.79, side * 0.84 + 0.045, backup);
  }
  // Chunky matte-black off-road rear bumper + wide brushed-silver skid plate
  box(g, -hx - 0.038, 0.29, -0.92, -hx + 0.05, 0.52, 0.92, MAT.matteClad);
  box(g, -hx - 0.055, 0.31, -0.56, -hx - 0.01, 0.43, 0.56, MAT.brushedAlu);

  // ---- 6. Rugged 6-Spoke Adventure Alloy Wheels
  g.userData.wheels = [];
  for (const [x, front] of [[spec.wb / 2, true], [-spec.wb / 2, false]]) {
    for (const side of [-1, 1]) {
      const w = makeDetailedWheel({
        radius: wr, width: 0.26, spokes: 6, splitSpokes: false,
        rimMat: MAT.alloy, accentMat: MAT.darkAlloy, tireMat: shared.tire,
        caliper: false, front, side,
      });
      w.position.set(x, wr, side * (hw - 0.125));
      g.add(w);
      g.userData.wheels.push({ grp: w, front });
    }
  }

  return { group: g, spec, paint: paintwork, tail, backup };
}
