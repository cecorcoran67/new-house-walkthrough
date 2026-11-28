import * as THREE from 'three';

// Procedural textures so the project needs no external image assets.
// Every texture is authored for a known world size (metres) so that the
// world-space UVs produced in builder.js tile correctly.

function canvasTexture(size, draw, worldSize) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / worldSize, 1 / worldSize);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Deterministic pseudo-random so the house looks the same on every load.
let seed = 7;
function rnd() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

function noise(ctx, s, amount, alpha = 0.08) {
  for (let i = 0; i < amount; i++) {
    const v = rnd() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${rnd() * alpha})`;
    ctx.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

function woodGrain(ctx, x, y, w, h, base, vertical) {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 26; i++) {
    const dark = rnd() > 0.5;
    ctx.strokeStyle = dark ? `rgba(40,18,6,${0.05 + rnd() * 0.12})` : `rgba(255,205,150,${0.03 + rnd() * 0.07})`;
    ctx.lineWidth = 0.5 + rnd() * 1.5;
    ctx.beginPath();
    if (vertical) {
      const px = x + rnd() * w;
      ctx.moveTo(px, y);
      ctx.bezierCurveTo(px + rnd() * 3 - 1.5, y + h * 0.3, px + rnd() * 3 - 1.5, y + h * 0.7, px + rnd() * 2 - 1, y + h);
    } else {
      const py = y + rnd() * h;
      ctx.moveTo(x, py);
      ctx.bezierCurveTo(x + w * 0.3, py + rnd() * 3 - 1.5, x + w * 0.7, py + rnd() * 3 - 1.5, x + w, py + rnd() * 2 - 1);
    }
    ctx.stroke();
  }
}

const WOOD = ['#8a4f2b', '#93552f', '#7f4725', '#9a5b33', '#874b28'];

// Vertical slat cladding: 16 slats per metre-wide tile with dark shadow gaps.
const slatTex = canvasTexture(512, (ctx, s) => {
  ctx.fillStyle = '#1c0f08';
  ctx.fillRect(0, 0, s, s);
  const n = 16;
  const w = s / n;
  for (let i = 0; i < n; i++) {
    woodGrain(ctx, i * w + 3, 0, w - 6, s, WOOD[i % WOOD.length], true);
    const g = ctx.createLinearGradient(i * w + 3, 0, i * w + w - 3, 0);
    g.addColorStop(0, 'rgba(255,220,180,0.18)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(i * w + 3, 0, w - 6, s);
  }
}, 1);

const plankTex = canvasTexture(512, (ctx, s) => {
  const n = 8;
  const h = s / n;
  for (let i = 0; i < n; i++) {
    woodGrain(ctx, 0, i * h, s, h, ['#5d3520', '#63391f', '#57311d', '#6a3f24'][i % 4], false);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, i * h, s, 2);
  }
}, 1.2);

const panelTex = canvasTexture(512, (ctx, s) => {
  woodGrain(ctx, 0, 0, s, s, '#7a4526', true);
  woodGrain(ctx, 0, 0, s, s, 'rgba(0,0,0,0)', true);
}, 1.6);

const stoneTex = canvasTexture(1024, (ctx, s) => {
  ctx.fillStyle = '#6f6455';
  ctx.fillRect(0, 0, s, s);
  const rows = 22;
  const rh = s / rows;
  const tones = ['#cdbfa6', '#bfae93', '#d8cbb3', '#b3a188', '#c7b79b', '#a99880', '#ded2bd'];
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 80;
    while (x < s) {
      const w = 50 + rnd() * 130;
      const inset = 1 + rnd() * 2;
      ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
      ctx.fillRect(x + inset, r * rh + inset, w - inset * 2, rh - inset * 2);
      const g = ctx.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
      g.addColorStop(0, 'rgba(255,255,255,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0.28)');
      ctx.fillStyle = g;
      ctx.fillRect(x + inset, r * rh + inset, w - inset * 2, rh - inset * 2);
      x += w;
    }
  }
  noise(ctx, s, 9000, 0.12);
}, 2.4);

const concreteTex = canvasTexture(512, (ctx, s) => {
  ctx.fillStyle = '#a9a39a';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 90; i++) {
    const r = 30 + rnd() * 110;
    const x = rnd() * s;
    const y = rnd() * s;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const v = rnd() > 0.5 ? 255 : 60;
    g.addColorStop(0, `rgba(${v},${v},${v},0.07)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  noise(ctx, s, 5000, 0.06);
}, 4);

const pavingTex = canvasTexture(512, (ctx, s) => {
  ctx.fillStyle = '#b9b4ab';
  ctx.fillRect(0, 0, s, s);
  noise(ctx, s, 9000, 0.09);
  ctx.strokeStyle = 'rgba(70,66,60,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, s, s);
}, 3);

const grassTex = canvasTexture(512, (ctx, s) => {
  ctx.fillStyle = '#4f7a34';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 14000; i++) {
    const g = 95 + rnd() * 80;
    ctx.strokeStyle = `rgba(${40 + rnd() * 50},${g},${25 + rnd() * 30},0.5)`;
    const x = rnd() * s;
    const y = rnd() * s;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rnd() * 3 - 1.5, y - 2 - rnd() * 5);
    ctx.stroke();
  }
}, 3);

// Calacatta Gold marble slab: warm ivory stone with layered mineral clouds and delicate charcoal-gold veins.
const marbleTex = canvasTexture(1024, (ctx, s) => {
  ctx.fillStyle = '#f5f2ec';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 48; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 50 + rnd() * 220);
    const warm = rnd() > 0.35;
    g.addColorStop(0, warm
      ? `rgba(${218 + rnd() * 20},${210 + rnd() * 18},${196 + rnd() * 18},${0.10 + rnd() * 0.16})`
      : `rgba(${182 + rnd() * 24},${182 + rnd() * 22},${186 + rnd() * 20},${0.08 + rnd() * 0.14})`);
    g.addColorStop(1, 'rgba(245,242,236,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
  // Primary diagonal mineral veins + soft halo + delicate branching gold/taupe sub-veins
  for (let i = 0; i < 10; i++) {
    let x = rnd() * s;
    let y = -30;
    const pts = [[x, y]];
    while (y < s + 50) {
      x += (rnd() - 0.38) * 115;
      y += 32 + rnd() * 72;
      pts.push([x, y]);
    }
    const drawVein = (width, color) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) {
        const [px, py] = pts[k - 1];
        const [nx, ny] = pts[k];
        ctx.bezierCurveTo(px + (nx - px) * 0.4, py + 18, nx - (nx - px) * 0.3, ny - 18, nx, ny);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    const isGold = i % 3 === 0;
    drawVein(6 + rnd() * 8, isGold ? 'rgba(182,154,114,0.12)' : 'rgba(110,108,104,0.12)');
    drawVein(1.1 + rnd() * 2.6, isGold ? 'rgba(148,118,78,0.34)' : `rgba(${72 + rnd() * 28},${70 + rnd() * 26},${68 + rnd() * 22},${0.32 + rnd() * 0.32})`);
    // Fine hairline offshoot
    if (pts.length > 3) {
      const [bx, by] = pts[Math.floor(pts.length / 2)];
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + (rnd() - 0.5) * 140, by + 60, bx + (rnd() - 0.5) * 210, by + 130);
      ctx.strokeStyle = isGold ? 'rgba(155,126,86,0.22)' : 'rgba(90,88,84,0.24)';
      ctx.lineWidth = 0.8 + rnd() * 1.1;
      ctx.stroke();
    }
  }
  noise(ctx, s, 7000, 0.028);
}, 1.9);

// Subtle warm lime-wash architectural plaster so interior stucco walls read with soft tactile grain.
const plasterTex = canvasTexture(512, (ctx, s) => {
  ctx.fillStyle = '#f2eee7';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 65; i++) {
    const r = 35 + rnd() * 110;
    const x = rnd() * s;
    const y = rnd() * s;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const v = rnd() > 0.5 ? 255 : 210;
    g.addColorStop(0, `rgba(${v},${v - 3},${v - 8},0.07)`);
    g.addColorStop(1, 'rgba(242,238,231,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  noise(ctx, s, 6000, 0.026);
}, 3.6);

const pebbleTex = canvasTexture(512, (ctx, s) => {
  ctx.fillStyle = '#1d1f21';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    const v = 50 + rnd() * 90;
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
    ctx.beginPath();
    ctx.ellipse(rnd() * s, rnd() * s, 6 + rnd() * 10, 4 + rnd() * 7, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}, 1);

const rugTex = canvasTexture(256, (ctx, s) => {
  ctx.fillStyle = '#9b948a';
  ctx.fillRect(0, 0, s, s);
  noise(ctx, s, 14000, 0.16);
}, 0.8);

const std = (o) => new THREE.MeshStandardMaterial(o);

// CC0 scans from Poly Haven. World UVs are in metres, so `metres` is one tile of the scan.
const texLoader = new THREE.TextureLoader();
function pbrTexture(file, metres, srgb) {
  const t = texLoader.load(`${import.meta.env.BASE_URL}textures/${file}`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / metres, 1 / metres);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function pbrMaterial({ name, metres, color = 0xffffff, roughness = 1, metalness = 0, clearcoat = 0, clearcoatRoughness = 0.25, env = 1, normalScale = 1, rotate = 0 }) {
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    map: pbrTexture(`${name}_diff.jpg`, metres, true),
    normalMap: pbrTexture(`${name}_nor.jpg`, metres, false),
    roughnessMap: pbrTexture(`${name}_rough.jpg`, metres, false),
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity: env,
  });
  mat.normalScale.set(normalScale, normalScale);
  if (rotate) {
    for (const t of [mat.map, mat.normalMap, mat.roughnessMap]) {
      t.center.set(0.5, 0.5);
      t.rotation = rotate;
    }
  }
  return mat;
}

export const M = {
  stucco: std({ map: plasterTex, color: 0xf6f3ed, roughness: 0.90 }),
  ceiling: std({ color: 0xf7f4ef, roughness: 0.94 }),
  slat: std({ map: slatTex, roughness: 0.56 }),
  woodPanel: std({ map: panelTex, roughness: 0.48 }),
  walnut: pbrMaterial({ name: 'walnut', metres: 1.15, color: 0x946238, roughness: 0.58, env: 0.62, normalScale: 0.68, rotate: Math.PI / 2 }),
  deck: std({ map: plankTex, roughness: 0.7 }),
  stone: std({ map: stoneTex, roughness: 0.95 }),
  concrete: std({ map: concreteTex, roughness: 0.32, metalness: 0.05 }),
  // Honed slab in the living, kitchen and upper rooms. The scan is matte; soft clearcoat is the architectural polish.
  polished: pbrMaterial({ name: 'floor', metres: 3, color: 0xffe9d6, roughness: 0.32, clearcoat: 0.46, clearcoatRoughness: 0.16, env: 1.32, normalScale: 0.32 }),
  paving: std({ map: pavingTex, roughness: 0.85 }),
  grass: std({ map: grassTex, roughness: 1 }),
  pebble: std({ map: pebbleTex, roughness: 0.9 }),
  rug: pbrMaterial({ name: 'wool', metres: 0.5, color: 0xd8d1c7, roughness: 0.98, env: 0.22, normalScale: 0.55 }),
  frame: std({ color: 0x1b1c1e, roughness: 0.42, metalness: 0.62 }),
  steel: std({ color: 0xc2c5ca, roughness: 0.26, metalness: 0.92 }),
  darkSteel: std({ color: 0x26282c, roughness: 0.44, metalness: 0.72 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0xbfd6dd, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16,
    envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false,
  }),
  frosted: std({ color: 0xe6eef0, roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false }),
  water: new THREE.MeshPhysicalMaterial({ color: 0x3f9db0, roughness: 0.06, transparent: true, opacity: 0.78, envMapIntensity: 1.5 }),
  poolTile: std({ color: 0x8fc4cc, roughness: 0.4 }),
  marble: new THREE.MeshPhysicalMaterial({
    map: marbleTex, color: 0xfffcf8, roughness: 0.12, metalness: 0.04,
    clearcoat: 0.72, clearcoatRoughness: 0.09, envMapIntensity: 1.35,
  }),
  white: std({ color: 0xffffff, roughness: 0.6 }),
  black: std({ color: 0x0c0c0d, roughness: 0.35 }),
  screen: std({ color: 0x050506, roughness: 0.08, metalness: 0.4 }),
  fabricGray: pbrMaterial({ name: 'wool', metres: 0.27, color: 0xd2ced6, roughness: 0.92, env: 0.35, normalScale: 0.7 }),
  fabricCream: pbrMaterial({ name: 'jersey', metres: 0.26, color: 0xfff3e6, roughness: 0.92, env: 0.28, normalScale: 0.6 }),
  fabricWhite: pbrMaterial({ name: 'jersey', metres: 0.26, color: 0xfffaf4, roughness: 0.9, env: 0.25, normalScale: 0.45 }),
  leather: std({ color: 0x5d5f63, roughness: 0.55 }),
  felt: std({ color: 0x1f8a43, roughness: 1 }),
  plant: std({ color: 0x3f7a35, roughness: 0.9 }),
  plantDark: std({ color: 0x2b5a2a, roughness: 0.9 }),
  trunk: std({ color: 0x4a3524, roughness: 1 }),
  ceramic: std({ color: 0xfafafa, roughness: 0.15 }),
  chrome: std({ color: 0xe8e8e8, roughness: 0.12, metalness: 1 }),
  glow: std({ color: 0xfff1d6, emissive: 0xffc98a, emissiveIntensity: 2.4 }),
  glowSoft: std({ color: 0xfff1d6, emissive: 0xffb873, emissiveIntensity: 1.2 }),
  fire: std({ color: 0xff8a2b, emissive: 0xff6a12, emissiveIntensity: 3 }),
  curtain: std({ color: 0xf4f1ea, roughness: 1, side: THREE.DoubleSide }),
};

export function colorMat(color, roughness = 0.6, metalness = 0) {
  return std({ color, roughness, metalness });
}

// Small helper for text/artwork on a canvas (badges, plates, paintings).
export function drawnMaterial(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return std({ map: t, roughness: 0.5, transparent: !!opts.transparent, ...opts.material });
}
