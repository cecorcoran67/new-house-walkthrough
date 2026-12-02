import * as THREE from 'three';
import { addObb } from './obstacles.js';
import { H } from './house.js';

// Giant air-filled ripstop nylon inflatable Santa for the front lawn (~4.0 m tall).
// Uses unified continuous vertex-shader inflatable physics (multi-frequency phase-lagged
// breeze bend, blower breathing pulse, floppy hat tip lag, soft waving arm flex) paired
// with live CPU-synced dynamic catenary guy-wires, lawn stakes, and rear blower box.

export const SANTA_SPOT = {
  x: -5.35,
  y: H.grade,
  z: 15.55,
  yaw: 0.24, // gently angled toward the street approach, harmonizing with the superhero
};

const SANTA_HEIGHT = 4.0;
const BODY_Y_MIN = 0.60;
const BODY_Y_MAX = 4.00;
const SUN_DIR = new THREE.Vector3(-0.62, 0.3, 0.72).normalize();

// ---- Unified inflatable physics (exact JS mirror of the GLSL vertex shader) ---

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function evalInflatablePoint(rx, ry, rz, fx, fy, fz, fw, t, out = new THREE.Vector3()) {
  const h = Math.max(0, Math.min(1, ry / SANTA_HEIGHT));
  const bendBase = smoothstep(0.03, 0.96, h);
  const bendW = Math.pow(bendBase, 1.42);

  // Multi-frequency phase-lagged breeze curve travelling upward along height
  const swayX = (
    0.155 * Math.sin(t * 1.12 - h * 1.30) +
    0.062 * Math.sin(t * 2.02 - h * 1.92 + 1.15) +
    0.050 * Math.sin(t * 0.48 - h * 0.65 + 2.35)
  ) * bendW;

  const swayZ = (
    0.105 * Math.sin(t * 0.88 - h * 1.18 + 0.72) +
    0.044 * Math.sin(t * 1.74 - h * 1.76 + 2.08) +
    0.036 * Math.sin(t * 0.41 - h * 0.55 + 0.32)
  ) * bendW;

  // Local spine slope for smooth cross-section tilt (true bending, not rigid shear)
  const dh = 0.04;
  const h2 = Math.min(1, h + dh);
  const bw2 = Math.pow(smoothstep(0.03, 0.96, h2), 1.42);
  const swayX2 = (
    0.155 * Math.sin(t * 1.12 - h2 * 1.30) +
    0.062 * Math.sin(t * 2.02 - h2 * 1.92 + 1.15) +
    0.050 * Math.sin(t * 0.48 - h2 * 0.65 + 2.35)
  ) * bw2;
  const swayZ2 = (
    0.105 * Math.sin(t * 0.88 - h2 * 1.18 + 0.72) +
    0.044 * Math.sin(t * 1.74 - h2 * 1.76 + 2.08) +
    0.036 * Math.sin(t * 0.41 - h2 * 0.55 + 0.32)
  ) * bw2;

  const slopeX = (swayX2 - swayX) / (dh * SANTA_HEIGHT);
  const slopeZ = (swayZ2 - swayZ) / (dh * SANTA_HEIGHT);

  // Subtle torsional swirl around Y
  const twist = (
    0.052 * Math.sin(t * 0.76 - h * 1.15 + 0.45) +
    0.024 * Math.sin(t * 1.58 - h * 1.65 + 1.8)
  ) * bendW;
  const ct = Math.cos(twist);
  const st = Math.sin(twist);

  // Continuous blower breathing / air-pressure radial swell & faint nylon ripple
  const ang = Math.atan2(rz, rx);
  const breath = (
    0.016 * Math.sin(t * 2.35 - h * 2.15) +
    0.0055 * Math.sin(t * 5.10 - h * 4.2 + ang * 2.0)
  ) * fw;

  let px = rx * (1 + breath);
  let pz = rz * (1 + breath);
  const tx = px * ct - pz * st;
  const tz = px * st + pz * ct;
  px = tx;
  pz = tz;

  // Vertical tilt & arc-length foreshortening so cross-sections curve smoothly along the spine
  let py = ry - px * slopeX - pz * slopeZ;
  py -= 0.36 * (swayX * swayX + swayZ * swayZ) / Math.max(ry, 0.85);
  py += 0.014 * Math.sin(t * 2.35 - h * 1.5) * smoothstep(0.06, 0.45, h) * fw;

  px += swayX;
  pz += swayZ;

  // Waving left arm (+X, viewer's right) continuous organic flex
  if (fx > 0) {
    const w2 = fx * fx;
    const wavePhase = t * 2.18 - fx * 1.35;
    py += (0.165 * Math.sin(wavePhase) + 0.048 * Math.sin(t * 3.72 - fx * 2.05 + 0.85)) * w2;
    pz += (0.095 * Math.sin(t * 1.58 - fx * 1.18 + 0.80) + 0.032 * Math.cos(t * 2.95 - fx * 1.75)) * w2;
    px -= 0.038 * Math.abs(Math.sin(wavePhase)) * w2;
  }

  // Right candy-cane arm (-X, viewer's left) gentle breeze bob
  if (fy > 0) {
    const c2 = fy * fy;
    py += (0.062 * Math.sin(t * 1.88 - fy * 1.12 + 1.35) + 0.024 * Math.sin(t * 3.2 - fy * 1.7)) * c2;
    pz += (0.050 * Math.sin(t * 1.38 - fy * 0.95 + 2.1)) * c2;
  }

  // Floppy hat tail & white pom-pom delayed bobbing
  if (fz > 0) {
    const hPow = Math.pow(fz, 1.32);
    const hatLag = t * 2.25 - 1.85 - fz * 1.45;
    py += (0.115 * Math.sin(hatLag) + 0.048 * Math.sin(t * 3.55 - fz * 2.3 + 0.7)) * hPow;
    px += (-0.075 * Math.cos(hatLag * 0.92) + 0.034 * Math.sin(t * 1.48 - 1.4)) * Math.pow(fz, 1.22);
    pz += (0.068 * Math.sin(t * 1.78 - fz * 1.65 + 1.1)) * hPow;
  }

  return out.set(px, Math.max(0, py), pz);
}

const INFLATABLE_GLSL_HELPERS = /* glsl */ `
attribute vec4 aFlex;
uniform float uTime;
varying vec3 vRestPos;
varying vec3 vWorldNorm;

vec3 evalInflatableDeform(vec3 p, vec4 flex, float t) {
  float h = clamp(p.y / 4.0, 0.0, 1.0);
  float bendBase = smoothstep(0.03, 0.96, h);
  float bendW = pow(bendBase, 1.42);

  float swayX = (
    0.155 * sin(t * 1.12 - h * 1.30) +
    0.062 * sin(t * 2.02 - h * 1.92 + 1.15) +
    0.050 * sin(t * 0.48 - h * 0.65 + 2.35)
  ) * bendW;

  float swayZ = (
    0.105 * sin(t * 0.88 - h * 1.18 + 0.72) +
    0.044 * sin(t * 1.74 - h * 1.76 + 2.08) +
    0.036 * sin(t * 0.41 - h * 0.55 + 0.32)
  ) * bendW;

  float dh = 0.04;
  float h2 = min(1.0, h + dh);
  float bw2 = pow(smoothstep(0.03, 0.96, h2), 1.42);
  float swayX2 = (
    0.155 * sin(t * 1.12 - h2 * 1.30) +
    0.062 * sin(t * 2.02 - h2 * 1.92 + 1.15) +
    0.050 * sin(t * 0.48 - h2 * 0.65 + 2.35)
  ) * bw2;
  float swayZ2 = (
    0.105 * sin(t * 0.88 - h2 * 1.18 + 0.72) +
    0.044 * sin(t * 1.74 - h2 * 1.76 + 2.08) +
    0.036 * sin(t * 0.41 - h2 * 0.55 + 0.32)
  ) * bw2;

  float slopeX = (swayX2 - swayX) / (dh * 4.0);
  float slopeZ = (swayZ2 - swayZ) / (dh * 4.0);

  float twist = (
    0.052 * sin(t * 0.76 - h * 1.15 + 0.45) +
    0.024 * sin(t * 1.58 - h * 1.65 + 1.8)
  ) * bendW;
  float ct = cos(twist);
  float st = sin(twist);

  float ang = atan(p.z, p.x);
  float breath = (
    0.016 * sin(t * 2.35 - h * 2.15) +
    0.0055 * sin(t * 5.10 - h * 4.2 + ang * 2.0)
  ) * flex.w;

  float px = p.x * (1.0 + breath);
  float pz = p.z * (1.0 + breath);
  float tx = px * ct - pz * st;
  float tz = px * st + pz * ct;
  px = tx;
  pz = tz;

  float py = p.y - px * slopeX - pz * slopeZ;
  py -= 0.36 * (swayX * swayX + swayZ * swayZ) / max(p.y, 0.85);
  py += 0.014 * sin(t * 2.35 - h * 1.5) * smoothstep(0.06, 0.45, h) * flex.w;

  px += swayX;
  pz += swayZ;

  if (flex.x > 0.0) {
    float w2 = flex.x * flex.x;
    float wavePhase = t * 2.18 - flex.x * 1.35;
    py += (0.165 * sin(wavePhase) + 0.048 * sin(t * 3.72 - flex.x * 2.05 + 0.85)) * w2;
    pz += (0.095 * sin(t * 1.58 - flex.x * 1.18 + 0.80) + 0.032 * cos(t * 2.95 - flex.x * 1.75)) * w2;
    px -= 0.038 * abs(sin(wavePhase)) * w2;
  }

  if (flex.y > 0.0) {
    float c2 = flex.y * flex.y;
    py += (0.062 * sin(t * 1.88 - flex.y * 1.12 + 1.35) + 0.024 * sin(t * 3.2 - flex.y * 1.7)) * c2;
    pz += (0.050 * sin(t * 1.38 - flex.y * 0.95 + 2.1)) * c2;
  }

  if (flex.z > 0.0) {
    float hPow = pow(flex.z, 1.32);
    float hatLag = t * 2.25 - 1.85 - flex.z * 1.45;
    py += (0.115 * sin(hatLag) + 0.048 * sin(t * 3.55 - flex.z * 2.3 + 0.7)) * hPow;
    px += (-0.075 * cos(hatLag * 0.92) + 0.034 * sin(t * 1.48 - 1.4)) * pow(flex.z, 1.22);
    pz += (0.068 * sin(t * 1.78 - flex.z * 1.65 + 1.1)) * hPow;
  }

  return vec3(px, max(0.0, py), pz);
}

vec3 evalInflatableNormal(vec3 p, vec3 n, vec4 flex, float t) {
  float h = clamp(p.y / 4.0, 0.0, 1.0);
  float bendW = pow(smoothstep(0.03, 0.96, h), 1.42);
  float dh = 0.04;
  float h2 = min(1.0, h + dh);
  float bw2 = pow(smoothstep(0.03, 0.96, h2), 1.42);

  float sx1 = (0.155 * sin(t * 1.12 - h * 1.30) + 0.062 * sin(t * 2.02 - h * 1.92 + 1.15) + 0.050 * sin(t * 0.48 - h * 0.65 + 2.35)) * bendW;
  float sx2 = (0.155 * sin(t * 1.12 - h2 * 1.30) + 0.062 * sin(t * 2.02 - h2 * 1.92 + 1.15) + 0.050 * sin(t * 0.48 - h2 * 0.65 + 2.35)) * bw2;
  float sz1 = (0.105 * sin(t * 0.88 - h * 1.18 + 0.72) + 0.044 * sin(t * 1.74 - h * 1.76 + 2.08) + 0.036 * sin(t * 0.41 - h * 0.55 + 0.32)) * bendW;
  float sz2 = (0.105 * sin(t * 0.88 - h2 * 1.18 + 0.72) + 0.044 * sin(t * 1.74 - h2 * 1.76 + 2.08) + 0.036 * sin(t * 0.41 - h2 * 0.55 + 0.32)) * bw2;

  float slopeX = (sx2 - sx1) / (dh * 4.0);
  float slopeZ = (sz2 - sz1) / (dh * 4.0);

  float twist = (0.052 * sin(t * 0.76 - h * 1.15 + 0.45) + 0.024 * sin(t * 1.58 - h * 1.65 + 1.8)) * bendW;
  float ct = cos(twist);
  float st = sin(twist);
  vec3 rn = vec3(n.x * ct - n.z * st, n.y, n.x * st + n.z * ct);
  rn = normalize(vec3(rn.x + rn.y * slopeX, rn.y - rn.x * slopeX - rn.z * slopeZ, rn.z + rn.y * slopeZ));
  return rn;
}
`;

// ---- Procedural Ripstop Nylon Textures -------------------------------------

function makeRipstopBumpTexture(size = 512, repeat = 10) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const step = 8;
  ctx.strokeStyle = 'rgba(210,210,210,0.42)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(55,55,55,0.28)';
  for (let i = 2; i < size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
    ctx.stroke();
  }

  let seed = 191;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 3600; i++) {
    const v = rnd() > 0.5 ? 165 : 95;
    ctx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    ctx.fillRect(rnd() * size, rnd() * size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  return tex;
}

function makeMainBodyTextures() {
  const W = 1024;
  const Hh = 1024;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const glwC = document.createElement('canvas');
  colC.width = bmpC.width = glwC.width = W;
  colC.height = bmpC.height = glwC.height = Hh;

  const ctx = colC.getContext('2d');
  const btx = bmpC.getContext('2d');
  const gtx = glwC.getContext('2d');

  const yToPy = (y) => (1 - (y - BODY_Y_MIN) / (BODY_Y_MAX - BODY_Y_MIN)) * Hh;
  const aToPx = (theta) => (0.5 + theta / (Math.PI * 2)) * W;

  const band = (y0, y1, color, glowVal) => {
    const pyTop = yToPy(y1);
    const pyBot = yToPy(y0);
    ctx.fillStyle = color;
    ctx.fillRect(0, pyTop - 1, W, pyBot - pyTop + 2);
    const gv = Math.round(glowVal * 255);
    gtx.fillStyle = `rgb(${gv},${gv},${gv})`;
    gtx.fillRect(0, pyTop - 1, W, pyBot - pyTop + 2);
  };

  band(BODY_Y_MIN, BODY_Y_MAX, '#dc1d25', 0.85);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, W, Hh);

  // Horizontal suit & head panels matching the reference photo
  band(0.60, 0.90, '#f4f2ec', 0.96); // white lower ankle cuff
  band(0.90, 1.46, '#d91c24', 0.84); // red lower suit
  band(1.46, 1.72, '#f5f3ee', 0.98); // puffy white coat hem trim
  band(1.72, 1.85, '#d91c24', 0.84); // narrow red strip beneath belt
  band(1.85, 2.11, '#1a1c20', 0.06); // wide matte-satin black belt
  band(2.11, 2.86, '#dd1e26', 0.85); // plump red upper chest
  band(2.86, 3.36, '#f4f2ed', 0.92); // back/sides of head (white hair wrap beneath hat)
  band(3.36, 3.58, '#f6f4ef', 0.98); // puffy white hat brim
  band(3.58, 4.00, '#dc1d25', 0.85); // red Santa hat dome

  // Broad vertical white center trim stripe on chest (from belt up to beard)
  {
    const x0 = aToPx(-0.185);
    const x1 = aToPx(0.185);
    const pyTop = yToPy(2.87);
    const pyBot = yToPy(2.11);
    ctx.fillStyle = '#f6f4ef';
    ctx.fillRect(x0, pyTop, x1 - x0, pyBot - pyTop);
    gtx.fillStyle = 'rgb(250,250,250)';
    gtx.fillRect(x0, pyTop, x1 - x0, pyBot - pyTop);
    for (const sx of [x0, x1]) {
      ctx.strokeStyle = 'rgba(90,15,20,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, pyTop);
      ctx.lineTo(sx, pyBot);
      ctx.stroke();
      btx.strokeStyle = '#484848';
      btx.lineWidth = 3;
      btx.beginPath();
      btx.moveTo(sx, pyTop);
      btx.lineTo(sx, pyBot);
      btx.stroke();
    }
  }

  // Warm peach front face panel (y = 2.93..3.36, |theta| <= 0.70)
  {
    const fx0 = aToPx(-0.70);
    const fx1 = aToPx(0.70);
    const fyTop = yToPy(3.365);
    const fyBot = yToPy(2.90);
    const faceGrad = ctx.createLinearGradient(0, fyTop, 0, fyBot);
    faceGrad.addColorStop(0, '#f3cbb2');
    faceGrad.addColorStop(0.5, '#f6d4be');
    faceGrad.addColorStop(1, '#efc2a6');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.roundRect(fx0, fyTop, fx1 - fx0, fyBot - fyTop, 22);
    ctx.fill();

    gtx.fillStyle = 'rgb(232,232,232)';
    gtx.beginPath();
    gtx.roundRect(fx0, fyTop, fx1 - fx0, fyBot - fyTop, 22);
    gtx.fill();

    // Soft rosy cheek blush
    for (const s of [-1, 1]) {
      const cx = aToPx(s * 0.36);
      const cy = yToPy(3.12);
      const rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
      rg.addColorStop(0, 'rgba(235, 128, 122, 0.30)');
      rg.addColorStop(1, 'rgba(235, 128, 122, 0.0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Friendly oval black eyes with crisp upper-left white highlight dots
    for (const s of [-1, 1]) {
      const ex = aToPx(s * 0.245);
      const ey = yToPy(3.19);
      ctx.fillStyle = '#15161b';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 11.5, 15.5, 0, 0, Math.PI * 2);
      ctx.fill();

      gtx.fillStyle = 'rgb(8,8,8)';
      gtx.beginPath();
      gtx.ellipse(ex, ey, 11.5, 15.5, 0, 0, Math.PI * 2);
      gtx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex - 3.6, ey - 5.2, 3.6, 4.5, -0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(ex + 3.4, ey + 5.2, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft rounded white eyebrows angled gently above the eyes
    for (const s of [-1, 1]) {
      const bx = aToPx(s * 0.255);
      const by = yToPy(3.295);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(s * 0.14);
      ctx.fillStyle = '#f8f7f3';
      ctx.beginPath();
      ctx.roundRect(-16, -6.5, 32, 13, 6.5);
      ctx.fill();
      ctx.restore();
    }
  }

  // Subtle nylon panel shading & stitched seam lines
  const seamHeights = [0.90, 1.46, 1.72, 1.85, 2.11, 2.86, 3.36, 3.58];
  for (const sy of seamHeights) {
    const py = yToPy(sy);
    ctx.strokeStyle = 'rgba(25,18,18,0.16)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(W, py);
    ctx.stroke();

    btx.strokeStyle = '#383838';
    btx.lineWidth = 4.2;
    btx.beginPath();
    btx.moveTo(0, py);
    btx.lineTo(W, py);
    btx.stroke();

    gtx.strokeStyle = 'rgba(40,40,40,0.45)';
    gtx.lineWidth = 4.5;
    gtx.beginPath();
    gtx.moveTo(0, py);
    gtx.lineTo(W, py);
    gtx.stroke();
  }

  // Vertical side gore seams (typical 4-panel yard inflatable construction)
  for (const angle of [-Math.PI, -Math.PI * 0.5, Math.PI * 0.5, Math.PI]) {
    const px = aToPx(angle);
    ctx.strokeStyle = 'rgba(20,14,14,0.12)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, Hh);
    ctx.stroke();

    btx.strokeStyle = '#4c4c4c';
    btx.lineWidth = 3;
    btx.beginPath();
    btx.moveTo(px, 0);
    btx.lineTo(px, Hh);
    btx.stroke();

    gtx.strokeStyle = 'rgba(30,30,30,0.34)';
    gtx.lineWidth = 3.5;
    gtx.beginPath();
    gtx.moveTo(px, 0);
    gtx.lineTo(px, Hh);
    gtx.stroke();
  }

  // Fine ripstop nylon crosshatch weave over the entire suit & bump map
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  btx.strokeStyle = 'rgba(185,185,185,0.34)';
  btx.lineWidth = 1;
  for (let i = 0; i < W; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, Hh);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(W, i);
    ctx.stroke();

    btx.beginPath();
    btx.moveTo(i, 0);
    btx.lineTo(i, Hh);
    btx.stroke();
    btx.beginPath();
    btx.moveTo(0, i);
    btx.lineTo(W, i);
    btx.stroke();
  }

  // Soft fabric pinch creases near ankle & waist belt seams
  let seed = 823;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (const sy of [0.66, 0.90, 1.85, 2.11]) {
    const py = yToPy(sy);
    for (let i = 0; i < 42; i++) {
      const px = rnd() * W;
      const len = 14 + rnd() * 24;
      const dir = rnd() > 0.5 ? 1 : -1;
      btx.strokeStyle = `rgba(60,60,60,${0.18 + rnd() * 0.22})`;
      btx.lineWidth = 1.6;
      btx.beginPath();
      btx.moveTo(px, py);
      btx.lineTo(px + (rnd() - 0.5) * 14, py + dir * len);
      btx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bmpC);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 8;

  const glowMap = new THREE.CanvasTexture(glwC);
  glowMap.wrapS = THREE.RepeatWrapping;
  glowMap.wrapT = THREE.ClampToEdgeWrapping;
  glowMap.anisotropy = 4;

  return { map, bumpMap, glowMap };
}

function makeCandyCaneTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f7f5f0';
  ctx.fillRect(0, 0, S, S);

  ctx.fillStyle = '#da1a22';
  const stripes = 5;
  const bandW = S / stripes;
  for (let i = -stripes; i < stripes * 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * bandW, 0);
    ctx.lineTo(i * bandW + bandW * 0.48, 0);
    ctx.lineTo(i * bandW + bandW * 0.48 + S, S);
    ctx.lineTo(i * bandW + S, S);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i < S; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(S, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1);
  tex.anisotropy = 8;
  return tex;
}

function makeContactShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 16, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.52)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.26)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const mat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -20,
  });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 2.05), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(0, 0.015, 0.06);
  return disc;
}

// ---- Material Factory with Inflatable Deformation + Night LED Glow ---------

function attachInflatableShaders(material, sharedUniforms, { glowMap = null, translucency = 0.85, cacheId }) {
  material.customProgramCacheKey = () => `inflatable-santa-${cacheId}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uNight = sharedUniforms.uNight;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uTranslucency = { value: translucency };
    if (glowMap) shader.uniforms.uGlowMap = { value: glowMap };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${INFLATABLE_GLSL_HELPERS}`)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        objectNormal = evalInflatableNormal(position, objectNormal, aFlex, uTime);`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRestPos = position;
        transformed = evalInflatableDeform(position, aFlex, uTime);
        vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    const glowSample = glowMap
      ? `float gMask = texture2D(uGlowMap, vMapUv).r * uTranslucency;`
      : `float gMask = uTranslucency;`;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNight;
        uniform vec3 uSunDir;
        uniform float uTranslucency;
        ${glowMap ? 'uniform sampler2D uGlowMap;' : ''}
        varying vec3 vRestPos;
        varying vec3 vWorldNorm;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          ${glowSample}
          // Internal warm LED light clusters mounted inside lower belly, chest, and head
          float d1 = length((vRestPos - vec3(0.0, 1.32, 0.06)) * vec3(0.85, 0.72, 0.85));
          float d2 = length((vRestPos - vec3(0.0, 2.38, 0.10)) * vec3(0.76, 0.72, 0.82));
          float d3 = length((vRestPos - vec3(0.0, 3.24, 0.08)) * vec3(0.80, 0.85, 0.85));
          float ledField = 0.24 + 0.56 * exp(-d1 * 0.92) + 0.62 * exp(-d2 * 0.82) + 0.58 * exp(-d3 * 0.96);
          ledField = clamp(ledField, 0.28, 1.28);

          vec3 nDir = normalize(normal);
          vec3 vDir = normalize(vViewPosition);
          float centerWeight = 0.78 + 0.28 * pow(clamp(abs(dot(nDir, vDir)), 0.0, 1.0), 0.75);

          // Warm internal LED glow at night (balanced for ACES so white trim & gold buckle retain crisp detail)
          vec3 warmLed = vec3(1.0, 0.90, 0.74);
          vec3 nightEmit = diffuseColor.rgb * warmLed * ledField * centerWeight * gMask * 1.12;
          nightEmit += vec3(0.12, 0.088, 0.048) * gMask * ledField * 0.20;
          totalEmissiveRadiance += nightEmit * uNight;

          // Subtle daytime ripstop nylon translucency / sunlit wrap fill
          float backLit = 0.42 + 0.58 * pow(clamp(dot(-normalize(vWorldNorm), uSunDir), 0.0, 1.0), 1.35);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.95, 0.88) * gMask * backLit * 0.105 * (1.0 - uNight);
        }`
      );
  };
  return material;
}

function makeInflatableDepthMaterial(sharedUniforms) {
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  dm.customProgramCacheKey = () => 'inflatable-santa-depth';
  dm.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${INFLATABLE_GLSL_HELPERS}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRestPos = position;
        vWorldNorm = vec3(0.0, 1.0, 0.0);
        transformed = evalInflatableDeform(position, aFlex, uTime);`
      );
  };
  return dm;
}

function setFlexAttr(geo, fn) {
  const pos = geo.attributes.position;
  const arr = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const [fx, fy, fz, fw] = fn(x, y, z, i);
    arr[i * 4 + 0] = fx;
    arr[i * 4 + 1] = fy;
    arr[i * 4 + 2] = fz;
    arr[i * 4 + 3] = fw;
  }
  geo.setAttribute('aFlex', new THREE.BufferAttribute(arr, 4));
  return geo;
}

// ---- Sculpted Inflatable Geometry Builders ---------------------------------

const BODY_PROFILE = [
  // [y, rx, rzFront, rzBack, zCenter]
  [0.60, 0.55, 0.45, 0.46, 0.00],
  [0.75, 0.55, 0.46, 0.45, 0.01], // puffy white lower cuff
  [0.90, 0.52, 0.45, 0.44, 0.01], // seam above ankle cuff
  [1.18, 0.63, 0.55, 0.50, 0.02], // flaring red lower suit
  [1.46, 0.69, 0.60, 0.53, 0.03], // coat skirt transition
  [1.59, 0.725, 0.635, 0.555, 0.035], // puffy white coat hem
  [1.72, 0.695, 0.61, 0.54, 0.03],
  [1.85, 0.69, 0.605, 0.54, 0.03], // narrow red band below belt
  [1.98, 0.665, 0.59, 0.525, 0.03], // subtly cinched black belt
  [2.11, 0.68, 0.60, 0.53, 0.025],
  [2.42, 0.645, 0.565, 0.505, 0.02], // plump red chest
  [2.70, 0.565, 0.495, 0.465, 0.015], // rounded shoulders
  [2.86, 0.465, 0.435, 0.42, 0.01], // neck / lower head seam
  [3.12, 0.445, 0.435, 0.415, 0.015], // warm peach face
  [3.36, 0.435, 0.425, 0.41, 0.01], // forehead under hat brim
  [3.47, 0.48, 0.475, 0.445, 0.01], // puffy white hat brim
  [3.58, 0.445, 0.435, 0.42, 0.005],
  [3.74, 0.405, 0.395, 0.385, -0.005], // plump red hat dome
  [3.88, 0.275, 0.27, 0.265, -0.015],
  [3.96, 0.12, 0.12, 0.12, -0.02],
  [4.00, 0.00, 0.00, 0.00, -0.02], // apex
];

const SEAM_Y = [0.90, 1.46, 1.72, 1.85, 2.11, 2.86, 3.36, 3.58];

function sampleBodyProfile(y) {
  if (y <= BODY_PROFILE[0][0]) return BODY_PROFILE[0].slice(1);
  const last = BODY_PROFILE[BODY_PROFILE.length - 1];
  if (y >= last[0]) return last.slice(1);

  let idx = 0;
  for (let i = 0; i < BODY_PROFILE.length - 1; i++) {
    if (y >= BODY_PROFILE[i][0] && y <= BODY_PROFILE[i + 1][0]) {
      idx = i;
      break;
    }
  }
  const p0 = BODY_PROFILE[Math.max(0, idx - 1)];
  const p1 = BODY_PROFILE[idx];
  const p2 = BODY_PROFILE[idx + 1];
  const p3 = BODY_PROFILE[Math.min(BODY_PROFILE.length - 1, idx + 2)];
  const t = (y - p1[0]) / Math.max(1e-5, p2[0] - p1[0]);

  const t2 = t * t;
  const t3 = t2 * t;
  const out = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const v0 = p0[k + 1];
    const v1 = p1[k + 1];
    const v2 = p2[k + 1];
    const v3 = p3[k + 1];
    out[k] = 0.5 * (
      (2 * v1) +
      (-v0 + v2) * t +
      (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 +
      (-v0 + 3 * v1 - 3 * v2 + v3) * t3
    );
  }

  let seamGroove = 0;
  for (const sy of SEAM_Y) {
    const dy = (y - sy) / 0.026;
    seamGroove += Math.exp(-dy * dy) * 0.013;
  }
  out[0] = Math.max(0, out[0] - seamGroove);
  out[1] = Math.max(0, out[1] - seamGroove);
  out[2] = Math.max(0, out[2] - seamGroove);
  return out;
}

function buildMainBodyGeometry() {
  const radSegs = 72;
  const hSegs = 112;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= hSegs; j++) {
    const v = j / hSegs;
    const y = BODY_Y_MIN + (BODY_Y_MAX - BODY_Y_MIN) * v;
    const [rx, rzF, rzB, zC] = sampleBodyProfile(y);

    for (let i = 0; i <= radSegs; i++) {
      const u = i / radSegs;
      const theta = (u - 0.5) * Math.PI * 2;
      const s = Math.sin(theta);
      const c = Math.cos(theta);

      const goreGroove = 1 - 0.008 * Math.pow(Math.abs(Math.sin(theta * 2)), 6) * smoothstep(0.65, 1.0, y) * (1 - smoothstep(3.75, 4.0, y));
      const rz = c >= 0 ? rzF : rzB;
      const x = s * rx * goreGroove;
      const z = zC + c * rz * goreGroove;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const row = radSegs + 1;
  for (let j = 0; j < hSegs; j++) {
    for (let i = 0; i < radSegs; i++) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return setFlexAttr(geo, (_x, y) => [0, 0, 0, smoothstep(0.62, 0.95, y)]);
}

function buildBootsGeometry() {
  const parts = [];
  for (const side of [-1, 1]) {
    const geo = new THREE.SphereGeometry(1, 40, 28);
    const pos = geo.attributes.position;
    const yaw = side * 0.25;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);

    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i);
      const uy = pos.getY(i);
      const uz = pos.getZ(i);

      const frontBulge = uz > 0 ? 1 + 0.20 * uz : 1 - 0.14 * Math.abs(uz);
      const lx = ux * 0.49 * frontBulge;
      const lz = uz * (uz > 0 ? 0.67 : 0.52) + 0.09;

      let ly = (uy + 1.0) * 0.36;
      if (uy < -0.58) {
        const flatT = smoothstep(-0.58, -1.0, uy);
        ly = THREE.MathUtils.lerp(ly, 0.0, flatT * 0.96);
      }
      const topPinch = 1 - 0.16 * smoothstep(0.42, 0.72, ly);
      const px0 = lx * topPinch;
      const pz0 = lz * topPinch;

      const rx = px0 * cy + pz0 * sy + side * 0.37;
      const rz = -px0 * sy + pz0 * cy + 0.08;

      const innerSeam = Math.exp(-Math.pow(rx / 0.11, 2)) * smoothstep(0.05, 0.38, ly);
      const finalY = Math.max(0, ly - innerSeam * 0.045);

      pos.setXYZ(i, rx, finalY, rz);
    }
    geo.computeVertexNormals();
    parts.push(geo);
  }

  const bridge = new THREE.CylinderGeometry(0.56, 0.62, 0.40, 36, 6);
  bridge.translate(0, 0.47, 0.03);
  parts.push(bridge);

  return mergeSimpleGeos(parts, (_x, y) => [0, 0, 0, smoothstep(0.06, 0.55, y) * 0.75]);
}

function buildBeardGeometry() {
  const geo = new THREE.SphereGeometry(1, 48, 36);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    const widthScale = 0.565 * (1 + 0.07 * Math.sin((uy + 0.25) * 1.8));
    const x = ux * widthScale;
    let y = 2.86 + uy * 0.455;

    if (uy > 0.12) {
      const centerMask = Math.exp(-Math.pow(ux / 0.58, 2));
      const carve = smoothstep(0.12, 0.95, uy) * centerMask * 0.30;
      y -= carve;
    }

    const flute = 1 - 0.018 * Math.abs(Math.sin(ux * Math.PI * 2.5)) * (uz > 0 ? 1 : 0);
    let z = uz * 0.23 * flute + 0.39;

    z -= 0.72 * x * x;
    if (uz > 0) z += 0.055 * (1 - ux * ux) * (1 - uy * uy);

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return setFlexAttr(geo, () => [0, 0, 0, 1.0]);
}

function buildMustacheGeometry() {
  const parts = [];
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.012, 3.048, 0.482),
      new THREE.Vector3(side * 0.11, 3.032, 0.492),
      new THREE.Vector3(side * 0.225, 3.050, 0.456),
      new THREE.Vector3(side * 0.32, 3.088, 0.392),
    ]);
    const radii = [0.038, 0.056, 0.048, 0.016];
    parts.push(buildTaperedTube(curve, 22, 16, (t) => sampleArray(radii, t), true));
  }
  return mergeSimpleGeos(parts, () => [0, 0, 0, 0.95]);
}

function buildNoseAndSmileGeometries() {
  const nose = new THREE.SphereGeometry(1, 24, 18);
  nose.scale(0.068, 0.060, 0.064);
  nose.translate(0, 3.112, 0.458);
  setFlexAttr(nose, () => [0, 0, 0, 0.9]);

  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.088, 2.988, 0.496),
    new THREE.Vector3(-0.045, 2.966, 0.514),
    new THREE.Vector3(0.000, 2.958, 0.520),
    new THREE.Vector3(0.045, 2.966, 0.514),
    new THREE.Vector3(0.088, 2.988, 0.496),
  ]);
  const smile = buildTaperedTube(smileCurve, 18, 12, (t) => 0.016 + 0.018 * Math.sin(t * Math.PI), true);
  setFlexAttr(smile, () => [0, 0, 0, 0.9]);

  return { nose, smile };
}

function buildBeltBuckleGeometry() {
  const w = 0.175;
  const h = 0.155;
  const r = 0.028;
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);

  const iw = 0.072;
  const ih = 0.058;
  const ir = 0.014;
  const hole = new THREE.Path();
  hole.moveTo(-iw + ir, -ih);
  hole.lineTo(iw - ir, -ih);
  hole.quadraticCurveTo(iw, -ih, iw, -ih + ir);
  hole.lineTo(iw, ih - ir);
  hole.quadraticCurveTo(iw, ih, iw - ir, ih);
  hole.lineTo(-iw + ir, ih);
  hole.quadraticCurveTo(-iw, ih, -iw, ih - ir);
  hole.lineTo(-iw, -ih + ir);
  hole.quadraticCurveTo(-iw, -ih, -iw + ir, -ih);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 4,
    curveSegments: 8,
  });

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const curveZ = -0.34 * x * x;
    pos.setXYZ(i, x, y + 1.98, z + 0.605 + curveZ);
  }
  geo.computeVertexNormals();
  return setFlexAttr(geo, () => [0, 0, 0, 0.95]);
}

function buildHatTailAndPomPom() {
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 3.84, -0.02),
    new THREE.Vector3(-0.34, 3.79, 0.00),
    new THREE.Vector3(-0.54, 3.55, 0.02),
    new THREE.Vector3(-0.74, 3.43, 0.04),
    new THREE.Vector3(-0.92, 3.51, 0.05),
    new THREE.Vector3(-0.99, 3.58, 0.05),
  ]);
  const radii = [0.24, 0.20, 0.145, 0.105, 0.072, 0.045];
  const tailGeo = buildTaperedTube(tailCurve, 38, 24, (t) => sampleArray(radii, t), true);
  setFlexAttr(tailGeo, (x, y) => {
    const hatW = smoothstep(-0.18, -0.96, x);
    return [0, 0, hatW, smoothstep(3.2, 3.9, y)];
  });

  const pomGeo = new THREE.SphereGeometry(0.115, 24, 18);
  pomGeo.scale(1.04, 0.98, 1.02);
  pomGeo.translate(-1.02, 3.60, 0.05);
  setFlexAttr(pomGeo, () => [0, 0, 1.0, 1.0]);

  return { tailGeo, pomGeo };
}

function buildMittenGeometry(center, dirVec, thumbDir, flexFn) {
  const dir = dirVec.clone().normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(dir, up);
  if (side.lengthSq() < 1e-4) side.set(0, 0, 1);
  side.normalize();
  const orthoUp = new THREE.Vector3().crossVectors(side, dir).normalize();
  const basis = new THREE.Matrix4().makeBasis(dir, orthoUp, side);

  const palm = new THREE.SphereGeometry(1, 28, 20);
  palm.scale(0.195, 0.145, 0.135);
  palm.applyMatrix4(basis);
  palm.translate(center.x, center.y, center.z);

  const tDir = thumbDir.clone().normalize();
  const tSide = new THREE.Vector3().crossVectors(tDir, side);
  if (tSide.lengthSq() < 1e-4) tSide.set(0, 0, 1);
  tSide.normalize();
  const tOrtho = new THREE.Vector3().crossVectors(tSide, tDir).normalize();
  const tBasis = new THREE.Matrix4().makeBasis(tDir, tOrtho, tSide);

  const thumb = new THREE.SphereGeometry(1, 20, 14);
  thumb.scale(0.115, 0.072, 0.070);
  thumb.applyMatrix4(tBasis);
  const thumbPos = center.clone().addScaledVector(tDir, 0.115).addScaledVector(dir, -0.02);
  thumb.translate(thumbPos.x, thumbPos.y, thumbPos.z);

  return mergeSimpleGeos([palm, thumb], flexFn);
}

function buildArmsAndCandyCane() {
  // Left waving arm (+X, viewer's right): cheerfully raised high
  const waveCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.42, 2.58, 0.01),
    new THREE.Vector3(0.76, 2.78, 0.04),
    new THREE.Vector3(1.10, 3.00, 0.07),
    new THREE.Vector3(1.26, 3.12, 0.09),
  ]);
  const waveSleeve = buildTaperedTube(
    waveCurve, 30, 22, (t) => THREE.MathUtils.lerp(0.215, 0.142, t), true
  );
  setFlexAttr(waveSleeve, (x) => [smoothstep(0.44, 1.52, x), 0, 0, 1.0]);

  const waveCuffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.21, 3.08, 0.085),
    new THREE.Vector3(1.31, 3.15, 0.095),
    new THREE.Vector3(1.39, 3.21, 0.105),
  ]);
  const waveCuff = buildTaperedTube(
    waveCuffCurve, 14, 22, (t) => 0.155 + 0.016 * Math.sin(t * Math.PI), true
  );
  setFlexAttr(waveCuff, (x) => [smoothstep(0.44, 1.52, x), 0, 0, 1.0]);

  const waveDir = new THREE.Vector3(0.80, 0.56, 0.10).normalize();
  const waveThumbDir = new THREE.Vector3(0.18, 0.96, 0.14).normalize();
  const waveMitten = buildMittenGeometry(
    new THREE.Vector3(1.52, 3.30, 0.11),
    waveDir,
    waveThumbDir,
    (x) => [smoothstep(0.44, 1.56, x), 0, 0, 1.0]
  );

  // Right candy-cane arm (-X, viewer's left): bent forward holding giant candy cane
  const rightCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, 2.60, 0.01),
    new THREE.Vector3(-0.74, 2.42, 0.09),
    new THREE.Vector3(-0.92, 2.24, 0.22),
    new THREE.Vector3(-0.88, 2.18, 0.34),
  ]);
  const rightSleeve = buildTaperedTube(
    rightCurve, 30, 22, (t) => THREE.MathUtils.lerp(0.21, 0.138, t), true
  );
  setFlexAttr(rightSleeve, (x) => [0, smoothstep(-0.44, -1.05, x), 0, 1.0]);

  const rightCuffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.90, 2.20, 0.28),
    new THREE.Vector3(-0.88, 2.18, 0.36),
    new THREE.Vector3(-0.86, 2.17, 0.42),
  ]);
  const rightCuff = buildTaperedTube(
    rightCuffCurve, 12, 20, (t) => 0.148 + 0.014 * Math.sin(t * Math.PI), true
  );
  setFlexAttr(rightCuff, (x) => [0, smoothstep(-0.44, -1.05, x), 0, 1.0]);

  const rightMitten = buildMittenGeometry(
    new THREE.Vector3(-0.86, 2.17, 0.49),
    new THREE.Vector3(0.14, -0.05, 0.98),
    new THREE.Vector3(0.42, 0.84, 0.30),
    (x) => [0, Math.min(1, smoothstep(-0.44, -0.96, x)), 0, 1.0]
  );

  // Giant inflatable red-and-white striped candy cane
  const caneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.79, 1.84, 0.56),
    new THREE.Vector3(-0.85, 2.08, 0.54),
    new THREE.Vector3(-0.91, 2.34, 0.52),
    new THREE.Vector3(-0.99, 2.51, 0.50),
    new THREE.Vector3(-1.12, 2.54, 0.48),
    new THREE.Vector3(-1.22, 2.43, 0.47),
    new THREE.Vector3(-1.23, 2.27, 0.47),
  ]);
  const candyCane = buildTaperedTube(caneCurve, 44, 20, () => 0.072, true);
  setFlexAttr(candyCane, () => [0, 0.88, 0, 0.95]);

  return {
    redArmsGeo: mergeSimpleGeos([waveSleeve, rightSleeve], null, true),
    whiteCuffsGeo: mergeSimpleGeos([waveCuff, rightCuff], null, true),
    greenMittensGeo: mergeSimpleGeos([waveMitten, rightMitten], null, true),
    candyCaneGeo: candyCane,
  };
}

// ---- Reusable Geometry Helpers ---------------------------------------------

function sampleArray(arr, t) {
  const f = Math.max(0, Math.min(1, t)) * (arr.length - 1);
  const i0 = Math.floor(f);
  const i1 = Math.min(arr.length - 1, i0 + 1);
  return THREE.MathUtils.lerp(arr[i0], arr[i1], f - i0);
}

function buildTaperedTube(curve, tubularSegments, radialSegments, radiusFn, capped = true) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const uvs = [];
  const indices = [];

  const ringCount = tubularSegments + 1;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();

  const capRings = capped ? 4 : 0;
  const totalRings = ringCount + capRings * 2;

  const pushRing = (center, normal, binormal, r, v) => {
    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      positions.push(
        center.x + r * (ca * normal.x + sa * binormal.x),
        center.y + r * (ca * normal.y + sa * binormal.y),
        center.z + r * (ca * normal.z + sa * binormal.z)
      );
      uvs.push(u, v);
    }
  };

  if (capped) {
    const p0 = curve.getPointAt(0);
    const t0 = frames.tangents[0];
    const r0 = radiusFn(0);
    for (let k = capRings; k >= 1; k--) {
      const phi = (k / capRings) * (Math.PI * 0.5);
      const cPos = p0.clone().addScaledVector(t0, -Math.sin(phi) * r0 * 0.85);
      pushRing(cPos, frames.normals[0], frames.binormals[0], Math.cos(phi) * r0, 0);
    }
  }

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    n.copy(frames.normals[i]);
    b.copy(frames.binormals[i]);
    pushRing(p, n, b, radiusFn(t), t);
  }

  if (capped) {
    const p1 = curve.getPointAt(1);
    const t1 = frames.tangents[tubularSegments];
    const r1 = radiusFn(1);
    for (let k = 1; k <= capRings; k++) {
      const phi = (k / capRings) * (Math.PI * 0.5);
      const cPos = p1.clone().addScaledVector(t1, Math.sin(phi) * r1 * 0.85);
      pushRing(cPos, frames.normals[tubularSegments], frames.binormals[tubularSegments], Math.cos(phi) * r1, 1);
    }
  }

  const row = radialSegments + 1;
  for (let i = 0; i < totalRings - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * row + j;
      const bIdx = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, bIdx, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function mergeSimpleGeos(geos, flexFn, keepExistingFlex = false) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  const flexArr = new Float32Array(totalVerts * 4);
  const idxArr = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const flex = g.attributes.aFlex;

    posArr.set(pos.array, vOff * 3);
    normArr.set(norm.array, vOff * 3);
    if (uv) uvArr.set(uv.array, vOff * 2);

    if (keepExistingFlex && flex) {
      flexArr.set(flex.array, vOff * 4);
    } else if (flexFn) {
      for (let k = 0; k < pos.count; k++) {
        const [fx, fy, fz, fw] = flexFn(pos.getX(k), pos.getY(k), pos.getZ(k), k);
        flexArr[(vOff + k) * 4 + 0] = fx;
        flexArr[(vOff + k) * 4 + 1] = fy;
        flexArr[(vOff + k) * 4 + 2] = fz;
        flexArr[(vOff + k) * 4 + 3] = fw;
      }
    }

    if (g.index) {
      for (let k = 0; k < g.index.count; k++) {
        idxArr[iOff + k] = g.index.getX(k) + vOff;
      }
      iOff += g.index.count;
    } else {
      for (let k = 0; k < pos.count; k++) idxArr[iOff + k] = vOff + k;
      iOff += pos.count;
    }
    vOff += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  merged.setAttribute('aFlex', new THREE.BufferAttribute(flexArr, 4));
  merged.setIndex(new THREE.BufferAttribute(idxArr, 1));
  return merged;
}

// ---- Dynamic Catenary Guy-Wire Mesh (live vertex update, zero GC) ----------

function createDynamicGuyWire(material, segs = 10, radSegs = 6, radius = 0.0065) {
  const ringCount = segs + 1;
  const row = radSegs + 1;
  const positions = new Float32Array(ringCount * row * 3);
  const normals = new Float32Array(ringCount * row * 3);
  const indices = [];

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const normAttr = new THREE.BufferAttribute(normals, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  normAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('normal', normAttr);
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;

  const dir = new THREE.Vector3();
  const sideA = new THREE.Vector3();
  const sideB = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  const altRef = new THREE.Vector3(1, 0, 0);

  return {
    mesh,
    update(topPt, botPt, restLen) {
      dir.subVectors(botPt, topPt);
      const curLen = dir.length();
      if (curLen < 1e-4) return;
      dir.divideScalar(curLen);

      const ref = Math.abs(dir.y) > 0.92 ? altRef : upRef;
      sideA.crossVectors(dir, ref).normalize();
      sideB.crossVectors(dir, sideA).normalize();

      const slack = Math.max(0, restLen - curLen);
      const sag = 0.012 + slack * 0.45;

      let ptr = 0;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const cx = topPt.x + (botPt.x - topPt.x) * u;
        const cy = topPt.y + (botPt.y - topPt.y) * u - 4 * u * (1 - u) * sag;
        const cz = topPt.z + (botPt.z - topPt.z) * u;

        for (let j = 0; j <= radSegs; j++) {
          const ang = (j / radSegs) * Math.PI * 2;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const nx = ca * sideA.x + sa * sideB.x;
          const ny = ca * sideA.y + sa * sideB.y;
          const nz = ca * sideA.z + sa * sideB.z;
          positions[ptr] = cx + nx * radius;
          positions[ptr + 1] = cy + ny * radius;
          positions[ptr + 2] = cz + nz * radius;
          normals[ptr] = nx;
          normals[ptr + 1] = ny;
          normals[ptr + 2] = nz;
          ptr += 3;
        }
      }
      posAttr.needsUpdate = true;
      normAttr.needsUpdate = true;
    },
  };
}

// ---- Rear Weatherproof Blower Fan Box + Stakes -----------------------------

function buildBlowerAndStakes(group, sharedUniforms, depthMat, guySpecs) {
  const blackPlastic = new THREE.MeshStandardMaterial({
    color: 0x1c1e22,
    roughness: 0.56,
    metalness: 0.08,
  });
  const metalGrille = new THREE.MeshStandardMaterial({
    color: 0x2b2f36,
    roughness: 0.45,
    metalness: 0.35,
  });
  const intakeFabric = new THREE.MeshStandardMaterial({
    color: 0x181a1e,
    roughness: 0.62,
    metalness: 0.0,
  });
  attachInflatableShaders(intakeFabric, sharedUniforms, { translucency: 0.05, cacheId: 'intake' });

  const blower = new THREE.Group();
  blower.position.set(0, 0, -0.78);
  group.add(blower);

  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.23, 0.22), blackPlastic);
  housing.position.set(0, 0.115, 0);
  housing.castShadow = true;
  housing.receiveShadow = true;
  blower.add(housing);

  const footPad = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.26), blackPlastic);
  footPad.position.set(0, 0.0125, 0);
  footPad.receiveShadow = true;
  blower.add(footPad);

  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.086, 0.03, 20), metalGrille);
  bezel.rotation.z = Math.PI / 2;
  bezel.position.set(0.125, 0.12, 0);
  blower.add(bezel);

  const fanRotor = new THREE.Group();
  fanRotor.position.set(0.132, 0.12, 0);
  for (let k = 0; k < 5; k++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.068, 0.02), metalGrille);
    blade.rotation.x = (k / 5) * Math.PI * 2;
    blade.position.y = Math.cos(blade.rotation.x) * 0.028;
    blade.position.z = Math.sin(blade.rotation.x) * 0.028;
    fanRotor.add(blade);
  }
  blower.add(fanRotor);

  for (const r of [0.03, 0.058, 0.078]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.004, 6, 20), blackPlastic);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(0.141, 0.12, 0);
    blower.add(ring);
  }

  const sleeveCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.12, -0.68),
    new THREE.Vector3(0, 0.18, -0.54),
    new THREE.Vector3(0, 0.25, -0.40),
  ]);
  const sleeveGeo = buildTaperedTube(sleeveCurve, 12, 16, (t) => THREE.MathUtils.lerp(0.082, 0.115, t), false);
  setFlexAttr(sleeveGeo, (_x, _y, z) => [0, 0, 0, smoothstep(-0.68, -0.40, z) * 0.55]);
  const sleeveMesh = new THREE.Mesh(sleeveGeo, intakeFabric);
  sleeveMesh.castShadow = true;
  sleeveMesh.receiveShadow = true;
  sleeveMesh.customDepthMaterial = depthMat;
  group.add(sleeveMesh);

  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.04, -0.88),
    new THREE.Vector3(-0.22, 0.012, -1.18),
    new THREE.Vector3(-0.08, 0.012, -1.62),
    new THREE.Vector3(0.14, 0.012, -2.05),
  ]);
  const cordMesh = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 24, 0.008, 6, false), blackPlastic);
  cordMesh.receiveShadow = true;
  group.add(cordMesh);

  const tieTabGeoParts = [];
  for (const spec of guySpecs) {
    const stakeGrp = new THREE.Group();
    stakeGrp.position.set(spec.stake.x, 0, spec.stake.z);
    const outAngle = Math.atan2(spec.stake.x, spec.stake.z);
    stakeGrp.rotation.y = outAngle;

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.008, 0.14, 8), blackPlastic);
    shaft.position.set(0, 0.055, 0);
    shaft.rotation.x = 0.26;
    shaft.castShadow = true;
    stakeGrp.add(shaft);

    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.005, 6, 12, Math.PI * 1.4), metalGrille);
    hook.position.set(0, 0.105, 0.014);
    hook.rotation.y = Math.PI / 2;
    stakeGrp.add(hook);

    group.add(stakeGrp);

    const tab = new THREE.SphereGeometry(0.026, 8, 6);
    tab.scale(1.2, 0.85, 0.85);
    tab.translate(spec.attach.x, spec.attach.y, spec.attach.z);
    tieTabGeoParts.push(tab);
  }

  const tieTabsMesh = new THREE.Mesh(
    mergeSimpleGeos(tieTabGeoParts, () => [0, 0, 0, 1.0]),
    intakeFabric
  );
  tieTabsMesh.frustumCulled = false;
  group.add(tieTabsMesh);

  return { fanRotor };
}

// ---- Main InflatableSanta Class --------------------------------------------

export class InflatableSanta {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'FrontYardInflatableSanta';
    this.group.position.set(SANTA_SPOT.x, SANTA_SPOT.y, SANTA_SPOT.z);
    this.group.rotation.y = SANTA_SPOT.yaw;
    scene.add(this.group);

    this.time = 0;
    this.isNight = false;

    this.uniforms = {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uSunDir: { value: SUN_DIR.clone() },
    };

    const ripstopBump = makeRipstopBumpTexture(512, 10);
    const bodyTex = makeMainBodyTextures();
    const candyTex = makeCandyCaneTexture();
    const depthMat = makeInflatableDepthMaterial(this.uniforms);

    const mkNylonMat = (opts, shaderOpts) => {
      const mat = new THREE.MeshStandardMaterial({
        roughness: 0.56,
        metalness: 0.0,
        bumpMap: ripstopBump,
        bumpScale: 0.008,
        envMapIntensity: 0.45,
        ...opts,
      });
      return attachInflatableShaders(mat, this.uniforms, shaderOpts);
    };

    const bodyMat = mkNylonMat(
      {
        map: bodyTex.map,
        bumpMap: bodyTex.bumpMap,
        bumpScale: 0.014,
        roughness: 0.58,
      },
      { glowMap: bodyTex.glowMap, translucency: 1.0, cacheId: 'body' }
    );
    const bootMat = mkNylonMat(
      { color: 0x16181c, roughness: 0.64, bumpScale: 0.013, envMapIntensity: 0.32 },
      { translucency: 0.05, cacheId: 'boots' }
    );
    const whiteMat = mkNylonMat(
      { color: 0xf7f5f0, roughness: 0.60, bumpScale: 0.009 },
      { translucency: 0.98, cacheId: 'white' }
    );
    const redMat = mkNylonMat(
      { color: 0xdd1e26, roughness: 0.57, bumpScale: 0.009 },
      { translucency: 0.85, cacheId: 'red' }
    );
    const greenMat = mkNylonMat(
      { color: 0x1c8a44, roughness: 0.56, bumpScale: 0.009 },
      { translucency: 0.72, cacheId: 'green' }
    );
    const goldMat = mkNylonMat(
      { color: 0xf0c238, roughness: 0.54, bumpScale: 0.007 },
      { translucency: 0.46, cacheId: 'gold' }
    );
    const peachMat = mkNylonMat(
      { color: 0xf5cfb6, roughness: 0.58, bumpScale: 0.006 },
      { translucency: 0.90, cacheId: 'peach' }
    );
    const smileMat = mkNylonMat(
      { color: 0xd81924, roughness: 0.54, bumpScale: 0.005 },
      { translucency: 0.82, cacheId: 'smile' }
    );
    const candyMat = mkNylonMat(
      { map: candyTex, roughness: 0.55, bumpScale: 0.007 },
      { translucency: 0.94, cacheId: 'candy' }
    );

    const addPart = (geo, mat, name) => {
      const m = new THREE.Mesh(geo, mat);
      m.name = name;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.customDepthMaterial = depthMat;
      this.group.add(m);
      return m;
    };

    addPart(buildBootsGeometry(), bootMat, 'SantaBoots');
    addPart(buildMainBodyGeometry(), bodyMat, 'SantaBody');
    addPart(buildBeardGeometry(), whiteMat, 'SantaBeard');
    addPart(buildMustacheGeometry(), whiteMat, 'SantaMustache');

    const { nose, smile } = buildNoseAndSmileGeometries();
    addPart(nose, peachMat, 'SantaNose');
    addPart(smile, smileMat, 'SantaSmile');

    addPart(buildBeltBuckleGeometry(), goldMat, 'SantaBuckle');

    const { tailGeo, pomGeo } = buildHatTailAndPomPom();
    addPart(tailGeo, redMat, 'SantaHatTail');
    addPart(pomGeo, whiteMat, 'SantaHatPomPom');

    const { redArmsGeo, whiteCuffsGeo, greenMittensGeo, candyCaneGeo } = buildArmsAndCandyCane();
    addPart(redArmsGeo, redMat, 'SantaArms');
    addPart(whiteCuffsGeo, whiteMat, 'SantaCuffs');
    addPart(greenMittensGeo, greenMat, 'SantaMittens');
    addPart(candyCaneGeo, candyMat, 'SantaCandyCane');

    this.group.add(makeContactShadow());

    this.guySpecs = [
      { attach: new THREE.Vector3(-0.665, 1.86, 0.05), stake: new THREE.Vector3(-1.58, 0.09, 0.36) },
      { attach: new THREE.Vector3(0.665, 1.86, 0.05), stake: new THREE.Vector3(1.58, 0.09, 0.36) },
      { attach: new THREE.Vector3(-0.555, 1.86, -0.33), stake: new THREE.Vector3(-1.30, 0.09, -0.92) },
      { attach: new THREE.Vector3(0.555, 1.86, -0.33), stake: new THREE.Vector3(1.30, 0.09, -0.92) },
    ];

    const guyMat = new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.72,
      metalness: 0.05,
    });
    this.guyWires = this.guySpecs.map((spec) => {
      const restLen = spec.attach.distanceTo(spec.stake);
      const wire = createDynamicGuyWire(guyMat, 10, 6, 0.0065);
      this.group.add(wire.mesh);
      return { spec, restLen, wire, liveTop: new THREE.Vector3() };
    });

    const { fanRotor } = buildBlowerAndStakes(this.group, this.uniforms, depthMat, this.guySpecs);
    this.fanRotor = fanRotor;

    this.nightBodyLight = new THREE.PointLight(0xffd49a, 0, 10.5, 1.75);
    this.nightBodyLight.position.set(0, 2.05, 1.05);
    this.group.add(this.nightBodyLight);

    this.nightGroundLight = new THREE.PointLight(0xffc98e, 0, 7.5, 1.8);
    this.nightGroundLight.position.set(0, 0.95, 1.25);
    this.group.add(this.nightGroundLight);

    const cy = Math.cos(SANTA_SPOT.yaw);
    const sy = Math.sin(SANTA_SPOT.yaw);
    const colX = SANTA_SPOT.x - sy * 0.06;
    const colZ = SANTA_SPOT.z - cy * 0.06;
    addObb(colX, colZ, 0.96, 0.88, SANTA_SPOT.yaw, H.grade, H.grade + 4.15);

    this._syncGuyWires(0);
  }

  _syncGuyWires(t) {
    for (const g of this.guyWires) {
      const a = g.spec.attach;
      evalInflatablePoint(a.x, a.y, a.z, 0, 0, 0, 1.0, t, g.liveTop);
      g.wire.update(g.liveTop, g.spec.stake, g.restLen);
    }
  }

  sampleAnimatedPoints() {
    const t = this.time;
    return {
      time: t,
      waistLeft: evalInflatablePoint(-0.665, 1.86, 0.05, 0, 0, 0, 1, t).toArray(),
      waistRight: evalInflatablePoint(0.665, 1.86, 0.05, 0, 0, 0, 1, t).toArray(),
      headCenter: evalInflatablePoint(0, 3.18, 0.43, 0, 0, 0, 1, t).toArray(),
      hatPomPom: evalInflatablePoint(-1.02, 3.60, 0.05, 0, 0, 1, 1, t).toArray(),
      wavingMitten: evalInflatablePoint(1.52, 3.30, 0.11, 1, 0, 0, 1, t).toArray(),
      candyMitten: evalInflatablePoint(-0.86, 2.17, 0.49, 0, 0.88, 0, 1, t).toArray(),
      bootSole: evalInflatablePoint(0.37, 0.0, 0.25, 0, 0, 0, 0, t).toArray(),
    };
  }

  setNight(on) {
    this.isNight = !!on;
    this.uniforms.uNight.value = this.isNight ? 1.0 : 0.0;
    this.nightBodyLight.intensity = this.isNight ? 5.6 : 0;
    this.nightGroundLight.intensity = this.isNight ? 4.0 : 0;
  }

  update(dt) {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    this._syncGuyWires(this.time);
    if (this.fanRotor) this.fanRotor.rotation.x += dt * 18;
  }
}
