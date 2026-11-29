import * as THREE from 'three';
import { H } from './house.js';
import { addCollider } from './builder.js';

// 1976 Williams "Space Mission" electromechanical pinball cabinet in the upstairs lounge.
// Built in a clean machine-local frame (origin on floor under front-center of cabinet,
// +X = player's right, +Y = up, -Z = upfield toward backbox) and rotated 180 deg around Y
// so it faces south (-Z in world space) into the upstairs lounge.
const OX = 1.85;
const OZ_FRONT = 1.60;
const CAB_W = 0.60;
const CAB_L = 1.20;
const PF_W = 0.54;
const PF_L = 1.08;
const HW = PF_W / 2;
const CX = -0.030; // center of active playfield (excluding the right shooter lane)
const TILT = 6.5 * Math.PI / 180;
const BALL_R = 0.0135;
const GRAV = 9.8 * Math.sin(TILT);
const MAX_SPEED = 4.9;

// Swinging-target lamp progression (trimmed from the 1976 Williams manual to 1 player).
const STEPS = [
  { points: 1000, letter: null, spinner: false, label: '1000' },
  { points: 5000, letter: 'A', spinner: true, label: '5000 · A' },
  { points: 1000, letter: null, spinner: false, label: '1000' },
  { points: 5000, letter: 'B', spinner: false, label: '5000 · B' },
  { points: 5000, letter: 'C', spinner: true, label: '5000 · C' },
];

// Playfield walls and wire guides in playfield coordinates:
// x in [-HW, +HW] (-0.27..+0.27), y in [0, PF_L] (0..1.08).
const WALLS = [
  // Outer left & right cabinet walls
  { x0: -HW, y0: 0.16, x1: -HW, y1: 0.88, e: 0.48 },
  { x0: HW, y0: 0.02, x1: HW, y1: 0.80, e: 0.45 },

  // Smooth upper arch (guides full plunge cleanly left across the top lanes)
  { x0: HW, y0: 0.80, x1: 0.258, y1: 0.895, e: 0.42 },
  { x0: 0.258, y0: 0.895, x1: 0.222, y1: 0.980, e: 0.42 },
  { x0: 0.222, y0: 0.980, x1: 0.155, y1: 1.042, e: 0.42 },
  { x0: 0.155, y0: 1.042, x1: 0.068, y1: 1.072, e: 0.42 },
  { x0: 0.068, y0: 1.072, x1: -0.055, y1: 1.074, e: 0.42 },
  { x0: -0.055, y0: 1.074, x1: -0.155, y1: 1.050, e: 0.42 },
  { x0: -0.155, y0: 1.050, x1: -0.228, y1: 0.992, e: 0.42 },
  { x0: -0.228, y0: 0.992, x1: -0.264, y1: 0.920, e: 0.42 },
  { x0: -0.264, y0: 0.920, x1: -HW, y1: 0.86, e: 0.42 },

  // Shooter lane inner divider
  { x0: 0.210, y0: 0.02, x1: 0.210, y1: 0.81, e: 0.42 },
  // One-way gate at top of shooter lane: launched balls pass up/left; falling balls stay on playfield
  { x0: 0.210, y0: 0.81, x1: 0.192, y1: 0.96, e: 0.35, oneWay: true },

  // Three top rollover lane dividers (A, EXTRA BALL / B, C)
  { x0: -0.165, y0: 0.915, x1: -0.165, y1: 0.995, e: 0.45, metal: true },
  { x0: -0.075, y0: 0.915, x1: -0.075, y1: 0.995, e: 0.45, metal: true },
  { x0: 0.015, y0: 0.915, x1: 0.015, y1: 0.995, e: 0.45, metal: true },
  { x0: 0.105, y0: 0.915, x1: 0.105, y1: 0.995, e: 0.45, metal: true },

  // Left spinner lane inner guide (keeps a crisp vertical orbit on the left)
  { x0: -0.180, y0: 0.595, x1: -0.180, y1: 0.775, e: 0.52, plastic: true },
  { x0: -0.180, y0: 0.775, x1: -0.200, y1: 0.855, e: 0.48, plastic: true },

  // Side saucer backstops (catch shots from flippers without blocking the spinner lane)
  { x0: -0.185, y0: 0.515, x1: -0.125, y1: 0.500, e: 0.52, plastic: true },
  { x0: 0.125, y0: 0.515, x1: 0.065, y1: 0.500, e: 0.52, plastic: true },

  // Upper-right curved rebound guide feeding balls back toward bumpers/saucers
  { x0: 0.210, y0: 0.65, x1: 0.165, y1: 0.73, e: 0.58, plastic: true },
  { x0: 0.165, y0: 0.73, x1: 0.185, y1: 0.81, e: 0.55, plastic: true },

  // Left & right inlane / outlane dividers + flipper feed rails
  { x0: -0.214, y0: 0.195, x1: -0.214, y1: 0.280, e: 0.50, metal: true },
  { x0: -0.214, y0: 0.195, x1: -0.128, y1: 0.152, e: 0.45, metal: true },
  { x0: 0.154, y0: 0.195, x1: 0.154, y1: 0.280, e: 0.50, metal: true },
  { x0: 0.154, y0: 0.195, x1: 0.068, y1: 0.152, e: 0.45, metal: true },

  // Outer lower apron chutes (guide drained outlane balls into the center trough)
  { x0: -HW, y0: 0.16, x1: -0.105, y1: 0.065, e: 0.32, apron: true },
  { x0: 0.210, y0: 0.16, x1: 0.045, y1: 0.065, e: 0.32, apron: true },
];

const POSTS = [
  { x: -0.214, y: 0.280, r: 0.011, color: 0xff5a2a },
  { x: 0.154, y: 0.280, r: 0.011, color: 0xff5a2a },
  { x: -0.180, y: 0.595, r: 0.011, color: 0xffb830 },
  { x: -0.200, y: 0.855, r: 0.010, color: 0xffb830 },
  { x: -0.185, y: 0.515, r: 0.010, color: 0x3ec8e8 },
  { x: 0.125, y: 0.515, r: 0.010, color: 0x3ec8e8 },
  { x: -0.165, y: 0.915, r: 0.008, color: 0xfff0d0 },
  { x: -0.075, y: 0.915, r: 0.008, color: 0xfff0d0 },
  { x: 0.015, y: 0.915, r: 0.008, color: 0xfff0d0 },
  { x: 0.105, y: 0.915, r: 0.008, color: 0xfff0d0 },
  // Center rebound post between flippers and lower outlane guides
  { x: -0.254, y: 0.390, r: 0.011, color: 0xff5a2a },
  { x: 0.194, y: 0.390, r: 0.011, color: 0xff5a2a },
];

function makeCanvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Convert playfield (x, y) to canvas (cx, cy) for a w x h canvas.
function pfToCanvas(px, py, w, h) {
  return [((px + HW) / PF_W) * w, (1 - py / PF_L) * h];
}

// ---------- Original 1976 Retro-Sci-Fi Canvas Artwork ----------

function paintBackglass(ctx, w, h) {
  // Deep orbital night gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#040714');
  bg.addColorStop(0.32, '#0c1b3b');
  bg.addColorStop(0.58, '#16305c');
  bg.addColorStop(0.76, '#0b1528');
  bg.addColorStop(1.0, '#060a14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle retro starburst rays behind docking zone
  ctx.save();
  ctx.translate(w * 0.5, h * 0.37);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, w * 0.58, a, a + 0.055);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 198, 92, 0.045)' : 'rgba(84, 200, 255, 0.035)';
    ctx.fill();
  }
  ctx.restore();

  // Crisp deterministic starfield
  for (let i = 0; i < 150; i++) {
    const sx = ((i * 193 + 47) % 1000) / 1000 * w;
    const sy = ((i * 137 + 19) % 580) / 1000 * h;
    const r = i % 11 === 0 ? 2.4 : i % 4 === 0 ? 1.5 : 0.9;
    ctx.fillStyle = i % 9 === 0 ? '#ffe099' : i % 7 === 0 ? '#9de2ff' : 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Curved Earth horizon with glowing blue atmosphere
  const earthY = h * 1.07;
  const earthR = w * 0.72;
  const atmo = ctx.createRadialGradient(w * 0.5, earthY, earthR * 0.92, w * 0.5, earthY, earthR * 1.12);
  atmo.addColorStop(0, 'rgba(72, 186, 255, 0.85)');
  atmo.addColorStop(0.45, 'rgba(38, 128, 224, 0.35)');
  atmo.addColorStop(1, 'rgba(10, 30, 80, 0)');
  ctx.fillStyle = atmo;
  ctx.beginPath();
  ctx.arc(w * 0.5, earthY, earthR * 1.12, Math.PI * 1.15, Math.PI * 1.85);
  ctx.fill();

  const earthGrad = ctx.createRadialGradient(w * 0.45, earthY - earthR * 0.8, 30, w * 0.5, earthY, earthR);
  earthGrad.addColorStop(0, '#3da5e8');
  earthGrad.addColorStop(0.42, '#1d5da8');
  earthGrad.addColorStop(1, '#0b2247');
  ctx.fillStyle = earthGrad;
  ctx.beginPath();
  ctx.arc(w * 0.5, earthY, earthR, Math.PI * 1.12, Math.PI * 1.88);
  ctx.closePath();
  ctx.fill();

  // Stylized cloud bands across the Earth limb
  ctx.save();
  ctx.beginPath();
  ctx.arc(w * 0.5, earthY, earthR - 4, Math.PI * 1.12, Math.PI * 1.88);
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = 'rgba(235, 248, 255, 0.45)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(w * 0.5 + (i - 2.5) * 45, earthY + 10, earthR - 22 - i * 16, Math.PI * (1.28 + i * 0.04), Math.PI * (1.52 + i * 0.04));
    ctx.stroke();
  }
  ctx.restore();

  // Orbital trajectory ellipses
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 192, 74, 0.36)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.37, w * 0.42, h * 0.12, -0.06, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Glowing golden docking flare at center
  const flare = ctx.createRadialGradient(w * 0.5, h * 0.36, 4, w * 0.5, h * 0.36, w * 0.14);
  flare.addColorStop(0, 'rgba(255, 248, 200, 0.95)');
  flare.addColorStop(0.3, 'rgba(255, 180, 62, 0.55)');
  flare.addColorStop(1, 'rgba(255, 110, 30, 0)');
  ctx.fillStyle = flare;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.36, w * 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Left craft: retro-illustrated Apollo CSM approaching from left
  ctx.save();
  ctx.translate(w * 0.28, h * 0.36);
  ctx.rotate(-0.04);
  // Engine bell
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(-125, -24);
  ctx.lineTo(-162, -38);
  ctx.lineTo(-162, 38);
  ctx.lineTo(-125, 24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Service module cylinder
  const smGrad = ctx.createLinearGradient(0, -40, 0, 40);
  smGrad.addColorStop(0, '#f1f5f9');
  smGrad.addColorStop(0.5, '#cbd5e1');
  smGrad.addColorStop(1, '#64748b');
  ctx.fillStyle = smGrad;
  ctx.fillRect(-125, -36, 138, 72);
  // Panel stripes & accent
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(-105, -36, 22, 72);
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(-74, -36, 10, 72);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(-125, -36, 138, 72);
  // Conical Command Module
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(13, -36);
  ctx.lineTo(86, -15);
  ctx.lineTo(86, 15);
  ctx.lineTo(13, 36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.stroke();
  // Docking module & probe
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(86, -13, 46, 26);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(132, -8, 22, 16);
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(46, -8, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Right craft: retro-illustrated Soyuz approaching from right
  ctx.save();
  ctx.translate(w * 0.72, h * 0.36);
  ctx.rotate(0.04);
  // Twin solar panel wings
  for (const sy of [-1, 1]) {
    ctx.fillStyle = '#172554';
    ctx.fillRect(36, sy * 34, 62, sy * 88);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, sy * 34, 62, sy * 88);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
    for (let g = 1; g < 4; g++) {
      ctx.beginPath();
      ctx.moveTo(36, sy * (34 + g * 22));
      ctx.lineTo(98, sy * (34 + g * 22));
      ctx.stroke();
    }
  }
  // Instrument module
  const syGrad = ctx.createLinearGradient(0, -34, 0, 34);
  syGrad.addColorStop(0, '#ecfdf5');
  syGrad.addColorStop(0.5, '#6ee7b7');
  syGrad.addColorStop(1, '#047857');
  ctx.fillStyle = syGrad;
  ctx.fillRect(18, -32, 108, 64);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(92, -32, 14, 64);
  ctx.strokeStyle = '#064e3b';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, -32, 108, 64);
  // Descent module dome
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.ellipse(-8, 0, 34, 29, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#92400e';
  ctx.stroke();
  // Orbital sphere
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(-62, 0, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.stroke();
  // Docking collar
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-108, -10, 22, 20);
  ctx.fillStyle = '#fb923c';
  ctx.fillRect(-124, -6, 16, 12);
  ctx.restore();

  // Outer vintage metallic gold/orange decorative border frame
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(29, 29, w - 58, h - 58);

  // Bold 1970s "SPACE MISSION" Marquee Wordmark
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 92px "Arial Black", Impact, sans-serif';
  // Cyan offset shadow
  ctx.fillStyle = '#0284c7';
  ctx.fillText('SPACE MISSION', w * 0.5 + 5, h * 0.115 + 6);
  // Warm orange-to-cream metallic gradient fill
  const tg = ctx.createLinearGradient(0, h * 0.06, 0, h * 0.165);
  tg.addColorStop(0, '#fff7d6');
  tg.addColorStop(0.45, '#fbbf24');
  tg.addColorStop(0.75, '#f97316');
  tg.addColorStop(1, '#dc2626');
  ctx.fillStyle = tg;
  ctx.fillText('SPACE MISSION', w * 0.5, h * 0.115);
  ctx.strokeStyle = '#1e1b4b';
  ctx.lineWidth = 4;
  ctx.strokeText('SPACE MISSION', w * 0.5, h * 0.115);

  // Subtitle pill: 4 PLAYER • WILLIAMS • 1976
  ctx.fillStyle = 'rgba(9, 17, 36, 0.85)';
  ctx.fillRect(w * 0.28, h * 0.182, w * 0.44, 34);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.strokeRect(w * 0.28, h * 0.182, w * 0.44, 34);
  ctx.font = 'bold 20px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('4 PLAYER  ★  WILLIAMS  ★  1976', w * 0.5, h * 0.199);
  ctx.restore();

  // Four cleanly framed dark cutouts for the 4 EM Score-Reel Windows (2x2 grid)
  // Layout matches reel window coordinates in buildCabinet().
  const winW = w * 0.39;
  const winH = h * 0.115;
  const cols = [w * 0.075, w * 0.535];
  const rows = [h * 0.535, h * 0.700];
  const labels = ['PLAYER 1', 'PLAYER 2', 'PLAYER 3', 'PLAYER 4'];
  for (let i = 0; i < 4; i++) {
    const cx = cols[i % 2];
    const cy = rows[Math.floor(i / 2)];
    // Header ribbon
    ctx.fillStyle = i === 0 ? '#ea580c' : '#1e293b';
    ctx.fillRect(cx, cy - 28, winW, 26);
    ctx.strokeStyle = i === 0 ? '#fde047' : '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx, cy - 28, winW, 26);
    ctx.font = 'bold 17px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = i === 0 ? '#fffbeb' : '#cbd5e1';
    ctx.fillText(labels[i], cx + winW / 2, cy - 15);
    // Dark recessed window backdrop
    ctx.fillStyle = '#05070c';
    ctx.fillRect(cx, cy, winW, winH);
    ctx.strokeStyle = i === 0 ? '#fbbf24' : '#475569';
    ctx.lineWidth = 4;
    ctx.strokeRect(cx, cy, winW, winH);
  }

  // Bottom status panel bezel cutout
  ctx.fillStyle = '#05070c';
  ctx.fillRect(w * 0.075, h * 0.855, w * 0.85, h * 0.105);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.strokeRect(w * 0.075, h * 0.855, w * 0.85, h * 0.105);
}

function paintCabinetSide(ctx, w, h) {
  // Authentic 1976 Williams cream/navy/orange geometric orbital side art
  ctx.fillStyle = '#f3ead8';
  ctx.fillRect(0, 0, w, h);

  // Diagonal deep space navy racing band
  ctx.fillStyle = '#0f1c38';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.16);
  ctx.lineTo(w, h * 0.06);
  ctx.lineTo(w, h * 0.88);
  ctx.lineTo(0, h * 0.94);
  ctx.closePath();
  ctx.fill();

  // Bold sunset orange & golden orbital swoosh stripes
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.22);
  ctx.lineTo(w, h * 0.12);
  ctx.lineTo(w, h * 0.21);
  ctx.lineTo(0, h * 0.31);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.78);
  ctx.lineTo(w, h * 0.70);
  ctx.lineTo(w, h * 0.77);
  ctx.lineTo(0, h * 0.85);
  ctx.closePath();
  ctx.fill();

  // Stylized orbital rings & star emblem
  ctx.save();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(w * 0.20, h * 0.52, 110, 42, -0.22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(w * 0.20, h * 0.52, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp "SPACE MISSION" side wordmark
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 84px "Arial Black", Impact, sans-serif';
  ctx.fillStyle = '#0284c7';
  ctx.fillText('SPACE MISSION', w * 0.56 + 4, h * 0.51 + 4);
  ctx.fillStyle = '#fff7e0';
  ctx.fillText('SPACE MISSION', w * 0.56, h * 0.51);
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 3;
  ctx.strokeText('SPACE MISSION', w * 0.56, h * 0.51);

  ctx.font = 'bold 26px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('WILLIAMS  •  1976', w * 0.56, h * 0.65);
  ctx.restore();
}

function paintCoinDoor(ctx, w, h) {
  // Cream/navy cabinet front face
  ctx.fillStyle = '#0f1c38';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, w, h * 0.08);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, h * 0.08, w, h * 0.03);

  // Recessed black steel coin door
  const dx = w * 0.16;
  const dy = h * 0.18;
  const dw = w * 0.54;
  const dh = h * 0.68;
  ctx.fillStyle = '#181a20';
  ctx.fillRect(dx, dy, dw, dh);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 6;
  ctx.strokeRect(dx, dy, dw, dh);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(dx + 12, dy + 12, dw - 24, dh - 24);

  // Dual glowing translucent red coin reject buttons ("25¢")
  for (const frac of [0.30, 0.70]) {
    const bx = dx + dw * frac - 26;
    const by = dy + dh * 0.18;
    const glow = ctx.createLinearGradient(bx, by, bx, by + 56);
    glow.addColorStop(0, '#ff7849');
    glow.addColorStop(0.5, '#ef4444');
    glow.addColorStop(1, '#991b1b');
    ctx.fillStyle = glow;
    ctx.fillRect(bx, by, 52, 56);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, 52, 56);
    ctx.fillStyle = '#fff5e6';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('25¢', bx + 26, by + 28);
    // Return pocket below
    ctx.fillStyle = '#0a0c10';
    ctx.fillRect(bx + 4, by + 84, 44, 38);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 4, by + 84, 44, 38);
  }

  // Key lock cylinder
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(dx + dw - 32, dy + dh * 0.52, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111827';
  ctx.fillRect(dx + dw - 34, dy + dh * 0.52 - 5, 4, 10);

  // Williams metallic badge
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(dx + dw * 0.24, dy + dh * 0.78, dw * 0.52, 34);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'italic bold 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Williams', dx + dw * 0.5, dy + dh * 0.78 + 17);
}

// High-resolution 1024 x 2048 original Space Mission playfield artwork.
// Every label is positioned directly from playfield coordinates via pfToCanvas(),
// guaranteed upright, left-to-right, and cleanly clear of every 3D toy.
function paintPlayfield(ctx, w, h) {
  const pt = (x, y) => pfToCanvas(x, y, w, h);

  // Rich 1970s midnight space deck gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#10244a');
  bg.addColorStop(0.35, '#193566');
  bg.addColorStop(0.75, '#13274d');
  bg.addColorStop(1.0, '#0c1833');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle wood-deck warmth and retro halftone stars
  for (let i = 0; i < 120; i++) {
    const sx = ((i * 173 + 31) % 920) / 1000 * w;
    const sy = ((i * 257 + 71) % 960) / 1000 * h;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(255, 224, 140, 0.35)' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(sx, sy, i % 7 === 0 ? 3 : 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Right shooter lane painted wood track with launch gauge ticks
  const [slX] = pt(0.210, 0);
  ctx.fillStyle = '#d9c5a0';
  ctx.fillRect(slX, 0, w - slX, h);
  ctx.fillStyle = '#b49464';
  ctx.fillRect(slX, 0, 6, h);
  // Launch power hash marks in shooter lane
  for (let i = 0; i < 8; i++) {
    const [, ty] = pt(0.24, 0.14 + i * 0.045);
    ctx.fillStyle = i >= 5 ? '#dc2626' : '#1e3a8a';
    ctx.fillRect(slX + 14, ty, w - slX - 28, 4);
  }

  // Retro orbital rings sweeping behind the swinging target and center field
  const [ocx, ocy] = pt(CX, 0.62);
  ctx.save();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(ocx, ocy, 290, 150, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.30)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(ocx, ocy, 210, 210, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Warm cream & burnt-orange racing borders flanking the active playfield
  const [al0, ayTop] = pt(-HW + 0.008, 0.90);
  const [al1, ayBot] = pt(0.205, 0.16);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.strokeRect(al0, ayTop, al1 - al0, ayBot - ayTop);

  // Decorative cream chevron graphic behind lower bonus ladder
  const [bcx, bcyTop] = pt(CX, 0.44);
  const [, bcyBot] = pt(CX, 0.21);
  ctx.save();
  ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
  ctx.beginPath();
  ctx.moveTo(bcx, bcyTop - 25);
  ctx.lineTo(bcx + 150, bcyTop + 95);
  ctx.lineTo(bcx + 115, bcyBot + 25);
  ctx.lineTo(bcx - 115, bcyBot + 25);
  ctx.lineTo(bcx - 150, bcyTop + 95);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Helper for clean badge labels with dark backing pill so text is ultra legible
  const badge = (px, py, text, opts = {}) => {
    const [x, y] = pt(px, py);
    const size = opts.size || 24;
    const fg = opts.fg || '#fff7d6';
    const bgc = opts.bg || 'rgba(10, 20, 44, 0.85)';
    const border = opts.border || '#fbbf24';
    ctx.save();
    ctx.font = `900 ${size}px "Helvetica Neue", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(text).width + 20;
    const th = size + 14;
    if (bgc) {
      ctx.fillStyle = bgc;
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, y - th / 2, tw, th, 8);
      ctx.fill();
    }
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, y - th / 2, tw, th, 8);
      ctx.stroke();
    }
    ctx.fillStyle = fg;
    ctx.fillText(text, x, y + 1);
    ctx.restore();
  };

  // Top lane labels cleanly inside the rollover lanes (clearly visible under the backbox chin)
  badge(-0.120, 0.962, 'A', { size: 28, fg: '#fde047', border: '#f59e0b' });
  badge(-0.030, 0.962, 'EXTRA', { size: 17, fg: '#fca5a5', border: '#ef4444' });
  badge(0.060, 0.962, 'C', { size: 28, fg: '#fde047', border: '#f59e0b' });

  // Left spinner lane label cleanly below the spinner gate
  badge(-0.225, 0.560, '1000', { size: 22, fg: '#fde047', border: '#f59e0b' });
  badge(-0.225, 0.528, 'SPINNER', { size: 17, fg: '#e0f2fe', border: '#38bdf8' });

  // Swinging target title cleanly beneath the 5-step arc (zero overlap with 3D pivot housing!)
  badge(CX, 0.512, 'SWINGING TARGET', { size: 18, fg: '#fff7d6', border: '#fb923c' });

  // Swinging target step arc guide line
  const [px0, py0] = pt(CX, 0.695);
  ctx.save();
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(px0, py0, 220, Math.PI * 0.28, Math.PI * 0.72);
  ctx.stroke();
  ctx.restore();

  // Saucers labels cleanly underneath each saucer cup
  badge(-0.155, 0.405, 'SAUCER', { size: 17, fg: '#86efac', border: '#22c55e' });
  badge(0.095, 0.405, 'SAUCER', { size: 17, fg: '#86efac', border: '#22c55e' });

  // Center A-B-C medallions + DOUBLE BONUS + BONUS ladder header
  badge(CX, 0.478, 'A  •  B  •  C', { size: 20, fg: '#fde047', border: '#f59e0b' });
  badge(CX, 0.375, '2X BONUS', { size: 19, fg: '#fca5a5', border: '#ef4444' });
  badge(CX, 0.215, 'BONUS 1K–10K', { size: 17, fg: '#fde68a', border: '#fbbf24' });

  // Kicker badges cleanly inside kicker zones
  badge(-0.165, 0.355, 'KICK', { size: 16, fg: '#fed7aa', border: '#f97316' });
  badge(0.105, 0.355, 'KICK', { size: 16, fg: '#fed7aa', border: '#f97316' });

  // Outlane SPECIAL labels cleanly aligned inside the wide outlanes (never clipped!)
  badge(-0.242, 0.252, 'SPEC', { size: 16, fg: '#fecaca', border: '#ef4444' });
  badge(0.182, 0.252, 'SPEC', { size: 16, fg: '#fecaca', border: '#ef4444' });

  // Inlane arrows pointing toward flippers
  for (const ix of [-0.184, 0.124]) {
    const [ax, ay] = pt(ix, 0.235);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(ax, ay + 18);
    ctx.lineTo(ax - 12, ay - 10);
    ctx.lineTo(ax + 12, ay - 10);
    ctx.closePath();
    ctx.fill();
  }

  // Painted Williams bottom apron artwork (under the drain & lockdown bar)
  const [, apTop] = pt(0, 0.088);
  ctx.fillStyle = '#0e172a';
  ctx.fillRect(0, apTop, slX, h - apTop);
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, apTop, slX, 10);
  // Vintage cream instruction cards on left & right of apron
  ctx.fillStyle = '#f8f0dc';
  ctx.fillRect(28, apTop + 26, 240, h - apTop - 48);
  ctx.fillRect(slX - 268, apTop + 26, 240, h - apTop - 48);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, apTop + 26, 240, h - apTop - 48);
  ctx.strokeRect(slX - 268, apTop + 26, 240, h - apTop - 48);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SPACE MISSION', 148, apTop + 56);
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText('HIT TARGET FOR A-B-C', 148, apTop + 82);
  ctx.fillText('A-B-C LIGHTS SPECIAL', 148, apTop + 104);
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText('3 BALLS • 1 PLAYER', slX - 148, apTop + 56);
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText('SAUCER = 2X BONUS', slX - 148, apTop + 82);
  ctx.fillText('A / D TO NUDGE', slX - 148, apTop + 104);

  // Center apron emblem
  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 22px "Arial Black", sans-serif';
  ctx.fillText('WILLIAMS', slX * 0.5, apTop + 80);
}

// ---------- Classic 1976 Williams Electromechanical Audio Synthesizer ----------
// Shares the app's unlocked WebAudio context & master limiter (src/sound.js)
// so Safari autoplay unlock, M-key mute, and tab-hide pause work automatically.

class PinAudio {
  constructor(sound) {
    this.sound = sound;
    this.lastBounceAt = 0;
  }

  ctxOut() {
    if (!this.sound || this.sound.muted) return null;
    if (!this.sound.ctx) this.sound.unlock();
    const ctx = this.sound.ctx;
    if (!ctx) return null;
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
    return { ctx, out: this.sound.master || ctx.destination, noise: this.sound.noiseBuf };
  }

  tone(freq, dur, vol = 0.18, type = 'triangle', freqEnd = freq, delay = 0) {
    const a = this.ctxOut();
    if (!a) return;
    const { ctx, out } = a;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  snap(freq = 1200, dur = 0.04, vol = 0.22, q = 1.6, delay = 0) {
    const a = this.ctxOut();
    if (!a || !a.noise) return;
    const { ctx, out, noise } = a;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t0);
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(t0, Math.random() * 0.4, dur + 0.02);
  }

  // Authentic Williams 3-bar EM chime box (xylophone bell bars + mallet strike)
  chime(tier = 1, delay = 0) {
    const freqs = [587.3, 880.0, 1174.7, 1568.0]; // D5, A5, D6, G6
    const f = freqs[Math.min(freqs.length - 1, Math.max(0, tier))];
    this.tone(f, 0.34, 0.22, 'sine', f, delay);
    this.tone(f * 2.008, 0.16, 0.075, 'triangle', f * 2.008, delay);
    this.tone(f * 3.98, 0.045, 0.04, 'sine', f * 3.98, delay);
    this.snap(2400, 0.018, 0.09, 2.4, delay);
  }

  // Score-motor reset clatter + welcome chimes on new game
  startGame() {
    for (let i = 0; i < 4; i++) {
      this.snap(950 + i * 110, 0.035, 0.19, 1.8, i * 0.065);
      this.tone(150 + i * 12, 0.045, 0.14, 'triangle', 75, i * 0.065);
    }
    this.chime(0, 0.26);
    this.chime(1, 0.36);
    this.chime(2, 0.46);
  }

  // Trough solenoid eject serving ball into the shooter lane
  ballServe() {
    this.tone(145, 0.09, 0.24, 'triangle', 58);
    this.snap(850, 0.045, 0.22, 1.5);
  }

  // Crisp electromagnetic flipper solenoid clack
  flipperUp() {
    this.tone(210, 0.065, 0.28, 'sawtooth', 62);
    this.tone(540, 0.028, 0.11, 'square', 190);
    this.snap(1450, 0.036, 0.28, 1.5);
  }

  // Lighter return thock when releasing flipper button
  flipperDown() {
    this.tone(135, 0.042, 0.12, 'triangle', 56);
    this.snap(820, 0.025, 0.10, 1.8);
  }

  // Heavy pop-bumper solenoid kick + bright chime bar
  bumper(high = false) {
    this.tone(165, 0.095, 0.34, 'triangle', 48);
    this.snap(1100, 0.045, 0.28, 1.4);
    this.chime(high ? 2 : 0);
  }

  // Swinging bull's-eye target metallic ding + 1,000 / 5,000 chime
  targetHit(high = false) {
    this.tone(high ? 2480 : 1960, 0.13, 0.14, 'triangle', high ? 2260 : 1780);
    this.snap(2200, 0.032, 0.20, 2.2);
    this.chime(high ? 3 : 2);
  }

  // Standup target leaf-switch click + mid chime
  standup() {
    this.snap(1850, 0.028, 0.20, 2.0);
    this.tone(320, 0.05, 0.14, 'square', 150);
    this.chime(1);
  }

  // Top lane / inlane rollover wire click + chime
  rollover(lit = false) {
    this.snap(2600, 0.022, 0.13, 2.8);
    this.chime(lit ? 2 : 1);
  }

  // Ball dropping into a saucer or kicker pocket
  capture() {
    this.tone(760, 0.075, 0.16, 'triangle', 380);
    this.snap(1550, 0.035, 0.16, 2.0);
  }

  // Solenoid kick firing out of side kicker or saucer
  kicker() {
    this.tone(190, 0.105, 0.32, 'sawtooth', 54);
    this.snap(1300, 0.048, 0.26, 1.5);
    this.chime(1);
  }

  // Metallic spinner blade flutter + high ping when lit
  spinner(lit = false) {
    this.snap(lit ? 2800 : 2100, 0.018, lit ? 0.16 : 0.11, 2.6);
    this.tone(lit ? 1568 : 980, 0.055, lit ? 0.15 : 0.09, 'triangle', lit ? 1318 : 740);
  }

  // Subtle spring tension ratchet click while pulling plunger
  plungerTick(pull = 0.5) {
    this.snap(900 + pull * 550, 0.018, 0.09, 2.5);
  }

  // Plunger spring release twang + steel shooter thwack
  plunge(strength = 1) {
    this.tone(135 + strength * 115, 0.14, 0.26, 'sawtooth', 52);
    this.tone(360 + strength * 160, 0.11, 0.14, 'triangle', 150);
    this.snap(1150, 0.055, 0.26, 1.3);
  }

  // Velocity-scaled subtle rubber/rail rebound tok (throttled so it never spams)
  bounce(speed = 1) {
    const now = performance.now();
    if (speed < 0.45 || now - this.lastBounceAt < 55) return;
    this.lastBounceAt = now;
    const v = Math.min(1, (speed - 0.35) / 2.6);
    this.tone(190 + v * 120, 0.038, 0.05 + v * 0.10, 'triangle', 85);
    this.snap(950 + v * 650, 0.022, 0.04 + v * 0.09, 1.8);
  }

  // Celebratory 3-bar EM chime arpeggio (letter complete / double bonus)
  fanfare() {
    this.chime(1, 0.0);
    this.chime(2, 0.085);
    this.chime(3, 0.17);
  }

  // Drain clunk into lower ball trough
  drain() {
    this.tone(120, 0.16, 0.24, 'triangle', 42);
    this.snap(480, 0.06, 0.16, 1.2);
  }

  // EM bonus-unit relay clack + rising chime per bonus step
  bonusStep(doubled = false) {
    this.snap(1350, 0.028, 0.18, 2.0);
    this.chime(doubled ? 3 : 2);
  }

  // Heavy wooden cabinet thump on A/D nudge
  nudge() {
    this.tone(94, 0.14, 0.32, 'triangle', 34);
    this.snap(340, 0.075, 0.24, 0.9);
  }

  // Authentic 1976 EM harsh TILT buzzer + relay drop
  tilt() {
    this.tone(155, 0.52, 0.22, 'sawtooth', 132);
    this.tone(118, 0.52, 0.18, 'square', 102);
    this.snap(750, 0.06, 0.22, 1.4);
  }

  // Loud wooden-cabinet EM replay knocker + ascending chime fanfare
  special() {
    this.tone(145, 0.095, 0.40, 'square', 48);
    this.snap(680, 0.055, 0.38, 1.0);
    [0, 1, 2, 3].forEach((tier, i) => this.chime(tier, 0.09 + i * 0.085));
  }

  // Descending EM chimes on final ball Game Over
  gameOver() {
    this.chime(2, 0.0);
    this.chime(1, 0.13);
    this.chime(0, 0.26);
    this.snap(850, 0.04, 0.16, 1.6, 0.36);
  }
}

// ---------- Main Pinball Class ----------

export class Pinball {
  constructor(scene, player, sound, hooks = {}) {
    this.scene = scene;
    this.player = player;
    this.sound = sound;
    this.onToast = hooks.onToast || (() => {});
    this.restoreView = hooks.restoreView || (() => {});
    this.audio = new PinAudio(sound);

    this.playing = false;
    this.touchLeft = false;
    this.touchRight = false;
    this.touchPlunge = false;

    this.phase = 'attract';
    this.score = 0;
    this.ballsLeft = 3;
    this.step = 0;
    this.letters = { A: 0, B: 0, C: 0 };
    this.saucersLit = false;
    this.doubleBonus = false;
    this.specialLit = false;
    this.extraLit = false;
    this.laneSide = -1; // -1 = left lit, +1 = right lit
    this.bonus = 0;
    this.bonusTimer = 0;
    this.bonusStepVal = 1000;
    this.tilted = false;
    this.nudges = 0;
    this.nudgeCooldown = 0;
    this.plungerPull = 0;
    this.lastPlungeTick = 0;
    this.wasPlunging = false;
    this.prevLeft = false;
    this.prevRight = false;
    this.prevA = false;
    this.prevD = false;

    this.time = 0;
    this.spinnerVel = 0;
    this.spinnerAngle = 0;
    this.spinnerCarry = 0;
    this.targetHitFlash = 0;
    this.bumperFlash = [0, 0];
    this.kickerFlash = [0, 0];
    this.saucerFlash = [0, 0];
    this.standupFlash = [0, 0];
    this.capture = null; // { kind, idx, x, y, timer }
    this.laneCooldown = { L: 0, C: 0, R: 0, inL: 0, inR: 0, outL: 0, outR: 0 };

    this.ball = { x: 0.240, y: 0.095, vx: 0, vy: 0 };
    this.prevBallY = 0.095;

    this.flippers = {
      L: { px: -0.125, py: 0.152, len: 0.076, rest: -0.48, up: 0.46, angle: -0.48, omega: 0 },
      R: { px: 0.065, py: 0.152, len: 0.076, rest: Math.PI + 0.48, up: Math.PI - 0.46, angle: Math.PI + 0.48, omega: 0 },
    };

    this.bumpers = [
      { x: -0.095, y: 0.815, r: 0.031, pts: 1000, cap: 0xf97316, ring: 0xfde047 },
      { x: 0.035, y: 0.785, r: 0.031, pts: 100, cap: 0x0ea5e9, ring: 0x7dd3fc },
    ];

    this.kickers = [
      { x: -0.195, y: 0.315, r: 0.022, dirX: 1.05, dirY: 2.55 },
      { x: 0.135, y: 0.315, r: 0.022, dirX: -1.05, dirY: 2.55 },
    ];

    this.saucers = [
      { x: -0.155, y: 0.455, r: 0.024, ejectX: 0.65, ejectY: -0.55 },
      { x: 0.095, y: 0.455, r: 0.024, ejectX: -0.65, ejectY: -0.55 },
    ];

    this.standups = [
      { x: -0.258, y: 0.515, hy: 0.032, nx: 1 },
      { x: 0.198, y: 0.545, hy: 0.032, nx: -1 },
    ];

    this.camPos = new THREE.Vector3();
    this.camTarget = new THREE.Vector3();
    this.look = new THREE.Vector3();

    this.buildCabinet();
    this.buildPlayfield();
    this.buildLamps();
    this.updateBackglassScore();
    this.updateStatusCanvas();
    this.syncVisuals();
  }

  // ---------- 3D Cabinet, Backbox, Score Reels & Hardware ----------

  buildCabinet() {
    this.root = new THREE.Group();
    this.root.position.set(OX, H.f2, OZ_FRONT);
    this.root.rotation.y = Math.PI;
    this.scene.add(this.root);

    // Register world-space collider so the player walks around the cabinet cleanly
    addCollider(OX - 0.35, H.f2, OZ_FRONT - 0.08, OX + 0.35, H.f2 + 1.85, OZ_FRONT + CAB_L + 0.08);

    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6ebf2, metalness: 0.88, roughness: 0.18 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1b2029, metalness: 0.55, roughness: 0.42 });
    const trimGold = new THREE.MeshStandardMaterial({ color: 0xe2a832, metalness: 0.65, roughness: 0.28 });
    const cabPaint = new THREE.MeshStandardMaterial({ color: 0x0f1c38, roughness: 0.52, metalness: 0.08 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.55, metalness: 0.04 });

    // Four brushed-chrome pinball legs with rubber feet and corner mounting plates
    const legH = 0.72;
    const legGeo = new THREE.CylinderGeometry(0.017, 0.013, legH, 12);
    const footGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.016, 12);
    const plateGeo = new THREE.BoxGeometry(0.055, 0.11, 0.055);
    const legCoords = [
      [-CAB_W / 2 + 0.025, -0.055, -0.04, 0.03],
      [CAB_W / 2 - 0.025, -0.055, 0.04, 0.03],
      [-CAB_W / 2 + 0.025, -CAB_L + 0.075, -0.04, -0.03],
      [CAB_W / 2 - 0.025, -CAB_L + 0.075, 0.04, -0.03],
    ];
    for (const [lx, lz, tiltZ, tiltX] of legCoords) {
      const leg = new THREE.Mesh(legGeo, chromeMat);
      leg.position.set(lx, legH / 2 + 0.01, lz);
      leg.rotation.z = tiltZ;
      leg.rotation.x = tiltX;
      leg.castShadow = true;
      this.root.add(leg);

      const foot = new THREE.Mesh(footGeo, darkSteel);
      foot.position.set(lx + Math.sin(tiltZ) * (legH * 0.5), 0.008, lz - Math.sin(tiltX) * (legH * 0.5));
      this.root.add(foot);

      const plate = new THREE.Mesh(plateGeo, chromeMat);
      plate.position.set(lx, legH + 0.03, lz);
      this.root.add(plate);
    }

    // Main cabinet lower chassis (stays cleanly below the tilted playfield deck at y = 0.852)
    const bodyBottom = 0.67;
    const bodyFrontTop = 0.90;
    const bodyBackTop = 1.03;
    const chassisH = 0.165;
    const bodyCore = new THREE.Mesh(new THREE.BoxGeometry(CAB_W - 0.006, chassisH, CAB_L), cabPaint);
    bodyCore.position.set(0, bodyBottom + chassisH / 2, -CAB_L / 2);
    bodyCore.castShadow = true;
    bodyCore.receiveShadow = true;
    this.root.add(bodyCore);

    // Solid front & rear vertical cabinet bulkheads below the lockdown bar and backbox
    const frontBulkhead = new THREE.Mesh(new THREE.BoxGeometry(CAB_W - 0.008, bodyFrontTop - bodyBottom, 0.035), cabPaint);
    frontBulkhead.position.set(0, (bodyBottom + bodyFrontTop) / 2, -0.018);
    this.root.add(frontBulkhead);
    const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(CAB_W - 0.008, bodyBackTop - bodyBottom, 0.035), cabPaint);
    rearBulkhead.position.set(0, (bodyBottom + bodyBackTop) / 2, -CAB_L + 0.018);
    this.root.add(rearBulkhead);

    // Tapered upper side walls flanking the glass
    const sideShape = new THREE.Shape();
    sideShape.moveTo(0, bodyBottom);
    sideShape.lineTo(CAB_L, bodyBottom);
    sideShape.lineTo(CAB_L, bodyBackTop);
    sideShape.lineTo(0, bodyFrontTop);
    sideShape.closePath();
    const wallThick = 0.028;
    const sideWallGeo = new THREE.ExtrudeGeometry(sideShape, { depth: wallThick, bevelEnabled: false });
    // ExtrudeGeometry spans X: 0..CAB_L, Y: bottom..top, Z: 0..wallThick -> rotate +PI/2 around Y so +X goes to -Z!
    sideWallGeo.rotateY(Math.PI / 2);
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(sideWallGeo, creamMat);
      sw.position.set(side < 0 ? -CAB_W / 2 : CAB_W / 2 - wallThick, 0, 0);
      sw.castShadow = true;
      this.root.add(sw);
    }

    // Left & Right Canvas2D retro Space Mission side-art panels (flush inside the chrome rails!)
    const sideTex = makeCanvasTexture(1024, 384, paintCabinetSide);
    const sideArtMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.45, metalness: 0.05 });
    const sidePlaneGeo = new THREE.PlaneGeometry(CAB_L - 0.02, 0.215);
    const rightSide = new THREE.Mesh(sidePlaneGeo, sideArtMat);
    rightSide.rotation.y = Math.PI / 2;
    rightSide.position.set(CAB_W / 2 + 0.002, bodyBottom + 0.115, -CAB_L / 2);
    this.root.add(rightSide);

    const leftSide = new THREE.Mesh(sidePlaneGeo, sideArtMat);
    leftSide.rotation.y = -Math.PI / 2;
    leftSide.position.set(-CAB_W / 2 - 0.002, bodyBottom + 0.115, -CAB_L / 2);
    this.root.add(leftSide);

    // Chrome side rails along the sloped upper edges of the cabinet
    const railLen = Math.hypot(CAB_L, bodyBackTop - bodyFrontTop);
    const railSlope = Math.atan2(bodyBackTop - bodyFrontTop, CAB_L);
    const railGeo = new THREE.BoxGeometry(0.026, 0.018, railLen);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, chromeMat);
      rail.position.set(side * (CAB_W / 2 - 0.008), (bodyFrontTop + bodyBackTop) / 2 + 0.005, -CAB_L / 2);
      rail.rotation.x = railSlope;
      this.root.add(rail);

      // Flipper buttons on left & right sides near the front
      const fbtn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.017, 0.017, 0.018, 16),
        new THREE.MeshStandardMaterial({ color: 0xea580c, emissive: 0x7c2d12, emissiveIntensity: 0.35, roughness: 0.3 })
      );
      fbtn.rotation.z = Math.PI / 2;
      fbtn.position.set(side * (CAB_W / 2 + 0.008), bodyFrontTop - 0.075, -0.15);
      this.root.add(fbtn);
    }

    // Brushed stainless-steel lockdown bar across the front top
    const lockBar = new THREE.Mesh(new THREE.BoxGeometry(CAB_W + 0.014, 0.032, 0.068), chromeMat);
    lockBar.position.set(0, bodyFrontTop + 0.004, -0.022);
    lockBar.castShadow = true;
    this.root.add(lockBar);

    // Front face with detailed coin door
    const frontTex = makeCanvasTexture(512, 384, paintCoinDoor);
    const frontPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(CAB_W - 0.01, bodyFrontTop - bodyBottom - 0.01),
      new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.45, metalness: 0.18 })
    );
    frontPanel.position.set(0, (bodyBottom + bodyFrontTop) / 2, 0.002);
    this.root.add(frontPanel);

    // Front plunger assembly on the player's RIGHT (+X)
    const plungerHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.022, 16), chromeMat);
    plungerHousing.rotation.x = Math.PI / 2;
    plungerHousing.position.set(0.240, bodyFrontTop - 0.085, 0.010);
    this.root.add(plungerHousing);

    this.frontPlungerGroup = new THREE.Group();
    this.frontPlungerGroup.position.set(0.240, bodyFrontTop - 0.085, 0.02);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.09, 10), chromeMat);
    rod.rotation.x = Math.PI / 2;
    rod.position.z = 0.035;
    this.frontPlungerGroup.add(rod);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.024, 16), darkSteel);
    knob.rotation.x = Math.PI / 2;
    knob.position.z = 0.082;
    this.frontPlungerGroup.add(knob);
    this.root.add(this.frontPlungerGroup);

    // ---- Williams EM Backbox (Head) ----
    const bbW = 0.66;
    const bbH = 0.74;
    const bbD = 0.24;
    const bbBottom = bodyBackTop - 0.02;
    const bbZ = -CAB_L + bbD / 2;

    const backbox = new THREE.Mesh(new THREE.BoxGeometry(bbW, bbH, bbD), cabPaint);
    backbox.position.set(0, bbBottom + bbH / 2, bbZ);
    backbox.castShadow = true;
    this.root.add(backbox);

    // Backbox chrome bezel frame
    const bezelThick = 0.022;
    const bezelZ = bbZ + bbD / 2 + 0.004;
    const hBarGeo = new THREE.BoxGeometry(bbW + 0.006, bezelThick, 0.024);
    const vBarGeo = new THREE.BoxGeometry(bezelThick, bbH, 0.024);
    for (const dy of [bbBottom + bezelThick / 2, bbBottom + bbH - bezelThick / 2]) {
      const hb = new THREE.Mesh(hBarGeo, chromeMat);
      hb.position.set(0, dy, bezelZ);
      this.root.add(hb);
    }
    for (const dx of [-bbW / 2 + bezelThick / 2, bbW / 2 - bezelThick / 2]) {
      const vb = new THREE.Mesh(vBarGeo, chromeMat);
      vb.position.set(dx, bbBottom + bbH / 2, bezelZ);
      this.root.add(vb);
    }
    // Gold accent strips on backbox sides
    const bbStripe = new THREE.Mesh(new THREE.BoxGeometry(bbW + 0.005, 0.032, bbD - 0.04), trimGold);
    bbStripe.position.set(0, bbBottom + bbH * 0.72, bbZ);
    this.root.add(bbStripe);

    // Illuminated Backglass Art (faces +Z directly toward the player; matte translite avoids glare hotspot)
    const bgW = bbW - 0.042;
    const bgH = bbH - 0.042;
    const bgCenterY = bbBottom + bbH / 2;
    const bgFaceZ = bbZ + bbD / 2 + 0.002;
    const bgTex = makeCanvasTexture(1024, 1024, paintBackglass);
    const bgMat = new THREE.MeshStandardMaterial({
      map: bgTex,
      emissiveMap: bgTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.58,
      roughness: 0.78,
      metalness: 0.0,
    });
    const bgPlane = new THREE.Mesh(new THREE.PlaneGeometry(bgW, bgH), bgMat);
    bgPlane.position.set(0, bgCenterY, bgFaceZ);
    this.root.add(bgPlane);

    // 4-player EM Score Reels (6 spinning-style digits per player) aligned directly to the backglass cutouts!
    this.digitTextures = [];
    for (let d = 0; d < 10; d++) {
      this.digitTextures.push(makeCanvasTexture(96, 144, (ctx, w, h) => {
        const drum = ctx.createLinearGradient(0, 0, 0, h);
        drum.addColorStop(0, '#04060a');
        drum.addColorStop(0.22, '#181c24');
        drum.addColorStop(0.5, '#252a36');
        drum.addColorStop(0.78, '#181c24');
        drum.addColorStop(1, '#04060a');
        ctx.fillStyle = drum;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#3b4252';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);
        ctx.fillStyle = '#fff9e6';
        ctx.font = '900 102px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(d), w / 2, h / 2 + 4);
      }));
    }

    // Match the exact fractional cutout coordinates from paintBackglass()
    const winW = bgW * 0.375;
    const winH = bgH * 0.104;
    const colCenters = [(-0.5 + 0.075 + 0.195) * bgW, (-0.5 + 0.535 + 0.195) * bgW];
    const rowCenters = [
      bgCenterY + (0.5 - (0.535 + 0.115 / 2)) * bgH,
      bgCenterY + (0.5 - (0.700 + 0.115 / 2)) * bgH,
    ];
    this.p1Reels = [];
    const digitW = (winW / 6) * 0.92;
    const digitGeo = new THREE.PlaneGeometry(digitW, winH * 0.92);
    for (let p = 0; p < 4; p++) {
      const cx = colCenters[p % 2];
      const cy = rowCenters[Math.floor(p / 2)];
      for (let i = 0; i < 6; i++) {
        const mat = new THREE.MeshStandardMaterial({
          map: this.digitTextures[0],
          emissiveMap: this.digitTextures[0],
          emissive: 0xfff5d6,
          emissiveIntensity: p === 0 ? 0.55 : 0.18,
          roughness: 0.3,
        });
        const mesh = new THREE.Mesh(digitGeo, mat);
        mesh.position.set(cx - winW / 2 + (i + 0.5) * (winW / 6), cy, bgFaceZ + 0.005);
        this.root.add(mesh);
        if (p === 0) this.p1Reels.push(mesh);
      }
    }

    // Dynamic backglass status strip (Ball in Play, Bonus, A/B/C, Tilt, Game Over, Launch hint)
    this.statusCanvas = document.createElement('canvas');
    this.statusCanvas.width = 860;
    this.statusCanvas.height = 110;
    this.statusCtx = this.statusCanvas.getContext('2d');
    this.statusTex = new THREE.CanvasTexture(this.statusCanvas);
    this.statusTex.colorSpace = THREE.SRGBColorSpace;
    const statusMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(bgW * 0.83, bgH * 0.095),
      new THREE.MeshStandardMaterial({
        map: this.statusTex,
        emissiveMap: this.statusTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      })
    );
    statusMesh.position.set(0, bgCenterY + (0.5 - (0.855 + 0.105 / 2)) * bgH, bgFaceZ + 0.005);
    this.root.add(statusMesh);

    // Warm under-glass playfield accent light (positioned over mid-playfield, clear of backglass glare)
    const pfLight = new THREE.PointLight(0xffe2b0, 0.95, 1.65, 1.8);
    pfLight.position.set(0, bodyFrontTop + 0.28, -CAB_L * 0.36);
    this.root.add(pfLight);
  }

  // ---------- Tilted 3D Playfield & Mechanical Toys ----------

  buildPlayfield() {
    this.pf = new THREE.Group();
    // Playfield origin sits at bottom-center (py = 0), inside the cabinet right behind the lockdown bar.
    // Rotation -(PI/2 - TILT) maps:
    //   +pfX -> +X_cab (right)
    //   +pfY -> -Z_cab (upfield) and +Y_cab * sin(TILT) (6.5 deg upward slope)
    //   +pfZ -> +Y_cab (perpendicular up off the wood toward the glass)
    this.pf.position.set(0, 0.852, -0.055);
    this.pf.rotation.x = -(Math.PI / 2 - TILT);
    this.root.add(this.pf);

    // High-res painted playfield deck
    const deckTex = makeCanvasTexture(1024, 2048, paintPlayfield);
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      emissiveMap: deckTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.18,
      roughness: 0.34,
      metalness: 0.05,
    });
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(PF_W, PF_L), deckMat);
    deck.position.set(0, PF_L / 2, 0);
    deck.receiveShadow = true;
    this.pf.add(deck);

    // Playfield walls, chrome wire guides & colored plastic rails
    const metalGuideMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.20 });
    const plasticRailMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, emissiveIntensity: 0.25, roughness: 0.32 });
    const innerWoodMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x172554, roughness: 0.42, metalness: 0.25 });

    for (const w of WALLS) {
      if (w.oneWay) {
        // Thin chrome one-way wire gate
        const len = Math.hypot(w.x1 - w.x0, w.y1 - w.y0);
        const gate = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, len, 8), metalGuideMat);
        gate.position.set((w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2, 0.016);
        gate.rotation.z = Math.atan2(w.y1 - w.y0, w.x1 - w.x0) - Math.PI / 2;
        this.pf.add(gate);
        continue;
      }
      const len = Math.hypot(w.x1 - w.x0, w.y1 - w.y0);
      const thick = w.metal ? 0.0045 : w.plastic ? 0.0085 : 0.009;
      const height = w.metal ? 0.022 : w.apron ? 0.026 : 0.024;
      const mat = w.metal ? metalGuideMat : w.plastic ? plasticRailMat : w.apron ? apronMat : innerWoodMat;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(len, thick, height), mat);
      bar.position.set((w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2, height / 2);
      bar.rotation.z = Math.atan2(w.y1 - w.y0, w.x1 - w.x0);
      this.pf.add(bar);
    }

    // Star posts with translucent amber/orange caps and white rubber O-rings
    const rubberWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    for (const p of POSTS) {
      const capMat = new THREE.MeshStandardMaterial({
        color: p.color,
        emissive: p.color,
        emissiveIntensity: 0.28,
        roughness: 0.28,
      });
      const post = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.72, p.r * 0.85, 0.028, 12), capMat);
      post.rotation.x = Math.PI / 2;
      post.position.set(p.x, p.y, 0.014);
      this.pf.add(post);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(p.r * 0.82, 0.0032, 8, 16), rubberWhite);
      ring.position.set(p.x, p.y, 0.012);
      this.pf.add(ring);
    }

    // ---- Two Tapered Williams-Style Flippers ----
    const flipperBodyMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.35, metalness: 0.05 });
    const flipperRubberMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
    this.flipperMeshes = {};
    for (const side of ['L', 'R']) {
      const f = this.flippers[side];
      const grp = new THREE.Group();
      grp.position.set(f.px, f.py, 0.002);

      // Tapered flipper silhouette along +X from 0 to f.len
      const shape = new THREE.Shape();
      const r0 = 0.0125;
      const r1 = 0.0072;
      shape.absarc(0, 0, r0, Math.PI * 0.5, Math.PI * 1.5, false);
      shape.absarc(f.len, 0, r1, -Math.PI * 0.5, Math.PI * 0.5, false);
      shape.closePath();

      const rubberMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, { depth: 0.019, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2 }),
        flipperRubberMat
      );
      grp.add(rubberMesh);

      const innerShape = new THREE.Shape();
      innerShape.absarc(0, 0, r0 - 0.0028, Math.PI * 0.5, Math.PI * 1.5, false);
      innerShape.absarc(f.len, 0, r1 - 0.0022, -Math.PI * 0.5, Math.PI * 0.5, false);
      innerShape.closePath();
      const bodyMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(innerShape, { depth: 0.022, bevelEnabled: false }),
        flipperBodyMat
      );
      bodyMesh.position.z = 0.001;
      grp.add(bodyMesh);

      // Chrome pivot cap
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.025, 12), metalGuideMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = 0.0125;
      grp.add(cap);

      grp.rotation.z = f.angle;
      this.pf.add(grp);
      this.flipperMeshes[side] = grp;
    }

    // ---- Two Scalloped Pop Bumpers (1,000 and 100) ----
    this.bumperMeshes = [];
    for (const b of this.bumpers) {
      const g = new THREE.Group();
      g.position.set(b.x, b.y, 0);

      // Chrome skirt ring
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.98, b.r * 1.06, 0.008, 20), metalGuideMat);
      skirt.rotation.x = Math.PI / 2;
      skirt.position.z = 0.004;
      g.add(skirt);

      // Glowing translucent body ring
      const glowMat = new THREE.MeshStandardMaterial({
        color: b.ring,
        emissive: b.ring,
        emissiveIntensity: 0.5,
        roughness: 0.25,
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.72, b.r * 0.78, 0.022, 18), glowMat);
      body.rotation.x = Math.PI / 2;
      body.position.z = 0.016;
      g.add(body);

      // Numbered mushroom cap
      const capTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = b.pts === 1000 ? '#f97316' : '#0284c7';
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = 14;
        ctx.stroke();
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, w * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 54px "Arial Black", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(b.pts), w / 2, h / 2 + 2);
      });
      const capMat = new THREE.MeshStandardMaterial({
        map: capTex,
        emissiveMap: capTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.96, b.r * 0.85, 0.011, 20), capMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = 0.031;
      g.add(cap);

      this.pf.add(g);
      this.bumperMeshes.push({ group: g, glowMat, skirt });
    }

    // ---- Swinging Target (Signature Center Toy) ----
    this.swingGroup = new THREE.Group();
    this.swingGroup.position.set(CX, 0.695, 0.008);
    // Decorative chrome pivot housing
    const pivotCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 16), metalGuideMat);
    pivotCap.rotation.x = Math.PI / 2;
    pivotCap.position.z = 0.01;
    this.swingGroup.add(pivotCap);

    // Pendulum arm hanging downfield (-Y in swingGroup local space)
    const armLen = 0.108;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.011, armLen, 0.007), metalGuideMat);
    arm.position.set(0, -armLen / 2, 0.012);
    this.swingGroup.add(arm);

    // Bull's-eye swinging target paddle
    const targetTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.16, 0, Math.PI * 2);
      ctx.fill();
    });
    this.targetMat = new THREE.MeshStandardMaterial({
      map: targetTex,
      emissiveMap: targetTex,
      emissive: 0xffd080,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.018, 20), this.targetMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, -armLen, 0.014);
    this.swingGroup.add(disc);
    this.pf.add(this.swingGroup);

    // ---- Left Spinner Assembly ----
    const spinHolder = new THREE.Group();
    spinHolder.position.set(-0.225, 0.71, 0);
    // Chrome U-bracket legs
    for (const sx of [-0.026, 0.026]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.044, 8), metalGuideMat);
      post.rotation.x = Math.PI / 2;
      post.position.set(sx, 0, 0.022);
      spinHolder.add(post);
    }
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.056, 8), metalGuideMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.z = 0.036;
    spinHolder.add(axle);

    const spinTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 10;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 32px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1000', w / 2, h / 2);
    });
    this.spinnerBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.003, 0.030),
      new THREE.MeshStandardMaterial({ map: spinTex, emissiveMap: spinTex, emissive: 0xffe4a0, emissiveIntensity: 0.25, roughness: 0.3 })
    );
    this.spinnerBlade.position.z = 0.026;
    spinHolder.add(this.spinnerBlade);
    this.pf.add(spinHolder);

    // ---- Two Kickers Beside the Flippers (No Slingshots) ----
    this.kickerMeshes = [];
    for (const k of this.kickers) {
      const g = new THREE.Group();
      g.position.set(k.x, k.y, 0);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(k.r, k.r * 1.05, 0.008, 18), metalGuideMat);
      cup.rotation.x = Math.PI / 2;
      cup.position.z = 0.004;
      g.add(cup);

      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xf97316,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(k.r * 0.92, 0.0045, 8, 18), ringMat);
      ring.position.z = 0.011;
      g.add(ring);
      this.pf.add(g);
      this.kickerMeshes.push({ group: g, ringMat });
    }

    // ---- Two Side Saucers ----
    this.saucerMeshes = [];
    for (const s of this.saucers) {
      const g = new THREE.Group();
      g.position.set(s.x, s.y, 0);
      const well = new THREE.Mesh(
        new THREE.CylinderGeometry(s.r * 0.88, s.r * 0.72, 0.004, 18),
        new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.7 })
      );
      well.rotation.x = Math.PI / 2;
      well.position.z = 0.002;
      g.add(well);

      const rimMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      });
      const rim = new THREE.Mesh(new THREE.TorusGeometry(s.r, 0.0045, 8, 20), rimMat);
      rim.position.z = 0.007;
      g.add(rim);
      this.pf.add(g);
      this.saucerMeshes.push({ group: g, rimMat });
    }

    // ---- Two Standup Targets ----
    this.standupMeshes = [];
    for (const t of this.standups) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.009, t.hy * 2, 0.026), mat);
      mesh.position.set(t.x, t.y, 0.013);
      this.pf.add(mesh);
      this.standupMeshes.push({ mesh, mat });
    }

    // ---- Inner Plunger Tip & Compression Spring in Shooter Lane ----
    this.innerPlunger = new THREE.Group();
    this.innerPlunger.position.set(0.240, 0.072, 0.013);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.018, 12), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 }));
    tip.position.y = 0.002;
    this.innerPlunger.add(tip);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.055, 8), metalGuideMat);
    shaft.position.y = -0.028;
    this.innerPlunger.add(shaft);
    this.pf.add(this.innerPlunger);

    // ---- Mirror-Chrome Stainless-Steel Pinball ----
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 24, 18),
      new THREE.MeshStandardMaterial({ color: 0xf4f7fb, metalness: 0.96, roughness: 0.08 })
    );
    this.ballMesh.castShadow = true;
    this.pf.add(this.ballMesh);

    // ---- Subtle Reflective Playfield Glass ----
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(PF_W + 0.004, PF_L + 0.004),
      new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.08,
        roughness: 0.06,
        metalness: 0.15,
        depthWrite: false,
      })
    );
    glass.position.set(0, PF_L / 2, 0.055);
    this.pf.add(glass);
  }

  // ---------- Backlit Playfield Inserts (Lamps) ----------

  makeLamp(x, y, color, radius = 0.0125, shape = 'circle') {
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.08,
      roughness: 0.25,
    });
    const geo = shape === 'diamond'
      ? new THREE.BoxGeometry(radius * 1.45, radius * 1.45, 0.003)
      : new THREE.CylinderGeometry(radius, radius, 0.003, 16);
    const mesh = new THREE.Mesh(geo, mat);
    if (shape === 'circle') mesh.rotation.x = Math.PI / 2;
    else mesh.rotation.z = Math.PI / 4;
    mesh.position.set(x, y, 0.0022);
    this.pf.add(mesh);
    return { mesh, mat, baseColor: color };
  }

  setLamp(l, on, intensity = 1.65) {
    l.mat.emissiveIntensity = on ? intensity : 0.07;
    l.mat.color.setHex(on ? l.baseColor : 0x1e293b);
  }

  buildLamps() {
    const amber = 0xfbbf24;
    const orange = 0xf97316;
    const red = 0xef4444;
    const green = 0x22c55e;
    const cyan = 0x38bdf8;

    // 5 Swinging-target step inserts arranged along an arc below the pendulum
    this.stepLamps = [];
    for (let i = 0; i < 5; i++) {
      const a = -0.58 + (i / 4) * 1.16;
      const lx = CX + Math.sin(a) * 0.155;
      const ly = 0.695 - Math.cos(a) * 0.155;
      this.stepLamps.push(this.makeLamp(lx, ly, STEPS[i].points === 5000 ? orange : amber, 0.011));
    }

    // Top rollover lane inserts
    this.laneLamps = {
      L: this.makeLamp(-0.120, 0.900, green, 0.012),
      R: this.makeLamp(0.060, 0.900, green, 0.012),
    };
    this.extraLamp = this.makeLamp(-0.030, 0.900, red, 0.012);

    // Spinner lit insert
    this.spinnerLamp = this.makeLamp(-0.225, 0.630, amber, 0.013, 'diamond');

    // Center A-B-C letter progress inserts (2 pips per letter)
    this.letterLamps = {
      A: [this.makeLamp(CX - 0.075, 0.448, amber, 0.009), this.makeLamp(CX - 0.052, 0.448, amber, 0.009)],
      B: [this.makeLamp(CX - 0.012, 0.448, amber, 0.009), this.makeLamp(CX + 0.012, 0.448, amber, 0.009)],
      C: [this.makeLamp(CX + 0.052, 0.448, amber, 0.009), this.makeLamp(CX + 0.075, 0.448, amber, 0.009)],
    };

    // Saucer lit lamps
    this.saucerLamps = [
      this.makeLamp(-0.155, 0.490, green, 0.010),
      this.makeLamp(0.095, 0.490, green, 0.010),
    ];

    // Double Bonus center diamond
    this.doubleLamp = this.makeLamp(CX, 0.410, red, 0.014, 'diamond');

    // 10 Bonus ladder inserts (2 columns of 5 down center playfield)
    this.bonusLamps = [];
    for (let i = 0; i < 10; i++) {
      const col = i < 5 ? -0.024 : 0.024;
      const row = i % 5;
      this.bonusLamps.push(this.makeLamp(CX + col, 0.242 + row * 0.026, i >= 5 ? orange : cyan, 0.0085));
    }

    // Outlane SPECIAL lamps (alternating left/right)
    this.specialLamps = {
      L: this.makeLamp(-0.242, 0.205, red, 0.013, 'diamond'),
      R: this.makeLamp(0.182, 0.205, red, 0.013, 'diamond'),
    };
  }

  // ---------- Interaction & Camera Handoff ----------

  nearby() {
    const p = this.player.pos;
    if (Math.abs(p.y - H.f2) > 0.75) return false;
    const dx = p.x - OX;
    const dz = p.z - (OZ_FRONT - 0.55);
    return p.z < OZ_FRONT + 0.35 && dx * dx + dz * dz < 1.38 * 1.38;
  }

  enter() {
    this.sound?.unlock();
    const starting = !this.playing && (this.phase === 'attract' || this.phase === 'gameover');
    if (starting) {
      this.newGame(true);
    }
    this.playing = true;
    this.look.copy(this.player.camera.position);
    return true;
  }

  exit() {
    if (!this.playing) return false;
    this.playing = false;
    this.touchLeft = this.touchRight = this.touchPlunge = false;
    this.restoreView();
    const p = this.player;
    p.camera.position.set(p.pos.x, p.eyeY, p.pos.z);
    p.camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    return true;
  }

  hudLine() {
    const ballNum = Math.max(1, 4 - this.ballsLeft);
    const state = this.phase === 'gameover'
      ? 'GAME OVER'
      : this.tilted
        ? 'TILT'
        : `BALL ${ballNum}`;
    return ` · ${state} · ${this.score.toLocaleString()}`;
  }

  // ---------- Game Rules & Scoring ----------

  newGame(withSound = false) {
    this.score = 0;
    this.ballsLeft = 3;
    this.step = 0;
    this.letters = { A: 0, B: 0, C: 0 };
    this.saucersLit = false;
    this.doubleBonus = false;
    this.specialLit = false;
    this.extraLit = false;
    this.laneSide = -1;
    this.serveBall(false);
    this.updateBackglassScore();
    this.updateStatusCanvas();
    if (withSound) this.audio.startGame();
  }

  serveBall(withSound = false) {
    this.phase = 'plunger';
    this.tilted = false;
    this.nudges = 0;
    this.nudgeCooldown = 0;
    this.bonus = 0;
    this.doubleBonus = false;
    this.capture = null;
    this.plungerPull = 0;
    this.lastPlungeTick = 0;
    this.wasPlunging = false;
    this.ball.x = 0.240;
    this.ball.y = 0.095;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.prevBallY = 0.095;
    this.updateStatusCanvas();
    if (withSound) this.audio.ballServe();
  }

  addScore(pts, chimeTier = null) {
    if (this.tilted) return;
    this.score = Math.min(999990, this.score + pts);
    this.updateBackglassScore();
    this.updateStatusCanvas();
    if (chimeTier === false) return;
    if (chimeTier !== null) this.audio.chime(chimeTier);
    else if (pts >= 5000) this.audio.chime(3);
    else if (pts >= 1000) this.audio.chime(2);
    else if (pts >= 500) this.audio.chime(1);
    else this.audio.chime(0);
  }

  addBonus(n = 1) {
    if (this.tilted) return;
    this.bonus = Math.min(15, this.bonus + n);
    this.updateStatusCanvas();
  }

  swingState() {
    const ang = Math.sin(this.time * 1.65) * 0.62;
    const armLen = 0.108;
    return {
      ang,
      x: CX + Math.sin(ang) * armLen,
      y: 0.695 - Math.cos(ang) * armLen,
      r: 0.023,
    };
  }

  collectTarget() {
    if (this.tilted) return;
    const st = STEPS[this.step];
    this.audio.targetHit(st.points >= 5000);
    this.addScore(st.points, false);
    this.addBonus(1);
    this.targetHitFlash = 0.35;

    if (st.letter && this.letters[st.letter] < 2) {
      this.letters[st.letter]++;
      if (this.letters[st.letter] === 2) {
        this.saucersLit = true;
        this.onToast(`${st.letter} COMPLETE — SAUCERS LIT`);
        this.audio.fanfare();
      }
      if (this.letters.A >= 2 && this.letters.B >= 2 && this.letters.C >= 2 && !this.specialLit) {
        this.specialLit = true;
        this.extraLit = true;
        this.onToast('A-B-C COMPLETE — SPECIAL LIT!');
        this.audio.special();
      }
    }

    this.step = (this.step + 1) % STEPS.length;
    this.updateStatusCanvas();
  }

  updateBackglassScore() {
    const str = String(this.score).padStart(6, '0');
    for (let i = 0; i < 6; i++) {
      const d = str.charCodeAt(i) - 48;
      const mat = this.p1Reels[i].material;
      if (mat.map !== this.digitTextures[d]) {
        mat.map = this.digitTextures[d];
        mat.emissiveMap = this.digitTextures[d];
        mat.needsUpdate = true;
      }
    }
  }

  updateStatusCanvas() {
    const ctx = this.statusCtx;
    const w = this.statusCanvas.width;
    const h = this.statusCanvas.height;
    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, w, h);

    ctx.textBaseline = 'middle';
    const ballNum = Math.max(1, 4 - this.ballsLeft);

    // Top row: main status message
    let headline = `BALL ${ballNum}  •  BONUS ${(this.bonus * 1000).toLocaleString()}${this.doubleBonus ? ' ×2' : ''}`;
    let headColor = '#fde68a';
    if (this.phase === 'attract') {
      headline = 'PRESS E TO PLAY SPACE MISSION';
      headColor = '#7dd3fc';
    } else if (this.phase === 'gameover') {
      headline = `GAME OVER  •  FINAL ${this.score.toLocaleString()}  •  HOLD DOWN TO REPLAY`;
      headColor = '#fb923c';
    } else if (this.tilted) {
      headline = 'T I L T   —   NO BONUS';
      headColor = '#f87171';
    } else if (this.phase === 'plunger') {
      headline = `BALL ${ballNum}  •  HOLD DOWN TO LAUNCH`;
      headColor = '#86efac';
    } else if (this.phase === 'bonus') {
      headline = `COUNTING BONUS  •  ${this.bonus} × ${(this.doubleBonus ? 2000 : 1000).toLocaleString()}`;
      headColor = '#fde047';
    }

    ctx.font = '900 30px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = headColor;
    ctx.fillText(headline, w / 2, h * 0.34);

    // Bottom row: lit indicator pills (A / B / C / SPINNER / 2X / SPECIAL)
    const pills = [
      { label: `A ${this.letters.A}/2`, on: this.letters.A >= 2, partial: this.letters.A === 1, color: '#fbbf24' },
      { label: `B ${this.letters.B}/2`, on: this.letters.B >= 2, partial: this.letters.B === 1, color: '#fbbf24' },
      { label: `C ${this.letters.C}/2`, on: this.letters.C >= 2, partial: this.letters.C === 1, color: '#fbbf24' },
      { label: 'SPINNER', on: STEPS[this.step].spinner, color: '#38bdf8' },
      { label: 'SAUCERS', on: this.saucersLit, color: '#4ade80' },
      { label: '2X BONUS', on: this.doubleBonus, color: '#f87171' },
      { label: 'SPECIAL', on: this.specialLit, color: '#f43f5e' },
    ];
    const pw = (w - 40) / pills.length;
    ctx.font = 'bold 18px "Helvetica Neue", Arial, sans-serif';
    pills.forEach((p, idx) => {
      const px = 20 + idx * pw + 4;
      const py = h * 0.60;
      const bw = pw - 8;
      const bh = 32;
      ctx.fillStyle = p.on ? p.color : p.partial ? 'rgba(251,191,36,0.28)' : '#111827';
      ctx.beginPath();
      ctx.roundRect(px, py, bw, bh, 6);
      ctx.fill();
      ctx.strokeStyle = p.on ? '#ffffff' : '#334155';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = p.on ? '#090d16' : '#64748b';
      ctx.fillText(p.label, px + bw / 2, py + bh / 2 + 1);
    });

    this.statusTex.needsUpdate = true;
  }

  // ---------- Physics & Simulation Loop ----------

  collideSegment(x0, y0, x1, y1, e, oneWay = false) {
    const b = this.ball;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-10) return false;
    const t = Math.max(0, Math.min(1, ((b.x - x0) * dx + (b.y - y0) * dy) / len2));
    const cx = x0 + t * dx;
    const cy = y0 + t * dy;
    let nx = b.x - cx;
    let ny = b.y - cy;
    const dist = Math.hypot(nx, ny);
    if (dist >= BALL_R) return false;

    // One-way gate lets balls moving up/left out of the shooter lane pass smoothly
    if (oneWay && (b.vy > 0.25 || b.vx < -0.25)) return false;

    if (dist < 1e-6) {
      const inv = 1 / Math.sqrt(len2);
      nx = -dy * inv;
      ny = dx * inv;
    } else {
      nx /= dist;
      ny /= dist;
    }

    b.x = cx + nx * BALL_R;
    b.y = cy + ny * BALL_R;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + e) * vn * nx;
      b.vy -= (1 + e) * vn * ny;
      return true;
    }
    return false;
  }

  collideCircle(cx, cy, r, e, kickSpeed = 0) {
    const b = this.ball;
    let nx = b.x - cx;
    let ny = b.y - cy;
    const dist = Math.hypot(nx, ny);
    const minD = BALL_R + r;
    if (dist >= minD) return false;

    if (dist < 1e-6) {
      nx = 0;
      ny = 1;
    } else {
      nx /= dist;
      ny /= dist;
    }
    b.x = cx + nx * minD;
    b.y = cy + ny * minD;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + e) * vn * nx;
      b.vy -= (1 + e) * vn * ny;
    }
    if (kickSpeed > 0) {
      b.vx += nx * kickSpeed;
      b.vy += ny * kickSpeed;
    }
    return true;
  }

  collideFlipper(f) {
    const b = this.ball;
    const c = Math.cos(f.angle);
    const s = Math.sin(f.angle);
    const x0 = f.px;
    const y0 = f.py;
    const x1 = f.px + c * f.len;
    const y1 = f.py + s * f.len;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, ((b.x - x0) * dx + (b.y - y0) * dy) / len2));
    const cx = x0 + t * dx;
    const cy = y0 + t * dy;
    const flipR = 0.0115 * (1 - 0.35 * t);
    const minD = BALL_R + flipR;

    let nx = b.x - cx;
    let ny = b.y - cy;
    const dist = Math.hypot(nx, ny);
    if (dist >= minD) return false;

    if (dist < 1e-6) {
      nx = -s;
      ny = c;
      if (ny < 0) { nx = -nx; ny = -ny; }
    } else {
      nx /= dist;
      ny /= dist;
    }

    // Rising flipper always resolves upward so the ball never gets pushed through into the drain
    const rising = (f.px < CX && f.omega > 2) || (f.px > CX && f.omega < -2);
    if (rising && ny < 0) {
      nx = -nx;
      ny = -ny;
    }

    b.x = cx + nx * (minD + 0.0005);
    b.y = cy + ny * (minD + 0.0005);

    // Surface velocity at contact point due to angular sweep
    const arm = t * f.len;
    const svx = -f.omega * arm * s;
    const svy = f.omega * arm * c;
    const rvx = b.vx - svx;
    const rvy = b.vy - svy;
    const rvn = rvx * nx + rvy * ny;

    if (rvn < 0) {
      const rest = rising ? 0.58 : 0.32;
      const imp = -(1 + rest) * rvn;
      b.vx += imp * nx + (rising ? svx * 0.22 : 0);
      b.vy += imp * ny + (rising ? Math.max(0, svy * 0.25) : 0);
      if (rising && b.vy < 1.35) {
        b.vy = Math.max(b.vy, 1.45 + 1.45 * t);
      }
      return true;
    }
    return false;
  }

  nudge(dir) {
    if (this.phase !== 'play' || this.tilted || this.nudgeCooldown > 0) return;
    this.nudgeCooldown = 0.28;
    this.nudges++;
    this.audio.nudge();
    if (this.nudges >= 3) {
      this.tilted = true;
      this.audio.tilt();
      this.onToast('TILT!');
      this.updateStatusCanvas();
      return;
    }
    this.ball.vx += dir * 0.55;
    this.ball.vy += 0.25;
  }

  stepFlippers(dt) {
    const k = this.player.keys;
    const leftHeld = !this.tilted && (k.has('ArrowLeft') || k.has('ShiftLeft') || k.has('KeyZ') || this.touchLeft);
    const rightHeld = !this.tilted && (k.has('ArrowRight') || k.has('ShiftRight') || k.has('Slash') || this.touchRight);

    if (leftHeld && !this.prevLeft) this.audio.flipperUp();
    else if (!leftHeld && this.prevLeft) this.audio.flipperDown();
    if (rightHeld && !this.prevRight) this.audio.flipperUp();
    else if (!rightHeld && this.prevRight) this.audio.flipperDown();
    this.prevLeft = leftHeld;
    this.prevRight = rightHeld;

    const OMEGA = 26;
    for (const [side, held] of [['L', leftHeld], ['R', rightHeld]]) {
      const f = this.flippers[side];
      const target = held ? f.up : f.rest;
      const diff = target - f.angle;
      const maxStep = OMEGA * dt;
      if (Math.abs(diff) <= maxStep) {
        f.omega = diff / Math.max(dt, 1e-5);
        f.angle = target;
      } else {
        const sgn = Math.sign(diff);
        f.omega = sgn * OMEGA;
        f.angle += sgn * maxStep;
      }
    }
  }

  stepPhysics(dt) {
    const b = this.ball;
    this.stepFlippers(dt);

    // Handle saucer/kicker capture hold & eject
    if (this.capture) {
      this.capture.timer -= dt;
      b.x = this.capture.x;
      b.y = this.capture.y;
      b.vx = 0;
      b.vy = 0;
      if (this.capture.timer <= 0) {
        const cap = this.capture;
        this.capture = null;
        if (cap.kind === 'kicker') {
          const kk = this.kickers[cap.idx];
          this.audio.kicker();
          this.kickerFlash[cap.idx] = 0.28;
          this.laneSide = -this.laneSide; // alternates lit top lane & special outlane
          b.x = kk.x + Math.sign(kk.dirX) * (kk.r + BALL_R + 0.005);
          b.y = kk.y + kk.r + BALL_R + 0.006;
          b.vx = kk.dirX + (Math.random() - 0.5) * 0.25;
          b.vy = kk.dirY + (Math.random() - 0.5) * 0.20;
        } else {
          const sc = this.saucers[cap.idx];
          this.audio.kicker();
          this.saucerFlash[cap.idx] = 0.32;
          b.x = sc.x + Math.sign(sc.ejectX) * (sc.r + BALL_R + 0.006);
          b.y = sc.y - (sc.r + BALL_R + 0.005);
          b.vx = sc.ejectX + (Math.random() - 0.5) * 0.25;
          b.vy = sc.ejectY;
        }
      }
      return;
    }

    // Gravity & mild rolling drag
    this.prevBallY = b.y;
    b.vy -= GRAV * dt;
    const damp = Math.exp(-0.08 * dt);
    b.vx *= damp;
    b.vy *= damp;

    // Speed clamp
    const spd = Math.hypot(b.vx, b.vy);
    if (spd > MAX_SPEED) {
      const s = MAX_SPEED / spd;
      b.vx *= s;
      b.vy *= s;
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // Collide with walls & wire guides
    const preSpd = Math.hypot(b.vx, b.vy);
    for (const w of WALLS) {
      if (this.collideSegment(w.x0, w.y0, w.x1, w.y1, w.e, w.oneWay)) {
        this.audio.bounce(preSpd);
      }
    }

    // Collide with star posts
    for (const p of POSTS) {
      if (this.collideCircle(p.x, p.y, p.r, 0.62)) {
        this.audio.bounce(preSpd * 1.15);
      }
    }

    // Collide with flippers
    if (this.collideFlipper(this.flippers.L)) this.audio.bounce(Math.max(preSpd, 1.3));
    if (this.collideFlipper(this.flippers.R)) this.audio.bounce(Math.max(preSpd, 1.3));

    // Collide with pop bumpers
    for (let i = 0; i < this.bumpers.length; i++) {
      const bp = this.bumpers[i];
      if (this.collideCircle(bp.x, bp.y, bp.r, 0.72, 1.55)) {
        this.bumperFlash[i] = 0.22;
        this.audio.bumper(bp.pts >= 1000);
        this.addScore(bp.pts, false);
      }
    }

    // Collide with swinging target
    const sw = this.swingState();
    if (this.collideCircle(sw.x, sw.y, sw.r, 0.78, 0.55)) {
      this.collectTarget();
    }

    // Collide with side standup targets
    for (let i = 0; i < this.standups.length; i++) {
      const st = this.standups[i];
      if (this.collideSegment(st.x, st.y - st.hy, st.x, st.y + st.hy, 0.75)) {
        if (this.standupFlash[i] <= 0.05) {
          this.standupFlash[i] = 0.26;
          this.audio.standup();
          this.addScore(500, false);
          this.addBonus(1);
        }
      }
    }

    // Kickers beside the flippers (capture briefly & fire upfield at the swinging target)
    for (let i = 0; i < this.kickers.length; i++) {
      const kk = this.kickers[i];
      if (this.kickerFlash[i] <= 0 && Math.hypot(b.x - kk.x, b.y - kk.y) < kk.r + 0.004) {
        this.capture = { kind: 'kicker', idx: i, x: kk.x, y: kk.y, timer: 0.22 };
        this.audio.capture();
        this.addScore(500, false);
        return;
      }
    }

    // Side saucers (award Double Bonus when lit!)
    for (let i = 0; i < this.saucers.length; i++) {
      const sc = this.saucers[i];
      if (this.saucerFlash[i] <= 0 && Math.hypot(b.x - sc.x, b.y - sc.y) < sc.r + 0.004) {
        this.capture = { kind: 'saucer', idx: i, x: sc.x, y: sc.y, timer: 0.42 };
        this.audio.capture();
        if (this.saucersLit) {
          this.addScore(3000, false);
          this.addBonus(1);
          if (!this.doubleBonus) {
            this.doubleBonus = true;
            this.onToast('DOUBLE BONUS LIT!');
            this.audio.fanfare();
          } else {
            this.audio.chime(3);
          }
          this.updateStatusCanvas();
        } else {
          this.addScore(500, 1);
        }
        return;
      }
    }

    // Left spinner sensor (crossing y = 0.71 inside the left spinner lane)
    if (b.x < -0.180 && ((this.prevBallY < 0.71 && b.y >= 0.71) || (this.prevBallY > 0.71 && b.y <= 0.71))) {
      const push = Math.max(8, Math.abs(b.vy) * 14);
      this.spinnerVel = Math.min(48, this.spinnerVel + push);
    }

    // Top rollover lanes (y ~ 0.96)
    if (b.y > 0.92 && b.y < 1.00) {
      if (b.x > -0.165 && b.x < -0.075 && this.laneCooldown.L <= 0) {
        this.laneCooldown.L = 0.55;
        if (this.laneSide < 0) this.collectTarget();
        else { this.audio.rollover(false); this.addScore(500, false); }
      } else if (b.x > -0.075 && b.x < 0.015 && this.laneCooldown.C <= 0) {
        this.laneCooldown.C = 0.55;
        if (this.extraLit) {
          this.extraLit = false;
          this.ballsLeft++;
          this.addScore(5000, false);
          this.audio.special();
          this.onToast('EXTRA BALL!');
        } else {
          this.audio.rollover(true);
          this.addScore(1000, false);
          this.addBonus(1);
        }
      } else if (b.x > 0.015 && b.x < 0.105 && this.laneCooldown.R <= 0) {
        this.laneCooldown.R = 0.55;
        if (this.laneSide > 0) this.collectTarget();
        else { this.audio.rollover(false); this.addScore(500, false); }
      }
    }

    // Inlanes (score 500 + bonus)
    if (b.y > 0.21 && b.y < 0.27) {
      if (b.x > -0.214 && b.x < -0.155 && this.laneCooldown.inL <= 0) {
        this.laneCooldown.inL = 0.65;
        this.audio.rollover(false);
        this.addScore(500, false);
        this.addBonus(1);
      } else if (b.x > 0.095 && b.x < 0.154 && this.laneCooldown.inR <= 0) {
        this.laneCooldown.inR = 0.65;
        this.audio.rollover(false);
        this.addScore(500, false);
        this.addBonus(1);
      }
    }

    // Outlanes (award SPECIAL extra ball when lit on active side!)
    if (b.y > 0.17 && b.y < 0.25) {
      if (b.x < -0.214 && this.laneCooldown.outL <= 0) {
        this.laneCooldown.outL = 0.85;
        if (this.specialLit && this.laneSide < 0) {
          this.awardSpecial();
        } else {
          this.audio.rollover(true);
          this.addScore(1000, false);
        }
      } else if (b.x > 0.154 && b.x < 0.210 && this.laneCooldown.outR <= 0) {
        this.laneCooldown.outR = 0.85;
        if (this.specialLit && this.laneSide > 0) {
          this.awardSpecial();
        } else {
          this.audio.rollover(true);
          this.addScore(1000, false);
        }
      }
    }

    // Weak shot rolls back down the shooter lane -> settle back onto the plunger
    if (b.x > 0.210 && b.y < 0.105 && b.vy <= 0) {
      this.phase = 'plunger';
      b.x = 0.240;
      b.y = 0.095;
      b.vx = 0;
      b.vy = 0;
      this.updateStatusCanvas();
      return;
    }

    // Drain below the flippers -> begin end-of-ball bonus countdown
    if (b.x < 0.210 && b.y < 0.045) {
      this.startDrain();
    }
  }

  awardSpecial() {
    this.ballsLeft++;
    this.specialLit = false;
    this.letters = { A: 0, B: 0, C: 0 };
    this.saucersLit = false;
    this.addScore(5000, false);
    this.audio.special();
    this.onToast('SPECIAL — EXTRA BALL!');
    this.updateStatusCanvas();
  }

  startDrain() {
    this.phase = 'bonus';
    this.bonusStepVal = this.doubleBonus ? 2000 : 1000;
    this.bonusTimer = this.tilted || this.bonus <= 0 ? 0.55 : 0.24;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.y = 0.025;
    this.audio.drain();
    this.updateStatusCanvas();
  }

  update(dt) {
    const stepDt = Math.min(dt, 0.05);
    this.time += stepDt;

    // Ease camera smoothly to the Space Mission play view
    const desiredPos = new THREE.Vector3(0, 1.66, 0.72);
    const desiredLook = new THREE.Vector3(0, 1.12, -0.56);
    this.root.localToWorld(desiredPos);
    this.root.localToWorld(desiredLook);
    const cam = this.player.camera;
    const ease = 1 - Math.exp(-8.5 * stepDt);
    cam.position.lerp(desiredPos, ease);
    this.look.lerp(desiredLook, ease);
    cam.lookAt(this.look);
    const targetFov = 54;
    if (Math.abs(cam.fov - targetFov) > 0.05) {
      cam.fov += (targetFov - cam.fov) * ease;
      cam.updateProjectionMatrix();
    }

    // Cooldowns & flash timers
    this.nudgeCooldown = Math.max(0, this.nudgeCooldown - stepDt);
    this.targetHitFlash = Math.max(0, this.targetHitFlash - stepDt);
    for (let i = 0; i < 2; i++) {
      this.bumperFlash[i] = Math.max(0, this.bumperFlash[i] - stepDt);
      this.kickerFlash[i] = Math.max(0, this.kickerFlash[i] - stepDt);
      this.saucerFlash[i] = Math.max(0, this.saucerFlash[i] - stepDt);
      this.standupFlash[i] = Math.max(0, this.standupFlash[i] - stepDt);
    }
    for (const key of Object.keys(this.laneCooldown)) {
      this.laneCooldown[key] = Math.max(0, this.laneCooldown[key] - stepDt);
    }

    // Spinner rotation & per-spin scoring
    if (this.spinnerVel > 0.05) {
      const dAng = this.spinnerVel * stepDt;
      this.spinnerAngle += dAng;
      this.spinnerCarry += dAng;
      while (this.spinnerCarry >= Math.PI) {
        this.spinnerCarry -= Math.PI;
        const lit = STEPS[this.step].spinner;
        this.audio.spinner(lit);
        this.addScore(lit ? 1000 : 100, false);
      }
      this.spinnerVel *= Math.exp(-3.4 * stepDt);
    } else {
      this.spinnerVel = 0;
    }

    const k = this.player.keys;
    const plungeHeld = k.has('ArrowDown') || k.has('Space') || this.touchPlunge;

    // Nudge edges (A = left, D = right)
    const aHeld = k.has('KeyA');
    const dHeld = k.has('KeyD');
    if (aHeld && !this.prevA) this.nudge(-1);
    if (dHeld && !this.prevD) this.nudge(1);
    this.prevA = aHeld;
    this.prevD = dHeld;

    if (this.phase === 'gameover') {
      if (plungeHeld && !this.wasPlunging) {
        this.newGame(true);
      }
      this.wasPlunging = plungeHeld;
      this.syncVisuals();
      return;
    }

    if (this.phase === 'plunger') {
      // Allow testing flippers (with solenoid clack!) while waiting to launch
      this.stepFlippers(stepDt);
      if (plungeHeld) {
        this.plungerPull = Math.min(1, this.plungerPull + stepDt * 1.45);
        if (this.plungerPull - this.lastPlungeTick >= 0.18) {
          this.lastPlungeTick = this.plungerPull;
          this.audio.plungerTick(this.plungerPull);
        }
      } else if (this.wasPlunging && this.plungerPull > 0.06) {
        const power = this.plungerPull;
        this.plungerPull = 0;
        this.lastPlungeTick = 0;
        this.phase = 'play';
        // Tuned launch speed: gentle pull settles back; mid-to-full pull sweeps cleanly around the top arch
        this.ball.x = 0.240;
        this.ball.y = 0.098;
        this.ball.vx = (Math.random() - 0.5) * 0.04;
        this.ball.vy = 1.45 + power * 2.55;
        this.audio.plunge(power);
        this.updateStatusCanvas();
      } else {
        this.plungerPull = Math.max(0, this.plungerPull - stepDt * 5);
        this.lastPlungeTick = Math.min(this.lastPlungeTick, this.plungerPull);
      }
      this.wasPlunging = plungeHeld;
      this.ball.x = 0.240;
      this.ball.y = 0.095 - this.plungerPull * 0.042;
      this.syncVisuals();
      return;
    }

    this.wasPlunging = plungeHeld;

    if (this.phase === 'play') {
      const SUBS = 8;
      const subDt = stepDt / SUBS;
      for (let i = 0; i < SUBS; i++) {
        this.stepPhysics(subDt);
        if (this.phase !== 'play') break;
      }
    } else if (this.phase === 'bonus') {
      this.bonusTimer -= stepDt;
      if (this.bonusTimer <= 0) {
        if (!this.tilted && this.bonus > 0) {
          this.bonus--;
          this.audio.bonusStep(this.doubleBonus);
          this.addScore(this.bonusStepVal, false);
          this.bonusTimer = 0.18;
        } else {
          this.ballsLeft--;
          if (this.ballsLeft > 0) {
            this.serveBall(true);
          } else {
            this.phase = 'gameover';
            this.audio.gameOver();
            this.onToast(`GAME OVER — ${this.score.toLocaleString()}`);
            this.updateStatusCanvas();
          }
        }
      }
    }

    this.syncVisuals();
  }

  idle(dt) {
    // Gentle attract-mode pendulum & light chase when nobody is playing
    if (this.phase === 'attract' || this.phase === 'gameover') {
      this.time += Math.min(dt, 0.05);
      this.syncVisuals();
    }
  }

  syncVisuals() {
    // Ball position
    this.ballMesh.position.set(this.ball.x, this.ball.y, BALL_R + 0.001);
    this.ballMesh.visible = this.phase !== 'bonus' && this.phase !== 'gameover';

    // Flippers
    this.flipperMeshes.L.rotation.z = this.flippers.L.angle;
    this.flipperMeshes.R.rotation.z = this.flippers.R.angle;

    // Swinging target pendulum & hit flash
    const sw = this.swingState();
    this.swingGroup.rotation.z = sw.ang;
    this.targetMat.emissiveIntensity = this.targetHitFlash > 0 ? 1.8 : 0.45;

    // Left spinner blade
    this.spinnerBlade.rotation.x = this.spinnerAngle;

    // Plunger rod retraction (both inner shooter tip and protruding front knob)
    const pullM = this.plungerPull * 0.048;
    this.innerPlunger.position.y = 0.072 - pullM;
    this.frontPlungerGroup.position.z = 0.02 + pullM;

    // Pop bumpers flash & recoil
    for (let i = 0; i < this.bumperMeshes.length; i++) {
      const fl = this.bumperFlash[i];
      this.bumperMeshes[i].glowMat.emissiveIntensity = fl > 0 ? 2.4 : 0.45;
      this.bumperMeshes[i].skirt.position.z = fl > 0 ? 0.009 : 0.004;
    }

    // Kickers, saucers & standups glow feedback
    for (let i = 0; i < 2; i++) {
      this.kickerMeshes[i].ringMat.emissiveIntensity = this.kickerFlash[i] > 0 ? 2.4 : 0.55;
      this.saucerMeshes[i].rimMat.emissiveIntensity = this.saucerFlash[i] > 0 ? 2.6 : this.saucersLit ? 1.45 : 0.25;
      this.standupMeshes[i].mat.emissiveIntensity = this.standupFlash[i] > 0 ? 2.2 : 0.35;
    }

    // Playfield lamps
    const attract = this.phase === 'attract' || this.phase === 'gameover';
    const chase = Math.floor(this.time * 4) % 5;

    for (let i = 0; i < 5; i++) {
      this.setLamp(this.stepLamps[i], attract ? i === chase : i === this.step);
    }
    this.setLamp(this.laneLamps.L, attract ? chase % 2 === 0 : this.laneSide < 0);
    this.setLamp(this.laneLamps.R, attract ? chase % 2 === 1 : this.laneSide > 0);
    this.setLamp(this.extraLamp, attract ? chase === 2 : this.extraLit);
    this.setLamp(this.spinnerLamp, attract ? chase % 2 === 0 : STEPS[this.step].spinner);
    this.setLamp(this.saucerLamps[0], attract ? chase % 2 === 1 : this.saucersLit);
    this.setLamp(this.saucerLamps[1], attract ? chase % 2 === 1 : this.saucersLit);
    this.setLamp(this.doubleLamp, attract ? chase === 3 : this.doubleBonus);
    this.setLamp(this.specialLamps.L, attract ? chase === 0 : this.specialLit && this.laneSide < 0);
    this.setLamp(this.specialLamps.R, attract ? chase === 4 : this.specialLit && this.laneSide > 0);

    for (const L of ['A', 'B', 'C']) {
      this.setLamp(this.letterLamps[L][0], attract ? chase >= 1 : this.letters[L] >= 1);
      this.setLamp(this.letterLamps[L][1], attract ? chase >= 3 : this.letters[L] >= 2);
    }
    for (let i = 0; i < this.bonusLamps.length; i++) {
      const lit = attract ? (i === Math.floor(this.time * 6) % 10) : (i < Math.min(10, this.bonus));
      this.setLamp(this.bonusLamps[i], lit);
    }
  }
}
