import * as THREE from 'three';
import { M, drawnMaterial } from './materials.js';

// Sculpted Super-Cub-style delivery moped.
// Local axes: +x = nose, +y = up (ground at y = 0), +z = right, -z = left.

const R = 0.285; // 17-inch wheel outer radius
const FRONT_X = 0.60;
const REAR_X = -0.60;
const HEAD_X = 0.39;
const HEAD_Y = 0.79;
const RAKE = 0.38; // ~21.8 deg steering head rake

/** Build a solid double-sided parametric shell with closed perimeter walls. */
function loftShell(uSegs, vSegs, sample, thickness) {
  const half = thickness / 2;
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const pts = [];
  for (let iv = 0; iv < rows; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu < cols; iu++) {
      const u = (iu / uSegs) * 2 - 1;
      pts.push(sample(u, v));
    }
  }
  // Smooth vertex normals via central differences on the surface grid
  const norms = new Array(pts.length);
  const du = new THREE.Vector3();
  const dv = new THREE.Vector3();
  for (let iv = 0; iv < rows; iv++) {
    for (let iu = 0; iu < cols; iu++) {
      const i = iv * cols + iu;
      const pL = pts[iv * cols + Math.max(0, iu - 1)];
      const pR = pts[iv * cols + Math.min(uSegs, iu + 1)];
      const pD = pts[Math.max(0, iv - 1) * cols + iu];
      const pU = pts[Math.min(vSegs, iv + 1) * cols + iu];
      du.subVectors(pR, pL);
      dv.subVectors(pU, pD);
      const n = new THREE.Vector3().crossVectors(dv, du);
      if (n.lengthSq() < 1e-10) n.set(1, 0, 0);
      else n.normalize();
      norms[i] = n;
    }
  }

  const pos = [];
  const idx = [];
  const count = pts.length;
  // Front (+half) and back (-half) surfaces
  for (let side = 0; side < 2; side++) {
    const s = side === 0 ? half : -half;
    for (let i = 0; i < count; i++) {
      const p = pts[i];
      const n = norms[i];
      pos.push(p.x + n.x * s, p.y + n.y * s, p.z + n.z * s);
    }
  }
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      // Front face
      idx.push(a, c, b, b, c, d);
      // Back face (reversed winding)
      const o = count;
      idx.push(o + a, o + b, o + c, o + b, o + d, o + c);
    }
  }
  // Stitch perimeter edges so the shell is watertight
  const stitch = (ring) => {
    for (let k = 0; k < ring.length - 1; k++) {
      const a = ring[k];
      const b = ring[k + 1];
      idx.push(a, b, count + a, b, count + b, count + a);
    }
  };
  const top = [];
  const bot = [];
  const left = [];
  const right = [];
  for (let iu = 0; iu < cols; iu++) {
    bot.push(iu);
    top.push(vSegs * cols + (uSegs - iu));
  }
  for (let iv = 0; iv < rows; iv++) {
    right.push(iv * cols + uSegs);
    left.push((vSegs - iv) * cols);
  }
  stitch(bot);
  stitch(right);
  stitch(top);
  stitch(left);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Build a closed tubular loft along a sequence of frames: { pos, rx, ry, w, h, round }. */
function loftBody(sections, ringSegs = 20) {
  const pos = [];
  const idx = [];
  const n = sections.length;
  const cols = ringSegs + 1;

  for (let i = 0; i < n; i++) {
    const s = sections[i];
    const prev = sections[Math.max(0, i - 1)].p;
    const next = sections[Math.min(n - 1, i + 1)].p;
    const tang = new THREE.Vector3().subVectors(next, prev).normalize();
    const right = new THREE.Vector3(0, 0, 1);
    const up = new THREE.Vector3().crossVectors(right, tang).normalize();
    const p = s.p;
    const hw = s.w / 2;
    const hh = s.h / 2;
    const exp = s.sq ?? 2; // superellipse exponent: 2 = ellipse, 3-4 = rounded-rect

    for (let j = 0; j < cols; j++) {
      const a = (j / ringSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const lz = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / exp) * hw;
      const ly = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / exp) * hh;
      pos.push(
        p.x + up.x * ly + right.x * lz,
        p.y + up.y * ly + right.y * lz,
        p.z + up.z * ly + right.z * lz,
      );
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  // End caps
  const startCenter = pos.length / 3;
  pos.push(sections[0].p.x, sections[0].p.y, sections[0].p.z);
  for (let j = 0; j < ringSegs; j++) idx.push(startCenter, j, j + 1);
  const endCenter = pos.length / 3;
  const last = sections[n - 1].p;
  pos.push(last.x, last.y, last.z);
  const base = (n - 1) * cols;
  for (let j = 0; j < ringSegs; j++) idx.push(endCenter, base + j + 1, base + j);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Cylinder connecting two 3D points. */
function strut(parent, a, b, r, mat, segs = 10, rTop = r) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-5) return null;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, r, len, segs), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(m);
  return m;
}

/** Helical coil spring between two 3D points. */
function coilSpring(parent, a, b, coilR, wireR, turns, mat) {
  const axis = new THREE.Vector3().subVectors(b, a);
  const len = axis.length();
  const dir = axis.clone().normalize();
  const ref = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const v = new THREE.Vector3().crossVectors(dir, u).normalize();
  const pts = [];
  const steps = turns * 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    const p = a.clone().addScaledVector(dir, t * len)
      .addScaledVector(u, Math.cos(ang) * coilR)
      .addScaledVector(v, Math.sin(ang) * coilR);
    pts.push(p);
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps, wireR, 6, false);
  const m = new THREE.Mesh(geo, mat);
  parent.add(m);
  return m;
}

/** Curved C-channel mudguard hugging a wheel centered at (cx, cy). */
function fenderShell(cx, cy, radius, width, a0, a1, mat) {
  const geo = loftShell(12, 26, (u, v) => {
    const a = a0 + (a1 - a0) * v;
    const wrap = u * Math.PI * 0.42; // curves around tire shoulders
    const archR = radius + 0.016 * Math.cos(wrap) - 0.022 * u * u;
    const z = (width / 2) * Math.sin(wrap) / Math.sin(Math.PI * 0.42);
    return new THREE.Vector3(cx + Math.cos(a) * archR, cy + Math.sin(a) * archR, z);
  }, 0.007);
  return new THREE.Mesh(geo, mat);
}

/** Cross-laced spoked wheel with LatheGeometry tire, drop-center chrome rim, and finned drum hub. */
function buildSpokedWheel(mats) {
  const grp = new THREE.Group();

  // Tire cross-section revolved around Y, then rotated so axle is Z
  const tirePts = [];
  const tubeR = 0.038;
  const ringR = R - tubeR;
  for (let i = 0; i <= 18; i++) {
    const a = -Math.PI * 0.72 + (i / 18) * Math.PI * 1.44;
    const r = ringR + Math.cos(a) * tubeR * (1 + 0.04 * Math.cos(a * 4));
    const y = Math.sin(a) * tubeR * 0.94;
    tirePts.push(new THREE.Vector2(r, y));
  }
  const tireGeo = new THREE.LatheGeometry(tirePts, 40);
  tireGeo.rotateX(Math.PI / 2);
  grp.add(new THREE.Mesh(tireGeo, mats.tire));

  // Chrome drop-center rim
  const rOut = ringR - 0.012;
  const rIn = rOut - 0.022;
  const rimPts = [
    new THREE.Vector2(rOut, -0.028),
    new THREE.Vector2(rOut - 0.006, -0.030),
    new THREE.Vector2(rIn + 0.004, -0.022),
    new THREE.Vector2(rIn, -0.010),
    new THREE.Vector2(rIn, 0.010),
    new THREE.Vector2(rIn + 0.004, 0.022),
    new THREE.Vector2(rOut - 0.006, 0.030),
    new THREE.Vector2(rOut, 0.028),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, 36);
  rimGeo.rotateX(Math.PI / 2);
  grp.add(new THREE.Mesh(rimGeo, mats.chrome));

  // Cast-aluminium drum brake hub with left/right spoke flanges
  const hubPts = [
    new THREE.Vector2(0.012, -0.056),
    new THREE.Vector2(0.024, -0.056),
    new THREE.Vector2(0.028, -0.044),
    new THREE.Vector2(0.056, -0.040),
    new THREE.Vector2(0.056, -0.034),
    new THREE.Vector2(0.048, -0.032),
    new THREE.Vector2(0.048, 0.032),
    new THREE.Vector2(0.058, 0.034),
    new THREE.Vector2(0.058, 0.046),
    new THREE.Vector2(0.028, 0.048),
    new THREE.Vector2(0.012, 0.056),
  ];
  const hubGeo = new THREE.LatheGeometry(hubPts, 24);
  hubGeo.rotateX(Math.PI / 2);
  grp.add(new THREE.Mesh(hubGeo, mats.aluCast));

  // 28 cross-laced 3D chrome spokes (14 per side, alternating leading/trailing tangent)
  const spokesPerSide = 14;
  const hubR = 0.050;
  const spokeR = 0.0022;
  for (const side of [-1, 1]) {
    const hz = side * 0.036;
    for (let i = 0; i < spokesPerSide; i++) {
      const a0 = (i / spokesPerSide) * Math.PI * 2 + (side > 0 ? Math.PI / spokesPerSide : 0);
      const cross = (i % 2 === 0 ? 1 : -1) * 0.42;
      const a1 = a0 + cross;
      const p0 = new THREE.Vector3(Math.cos(a0) * hubR, Math.sin(a0) * hubR, hz);
      const p1 = new THREE.Vector3(Math.cos(a1) * rIn, Math.sin(a1) * rIn, side * 0.005);
      strut(grp, p0, p1, spokeR, mats.chrome, 5);
    }
  }

  // Valve stem
  strut(grp, new THREE.Vector3(rIn, 0, 0), new THREE.Vector3(rIn - 0.022, 0, 0), 0.0035, mats.rubber, 6);
  return grp;
}

/** High-res vintage Super Cub speedometer dial. */
function makeSpeedoMat() {
  return drawnMaterial(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#181a1c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ece8dc';
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#242628';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 106, 0, Math.PI * 2);
    ctx.stroke();

    // Speed ticks 0..60 km/h
    ctx.fillStyle = '#1e2022';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let v = 0; v <= 60; v += 5) {
      const a = Math.PI * 0.8 + (v / 60) * Math.PI * 1.4;
      const major = v % 10 === 0;
      const r0 = major ? 82 : 90;
      ctx.strokeStyle = v >= 50 ? '#c42424' : '#222';
      ctx.lineWidth = major ? 3.2 : 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = v >= 50 ? '#b81d24' : '#1b1d1f';
        ctx.fillText(String(v), cx + Math.cos(a) * 66, cy + Math.sin(a) * 66);
      }
    }
    ctx.fillStyle = '#555';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('km/h', cx, cy - 28);

    // Odometer drum
    ctx.fillStyle = '#181a1c';
    ctx.fillRect(cx - 34, cy + 28, 68, 22);
    ctx.fillStyle = '#f2f0ea';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('01482', cx, cy + 40);

    // Indicator jewels (neutral green, high beam blue)
    ctx.fillStyle = '#22b84a';
    ctx.beginPath();
    ctx.arc(cx - 26, cy + 68, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c78d8';
    ctx.beginPath();
    ctx.arc(cx + 26, cy + 68, 7, 0, Math.PI * 2);
    ctx.fill();
  }, { material: { roughness: 0.15, metalness: 0.05 } });
}

/** Crisp emblem badge for the front leg-shield nose. */
function makeNoseBadgeMat() {
  return drawnMaterial(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b81d24';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e8e4dc';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f5f0e6';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CUB', w / 2, h / 2 + 3);
  }, { material: { roughness: 0.25, metalness: 0.35 } });
}

/** Brushed aluminium panel texture with sharp courier livery decal. */
function makeDeliveryBoxMat() {
  return drawnMaterial(512, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#dcdfe2');
    g.addColorStop(0.5, '#cdd2d6');
    g.addColorStop(1, '#bcc2c7');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Subtle horizontal brushed-aluminium grain
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(0, y, w, 1);
    }
    // Red & cream livery stripe
    ctx.fillStyle = '#b81d24';
    ctx.fillRect(0, 126, w, 92);
    ctx.fillStyle = '#f4ebd9';
    ctx.fillRect(0, 118, w, 8);
    ctx.fillRect(0, 218, w, 8);
    ctx.fillStyle = '#f8f5ee';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXPRESS', w / 2, 166);
    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = '#f4d3b0';
    ctx.fillText('LOS REYES · NO. 01', w / 2, 200);
    // Corner rivets
    ctx.fillStyle = '#8b9196';
    for (const rx of [22, w - 22]) {
      for (const ry of [24, 96, 260, h - 24]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, { material: { roughness: 0.34, metalness: 0.72, envMapIntensity: 0.9 } });
}

/** Small white municipal license plate. */
function makePlateMat() {
  return drawnMaterial(256, 144, (ctx, w, h) => {
    ctx.fillStyle = '#f4f3ee';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#253858';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#253858';
    ctx.fillRect(10, 10, w - 20, 32);
    ctx.fillStyle = '#f4f3ee';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LOS REYES', w / 2, 27);
    ctx.fillStyle = '#1b273a';
    ctx.font = 'bold 58px monospace';
    ctx.fillText('M-042', w / 2, 94);
  }, { material: { roughness: 0.45, metalness: 0.08 } });
}

/** Assemble the Super Cub delivery moped template for buildCar('moped'). */
export function assembleMoped(shared) {
  const spec = {
    name: 'moped', L: 1.94, W: 0.74, Ht: 1.18, wb: FRONT_X - REAR_X, wheelR: R,
    top: 15.5, accel: 5.2, engine: 'moped', open: true, bars: true,
    paint: 0xb81d24, metalness: 0.38, env: 0.95,
    eye: [-0.14, 1.32, 0],
  };

  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);

  const frameRed = new THREE.MeshPhysicalMaterial({
    color: spec.paint, roughness: 0.24, metalness: spec.metalness,
    clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: spec.env,
  });
  const cream = new THREE.MeshPhysicalMaterial({
    color: 0xf4ebd9, roughness: 0.28, metalness: 0.06,
    clearcoat: 0.85, clearcoatRoughness: 0.1, envMapIntensity: 0.85,
  });
  const aluBox = new THREE.MeshStandardMaterial({
    color: 0xd2d6da, roughness: 0.34, metalness: 0.78, envMapIntensity: 0.95,
  });
  const aluCast = new THREE.MeshStandardMaterial({
    color: 0xb8bdc2, roughness: 0.44, metalness: 0.72, envMapIntensity: 0.7,
  });
  const iron = new THREE.MeshStandardMaterial({
    color: 0x2a2c30, roughness: 0.68, metalness: 0.45,
  });
  const chainBlack = new THREE.MeshPhysicalMaterial({
    color: 0x161719, roughness: 0.32, metalness: 0.25, clearcoat: 0.5, clearcoatRoughness: 0.2,
  });
  const leather = new THREE.MeshStandardMaterial({
    color: 0x261f1c, roughness: 0.74, metalness: 0.04,
  });
  const leatherPiping = new THREE.MeshStandardMaterial({
    color: 0xc9bca6, roughness: 0.7,
  });
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x151618, roughness: 0.9, metalness: 0.02,
  });
  const amber = new THREE.MeshPhysicalMaterial({
    color: 0xf29a1e, emissive: 0xd46a08, emissiveIntensity: 0.35,
    roughness: 0.16, clearcoat: 0.8, envMapIntensity: 1.2,
  });
  const lensGlass = new THREE.MeshPhysicalMaterial({
    color: 0xfff8ea, emissive: 0xffe8c2, emissiveIntensity: 0.95,
    roughness: 0.08, metalness: 0.1, clearcoat: 1, envMapIntensity: 1.4,
  });
  const mirrorFace = new THREE.MeshStandardMaterial({
    color: 0xe6eef2, roughness: 0.03, metalness: 1, envMapIntensity: 1.8,
  });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.88 });
  const tail = shared.tailLamp.clone();
  const backup = shared.backupLamp.clone();
  const mats = { tire: shared.tire, chrome: M.chrome, aluCast, rubber };

  // ---- 1. Rear wheel -------------------------------------------------------
  const rearWheel = buildSpokedWheel(mats);
  rearWheel.position.set(REAR_X, R, 0);
  lean.add(rearWheel);

  // ---- 2. Pressed-steel monocoque backbone + under-seat body + rear fender -
  // Lofted monocoque spine from steering neck down through the step-through and tapering into the rear fender
  const bodyGeo = loftBody([
    { p: new THREE.Vector3(0.41, 0.81, 0), w: 0.095, h: 0.095, sq: 2.2 },
    { p: new THREE.Vector3(0.36, 0.72, 0), w: 0.105, h: 0.105, sq: 2.6 },
    { p: new THREE.Vector3(0.26, 0.56, 0), w: 0.112, h: 0.115, sq: 2.8 },
    { p: new THREE.Vector3(0.11, 0.44, 0), w: 0.122, h: 0.118, sq: 2.8 },
    { p: new THREE.Vector3(-0.04, 0.45, 0), w: 0.145, h: 0.145, sq: 2.8 },
    { p: new THREE.Vector3(-0.18, 0.54, 0), w: 0.215, h: 0.23, sq: 2.6 },
    { p: new THREE.Vector3(-0.34, 0.625, 0), w: 0.228, h: 0.225, sq: 2.6 },
    { p: new THREE.Vector3(-0.49, 0.635, 0), w: 0.185, h: 0.145, sq: 2.4 },
    { p: new THREE.Vector3(-0.62, 0.605, 0), w: 0.142, h: 0.072, sq: 2.2 },
    { p: new THREE.Vector3(-0.73, 0.565, 0), w: 0.118, h: 0.036, sq: 2.0 },
  ], 22);
  lean.add(new THREE.Mesh(bodyGeo, frameRed));

  // Black rubber step-through spine guard strip
  const padCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.31, 0.66, 0),
    new THREE.Vector3(0.21, 0.54, 0),
    new THREE.Vector3(0.09, 0.495, 0),
    new THREE.Vector3(-0.02, 0.515, 0),
  ]);
  const spinePad = new THREE.Mesh(new THREE.TubeGeometry(padCurve, 16, 0.016, 8, false), rubber);
  spinePad.scale.set(1, 0.45, 2.2);
  lean.add(spinePad);

  // Cream sculpted side covers (battery / tool hatches) with chrome latch knobs
  const sideCoverShape = new THREE.Shape();
  sideCoverShape.moveTo(-0.12, -0.065);
  sideCoverShape.bezierCurveTo(-0.02, -0.09, 0.11, -0.075, 0.13, 0.0);
  sideCoverShape.bezierCurveTo(0.14, 0.075, 0.04, 0.095, -0.08, 0.08);
  sideCoverShape.bezierCurveTo(-0.16, 0.065, -0.17, -0.03, -0.12, -0.065);
  const sideCoverGeo = new THREE.ExtrudeGeometry(sideCoverShape, {
    depth: 0.016, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3,
  });
  for (const side of [-1, 1]) {
    const cover = new THREE.Mesh(sideCoverGeo, cream);
    cover.position.set(-0.26, 0.555, side > 0 ? 0.102 : -0.118);
    cover.rotation.y = side * -0.05;
    lean.add(cover);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 12), M.chrome);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(-0.20, 0.555, side * 0.125);
    lean.add(knob);
  }

  // Integral deep rear fender wrapping cleanly over the rear wheel
  lean.add(fenderShell(REAR_X, R, 0.322, 0.142, Math.PI * 0.18, Math.PI * 0.96, frameRed));
  // Rear rubber mudflap hanging off the fender tail
  const mudflap = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.13, 0.115), rubber);
  mudflap.position.set(-0.92, 0.255, 0);
  mudflap.rotation.z = 0.22;
  lean.add(mudflap);

  // ---- 3. Iconic curved cream leg shield + red front nose crest ------------
  const shieldPoint = (u, v) => {
    const au = Math.abs(u);
    // Width tapers at top (neck) and bottom (footpegs), flaring gracefully at shin height
    const halfW = 0.135 + 0.125 * Math.sin(Math.pow(v, 0.72) * Math.PI * 0.88) * (1 - 0.15 * v);
    const z = u * halfW;
    // Vertical height with subtle center-bottom cutout over the horizontal cylinder head
    const cutout = (1 - Math.min(1, au * 2.2)) * Math.max(0, 1 - v * 3.5) * 0.065;
    const y = 0.25 + v * 0.555 + cutout;
    // Swept rake matching the fork + cupped wing wrap curving back toward the rider's legs
    const spineX = 0.18 + v * 0.275 + Math.sin(v * Math.PI) * 0.035;
    const wrapBack = (0.145 * (1 - 0.42 * v)) * au * au;
    const ridge = Math.exp(-au * au * 14) * 0.018 * (0.4 + 0.6 * v);
    const x = spineX - wrapBack + ridge;
    return new THREE.Vector3(x, y, z);
  };
  const shieldGeo = loftShell(22, 22, shieldPoint, 0.014);
  lean.add(new THREE.Mesh(shieldGeo, cream));

  // Red front nose tie-cover hugging the outer front surface of the upper leg shield (never pokes through the back)
  const noseGeo = loftShell(10, 14, (u, v) => {
    const sv = 0.54 + v * 0.44;
    const su = u * (0.38 - 0.10 * v);
    const p = shieldPoint(su, sv);
    p.x += 0.014 + (1 - u * u) * 0.008;
    return p;
  }, 0.008);
  lean.add(new THREE.Mesh(noseGeo, frameRed));

  // Chrome horizontal horn-grille slats + "CUB" emblem badge on the nose cover
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const p = shieldPoint(0, 0.62 + t * 0.16);
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.0055, 0.064 - t * 0.008), M.chrome);
    slat.position.set(p.x + 0.024, p.y, 0);
    slat.rotation.z = RAKE;
    lean.add(slat);
  }
  const badgePt = shieldPoint(0, 0.87);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.034, 0.068), makeNoseBadgeMat());
  badge.position.set(badgePt.x + 0.025, badgePt.y, 0);
  badge.rotation.z = RAKE;
  lean.add(badge);

  // ---- 4. Steered front end: leading-link fork, fender, nacelle, basket ----
  const steerRake = new THREE.Group();
  steerRake.position.set(HEAD_X, HEAD_Y, 0);
  steerRake.rotation.z = RAKE;
  lean.add(steerRake);

  const steerPivot = new THREE.Group();
  steerRake.add(steerPivot);

  // Convert world (wx, wy) to steerPivot local coordinates
  const cosR = Math.cos(RAKE);
  const sinR = Math.sin(RAKE);
  const toHead = (wx, wy, wz = 0) => {
    const dx = wx - HEAD_X;
    const dy = wy - HEAD_Y;
    return new THREE.Vector3(dx * cosR + dy * sinR, -dx * sinR + dy * cosR, wz);
  };

  // Front wheel mounted at exact world axle position, rotated -RAKE so wheel stays vertical-aligned
  const axleLocal = toHead(FRONT_X, R, 0);
  const frontWheel = buildSpokedWheel(mats);
  frontWheel.position.copy(axleLocal);
  steerPivot.add(frontWheel);

  // Deep curved Monza Red front fender (in world-upright frame attached to steerPivot)
  const forkUpright = new THREE.Group();
  forkUpright.position.copy(axleLocal);
  forkUpright.rotation.z = -RAKE;
  steerPivot.add(forkUpright);
  forkUpright.add(fenderShell(0, 0, 0.318, 0.118, 0.18, Math.PI * 0.88, frameRed));
  // Subtle chrome fender crest tip
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.014, 0.016), M.chrome);
  crest.position.set(0.24, 0.23, 0);
  crest.rotation.z = -0.68;
  forkUpright.add(crest);

  // Leading-link pressed-steel fork legs (gloss red) + rocker arms + compact coil dampers
  const crownTop = new THREE.Vector3(0, 0.05, 0);
  const crownBot = new THREE.Vector3(0, -0.10, 0);
  strut(steerPivot, crownTop, crownBot, 0.028, frameRed, 14);
  for (const side of [-1, 1]) {
    const zLeg = side * 0.072;
    const topP = new THREE.Vector3(0.0, -0.05, zLeg * 0.72);
    const botPivot = new THREE.Vector3(axleLocal.x - 0.058, axleLocal.y + 0.008, zLeg);
    // Tapered pressed-steel fork blade
    strut(steerPivot, topP, botPivot, 0.016, frameRed, 10, 0.025);
    // Lower chrome cap at the leading-link pivot
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 12), M.chrome);
    cap.rotation.x = Math.PI / 2;
    cap.position.copy(botPivot);
    steerPivot.add(cap);
    // Leading-link rocker arm reaching forward to the front axle
    const axSide = new THREE.Vector3(axleLocal.x, axleLocal.y, zLeg * 0.82);
    strut(steerPivot, botPivot, axSide, 0.011, aluCast, 8);
    // Compact shock absorber strut tucked behind the fork blade
    const shockLo = new THREE.Vector3(axleLocal.x - 0.018, axleLocal.y + 0.012, zLeg * 0.88);
    const shockHi = new THREE.Vector3(-0.022, -0.27, zLeg * 0.82);
    strut(steerPivot, shockLo, shockHi, 0.008, M.chrome, 8);
    coilSpring(steerPivot, shockLo.clone().lerp(shockHi, 0.18), shockLo.clone().lerp(shockHi, 0.78), 0.015, 0.0028, 6, rubber);
    // Axle nut
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 6), M.chrome);
    nut.rotation.x = Math.PI / 2;
    nut.position.set(axleLocal.x, axleLocal.y, side * 0.068);
    steerPivot.add(nut);
  }
  // Fork crown bridge
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.145), frameRed);
  bridge.position.set(0, -0.06, 0);
  steerPivot.add(bridge);

  // ---- Handlebar nacelle, headlamp, speedometer, grips, levers & mirrors ---
  const bars = new THREE.Group();
  bars.position.copy(toHead(0.335, 0.945, 0));
  bars.rotation.z = -RAKE; // upright relative to ground while still turning around the raked head!
  steerPivot.add(bars);

  // Sculpted gloss-red handlebar cowling (sweeping wing nacelle)
  const nacCenter = new THREE.Mesh(new THREE.SphereGeometry(0.088, 22, 16), frameRed);
  nacCenter.scale.set(1.18, 0.82, 1.05);
  nacCenter.position.set(0.015, 0, 0);
  bars.add(nacCenter);
  const nacLower = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.12, 16), cream);
  nacLower.position.set(0.02, -0.072, 0);
  nacLower.rotation.z = RAKE;
  bars.add(nacLower);
  const mirrors = [];
  for (const side of [-1, 1]) {
    const wingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.015, 0.005, side * 0.03),
      new THREE.Vector3(-0.005, 0.012, side * 0.11),
      new THREE.Vector3(-0.042, 0.018, side * 0.20),
    ]);
    const wing = new THREE.Mesh(new THREE.TubeGeometry(wingCurve, 14, 0.034, 12, false), frameRed);
    wing.scale.set(1.15, 0.88, 1);
    bars.add(wing);
    const wingCap = new THREE.Mesh(new THREE.SphereGeometry(0.033, 12, 10), frameRed);
    wingCap.scale.set(1.1, 0.88, 0.65);
    wingCap.position.set(-0.044, 0.018, side * 0.20);
    bars.add(wingCap);

    // Handlebar tube & ribbed rubber hand grip
    const barEnd = new THREE.Vector3(-0.082, 0.016, side * 0.315);
    const barMid = new THREE.Vector3(-0.042, 0.018, side * 0.195);
    strut(bars, barMid, barEnd, 0.012, M.chrome, 10);
    strut(bars, barMid.clone().lerp(barEnd, 0.28), barEnd, 0.0165, rubber, 12);
    // Bar-end cap
    const endCap = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 10, 8), M.chrome);
    endCap.position.copy(barEnd);
    bars.add(endCap);
    // Switchgear pod
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.042, 0.034), rubber);
    pod.position.copy(barMid.clone().lerp(barEnd, 0.18));
    bars.add(pod);

    // Front brake lever on right (+z) grip
    if (side > 0) {
      const levCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.018, 0.014, 0.215),
        new THREE.Vector3(0.012, 0.012, 0.255),
        new THREE.Vector3(-0.018, 0.010, 0.305),
      ]);
      bars.add(new THREE.Mesh(new THREE.TubeGeometry(levCurve, 10, 0.0045, 6, false), M.chrome));
    }

    // Front amber turn signal pod on short chrome stalk
    const sigBase = new THREE.Vector3(0.035, -0.025, side * 0.095);
    const sigPos = new THREE.Vector3(0.042, -0.028, side * 0.162);
    strut(bars, sigBase, sigPos, 0.007, M.chrome, 8);
    const sigBack = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), M.chrome);
    sigBack.rotation.z = Math.PI / 2;
    sigBack.position.copy(sigPos);
    bars.add(sigBack);
    const sigLens = new THREE.Mesh(new THREE.SphereGeometry(0.023, 14, 10), amber);
    sigLens.scale.set(0.75, 1, 1);
    sigLens.position.set(sigPos.x + 0.010, sigPos.y, sigPos.z);
    bars.add(sigLens);

    // Round chrome mirror on bent slender stalk
    const mStem = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.018, 0.042, side * 0.135),
      new THREE.Vector3(-0.028, 0.115, side * 0.155),
      new THREE.Vector3(-0.038, 0.175, side * 0.235),
    ]);
    bars.add(new THREE.Mesh(new THREE.TubeGeometry(mStem, 12, 0.0042, 8, false), M.chrome));
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.011, 0.022, 8), rubber);
    boot.position.set(-0.019, 0.050, side * 0.136);
    bars.add(boot);
    const mHead = new THREE.Group();
    mHead.position.set(-0.040, 0.185, side * 0.252);
    // Angled slightly inward & upward so the law of reflection looks level back along each side of the road
    mHead.rotation.y = -side * 0.14;
    mHead.rotation.z = -0.18;
    const mShell = new THREE.Mesh(new THREE.SphereGeometry(0.046, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), M.chrome);
    mShell.rotation.z = -Math.PI / 2;
    mShell.scale.y = 0.55;
    mHead.add(mShell);
    const mRim = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.004, 8, 22), rubber);
    mRim.rotation.y = Math.PI / 2;
    mHead.add(mRim);
    const mGeo = new THREE.CircleGeometry(0.042, 24);
    // Mirror UV horizontally so left/right matches a real rearview mirror
    const mUv = mGeo.attributes.uv;
    for (let i = 0; i < mUv.count; i++) mUv.setX(i, 1 - mUv.getX(i));
    const mGlass = new THREE.Mesh(mGeo, mirrorFace);
    mGlass.rotation.y = -Math.PI / 2;
    mGlass.position.x = -0.002;
    mHead.add(mGlass);
    mirrors.push(mGlass);
    bars.add(mHead);
  }

  // Round chrome-bezeled headlamp recessed cleanly into the front of the nacelle
  const lampPos = new THREE.Vector3(0.098, 0.002, 0);
  const lampBezel = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.010, 12, 28), M.chrome);
  lampBezel.rotation.y = Math.PI / 2;
  lampBezel.position.copy(lampPos);
  bars.add(lampBezel);
  const lampGlass = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 14), lensGlass);
  lampGlass.scale.set(0.32, 1, 1);
  lampGlass.position.set(lampPos.x + 0.002, lampPos.y, 0);
  bars.add(lampGlass);

  // Recessed vintage speedometer dial on top of the nacelle facing the rider (proud of the dome so full dial shows)
  const speedoGrp = new THREE.Group();
  speedoGrp.position.set(-0.022, 0.080, 0);
  speedoGrp.rotation.z = 0.62; // tilted cleanly toward rider's eyes
  const speedoCup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.026, 24), iron);
  speedoCup.position.y = -0.013;
  speedoGrp.add(speedoCup);
  const speedoRing = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.005, 8, 24), M.chrome);
  speedoRing.rotation.x = Math.PI / 2;
  speedoGrp.add(speedoRing);
  const speedoFace = new THREE.Mesh(new THREE.CircleGeometry(0.039, 24), makeSpeedoMat());
  speedoFace.rotation.x = -Math.PI / 2;
  speedoFace.rotation.z = -Math.PI / 2; // orient 0..60 right-side up for the rider
  speedoFace.position.y = 0.0015;
  speedoGrp.add(speedoFace);

  // Live 3D speedometer needle pivot (rotation.set(0, y, 0): +0.7π = 0 km/h -> 0 = 30 km/h -> -0.7π = 60 km/h)
  const speedoNeedle = new THREE.Group();
  speedoNeedle.position.y = 0.003;
  const needleBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.034, 0.0012, 0.0024),
    new THREE.MeshStandardMaterial({ color: 0xd92020, emissive: 0x3a0505, roughness: 0.3 }),
  );
  needleBlade.position.x = 0.011; // extends from -0.006 counterweight to +0.028 tip
  speedoNeedle.add(needleBlade);
  const needleHub = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0044, 0.0026, 16), iron);
  speedoNeedle.add(needleHub);
  speedoGrp.add(speedoNeedle);
  bars.add(speedoGrp);

  // ---- Wire front basket on tubular chrome carrier (attached to steerPivot) -
  const basketGrp = new THREE.Group();
  basketGrp.position.copy(toHead(0.59, 0.72, 0));
  basketGrp.rotation.z = -RAKE;
  steerPivot.add(basketGrp);

  // Chrome carrier bracket reaching back to the fork stem
  for (const side of [-1, 1]) {
    strut(basketGrp, new THREE.Vector3(-0.15, -0.07, side * 0.045), new THREE.Vector3(0.08, -0.07, side * 0.075), 0.007, M.chrome, 8);
    strut(basketGrp, new THREE.Vector3(-0.14, 0.05, side * 0.04), new THREE.Vector3(-0.09, 0.04, side * 0.08), 0.006, M.chrome, 8);
  }
  // Open-wire tapered basket (black vinyl-coated wire)
  const wireMat = chainBlack;
  const basketLoop = (y, dx, dz, r) => {
    const pts = [
      new THREE.Vector3(-dx, y, -dz),
      new THREE.Vector3(dx, y, -dz),
      new THREE.Vector3(dx, y, dz),
      new THREE.Vector3(-dx, y, dz),
    ];
    for (let i = 0; i < 4; i++) strut(basketGrp, pts[i], pts[(i + 1) % 4], r, wireMat, 6);
  };
  basketLoop(-0.065, 0.095, 0.125, 0.0055);
  basketLoop(-0.015, 0.105, 0.136, 0.003);
  basketLoop(0.040, 0.115, 0.148, 0.003);
  basketLoop(0.095, 0.125, 0.160, 0.0065);
  // Vertical wire ribs around all four sides
  for (let i = -3; i <= 3; i++) {
    const t = i / 3;
    strut(basketGrp, new THREE.Vector3(0.095, -0.065, t * 0.125), new THREE.Vector3(0.125, 0.095, t * 0.160), 0.0028, wireMat, 5);
    strut(basketGrp, new THREE.Vector3(-0.095, -0.065, t * 0.125), new THREE.Vector3(-0.125, 0.095, t * 0.160), 0.0028, wireMat, 5);
  }
  for (let i = -2; i <= 2; i++) {
    const t = i / 2;
    for (const side of [-1, 1]) {
      strut(basketGrp, new THREE.Vector3(t * 0.095, -0.065, side * 0.125), new THREE.Vector3(t * 0.125, 0.095, side * 0.160), 0.0028, wireMat, 5);
    }
    // Floor grid wires
    strut(basketGrp, new THREE.Vector3(t * 0.095, -0.065, -0.125), new THREE.Vector3(t * 0.095, -0.065, 0.125), 0.0028, wireMat, 5);
  }

  // ---- 5. Horizontal finned 4-stroke engine, crankcase, chain case & exhaust
  const caseShape = new THREE.Shape();
  caseShape.moveTo(-0.14, -0.055);
  caseShape.lineTo(0.06, -0.068);
  caseShape.quadraticCurveTo(0.115, -0.055, 0.11, 0.015);
  caseShape.quadraticCurveTo(0.085, 0.075, -0.03, 0.082);
  caseShape.quadraticCurveTo(-0.145, 0.075, -0.165, 0.005);
  caseShape.quadraticCurveTo(-0.165, -0.045, -0.14, -0.055);
  const caseGeo = new THREE.ExtrudeGeometry(caseShape, {
    depth: 0.14, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.012, bevelSegments: 3,
  });
  caseGeo.translate(-0.06, 0.285, -0.07);
  lean.add(new THREE.Mesh(caseGeo, aluCast));

  // Embossed circular clutch cover (right) & stator dome (left) with tiny perimeter bolts
  for (const side of [-1, 1]) {
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.022, 20), aluCast);
    dome.rotation.x = Math.PI / 2;
    dome.position.set(-0.08, 0.285, side * 0.086);
    lean.add(dome);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 6), M.chrome);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(-0.08 + Math.cos(a) * 0.052, 0.285 + Math.sin(a) * 0.052, side * 0.098);
      lean.add(bolt);
    }
  }

  // Horizontal finned cylinder barrel + finned aluminum head pointing forward (+x, slight upward tilt)
  const cylGrp = new THREE.Group();
  cylGrp.position.set(0.04, 0.305, 0);
  cylGrp.rotation.z = 0.18;
  lean.add(cylGrp);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.11, 16), iron);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.x = 0.055;
  cylGrp.add(barrel);
  for (let i = 0; i < 6; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.118, 0.114), iron);
    fin.position.x = 0.014 + i * 0.017;
    cylGrp.add(fin);
  }
  const headBlk = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.105, 0.102), aluCast);
  headBlk.position.x = 0.148;
  cylGrp.add(headBlk);
  for (let i = 0; i < 4; i++) {
    const hfin = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.125, 0.122), aluCast);
    hfin.position.x = 0.118 + i * 0.019;
    cylGrp.add(hfin);
  }
  const camCap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.016, 16), aluCast);
  camCap.rotation.x = Math.PI / 2;
  camCap.position.set(0.155, 0, -0.058);
  cylGrp.add(camCap);
  // Intake manifold & carb rising into the backbone
  const intake = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.15, 0.365, 0),
    new THREE.Vector3(0.12, 0.435, 0),
    new THREE.Vector3(0.06, 0.455, 0),
  ]);
  lean.add(new THREE.Mesh(new THREE.TubeGeometry(intake, 10, 0.015, 8, false), aluCast));

  // Rear swingarm (gloss red)
  for (const side of [-1, 1]) {
    strut(lean, new THREE.Vector3(-0.20, 0.295, side * 0.088), new THREE.Vector3(REAR_X, R, side * 0.088), 0.016, frameRed, 8);
    // Axle nut
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 6), M.chrome);
    nut.rotation.x = Math.PI / 2;
    nut.position.set(REAR_X, R, side * 0.098);
    lean.add(nut);
  }

  // Twin rear coil-over shock absorbers (red upper shrouds + chrome helical coil springs)
  for (const side of [-1, 1]) {
    const sLo = new THREE.Vector3(REAR_X + 0.015, R + 0.028, side * 0.108);
    const sHi = new THREE.Vector3(-0.46, 0.635, side * 0.108);
    const sMid = sLo.clone().lerp(sHi, 0.56);
    strut(lean, sLo, sHi, 0.0085, M.chrome, 8);
    strut(lean, sMid, sHi, 0.021, frameRed, 14);
    coilSpring(lean, sLo.clone().lerp(sHi, 0.08), sMid, 0.020, 0.0038, 7, M.chrome);
  }

  // Iconic full-enclosed gloss-black chain case on the left (-z) side
  const chainPts = new THREE.Shape();
  chainPts.moveTo(-0.14, 0.355);
  chainPts.lineTo(REAR_X, R + 0.092);
  chainPts.absarc(REAR_X, R, 0.092, Math.PI * 0.5, Math.PI * 1.5, false);
  chainPts.lineTo(-0.14, 0.235);
  chainPts.absarc(-0.14, 0.295, 0.060, -Math.PI * 0.5, Math.PI * 0.5, false);
  const chainGeo = new THREE.ExtrudeGeometry(chainPts, {
    depth: 0.042, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 2,
  });
  chainGeo.translate(0, 0, -0.128);
  lean.add(new THREE.Mesh(chainGeo, chainBlack));
  // Little black rubber chain-inspection bung
  const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.008, 12), rubber);
  bung.rotation.x = Math.PI / 2;
  bung.position.set(-0.37, 0.29, -0.136);
  lean.add(bung);

  // Chrome swept exhaust header + classic tapered muffler + slotted chrome heat shield (right +z)
  const headerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.17, 0.27, 0.02),
    new THREE.Vector3(0.11, 0.165, 0.095),
    new THREE.Vector3(-0.08, 0.165, 0.125),
    new THREE.Vector3(-0.24, 0.195, 0.132),
  ]);
  lean.add(new THREE.Mesh(new THREE.TubeGeometry(headerCurve, 22, 0.0155, 10, false), M.chrome));

  // Tapered muffler body via LatheGeometry along -X with subtle upward angle
  const mufPts = [
    new THREE.Vector2(0.016, 0.0),
    new THREE.Vector2(0.036, 0.07),
    new THREE.Vector2(0.040, 0.44),
    new THREE.Vector2(0.036, 0.55),
    new THREE.Vector2(0.022, 0.58),
    new THREE.Vector2(0.016, 0.58),
  ];
  const mufGeo = new THREE.LatheGeometry(mufPts, 22);
  mufGeo.rotateZ(Math.PI / 2); // now extends from x=0 toward -x
  const muffler = new THREE.Mesh(mufGeo, M.chrome);
  muffler.position.set(-0.23, 0.195, 0.132);
  muffler.rotation.z = -0.10; // slight upward rake toward the tail
  lean.add(muffler);
  const tailPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.03, 12), rubber);
  tailPipe.rotation.z = Math.PI / 2 - 0.10;
  tailPipe.position.set(-0.805, 0.252, 0.132);
  lean.add(tailPipe);

  // Curved chrome heat shield strapped along the outer side of the muffler
  const shieldArc = loftShell(8, 12, (u, v) => {
    const x = -0.29 - v * 0.38;
    const ang = u * 0.95;
    const y = 0.20 + v * 0.038 + Math.sin(ang) * 0.047;
    const z = 0.132 + Math.cos(ang) * 0.047;
    return new THREE.Vector3(x, y, z);
  }, 0.004);
  lean.add(new THREE.Mesh(shieldArc, M.chrome));
  for (const bx of [-0.34, -0.60]) {
    const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.004, 6, 18), iron);
    clamp.rotation.y = Math.PI / 2;
    clamp.position.set(bx, 0.205 + (-0.29 - bx) * 0.1, 0.132);
    lean.add(clamp);
  }

  // Rider footpeg bar, rubber footrests, heel-toe shifter, rear brake pedal & kickstarter
  strut(lean, new THREE.Vector3(0.01, 0.195, -0.235), new THREE.Vector3(0.01, 0.195, 0.235), 0.010, iron, 8);
  for (const side of [-1, 1]) {
    strut(lean, new THREE.Vector3(0.01, 0.195, side * 0.145), new THREE.Vector3(0.01, 0.195, side * 0.245), 0.017, rubber, 10);
  }
  // Heel-toe shifter (left)
  strut(lean, new THREE.Vector3(-0.07, 0.22, -0.105), new THREE.Vector3(0.07, 0.23, -0.145), 0.006, M.chrome, 6);
  strut(lean, new THREE.Vector3(0.07, 0.23, -0.145), new THREE.Vector3(0.07, 0.23, -0.185), 0.009, rubber, 8);
  // Brake pedal (right)
  strut(lean, new THREE.Vector3(-0.09, 0.21, 0.105), new THREE.Vector3(0.08, 0.225, 0.155), 0.0065, M.chrome, 6);
  const pedalPad = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.045), M.chrome);
  pedalPad.position.set(0.085, 0.228, 0.17);
  lean.add(pedalPad);
  // Folded chrome kickstarter (right, behind clutch)
  const kickCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.29, 0.095),
    new THREE.Vector3(-0.19, 0.34, 0.135),
    new THREE.Vector3(-0.22, 0.44, 0.14),
  ]);
  lean.add(new THREE.Mesh(new THREE.TubeGeometry(kickCurve, 10, 0.007, 8, false), M.chrome));
  strut(lean, new THREE.Vector3(-0.22, 0.44, 0.14), new THREE.Vector3(-0.22, 0.44, 0.185), 0.011, rubber, 8);

  // Pivoting center stand (down when parked, swings up cleanly when riding)
  const stand = new THREE.Group();
  stand.position.set(-0.19, 0.195, 0);
  for (const side of [-1, 1]) {
    strut(stand, new THREE.Vector3(0, 0, side * 0.075), new THREE.Vector3(-0.055, -0.19, side * 0.135), 0.009, iron, 8);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.01, 0.028), iron);
    foot.position.set(-0.055, -0.19, side * 0.135);
    stand.add(foot);
  }
  strut(stand, new THREE.Vector3(-0.035, -0.12, -0.115), new THREE.Vector3(-0.035, -0.12, 0.115), 0.008, iron, 8);
  // Left foot-tang to push the stand down
  strut(stand, new THREE.Vector3(-0.045, -0.14, -0.12), new THREE.Vector3(-0.12, -0.13, -0.20), 0.007, iron, 6);
  lean.add(stand);

  // ---- 6. Sculpted sprung saddle seat --------------------------------------
  const seatGeo = loftBody([
    { p: new THREE.Vector3(0.065, 0.775, 0), w: 0.115, h: 0.055, sq: 2.2 },
    { p: new THREE.Vector3(0.01, 0.780, 0), w: 0.195, h: 0.085, sq: 2.5 },
    { p: new THREE.Vector3(-0.11, 0.782, 0), w: 0.275, h: 0.098, sq: 2.8 },
    { p: new THREE.Vector3(-0.24, 0.790, 0), w: 0.305, h: 0.102, sq: 3.0 },
    { p: new THREE.Vector3(-0.34, 0.795, 0), w: 0.275, h: 0.090, sq: 2.8 },
    { p: new THREE.Vector3(-0.375, 0.785, 0), w: 0.215, h: 0.062, sq: 2.4 },
  ], 22);
  lean.add(new THREE.Mesh(seatGeo, leather));
  // Subtle light-tan contrast piping around the lower edge of the saddle
  const weltCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.055, 0.755, 0),
    new THREE.Vector3(-0.04, 0.742, 0.115),
    new THREE.Vector3(-0.22, 0.746, 0.152),
    new THREE.Vector3(-0.36, 0.758, 0.115),
    new THREE.Vector3(-0.375, 0.762, 0),
    new THREE.Vector3(-0.36, 0.758, -0.115),
    new THREE.Vector3(-0.22, 0.746, -0.152),
    new THREE.Vector3(-0.04, 0.742, -0.115),
  ], true);
  lean.add(new THREE.Mesh(new THREE.TubeGeometry(weltCurve, 36, 0.005, 6, true), leatherPiping));
  // Twin chrome seat springs under the rear edge
  for (const side of [-1, 1]) {
    coilSpring(lean, new THREE.Vector3(-0.29, 0.695, side * 0.078), new THREE.Vector3(-0.29, 0.745, side * 0.078), 0.015, 0.0032, 4, M.chrome);
  }

  // ---- 7. Heavy-duty rear carrier & strapped aluminium delivery box --------
  const rackY = 0.735;
  const rx0 = -0.39;
  const rx1 = -0.89;
  const rz = 0.175;
  const rPts = [
    new THREE.Vector3(rx0, rackY, -rz),
    new THREE.Vector3(rx1, rackY, -rz),
    new THREE.Vector3(rx1, rackY, rz),
    new THREE.Vector3(rx0, rackY, rz),
  ];
  for (let i = 0; i < 4; i++) strut(lean, rPts[i], rPts[(i + 1) % 4], 0.0095, M.chrome, 8);
  for (const cx of [-0.51, -0.64, -0.77]) {
    strut(lean, new THREE.Vector3(cx, rackY, -rz), new THREE.Vector3(cx, rackY, rz), 0.0065, M.chrome, 6);
  }
  // Carrier stay struts down to the upper shock mounts & seat rail
  for (const side of [-1, 1]) {
    strut(lean, new THREE.Vector3(-0.46, 0.635, side * 0.105), new THREE.Vector3(-0.78, rackY, side * rz), 0.0085, M.chrome, 8);
    strut(lean, new THREE.Vector3(-0.37, 0.685, side * 0.095), new THREE.Vector3(rx0, rackY, side * rz), 0.0085, M.chrome, 8);
  }

  // Aluminium delivery box with beveled corners, stiffening ribs, hinged lid, latch & straps
  const boxX = -0.64;
  const boxY = 0.925;
  const bL = 0.44;
  const bH = 0.35;
  const bW = 0.40;
  const liveryMat = makeDeliveryBoxMat();
  const boxMain = new THREE.Mesh(new THREE.BoxGeometry(bL, bH, bW), [
    aluBox, liveryMat, aluBox, aluBox, liveryMat, liveryMat,
  ]);
  boxMain.position.set(boxX, boxY, 0);
  lean.add(boxMain);

  // Extruded aluminum corner angle guards
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const corner = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, bH + 0.008, 8), aluBox);
      corner.position.set(boxX + sx * (bL / 2 - 0.004), boxY, sz * (bW / 2 - 0.004));
      lean.add(corner);
    }
  }
  // Embossed horizontal stiffening ribs on the box walls
  for (const ry of [boxY - 0.105, boxY + 0.095]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(bL + 0.012, 0.012, bW + 0.012), aluBox);
    rib.position.set(boxX, ry, 0);
    lean.add(rib);
  }
  // Overlapping hinged top lid with rolled lip, front piano hinges & rear chrome toggle latch
  const lid = new THREE.Mesh(new THREE.BoxGeometry(bL + 0.022, 0.042, bW + 0.022), aluBox);
  lid.position.set(boxX, boxY + bH / 2 + 0.012, 0);
  lean.add(lid);
  const lidTop = new THREE.Mesh(new THREE.BoxGeometry(bL - 0.04, 0.010, bW - 0.04), aluBox);
  lidTop.position.set(boxX, boxY + bH / 2 + 0.036, 0);
  lean.add(lidTop);
  for (const hz of [-0.12, 0.12]) {
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.036, 0.032), M.chrome);
    hinge.position.set(boxX + bL / 2 + 0.008, boxY + bH / 2 - 0.006, hz);
    lean.add(hinge);
  }
  // Rear toggle hasp latch
  const latchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.072, 0.034), M.chrome);
  latchPlate.position.set(boxX - bL / 2 - 0.010, boxY + bH / 2 - 0.016, 0);
  lean.add(latchPlate);
  const latchLoop = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 6, 12), M.chrome);
  latchLoop.rotation.y = Math.PI / 2;
  latchLoop.position.set(boxX - bL / 2 - 0.018, boxY + bH / 2 - 0.038, 0);
  lean.add(latchLoop);

  // Heavy black cinch straps tying the delivery box down to the rear carrier
  for (const sx of [-0.52, -0.76]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.044, bW + 0.024), strapMat);
    strap.position.set(sx, rackY + 0.014, 0);
    lean.add(strap);
    for (const side of [-1, 1]) {
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.014), M.chrome);
      buckle.position.set(sx, rackY + 0.035, side * (bW / 2 + 0.008));
      lean.add(buckle);
    }
  }

  // ---- 8. Tail lamp, rear turn signals & small white municipal plate -------
  const tailBase = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.075, 0.095), M.chrome);
  tailBase.position.set(-0.855, 0.59, 0);
  lean.add(tailBase);
  const tailLens = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.068, 0.088), tail);
  tailLens.position.set(-0.885, 0.59, 0);
  lean.add(tailLens);
  // Subtle backup material attachment (unused on a moped, kept on a hidden micro-mesh so cloneCarTree tracks it)
  const plateLight = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.04), backup);
  plateLight.position.set(-0.875, 0.548, 0);
  lean.add(plateLight);

  // Twin amber rear turn signals on chrome stalks
  for (const side of [-1, 1]) {
    strut(lean, new THREE.Vector3(-0.85, 0.59, side * 0.05), new THREE.Vector3(-0.85, 0.59, side * 0.135), 0.0065, M.chrome, 8);
    const rPod = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), M.chrome);
    rPod.position.set(-0.848, 0.59, side * 0.142);
    lean.add(rPod);
    const rLens = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), amber);
    rLens.scale.set(0.75, 1, 1);
    rLens.position.set(-0.862, 0.59, side * 0.142);
    lean.add(rLens);
  }

  // Angled white municipal license plate + red reflector below
  const plateGrp = new THREE.Group();
  plateGrp.position.set(-0.895, 0.485, 0);
  plateGrp.rotation.z = 0.24;
  const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.085, 0.145), [
    iron, makePlateMat(), iron, iron, iron, iron,
  ]);
  plateGrp.add(plateMesh);
  const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, 0.055), tail);
  reflector.position.set(-0.004, -0.054, 0);
  plateGrp.add(reflector);
  lean.add(plateGrp);

  root.userData.wheels = [
    { grp: rearWheel, front: false },
    { grp: frontWheel, front: false },
  ];
  root.userData.steering = steerPivot;
  root.userData.lean = lean;
  root.userData.stand = stand;
  root.userData.speedoNeedle = speedoNeedle;
  root.userData.mirrors = mirrors;
  root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return { group: root, spec, paint: frameRed, tail, backup };
}

// Live physically angled mirror reflections for vehicles carrying userData.mirrors.
const _mCam = new THREE.PerspectiveCamera(58, 1, 0.18, 600);
const _mPos = new THREE.Vector3();
const _mQuat = new THREE.Quaternion();
const _mNorm = new THREE.Vector3();
const _mUp = new THREE.Vector3();
const _mInc = new THREE.Vector3();
const _mRefl = new THREE.Vector3();
const _mTarget = new THREE.Vector3();

/**
 * Renders live world reflections into each mirror glass using the true reflection vector
 * R = I - 2(I·N)N computed from each mirror's live world orientation (steering, lean, and head angle).
 */
export function updateVehicleMirrors(renderer, scene, camera, cars) {
  const prevTarget = renderer.getRenderTarget();
  const prevXr = renderer.xr.enabled;
  renderer.xr.enabled = false;

  for (const car of cars) {
    const mirrors = car.group.userData.mirrors;
    if (!mirrors || !mirrors.length) continue;
    // Only render live mirror reflections when close enough to see them (or while riding)
    if (camera.position.distanceToSquared(car.group.position) > 144) continue;
    car.group.updateMatrixWorld(true);

    for (const m of mirrors) {
      m.getWorldPosition(_mPos);
      m.getWorldQuaternion(_mQuat);
      // CircleGeometry front face normal is +Z, up is +Y
      _mNorm.set(0, 0, 1).applyQuaternion(_mQuat).normalize();
      _mInc.subVectors(_mPos, camera.position).normalize();
      const dot = _mInc.dot(_mNorm);
      // Skip when looking at the chrome back of the mirror
      if (dot >= -0.02) continue;

      if (!m.userData.mirrorRT) {
        const rt = new THREE.WebGLRenderTarget(256, 256, {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        });
        m.userData.mirrorRT = rt;
        m.material = new THREE.MeshBasicMaterial({ map: rt.texture, color: 0xeaf1f7 });
      }

      // True law of reflection: R = I - 2(I·N)N
      _mRefl.copy(_mInc).addScaledVector(_mNorm, -2 * dot).normalize();
      _mUp.set(0, 1, 0).applyQuaternion(_mQuat).normalize();

      _mCam.position.copy(_mPos).addScaledVector(_mNorm, 0.03);
      _mCam.up.copy(_mUp);
      _mTarget.copy(_mPos).addScaledVector(_mRefl, 12);
      _mCam.lookAt(_mTarget);

      m.visible = false;
      renderer.setRenderTarget(m.userData.mirrorRT);
      renderer.render(scene, _mCam);
      m.visible = true;
    }
  }

  renderer.setRenderTarget(prevTarget);
  renderer.xr.enabled = prevXr;
}
