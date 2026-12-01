import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { colorMat, drawnMaterial } from './materials.js';
import { addObb, pointInPolygon } from './obstacles.js';
import { H } from './house.js';

// Drive-through Advent Village in the heart of Los Reyes Condominio, connecting
// Avenida de los Claveles (west) to Avenida de los Geranios (east) around a towering
// tree plaza lined with 24 richly detailed numbered Advent houses (timber, brick,
// plaster & stone), glowing paned windows, light arches, sleigh & reindeer, snowmen,
// candy canes, and falling snow.
// Visual craft inspired by https://threejsassets.com/advent (their pack GLBs are
// evaluation-only / not redistributable — this village is original procedural Three.js).

const G = H.grade;

export const VILLAGE = {
  cx: 38,
  cz: 224,
  westGate: { x: -17, z: 224 },
  eastGate: { x: 93, z: 224 },
  ringR: 18.5,
};

// Octagonal snow-blanketed park inset cleanly from Avenida de los Claveles & Avenida de los Geranios
const VILLAGE_POLY = [
  [-16, 174],
  [92, 174],
  [101, 194],
  [101, 248],
  [84, 274],
  [-4, 274],
  [-22, 238],
  [-24, 208],
];

export function christmasPrecinct() {
  return { kind: 'snow', pts: VILLAGE_POLY };
}

/** Drive-through roadway entries appended to ROADS (w = 5.8 < 6 so traffic bots stay out). */
export function christmasRoads() {
  const { cx, cz, ringR } = VILLAGE;
  const ring = [];
  const N = 24;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    ring.push([+(cx + Math.cos(a) * ringR).toFixed(2), +(cz + Math.sin(a) * ringR).toFixed(2)]);
  }
  return [
    { name: 'Advent Village', w: 5.8, pts: [[-35, cz], [-17, cz], [2, cz], [cx - ringR, cz]] },
    { name: 'Advent Village', w: 5.8, pts: ring },
    { name: 'Advent Village', w: 5.8, pts: [[cx + ringR, cz], [74, cz], [93, cz], [112, cz]] },
  ];
}

/** True whenever (x, z) is inside the Advent Village park or passing through its entrance gateways. */
export function inChristmasVillage(x, z) {
  if (x < -34 || x > 110 || z < 170 || z > 278) return false;
  if (Math.abs(z - VILLAGE.cz) < 7.5 && x >= -28 && x <= 104) return true;
  return pointInPolygon(x, z, VILLAGE_POLY);
}

// ---- Geometry batching helper (keeps the whole village to a tiny draw-call budget) --------
function makeBatcher() {
  const buckets = new Map();
  const add = (geo, mat, cast = true) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const n = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    const key = mat;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { mat, geos: [], cast }));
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

// ---- Festive & Architectural Materials ----------------------------------------------------
function makeBrickWallMat(hex = 0x8a3a2e) {
  const c = new THREE.Color(hex);
  const r0 = Math.round(c.r * 255);
  const g0 = Math.round(c.g * 255);
  const b0 = Math.round(c.b * 255);
  const clampC = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cfc6b8';
    ctx.fillRect(0, 0, w, h);
    const rows = 14;
    const cols = 8;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        const y = r * rh;
        const v = ((r * 17 + c * 11) % 17) - 8;
        ctx.fillStyle = `rgb(${clampC(r0 + v)},${clampC(g0 + v * 0.6)},${clampC(b0 + v * 0.45)})`;
        ctx.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 3);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 2, y + 2, cw - 5, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(x + 2, y + rh - 3.5, cw - 5, 2);
      }
    }
  }, { material: { roughness: 0.92 } });
}

function makePlasterWallMat(hex = 0xe8dcc8) {
  const c = new THREE.Color(hex);
  const r0 = Math.round(c.r * 255);
  const g0 = Math.round(c.g * 255);
  const b0 = Math.round(c.b * 255);
  const clampC = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const px = (i * 91) % w;
      const py = (i * 151) % h;
      const v = ((i * 13) % 18) - 9;
      ctx.fillStyle = `rgba(${clampC(r0 + v)},${clampC(g0 + v)},${clampC(b0 + v)},0.22)`;
      ctx.fillRect(px, py, 5, 4);
    }
    // Soft hairline cracks
    ctx.strokeStyle = 'rgba(90,70,50,0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 53) % w, (i * 97) % h);
      ctx.lineTo(((i * 53) + 40) % w, ((i * 97) + 28) % h);
      ctx.stroke();
    }
  }, { material: { roughness: 0.9 } });
}

function makeDoorNumberMat(n) {
  const mat = drawnMaterial(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#7f141b';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#efc24d';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = '#efc24d';
    ctx.font = 'bold 58px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), w / 2, h / 2 + 3);
  }, {
    material: {
      roughness: 0.45,
      metalness: 0.15,
      emissive: new THREE.Color(0x3a1014),
      emissiveIntensity: 0.4,
    },
  });
  mat.map.wrapS = mat.map.wrapT = THREE.ClampToEdgeWrapping;
  mat.map.repeat.set(1, 1);
  return mat;
}

function makePlankWallMat(hex) {
  const c = new THREE.Color(hex);
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  const clampC = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const mat = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, 0, w, h);
    const rows = 10;
    const rh = h / rows;
    for (let i = 0; i < rows; i++) {
      const y = i * rh;
      const shade = ((i * 37) % 15) - 7;
      const grad = ctx.createLinearGradient(0, y, 0, y + rh);
      grad.addColorStop(0, `rgb(${clampC(r + shade + 10)},${clampC(g + shade + 8)},${clampC(b + shade + 6)})`);
      grad.addColorStop(0.75, `rgb(${clampC(r + shade)},${clampC(g + shade)},${clampC(b + shade)})`);
      grad.addColorStop(1, `rgb(${clampC(r - 36)},${clampC(g - 32)},${clampC(b - 28)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, w, rh);
      // Subtle wood grain lines
      ctx.strokeStyle = `rgba(0,0,0,0.08)`;
      ctx.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(0, y + (k + 0.5) * (rh / 3.2));
        ctx.lineTo(w, y + (k + 0.5) * (rh / 3.2) + ((i + k) % 2 ? 1.2 : -1.2));
        ctx.stroke();
      }
      // Plank seam shadow
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(0, y + rh - 2, w, 2);
      // Vertical butt joint
      const jx = ((i * 97 + 41) % 210) + 22;
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(jx, y, 2, rh);
    }
  }, { material: { roughness: 0.84 } });
  mat.map.repeat.set(1.5, 1.2);
  return mat;
}

function makeShopWindowMat(variant = 0) {
  const mat = drawnMaterial(256, 160, (ctx, w, h) => {
    // Warm golden candlelit shop interior backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.52, 12, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#fff4cf');
    bg.addColorStop(0.45, '#f6c367');
    bg.addColorStop(0.85, '#c46c2b');
    bg.addColorStop(1, '#7a3714');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Warm interior shelf & silhouettes (mini Christmas tree, gifts, mugs, wreaths)
    ctx.fillStyle = 'rgba(110, 48, 18, 0.55)';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    // Mini glowing tree inside window
    const tx = variant % 2 === 0 ? w * 0.26 : w * 0.74;
    ctx.fillStyle = '#1f5a32';
    for (let t = 0; t < 3; t++) {
      ctx.beginPath();
      ctx.moveTo(tx, h * (0.24 + t * 0.14));
      ctx.lineTo(tx - (22 + t * 8), h * (0.46 + t * 0.14));
      ctx.lineTo(tx + (22 + t * 8), h * (0.46 + t * 0.14));
      ctx.closePath();
      ctx.fill();
    }
    // Twinkling dots inside window
    const dotColors = ['#fff7c0', '#ff5959', '#6ef28b', '#ffd34d'];
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = dotColors[i % dotColors.length];
      ctx.beginPath();
      ctx.arc(tx + Math.sin(i * 2.1) * 20, h * 0.32 + (i % 5) * 14, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shop displays (gifts / cocoa mugs / jars on counter)
    const gx = variant % 2 === 0 ? w * 0.6 : w * 0.22;
    const cols = ['#b81d24', '#1d6b38', '#255299', '#d89f2e'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = cols[(i + variant) % cols.length];
      ctx.fillRect(gx + i * 22, h * 0.58 - (i % 2) * 8, 16, 22 + (i % 2) * 8);
      ctx.fillStyle = '#ffe285';
      ctx.fillRect(gx + i * 22 + 6, h * 0.58 - (i % 2) * 8, 4, 22 + (i % 2) * 8);
    }

    // Soft frosted snow corners on each glass pane
    const frost = (cx, cy, rad) => {
      const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      fg.addColorStop(0, 'rgba(248, 252, 255, 0.85)');
      fg.addColorStop(1, 'rgba(248, 252, 255, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    };
    frost(0, h, 38);
    frost(w, h, 38);
    frost(w * 0.5, h, 24);
    frost(0, 0, 22);
    frost(w, 0, 22);

    // Crisp wooden window muntin grid & frame border
    ctx.strokeStyle = '#3d2415';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.lineWidth = 5;
    for (const x of [w / 3, (w * 2) / 3]) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, h * 0.48); ctx.lineTo(w, h * 0.48); ctx.stroke();
  }, {
    material: {
      emissive: new THREE.Color(0xffb854),
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.1,
    },
  });
  mat.emissiveMap = mat.map;
  mat.map.wrapS = mat.map.wrapT = THREE.ClampToEdgeWrapping;
  mat.map.repeat.set(1, 1);
  return mat;
}

function makeMaterials() {
  const snow = colorMat(0xf4f7fb, 0.92);
  const icicle = new THREE.MeshStandardMaterial({
    color: 0xdff2ff, roughness: 0.14, metalness: 0.15, transparent: true, opacity: 0.86,
  });
  const pine = colorMat(0x1b4d2e, 0.88);
  const pineDark = colorMat(0x133821, 0.9);
  const wood = colorMat(0x6b4428, 0.86);
  const woodDark = colorMat(0x412716, 0.88);
  const red = colorMat(0xb81d24, 0.55);
  const redVelvet = colorMat(0x9b111e, 0.72);
  const green = colorMat(0x1e6b3a, 0.6);
  const gold = colorMat(0xe5b842, 0.25, 0.78);
  const blue = colorMat(0x214f9a, 0.35, 0.55);
  const cream = colorMat(0xf5ead6, 0.82);
  const iron = colorMat(0x232629, 0.45, 0.65);
  const carrot = colorMat(0xe86c1c, 0.75);
  const coal = colorMat(0x1a1a1d, 0.85);
  const reindeerFur = colorMat(0x7c5335, 0.88);
  const antler = colorMat(0xcfbda3, 0.82);
  const terra = colorMat(0x9c4c34, 0.85);

  // Hand-laid alpine cobblestone & river-stone masonry texture
  const stone = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5e5851'; // warm mortar
    ctx.fillRect(0, 0, w, h);
    const palette = ['#8f877d', '#7b7369', '#a39a8e', '#847d75', '#6e6861', '#978d80'];
    const rows = 8;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -22;
      let idx = r * 7;
      while (x < w) {
        const sw = 34 + ((idx * 19) % 28);
        ctx.fillStyle = palette[idx % palette.length];
        ctx.beginPath();
        ctx.roundRect(x + 2, r * rh + 2, sw - 4, rh - 4, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(x + 4, r * rh + 3, sw - 8, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(x + 4, (r + 1) * rh - 5, sw - 8, 3);
        x += sw;
        idx++;
      }
    }
  }, { material: { roughness: 0.92 } });
  stone.map.repeat.set(2, 1.5);

  // Scalloped alpine cedar roof shingles
  const shingle = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3d281c';
    ctx.fillRect(0, 0, w, h);
    const rows = 10;
    const cols = 8;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + (r % 2 ? cw * 0.5 : 0);
        const y = r * rh;
        const v = ((r * 13 + c * 7) % 14) - 7;
        ctx.fillStyle = `rgb(${76 + v},${50 + v},${36 + v})`;
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, cw - 2, rh + 2, [0, 0, 8, 8]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.42)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }, { material: { roughness: 0.88 } });
  shingle.map.repeat.set(2.2, 1.8);

  // Warm cream Bavarian plaster (for half-timbered upper stories & gables)
  const fachwerk = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#efe5d1';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const px = (i * 73) % w;
      const py = (i * 137) % h;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.14)' : 'rgba(130,110,85,0.08)';
      ctx.fillRect(px, py, 6, 4);
    }
  }, { material: { roughness: 0.9 } });

  // Paneled alpine oak door with wrought-iron strap hinges & brass knob
  const doorMat = drawnMaterial(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4e2e19';
    ctx.fillRect(0, 0, w, h);
    // Recessed panels
    ctx.fillStyle = '#3b2111';
    ctx.fillRect(16, 18, w - 32, 96);
    ctx.fillRect(16, 132, w - 32, 102);
    ctx.strokeStyle = '#6e4528';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 20, w - 36, 92);
    ctx.strokeRect(18, 134, w - 36, 98);
    // Vertical plank grooves
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    for (const x of [42, 64, 86]) {
      ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x, 232); ctx.stroke();
    }
    // Wrought-iron hinge straps
    ctx.fillStyle = '#1e2024';
    ctx.fillRect(4, 42, 46, 10);
    ctx.fillRect(4, 188, 46, 10);
    // Brass knob
    ctx.fillStyle = '#e8bd4b';
    ctx.beginPath(); ctx.arc(w - 22, 130, 7, 0, Math.PI * 2); ctx.fill();
  }, { material: { roughness: 0.7 } });
  doorMat.map.wrapS = doorMat.map.wrapT = THREE.ClampToEdgeWrapping;
  doorMat.map.repeat.set(1, 1);

  // Glowing materials (animated gently in update())
  const warmGlow = new THREE.MeshStandardMaterial({
    color: 0xfff2c2, emissive: new THREE.Color(0xffc857), emissiveIntensity: 1.9, roughness: 0.25,
  });
  const winGlow = new THREE.MeshStandardMaterial({
    color: 0xffdf99, emissive: new THREE.Color(0xffb54c), emissiveIntensity: 1.35, roughness: 0.2,
  });
  const shopWindows = [makeShopWindowMat(0), makeShopWindowMat(1), makeShopWindowMat(2)];
  const bulbRed = new THREE.MeshStandardMaterial({
    color: 0xff5a5f, emissive: new THREE.Color(0xff2a36), emissiveIntensity: 2.1, roughness: 0.2,
  });
  const bulbGreen = new THREE.MeshStandardMaterial({
    color: 0x4be37a, emissive: new THREE.Color(0x1fd15a), emissiveIntensity: 1.9, roughness: 0.2,
  });
  const bulbBlue = new THREE.MeshStandardMaterial({
    color: 0x6ac8ff, emissive: new THREE.Color(0x2fa4ff), emissiveIntensity: 1.9, roughness: 0.2,
  });
  const starGold = new THREE.MeshStandardMaterial({
    color: 0xffe478, emissive: new THREE.Color(0xffbf26), emissiveIntensity: 2.2, roughness: 0.2, metalness: 0.5,
  });

  // Candy cane red/white spiral stripe texture
  const candy = drawnMaterial(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#faf8f4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c81d25';
    for (let y = -h; y < h * 2; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + 36);
      ctx.lineTo(w, y + 54);
      ctx.lineTo(0, y + 18);
      ctx.closePath();
      ctx.fill();
    }
  }, { material: { roughness: 0.32 } });

  // Red & white scalloped market awning
  const awning = drawnMaterial(256, 128, (ctx, w, h) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#b91c24' : '#f7f2e8';
      ctx.fillRect((i * w) / n, 0, w / n + 1, h);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, h - 14, w, 14);
  }, { material: { roughness: 0.78 } });

  const ornamentMats = [
    colorMat(0xc91e27, 0.18, 0.72),
    gold,
    colorMat(0x1f8a4c, 0.2, 0.7),
    colorMat(0x2862b8, 0.2, 0.7),
    colorMat(0xd9d9e0, 0.16, 0.85),
  ];

  const brick = makeBrickWallMat(0x8a3a2e);
  brick.map.repeat.set(2.4, 2.1);
  const brickDark = makeBrickWallMat(0x6a2e28);
  brickDark.map.repeat.set(2.4, 2.1);
  const plasterIvory = makePlasterWallMat(0xefe5d1);
  plasterIvory.map.repeat.set(1.6, 1.6);
  const plasterRose = makePlasterWallMat(0xe2c4b4);
  plasterRose.map.repeat.set(1.6, 1.6);

  // Polished rink ice + steel rails for the Advent Express
  const ice = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d8eef8';
    ctx.fillRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.45, 'rgba(180,220,240,0.2)');
    grad.addColorStop(1, 'rgba(120,170,210,0.35)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 47) % w, 0);
      ctx.lineTo(((i * 47) + 80) % w, h);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(90,130,160,0.18)';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.ellipse(40 + (i * 53) % w, 30 + (i * 71) % h, 28, 10, (i * 0.4), 0, Math.PI * 2);
      ctx.stroke();
    }
  }, { material: { roughness: 0.12, metalness: 0.55, envMapIntensity: 1.2 } });
  ice.map.repeat.set(3.2, 2.4);

  const railSteel = colorMat(0x8a939e, 0.28, 0.85);
  const sleeper = colorMat(0x4a321c, 0.88);
  const locoRed = colorMat(0x8f1e24, 0.45, 0.22);
  const locoBlack = colorMat(0x1a1c20, 0.42, 0.45);
  const cabooseRed = colorMat(0xb0282f, 0.52, 0.12);
  const brass = colorMat(0xd4a84b, 0.22, 0.92);
  const steelBright = colorMat(0xb8c0c8, 0.18, 0.9);
  const hubRed = colorMat(0xa01820, 0.4, 0.25);
  const ballast = drawnMaterial(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#6a6258';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const gx = (i * 37) % w;
      const gy = (i * 53) % h;
      const shade = 70 + ((i * 17) % 90);
      ctx.fillStyle = `rgb(${shade},${shade - 8},${shade - 18})`;
      ctx.fillRect(gx, gy, 2 + (i % 3), 2 + ((i * 3) % 3));
    }
    // Soft snow dusting
    ctx.fillStyle = 'rgba(245,248,252,0.22)';
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.arc((i * 61) % w, (i * 89) % h, 3 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
  }, { material: { roughness: 0.95, metalness: 0.05 } });
  ballast.map.repeat.set(4, 1.2);

  const coachPanel = drawnMaterial(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f0e2c8';
    ctx.fillRect(0, 0, w, h);
    // Canvas/panel seams
    for (let i = 0; i < 8; i++) {
      const y = (i / 8) * h;
      const shade = i % 2 === 0 ? 'rgba(180,150,110,0.35)' : 'rgba(255,248,230,0.25)';
      ctx.fillStyle = shade;
      ctx.fillRect(0, y, w, h / 8);
      ctx.fillStyle = 'rgba(90,60,30,0.28)';
      ctx.fillRect(0, y + h / 8 - 2, w, 2);
    }
    for (let x = 0; x < w; x += 42) {
      ctx.fillStyle = 'rgba(70,45,20,0.22)';
      ctx.fillRect(x, 0, 2, h);
    }
    // Gold pinstripe
    ctx.strokeStyle = '#d4a84b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w, h * 0.72);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.lineTo(w, h * 0.78);
    ctx.stroke();
  }, { material: { roughness: 0.78 } });
  coachPanel.map.repeat.set(2.2, 1.1);

  const tenderLetter = drawnMaterial(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#1c1e22';
    ctx.fillRect(0, 0, w, h);
    // Canvas weave hint
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < h; y += 4) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    // Gold pinstripes
    ctx.strokeStyle = '#e0b34a';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = '#f0c552';
    ctx.font = 'bold 42px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ADVENT EXPRESS', w / 2, h / 2 - 6);
    ctx.font = '22px Georgia, serif';
    ctx.fillStyle = '#c9a27a';
    ctx.fillText('NORTH LAWN LINE', w / 2, h / 2 + 36);
  }, { material: { roughness: 0.55, metalness: 0.15 } });
  tenderLetter.map.wrapS = tenderLetter.map.wrapT = THREE.ClampToEdgeWrapping;

  const coalHeap = drawnMaterial(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#121214';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      const shade = 18 + ((i * 19) % 55);
      ctx.fillStyle = `rgb(${shade},${shade},${shade + 4})`;
      ctx.beginPath();
      ctx.arc((i * 47) % w, (i * 73) % h, 2 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
  }, { material: { roughness: 0.95 } });

  const boilerBand = colorMat(0xc9a24a, 0.2, 0.95);

  return {
    snow, icicle, pine, pineDark, wood, woodDark, red, redVelvet, green, gold, blue, cream, stone,
    shingle, fachwerk, doorMat, iron, carrot, coal, reindeerFur, antler, terra,
    brick, brickDark, plasterIvory, plasterRose,
    ice, railSteel, sleeper, locoRed, locoBlack, cabooseRed,
    brass, steelBright, hubRed, ballast, coachPanel, tenderLetter, coalHeap, boilerBand,
    warmGlow, winGlow, shopWindows, bulbRed, bulbGreen, bulbBlue, starGold,
    candy, awning, ornamentMats,
    twinkle: [warmGlow, bulbRed, bulbGreen, bulbBlue],
  };
}

function makeSignMat(title, subtitle, bg = '#7d151b', border = '#e5b842') {
  const mat = drawnMaterial(512, 160, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.fillStyle = '#fff6de';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Auto-fit title font size cleanly inside the gilded frame
    let size = 40;
    do {
      ctx.font = `700 ${size}px Georgia, "Times New Roman", serif`;
      if (ctx.measureText(title).width <= w - 68) break;
      size -= 2;
    } while (size > 22);
    ctx.fillText(title, w / 2, subtitle ? h * 0.42 : h * 0.52);
    if (subtitle) {
      ctx.fillStyle = '#f2d388';
      ctx.font = '600 21px system-ui, sans-serif';
      ctx.fillText(subtitle, w / 2, h * 0.75);
    }
  }, { material: { roughness: 0.45 } });
  mat.map.wrapS = mat.map.wrapT = THREE.ClampToEdgeWrapping;
  mat.map.repeat.set(1, 1);
  return mat;
}

// ---- Architectural & Festive Pieces -------------------------------------------------------

function addArchway(parent, batch, mats, x, z, facingSign) {
  const halfSpan = 4.4; // clear 7.6 m driving corridor between pillars
  const pillarH = 5.7;
  const beamY = 5.65;

  for (const side of [-1, 1]) {
    const pz = z + side * halfSpan;
    // Stone plinth + crimson timber column + gold collar + snow cap
    batch.add(placed(new THREE.BoxGeometry(1.15, 0.9, 1.15), x, G + 0.45, pz), mats.stone);
    batch.add(placed(new THREE.BoxGeometry(0.74, pillarH, 0.74), x, G + pillarH / 2 + 0.2, pz), mats.red);
    batch.add(placed(new THREE.BoxGeometry(0.92, 0.24, 0.92), x, G + 1.0, pz), mats.gold);
    batch.add(placed(new THREE.BoxGeometry(0.92, 0.24, 0.92), x, G + pillarH + 0.15, pz), mats.gold);
    batch.add(placed(new THREE.ConeGeometry(0.65, 0.65, 4), x, G + pillarH + 0.6, pz, Math.PI / 4), mats.snow);
    // Glowing golden finial sphere
    batch.add(placed(new THREE.SphereGeometry(0.24, 10, 8), x, G + pillarH + 1.05, pz), mats.warmGlow, false);
    // Pine wreath on pillar face
    batch.add(placed(new THREE.TorusGeometry(0.42, 0.12, 8, 16), x + facingSign * 0.4, G + 3.2, pz, Math.PI / 2), mats.pine);
    batch.add(placed(new THREE.BoxGeometry(0.14, 0.24, 0.24), x + facingSign * 0.46, G + 2.8, pz), mats.redVelvet);
    // Collider strictly on the pillar outside the road
    addObb(x, pz, 0.62, 0.62, 0, G, G + pillarH);
  }

  // Overhead crossbeam + pitched snow roof cap
  const span = halfSpan * 2 + 1.2;
  batch.add(placed(new THREE.BoxGeometry(0.85, 0.55, span), x, G + beamY, z), mats.woodDark);
  batch.add(placed(new THREE.BoxGeometry(1.05, 0.22, span + 0.3), x, G + beamY + 0.38, z), mats.snow);
  // Decorative pine garland swag & glowing bulbs beneath beam
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const gz = z - halfSpan + t * halfSpan * 2;
    const sag = Math.sin(t * Math.PI) * 0.55;
    batch.add(placed(new THREE.SphereGeometry(0.18, 7, 6), x, G + beamY - 0.35 - sag, gz), mats.pine, false);
    const bMat = mats.twinkle[i % mats.twinkle.length];
    batch.add(placed(new THREE.SphereGeometry(0.1, 7, 6), x + 0.36, G + beamY - 0.45 - sag, gz), bMat, false);
    batch.add(placed(new THREE.SphereGeometry(0.1, 7, 6), x - 0.36, G + beamY - 0.45 - sag, gz), bMat, false);
  }

  // Double-sided Welcome Banner Signboard facing both incoming & outgoing drivers
  const signMat = makeSignMat('★ ADVENT VILLAGE ★', 'LOS REYES · 24 DOORS', '#7f141b', '#efc24d');
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 6.2), [
    signMat, signMat, mats.gold, mats.gold, mats.gold, mats.gold,
  ]);
  board.position.set(x, G + beamY + 0.95, z);
  board.castShadow = true;
  parent.add(board);
}

function addLightArch(batch, mats, x, z, halfSpan = 4.3, apex = 5.4, phase = 0) {
  // Slender dark-iron posts outside road verge + glowing catenary arch overhead
  for (const side of [-1, 1]) {
    const pz = z + side * halfSpan;
    batch.add(placed(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 8), x, G + 1.8, pz), mats.iron);
  }
  const segs = 14;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pz = z - halfSpan + t * halfSpan * 2;
    const py = G + 3.55 + Math.sin(t * Math.PI) * (apex - 3.55);
    const bMat = mats.twinkle[(i + phase) % mats.twinkle.length];
    batch.add(placed(new THREE.SphereGeometry(0.11, 7, 6), x, py, pz), bMat, false);
    if (i < segs) {
      const t2 = (i + 1) / segs;
      const pz2 = z - halfSpan + t2 * halfSpan * 2;
      const py2 = G + 3.55 + Math.sin(t2 * Math.PI) * (apex - 3.55);
      const len = Math.hypot(pz2 - pz, py2 - py);
      const ang = Math.atan2(py2 - py, pz2 - pz);
      batch.add(placed(new THREE.CylinderGeometry(0.025, 0.025, len, 5), x, (py + py2) / 2, (pz + pz2) / 2, 0, Math.PI / 2 - ang, 0), mats.iron, false);
    }
  }
}

function addCandyCane(batch, mats, x, z, ry = 0, scale = 1) {
  const h = 2.1 * scale;
  const r = 0.1 * scale;
  const hookR = 0.34 * scale;
  batch.add(placed(new THREE.CylinderGeometry(r, r, h, 12), x, G + h / 2, z, ry), mats.candy);
  // Smooth continuous semicircular hook + end cap
  const hook = new THREE.TorusGeometry(hookR, r, 10, 18, Math.PI);
  hook.translate(hookR, h, 0);
  hook.rotateY(ry);
  hook.translate(x, G, z);
  batch.add(hook, mats.candy);
  const tipX = x + Math.cos(ry) * (hookR * 2);
  const tipZ = z - Math.sin(ry) * (hookR * 2);
  batch.add(placed(new THREE.SphereGeometry(r, 8, 8), tipX, G + h, tipZ), mats.candy);
}

function addLantern(batch, mats, x, z) {
  batch.add(placed(new THREE.CylinderGeometry(0.12, 0.18, 0.45, 8), x, G + 0.225, z), mats.iron);
  batch.add(placed(new THREE.CylinderGeometry(0.055, 0.08, 3.1, 8), x, G + 1.85, z), mats.iron);
  batch.add(placed(new THREE.CylinderGeometry(0.24, 0.16, 0.44, 6), x, G + 3.58, z), mats.warmGlow, false);
  batch.add(placed(new THREE.ConeGeometry(0.32, 0.26, 6), x, G + 3.92, z), mats.iron);
  batch.add(placed(new THREE.ConeGeometry(0.28, 0.12, 6), x, G + 4.02, z), mats.snow);
  // Tiny festive ribbon & pine sprig halfway up
  batch.add(placed(new THREE.TorusGeometry(0.14, 0.05, 6, 10), x, G + 2.75, z, 0, Math.PI / 2), mats.pine);
  batch.add(placed(new THREE.BoxGeometry(0.14, 0.14, 0.14), x, G + 2.6, z), mats.red);
}

function createSnowman(parent, mats, x, z, ry = 0, scale = 1, idx = 0) {
  const s = scale;
  const root = new THREE.Group();
  root.position.set(x, G, z);
  root.rotation.y = ry;
  parent.add(root);

  const mk = (geo, mat, px, py, pz, rx = 0, ry2 = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    if (rx) m.rotation.x = rx;
    if (ry2) m.rotation.y = ry2;
    if (rz) m.rotation.z = rz;
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  // Lower base snowball stays planted on the ground
  root.add(mk(new THREE.SphereGeometry(0.68 * s, 12, 10), mats.snow, 0, 0.56 * s, 0));

  // Upper torso & head group rotates smoothly to track cars driving by!
  const torso = new THREE.Group();
  root.add(torso);
  torso.add(mk(new THREE.SphereGeometry(0.5 * s, 12, 10), mats.snow, 0, 1.44 * s, 0));
  torso.add(mk(new THREE.SphereGeometry(0.35 * s, 12, 10), mats.snow, 0, 2.12 * s, 0));
  // Scarf
  torso.add(mk(new THREE.TorusGeometry(0.35 * s, 0.09 * s, 7, 14), mats.redVelvet, 0, 1.84 * s, 0, Math.PI / 2));
  torso.add(mk(new THREE.BoxGeometry(0.14 * s, 0.46 * s, 0.08 * s), mats.redVelvet, 0.26 * s, 1.6 * s, 0.26 * s));
  // Top hat
  torso.add(mk(new THREE.CylinderGeometry(0.42 * s, 0.42 * s, 0.06 * s, 12), mats.coal, 0, 2.42 * s, 0));
  torso.add(mk(new THREE.CylinderGeometry(0.27 * s, 0.25 * s, 0.46 * s, 12), mats.coal, 0, 2.66 * s, 0));
  torso.add(mk(new THREE.CylinderGeometry(0.275 * s, 0.275 * s, 0.09 * s, 12), mats.red, 0, 2.49 * s, 0));
  // Carrot nose & coal eyes/buttons (front is +z)
  torso.add(mk(new THREE.ConeGeometry(0.06 * s, 0.34 * s, 7), mats.carrot, 0, 2.12 * s, 0.44 * s, Math.PI / 2));
  for (const ex of [-0.12 * s, 0.12 * s]) {
    torso.add(mk(new THREE.SphereGeometry(0.042 * s, 6, 6), mats.coal, ex, 2.2 * s, 0.31 * s));
  }
  for (const by of [1.28 * s, 1.5 * s, 1.68 * s]) {
    torso.add(mk(new THREE.SphereGeometry(0.045 * s, 6, 6), mats.coal, 0, by, 0.48 * s));
  }
  // Left stick arm (static cheerful wave)
  torso.add(mk(new THREE.CylinderGeometry(0.03 * s, 0.035 * s, 0.85 * s, 6), mats.woodDark, -0.62 * s, 1.62 * s, 0, 0, 0, 1.05));

  // Right throwing stick-arm pivot + visible snowball held in hand during wind-up!
  const throwArm = new THREE.Group();
  throwArm.position.set(0.44 * s, 1.62 * s, 0.04 * s);
  torso.add(throwArm);
  const stick = mk(new THREE.CylinderGeometry(0.03 * s, 0.035 * s, 0.85 * s, 6), mats.woodDark, 0.32 * s, 0.18 * s, 0.12 * s, 0.25, 0, -1.0);
  throwArm.add(stick);
  const heldBall = mk(new THREE.SphereGeometry(0.15 * s, 8, 7), mats.snow, 0.68 * s, 0.42 * s, 0.24 * s);
  heldBall.visible = false;
  throwArm.add(heldBall);

  return {
    root,
    torso,
    throwArm,
    heldBall,
    x,
    z,
    s,
    baseYaw: ry,
    cooldown: 0.55 + (idx % 5) * 0.35,
    windup: 0, // >0 while winding up before release
    follow: 0, // >0 while following through after throw
    aimPos: new THREE.Vector3(),
  };
}

function addGiftBox(batch, mats, x, z, w, h, d, ry, boxMat, ribbonMat) {
  batch.add(placed(new THREE.BoxGeometry(w, h, d), x, G + h / 2, z, ry), boxMat);
  batch.add(placed(new THREE.BoxGeometry(w + 0.05, h + 0.04, d * 0.18), x, G + h / 2, z, ry), ribbonMat);
  batch.add(placed(new THREE.BoxGeometry(w * 0.18, h + 0.04, d + 0.05), x, G + h / 2, z, ry), ribbonMat);
  batch.add(placed(new THREE.TorusGeometry(Math.min(w, d) * 0.18, 0.05, 6, 10), x, G + h + 0.09, z, ry), ribbonMat);
}

function addSnowPine(batch, mats, x, z, height = 7.5, rnd = Math.random) {
  const trunkH = height * 0.22;
  batch.add(placed(new THREE.CylinderGeometry(height * 0.025, height * 0.045, trunkH, 7), x, G + trunkH / 2, z), mats.woodDark);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const tierH = height * (0.34 - f * 0.09);
    const tierR = height * (0.29 - f * 0.16);
    const ty = G + trunkH + height * (0.14 + f * 0.54);
    const rot = rnd() * Math.PI;
    batch.add(placed(new THREE.ConeGeometry(tierR, tierH, 8), x, ty, z, rot), i % 2 === 0 ? mats.pine : mats.pineDark);
    // Frosted snow cap perched on upper half of each bough cone
    batch.add(placed(new THREE.ConeGeometry(tierR * 0.72, tierH * 0.58, 8), x, ty + tierH * 0.23, z, rot), mats.snow);
  }
}

function addCenterpieceTree(parent, batch, mats) {
  const { cx, cz } = VILLAGE;
  // Raised festive cobblestone & snow-rimmed plaza island (radius 12.6 m inside the 18.5 m ring)
  batch.add(placed(new THREE.CylinderGeometry(12.6, 12.9, 0.24, 36), cx, G + 0.12, cz), mats.stone);
  batch.add(placed(new THREE.CylinderGeometry(12.2, 12.3, 0.28, 36), cx, G + 0.14, cz), mats.snow);
  // Inner planter curb around the grand tree
  batch.add(placed(new THREE.CylinderGeometry(4.6, 4.9, 0.55, 16), cx, G + 0.275, cz), mats.red);
  batch.add(placed(new THREE.CylinderGeometry(4.3, 4.5, 0.62, 16), cx, G + 0.31, cz), mats.snow);
  // Central collider for the plaza island so vehicles drive cleanly around the roundabout
  addObb(cx, cz, 9.2, 9.2, 0, G, G + 6);
  addObb(cx, cz, 9.2, 9.2, Math.PI / 4, G, G + 6);

  // Towering 15.5 m tiered Christmas tree
  batch.add(placed(new THREE.CylinderGeometry(0.45, 0.65, 2.2, 10), cx, G + 1.5, cz), mats.woodDark);
  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const tierR = 4.65 * (1 - f * 0.78) + 0.45;
    const tierH = 3.2 - f * 1.25;
    const ty = G + 2.8 + f * 11.2;
    batch.add(placed(new THREE.ConeGeometry(tierR, tierH, 14), cx, ty, cz, i * 0.45), i % 2 === 0 ? mats.pine : mats.pineDark);
    // Snow frosting tips on each bough tier
    batch.add(placed(new THREE.ConeGeometry(tierR * 0.68, tierH * 0.48, 14), cx, ty + tierH * 0.27, cz, i * 0.45), mats.snow);
  }

  // Spiral garlands, glowing fairy bulbs & glossy ornaments wrapping the entire tree
  const totalSteps = 135;
  for (let i = 0; i < totalSteps; i++) {
    const t = i / (totalSteps - 1);
    const angle = t * Math.PI * 2 * 7.5;
    const y = G + 2.0 + t * 13.0;
    const r = (4.65 * (1 - t * 0.85) + 0.22);
    const bx = cx + Math.cos(angle) * r;
    const bz = cz + Math.sin(angle) * r;
    const bMat = mats.twinkle[i % mats.twinkle.length];
    batch.add(placed(new THREE.SphereGeometry(0.115, 7, 6), bx, y, bz), bMat, false);
    if (i % 2 === 0) {
      const oAng = angle + 0.38;
      const ox = cx + Math.cos(oAng) * (r + 0.08);
      const oz = cz + Math.sin(oAng) * (r + 0.08);
      batch.add(placed(new THREE.SphereGeometry(0.21, 9, 8), ox, y - 0.16, oz), mats.ornamentMats[i % mats.ornamentMats.length]);
    }
  }

  // Radiant spinning 3D Golden Star topper
  const starGroup = new THREE.Group();
  starGroup.position.set(cx, G + 16.05, cz);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1.15 : 0.46;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.24, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06 });
  starGeo.center();
  const starMesh = new THREE.Mesh(starGeo, mats.starGold);
  starGroup.add(starMesh);
  parent.add(starGroup);

  // Giant wrapped presents clustered around the tree base
  const giftColors = [mats.red, mats.green, mats.blue, mats.gold, mats.redVelvet];
  const ribbonColors = [mats.gold, mats.red, mats.cream, mats.green];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (i % 2) * 0.12;
    const dist = 5.4 + (i % 3) * 1.45;
    const gw = 0.85 + (i % 4) * 0.25;
    const gh = 0.65 + ((i * 3) % 4) * 0.24;
    const gd = 0.8 + ((i * 5) % 3) * 0.26;
    addGiftBox(
      batch, mats,
      cx + Math.cos(a) * dist,
      cz + Math.sin(a) * dist,
      gw, gh, gd,
      a + 0.4,
      giftColors[i % giftColors.length],
      ribbonColors[i % ribbonColors.length],
    );
  }

  // 8 glowing Victorian lanterns ringing the central plaza island
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    addLantern(batch, mats, cx + Math.cos(a) * 11.4, cz + Math.sin(a) * 11.4);
  }

  return starGroup;
}

function addChalet(parent, batch, mats, cfg, idx = 0) {
  const {
    x, z, angle, title, sub, wallHex, trimHex = 0x452a18, shutterHex = 0x1e5c36,
    lodge = false, style = 'plank', door = 0,
  } = cfg;
  const W = lodge ? 7.2 : 6.6;
  const D = lodge ? 5.6 : 5.2;
  const Hw = lodge ? 4.35 : 3.35;
  const plinthH = 0.52;
  let wallMat;
  if (style === 'brick') wallMat = wallHex < 0x500000 ? mats.brickDark : mats.brick;
  else if (style === 'plaster') wallMat = mats.plasterIvory;
  else if (style === 'stone') wallMat = mats.stone;
  else wallMat = makePlankWallMat(wallHex);
  // Tint plaster variants when a wallHex is provided
  if (style === 'plaster' && wallHex && wallHex !== 0xe8dcc8) {
    wallMat = makePlasterWallMat(wallHex);
    wallMat.map.repeat.set(1.6, 1.6);
  }
  if (style === 'brick' && wallHex) {
    wallMat = makeBrickWallMat(wallHex);
    wallMat.map.repeat.set(2.4, 2.1);
  }
  const upperMat = lodge || style === 'fachwerk' ? mats.fachwerk : wallMat;
  const trimMat = colorMat(trimHex, 0.82);
  const shutterMat = colorMat(shutterHex, 0.72);
  const winMat = mats.shopWindows[idx % mats.shopWindows.length];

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

  // 1. Hand-laid stone foundation plinth + entry stone steps
  part(new THREE.BoxGeometry(W + 0.36, plinthH, D + 0.36), mats.stone, 0, plinthH / 2, 0);
  part(new THREE.BoxGeometry(W + 0.44, 0.08, D + 0.44), mats.snow, 0, plinthH + 0.02, 0, 0, 0, 0, false);
  // Two stepped stone treads in front of the door
  part(new THREE.BoxGeometry(1.55, 0.24, 0.65), mats.stone, -1.7, 0.12, D / 2 + 0.38);
  part(new THREE.BoxGeometry(1.38, 0.22, 0.4), mats.stone, -1.7, 0.34, D / 2 + 0.22);

  // 2. Main chalet walls (two-tier half-timbered on lodges, textured clapboard on market chalets)
  const lowerH = lodge ? 2.65 : Hw;
  part(new THREE.BoxGeometry(W, lowerH, D), wallMat, 0, plinthH + lowerH / 2, 0);
  if (lodge) {
    const upperH = Hw - lowerH;
    // Slight alpine jetty overhang on upper half-timbered floor
    part(new THREE.BoxGeometry(W + 0.24, upperH, D + 0.24), upperMat, 0, plinthH + lowerH + upperH / 2, 0);
    // Horizontal belt timber beam between stories
    part(new THREE.BoxGeometry(W + 0.34, 0.18, D + 0.34), trimMat, 0, plinthH + lowerH, 0);
  }

  // 3. Exposed alpine timber framing: corner posts, top eaves beam & diagonal knee braces
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      part(new THREE.BoxGeometry(0.24, Hw + 0.1, 0.24), trimMat, sx * (W / 2 - 0.02), plinthH + Hw / 2, sz * (D / 2 - 0.02));
      // Diagonal Bavarian Fachwerk knee brace on front & back
      part(new THREE.BoxGeometry(0.14, 0.95, 0.14), trimMat, sx * (W / 2 - 0.42), plinthH + Hw - 0.48, sz * (D / 2 + 0.05), 0, 0, sx * 0.72);
    }
  }
  part(new THREE.BoxGeometry(W + 0.32, 0.16, 0.2), trimMat, 0, plinthH + Hw - 0.06, D / 2 + 0.04);

  // 4. Steep pitched alpine gable roof with half-timbered gable wall, cedar shingles, deep eaves, snow blanket & icicles
  const roofH = lodge ? 2.55 : 2.35;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-W / 2 - 0.15, 0);
  roofShape.lineTo(0, roofH);
  roofShape.lineTo(W / 2 + 0.15, 0);
  roofShape.closePath();

  const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: D + (lodge ? 0.24 : 0), bevelEnabled: false }), mats.fachwerk);
  gable.position.set(0, plinthH + Hw, -(D + (lodge ? 0.24 : 0)) / 2);
  gable.castShadow = gable.receiveShadow = true;
  g.add(gable);

  // Gable timber king-post & collar truss on front facade
  const fz = D / 2 + (lodge ? 0.15 : 0.04);
  part(new THREE.BoxGeometry(0.18, roofH - 0.2, 0.14), trimMat, 0, plinthH + Hw + roofH / 2 - 0.05, fz);
  part(new THREE.BoxGeometry(W * 0.52, 0.16, 0.14), trimMat, 0, plinthH + Hw + roofH * 0.45, fz);
  // Charming circular glowing attic window in the gable peak
  part(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 16), trimMat, 0, plinthH + Hw + roofH * 0.64, fz + 0.02, Math.PI / 2);
  part(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 16), mats.winGlow, 0, plinthH + Hw + roofH * 0.64, fz + 0.03, Math.PI / 2, 0, 0, false);

  const overhangX = 0.78;
  const overhangZ = 0.82;
  const slopeLen = Math.hypot(W / 2 + overhangX, roofH + 0.12);
  const slopeAng = Math.atan2(roofH, W / 2 + overhangX * 0.78);
  for (const side of [-1, 1]) {
    const rx = side * (W / 4 + overhangX * 0.36);
    const ry = plinthH + Hw + roofH / 2 + 0.02;
    // Dark cedar shingle roof deck
    part(new THREE.BoxGeometry(slopeLen, 0.2, D + overhangZ * 2), mats.shingle, rx, ry, 0, 0, 0, -side * slopeAng);
    // Thick overhanging snow blanket resting on roof
    part(new THREE.BoxGeometry(slopeLen + 0.16, 0.26, D + overhangZ * 2 + 0.14), mats.snow, rx, ry + 0.2, 0, 0, 0, -side * slopeAng, false);
    // Carved front bargeboard trim along gable edge
    part(new THREE.BoxGeometry(slopeLen + 0.08, 0.24, 0.14), trimMat, rx, ry - 0.04, D / 2 + overhangZ - 0.05, 0, 0, -side * slopeAng);
    // Exposed wooden rafter tails along side eaves
    const eaveX = side * (W / 2 + overhangX * 0.78);
    const eaveY = plinthH + Hw - 0.14;
    for (let r = -2; r <= 2; r++) {
      part(new THREE.BoxGeometry(0.42, 0.12, 0.12), trimMat, eaveX - side * 0.18, eaveY, r * (D * 0.22));
    }
    // Glistening tapered icicles hanging along side eaves
    for (let k = 0; k < 8; k++) {
      const iz = -D / 2 - 0.4 + (k / 7) * (D + 0.8);
      const ih = 0.28 + ((k * 37 + idx * 13) % 5) * 0.07;
      part(new THREE.ConeGeometry(0.04, ih, 5), mats.icicle, eaveX, eaveY - ih / 2, iz, Math.PI, 0, 0, false);
    }
  }
  // Snow ridge cap along roof peak
  part(new THREE.CylinderGeometry(0.22, 0.26, D + overhangZ * 2 + 0.18, 8), mats.snow, 0, plinthH + Hw + roofH + 0.24, 0, Math.PI / 2, 0, 0, false);

  // 5. Stepped stone chimney with corbelled crown, terracotta flue pot & snow cap
  const cx = W * 0.28;
  const cz = -D * 0.22;
  const chimBase = plinthH + Hw + 0.4;
  part(new THREE.BoxGeometry(0.92, 2.55, 0.92), mats.stone, cx, chimBase + 1.25, cz);
  part(new THREE.BoxGeometry(1.1, 0.2, 1.1), mats.stone, cx, chimBase + 2.55, cz);
  part(new THREE.BoxGeometry(1.16, 0.16, 1.16), mats.snow, cx, chimBase + 2.72, cz, 0, 0, 0, false);
  part(new THREE.CylinderGeometry(0.18, 0.22, 0.42, 10), mats.terra, cx, chimBase + 2.95, cz);

  // 6. Front facade (+z): recessed paneled oak door, deep casing, wall lantern, pine wreath & rich shopfront window
  const doorX = -1.7;
  part(new THREE.BoxGeometry(1.36, 2.34, 0.2), trimMat, doorX, plinthH + 1.17, D / 2 + 0.04);
  part(new THREE.BoxGeometry(1.12, 2.16, 0.16), [
    mats.woodDark, mats.woodDark, mats.woodDark, mats.woodDark, mats.doorMat, mats.woodDark,
  ], doorX, plinthH + 1.1, D / 2 + 0.07);
  // Pine wreath + velvet bow on door
  part(new THREE.TorusGeometry(0.32, 0.085, 7, 14), mats.pine, doorX, plinthH + 1.56, D / 2 + 0.18);
  part(new THREE.BoxGeometry(0.18, 0.18, 0.09), mats.redVelvet, doorX, plinthH + 1.26, D / 2 + 0.2);
  // Advent door number medallion above the wreath
  if (door > 0) {
    const numMat = makeDoorNumberMat(door);
    part(new THREE.CircleGeometry(0.34, 24), numMat, doorX, plinthH + 2.08, D / 2 + 0.2, 0, 0, 0, false);
    part(new THREE.RingGeometry(0.34, 0.4, 24), mats.gold, doorX, plinthH + 2.08, D / 2 + 0.18, 0, 0, 0, false);
  }
  // Hanging wrought-iron porch lantern beside the door
  part(new THREE.BoxGeometry(0.06, 0.06, 0.38), mats.iron, doorX + 0.82, plinthH + 2.1, D / 2 + 0.2);
  part(new THREE.CylinderGeometry(0.12, 0.08, 0.28, 6), mats.warmGlow, doorX + 0.82, plinthH + 1.9, D / 2 + 0.36, 0, 0, 0, false);
  part(new THREE.ConeGeometry(0.16, 0.12, 6), mats.iron, doorX + 0.82, plinthH + 2.08, D / 2 + 0.36);

  // Rich backlit Christmas shop display window + deep wooden casing + counter + scalloped awning & brackets
  const winX = 1.15;
  part(new THREE.BoxGeometry(3.26, 1.56, 0.18), trimMat, winX, plinthH + 1.66, D / 2 + 0.03);
  part(new THREE.BoxGeometry(3.04, 1.38, 0.16), [
    trimMat, trimMat, trimMat, trimMat, winMat, trimMat,
  ], winX, plinthH + 1.66, D / 2 + 0.06, 0, 0, 0, false);
  // Projecting shop counter shelf with colorful holiday parcels / treats on display
  part(new THREE.BoxGeometry(3.4, 0.14, 0.68), mats.wood, winX, plinthH + 0.92, D / 2 + 0.34);
  for (const bx of [winX - 1.2, winX + 1.2]) {
    part(new THREE.BoxGeometry(0.12, 0.42, 0.12), trimMat, bx, plinthH + 0.72, D / 2 + 0.28, 0.65);
  }
  // Tiny festive shop parcels on counter
  part(new THREE.BoxGeometry(0.28, 0.24, 0.26), mats.red, winX - 0.85, plinthH + 1.1, D / 2 + 0.42, 0, 0.2);
  part(new THREE.BoxGeometry(0.22, 0.28, 0.22), mats.green, winX + 0.8, plinthH + 1.12, D / 2 + 0.42, 0, -0.3);
  part(new THREE.BoxGeometry(0.24, 0.2, 0.24), mats.gold, winX + 0.48, plinthH + 1.08, D / 2 + 0.44, 0, 0.15);

  // Red & white striped market awning with front valance + timber support brackets
  part(new THREE.BoxGeometry(3.6, 0.1, 1.24), mats.awning, winX, plinthH + 2.58, D / 2 + 0.56, 0.32);
  part(new THREE.BoxGeometry(3.6, 0.22, 0.06), mats.awning, winX, plinthH + 2.28, D / 2 + 1.14);
  for (const bx of [winX - 1.6, winX + 1.6]) {
    part(new THREE.BoxGeometry(0.09, 0.82, 0.09), trimMat, bx, plinthH + 2.24, D / 2 + 0.36, 0.95);
  }

  // 7. Second-floor alpine balcony & upper glowing windows on taller lodge buildings
  if (lodge) {
    const balY = plinthH + lowerH + 0.08;
    // Projecting timber balcony deck
    part(new THREE.BoxGeometry(4.4, 0.16, 1.05), trimMat, 0, balY, D / 2 + 0.58);
    // Railing posts + top rail + balusters + snow frosting
    for (let i = 0; i <= 8; i++) {
      const rx = -2.08 + (i / 8) * 4.16;
      part(new THREE.BoxGeometry(0.09, 0.82, 0.09), trimMat, rx, balY + 0.46, D / 2 + 1.02);
    }
    part(new THREE.BoxGeometry(4.36, 0.1, 0.12), trimMat, 0, balY + 0.88, D / 2 + 1.02);
    part(new THREE.BoxGeometry(4.42, 0.08, 0.15), mats.snow, 0, balY + 0.96, D / 2 + 1.02, 0, 0, 0, false);
    // Twin glowing upper French windows with shutters
    for (const ux of [-1.15, 1.15]) {
      part(new THREE.BoxGeometry(1.16, 1.24, 0.14), trimMat, ux, balY + 0.78, D / 2 + 0.12);
      part(new THREE.BoxGeometry(1.0, 1.08, 0.16), [
        trimMat, trimMat, trimMat, trimMat, winMat, trimMat,
      ], ux, balY + 0.78, D / 2 + 0.14, 0, 0, 0, false);
      for (const sh of [-1, 1]) {
        part(new THREE.BoxGeometry(0.32, 1.16, 0.08), shutterMat, ux + sh * 0.74, balY + 0.78, D / 2 + 0.15);
      }
    }
  }

  // 8. Side windows with carved wooden shutters & evergreen holly flowerboxes
  for (const sx of [-1, 1]) {
    const wx = sx * (W / 2 + 0.04);
    part(new THREE.BoxGeometry(0.16, 1.32, 1.56), trimMat, wx, plinthH + 1.68, 0);
    part(new THREE.BoxGeometry(0.18, 1.14, 1.38), [
      winMat, winMat, trimMat, trimMat, trimMat, trimMat,
    ], wx, plinthH + 1.68, 0, 0, 0, 0, false);
    // Carved side shutters
    for (const sz of [-0.94, 0.94]) {
      part(new THREE.BoxGeometry(0.08, 1.26, 0.36), shutterMat, wx + sx * 0.04, plinthH + 1.68, sz);
    }
    // Timber flowerbox filled with evergreen boughs & red holly berries
    part(new THREE.BoxGeometry(0.34, 0.24, 1.62), mats.wood, wx + sx * 0.16, plinthH + 0.92, 0);
    for (let p = -2; p <= 2; p++) {
      part(new THREE.SphereGeometry(0.18, 7, 6), mats.pine, wx + sx * 0.18, plinthH + 1.08, p * 0.32);
      if (p % 2 === 0) part(new THREE.SphereGeometry(0.06, 6, 5), mats.red, wx + sx * 0.28, plinthH + 1.14, p * 0.32);
    }
  }

  // 9. Painted wooden shop signboard mounted cleanly in the front gable
  const signMat = makeSignMat(title, sub, '#5c1218', '#f0c552');
  const signY = lodge ? plinthH + Hw + 0.56 : plinthH + Hw + 0.58;
  const sign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.96, 0.16), [
    mats.gold, mats.gold, mats.gold, mats.gold, signMat, mats.woodDark,
  ]);
  sign.position.set(0, signY, D / 2 + (lodge ? 0.24 : 0.16));
  g.add(sign);

  // 10. Draped evergreen pine garland & glowing fairy-light bulbs across the front eaves
  const bulbY = plinthH + Hw - 0.05;
  const bulbZ = D / 2 + overhangZ - 0.18;
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const lx = -(W / 2 + 0.2) + t * (W + 0.4);
    const sag = Math.abs(Math.sin(t * Math.PI * 2)) * 0.24;
    part(new THREE.SphereGeometry(0.13, 6, 5), mats.pine, lx, bulbY - sag, bulbZ - 0.05, 0, 0, 0, false);
    part(new THREE.SphereGeometry(0.085, 6, 5), mats.twinkle[(i + idx) % mats.twinkle.length], lx, bulbY - sag - 0.08, bulbZ + 0.06, 0, 0, 0, false);
  }

  // OBB collider matching chalet footprint
  addObb(x, z, W / 2 + 0.35, D / 2 + 0.55, angle, G, G + Hw + 2);
}

function addSantaSleigh(batch, mats, x, z, ry) {
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const toWorld = (lx, lz) => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];

  // Crimson & gold sleigh runners + carved body
  for (const sz of [-0.72, 0.72]) {
    const [rx, rz] = toWorld(0, sz);
    batch.add(placed(new THREE.BoxGeometry(3.4, 0.1, 0.12), rx, G + 0.12, rz, ry), mats.gold);
    const [fx, fz] = toWorld(1.75, sz);
    batch.add(placed(new THREE.TorusGeometry(0.32, 0.06, 6, 10, Math.PI), fx, G + 0.42, fz, ry, 0, -Math.PI / 2), mats.gold);
    for (const sx of [-1.0, 0.0, 1.0]) {
      const [px, pz] = toWorld(sx, sz);
      batch.add(placed(new THREE.CylinderGeometry(0.05, 0.05, 0.52, 6), px, G + 0.38, pz), mats.gold);
    }
  }
  const [bx, bz] = toWorld(-0.1, 0);
  batch.add(placed(new THREE.BoxGeometry(2.8, 0.9, 1.5), bx, G + 0.98, bz, ry), mats.red);
  const [bkx, bkz] = toWorld(-1.35, 0);
  batch.add(placed(new THREE.BoxGeometry(0.28, 1.25, 1.56), bkx, G + 1.48, bkz, ry), mats.redVelvet);
  const [trimX, trimZ] = toWorld(-0.1, 0);
  batch.add(placed(new THREE.BoxGeometry(2.9, 0.14, 1.6), trimX, G + 1.42, trimZ, ry), mats.gold);

  // Overflowing gift sack & colorful presents inside the sleigh
  const [sx, sz] = toWorld(-0.55, 0);
  batch.add(placed(new THREE.SphereGeometry(0.68, 10, 8), sx, G + 1.65, sz), mats.wood);
  const [g1x, g1z] = toWorld(0.45, -0.32);
  batch.add(placed(new THREE.BoxGeometry(0.55, 0.55, 0.55), g1x, G + 1.55, g1z, ry + 0.3), mats.green);
  const [g2x, g2z] = toWorld(0.55, 0.32);
  batch.add(placed(new THREE.BoxGeometry(0.48, 0.62, 0.48), g2x, G + 1.58, g2z, ry - 0.2), mats.blue);

  // 4 Stylized Reindeer in two pairs hitched ahead (+x), with glowing red-nosed Rudolph in front!
  const pairs = [
    [3.4, -0.68, false],
    [3.4, 0.68, false],
    [6.0, -0.68, true], // Rudolph!
    [6.0, 0.68, false],
  ];
  for (const [lx, lz, isRudolph] of pairs) {
    const [rx, rz] = toWorld(lx, lz);
    // Body
    batch.add(placed(new THREE.BoxGeometry(1.25, 0.54, 0.44), rx, G + 1.05, rz, ry), mats.reindeerFur);
    // 4 Legs
    for (const dx of [-0.45, 0.45]) {
      for (const dz of [-0.15, 0.15]) {
        const [px, pz] = toWorld(lx + dx, lz + dz);
        batch.add(placed(new THREE.CylinderGeometry(0.055, 0.045, 0.85, 6), px, G + 0.42, pz), mats.reindeerFur);
      }
    }
    // Neck & Head
    const [nx, nz] = toWorld(lx + 0.62, lz);
    batch.add(placed(new THREE.CylinderGeometry(0.13, 0.17, 0.65, 7), nx, G + 1.48, nz, ry, 0, -0.32), mats.reindeerFur);
    const [hx, hz] = toWorld(lx + 0.86, lz);
    batch.add(placed(new THREE.BoxGeometry(0.48, 0.28, 0.28), hx, G + 1.78, hz, ry), mats.reindeerFur);
    // Antlers
    for (const side of [-0.14, 0.14]) {
      const [ax, az] = toWorld(lx + 0.72, lz + side);
      batch.add(placed(new THREE.CylinderGeometry(0.03, 0.04, 0.58, 5), ax, G + 2.12, az, ry, side * 2.2, 0.25), mats.antler);
    }
    // Red festive harness collar
    const [cx2, cz2] = toWorld(lx + 0.52, lz);
    batch.add(placed(new THREE.TorusGeometry(0.2, 0.05, 6, 10), cx2, G + 1.28, cz2, ry + Math.PI / 2), mats.red);
    // Rudolph's glowing red nose!
    if (isRudolph) {
      const [rnx, rnz] = toWorld(lx + 1.14, lz);
      batch.add(placed(new THREE.SphereGeometry(0.085, 8, 8), rnx, G + 1.78, rnz), mats.bulbRed, false);
    }
  }
  addObb(x + cos * 2.2, z - sin * 2.2, 4.4, 1.6, ry, G, G + 2.5);
}

function addFestiveGazebo(batch, mats, x, z) {
  const R = 4.3;
  // Stepped octagonal stone platform
  batch.add(placed(new THREE.CylinderGeometry(R + 0.4, R + 0.55, 0.22, 8), x, G + 0.11, z), mats.stone);
  batch.add(placed(new THREE.CylinderGeometry(R, R + 0.12, 0.42, 8), x, G + 0.21, z), mats.stone);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const aNext = ((i + 1) / 8) * Math.PI * 2;
    const px = x + Math.cos(a) * (R - 0.42);
    const pz = z + Math.sin(a) * (R - 0.42);
    const nx = x + Math.cos(aNext) * (R - 0.42);
    const nz = z + Math.sin(aNext) * (R - 0.42);
    // Column plinth + turned column + capital + glowing frieze bulb
    batch.add(placed(new THREE.BoxGeometry(0.32, 0.38, 0.32), px, G + 0.58, pz), mats.stone);
    batch.add(placed(new THREE.CylinderGeometry(0.11, 0.14, 3.1, 8), px, G + 2.15, pz), mats.cream);
    batch.add(placed(new THREE.BoxGeometry(0.28, 0.16, 0.28), px, G + 3.68, pz), mats.gold);
    batch.add(placed(new THREE.SphereGeometry(0.12, 7, 6), px, G + 3.52, pz), mats.twinkle[i % mats.twinkle.length], false);

    // Timber frieze & draped pine garland connecting every pair of columns
    const mx = (px + nx) / 2;
    const mz = (pz + nz) / 2;
    const segLen = Math.hypot(nx - px, nz - pz);
    const segAng = Math.atan2(-(nz - pz), nx - px);
    batch.add(placed(new THREE.BoxGeometry(segLen, 0.24, 0.18), mx, G + 3.68, mz, segAng), mats.woodDark);
    for (let k = 1; k <= 3; k++) {
      const f = k / 4;
      const gx = px + (nx - px) * f;
      const gz = pz + (nz - pz) * f;
      const sag = Math.sin(f * Math.PI) * 0.28;
      batch.add(placed(new THREE.SphereGeometry(0.14, 6, 5), gx, G + 3.45 - sag, gz), mats.pine, false);
    }
    // Balustrade railings on 6 sides (leave front 2 north-facing bays open as grand entry!)
    if (i !== 5 && i !== 6) {
      batch.add(placed(new THREE.BoxGeometry(segLen - 0.2, 0.1, 0.12), mx, G + 1.28, mz, segAng), mats.cream);
      batch.add(placed(new THREE.BoxGeometry(segLen - 0.2, 0.08, 0.15), mx, G + 1.36, mz, segAng), mats.snow, false);
      for (let b = 1; b <= 4; b++) {
        const bf = b / 5;
        batch.add(placed(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 6), px + (nx - px) * bf, G + 0.85, pz + (nz - pz) * bf), mats.cream);
      }
    }
  }
  // Scalloped red velvet cupola roof + frosted snow cap + lantern chandelier
  batch.add(placed(new THREE.ConeGeometry(R + 0.72, 2.35, 8), x, G + 4.88, z), mats.redVelvet);
  batch.add(placed(new THREE.ConeGeometry(R + 0.76, 1.45, 8), x, G + 5.38, z), mats.snow);
  batch.add(placed(new THREE.SphereGeometry(0.3, 10, 8), x, G + 6.24, z), mats.starGold, false);
  batch.add(placed(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), x, G + 3.3, z), mats.iron);
  batch.add(placed(new THREE.OctahedronGeometry(0.48, 0), x, G + 2.55, z), mats.starGold, false);
  addObb(x, z, R * 0.88, R * 0.88, 0, G, G + 4.5);
}

// ---- Festive Advent Express (north-lawn oval track) ---------------------------------------
const TRAIN = { cx: 38, cz: 186, rx: 26, rz: 9.5 };

function ellipsePoint(t, cx, cz, rx, rz) {
  const a = t * Math.PI * 2;
  return {
    x: cx + Math.cos(a) * rx,
    z: cz + Math.sin(a) * rz,
    yaw: Math.atan2(-rx * Math.sin(a), rz * Math.cos(a)),
  };
}

function makeNumberPlateMat(num = '12') {
  return drawnMaterial(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1a1c20';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4a84b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f0c552';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(num, w / 2, h / 2 + 2);
  }, { material: { roughness: 0.4, metalness: 0.35 } });
}

function buildTrainTrack(batch, mats) {
  const { cx, cz, rx, rz } = TRAIN;
  const N = 96;
  for (let i = 0; i < N; i++) {
    const t0 = i / N;
    const t1 = (i + 1) / N;
    const p0 = ellipsePoint(t0, cx, cz, rx, rz);
    const p1 = ellipsePoint(t1, cx, cz, rx, rz);
    const mx = (p0.x + p1.x) / 2;
    const mz = (p0.z + p1.z) / 2;
    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const ang = Math.atan2(-(p1.z - p0.z), p1.x - p0.x);
    const nx = Math.sin(ang);
    const nz = Math.cos(ang);
    // Raised gravel ballast with thin snow shoulders (proud of village snow plane)
    batch.add(placed(new THREE.BoxGeometry(len + 0.06, 0.18, 1.6), mx, G + 0.08, mz, ang), mats.ballast, false);
    batch.add(placed(new THREE.BoxGeometry(len + 0.04, 0.07, 0.3), mx + nx * 0.78, G + 0.15, mz + nz * 0.78, ang), mats.snow, false);
    batch.add(placed(new THREE.BoxGeometry(len + 0.04, 0.07, 0.3), mx - nx * 0.78, G + 0.15, mz - nz * 0.78, ang), mats.snow, false);
    // Timber sleepers (every segment + mid)
    batch.add(placed(new THREE.BoxGeometry(0.26, 0.09, 1.28), mx, G + 0.18, mz, ang), mats.sleeper, false);
    const midX = mx + Math.cos(ang) * (len * 0.35);
    const midZ = mz - Math.sin(ang) * (len * 0.35);
    batch.add(placed(new THREE.BoxGeometry(0.26, 0.09, 1.28), midX, G + 0.18, midZ, ang), mats.sleeper, false);
    // Twin metallic rails (web + head)
    for (const side of [-1, 1]) {
      const rxo = nx * 0.32 * side;
      const rzo = nz * 0.32 * side;
      batch.add(placed(new THREE.BoxGeometry(len + 0.03, 0.07, 0.05), mx + rxo, G + 0.25, mz + rzo, ang), mats.railSteel, false);
      batch.add(placed(new THREE.BoxGeometry(len + 0.03, 0.045, 0.1), mx + rxo, G + 0.3, mz + rzo, ang), mats.steelBright, false);
    }
  }

  // Cozy station platform on the east of the oval
  const st = ellipsePoint(0.0, cx, cz, rx + 2.55, rz);
  batch.add(placed(new THREE.BoxGeometry(7.2, 0.28, 2.4), st.x, G + 0.14, st.z, st.yaw), mats.wood);
  batch.add(placed(new THREE.BoxGeometry(7.4, 0.1, 2.55), st.x, G + 0.3, st.z, st.yaw), mats.snow, false);
  // Bench + lamp posts on platform
  batch.add(placed(new THREE.BoxGeometry(2.2, 0.1, 0.45), st.x - 1.4, G + 0.62, st.z), mats.wood);
  batch.add(placed(new THREE.BoxGeometry(2.2, 0.5, 0.1), st.x - 1.4, G + 0.95, st.z - 0.22), mats.wood);
  batch.add(placed(new THREE.CylinderGeometry(0.09, 0.11, 2.8, 8), st.x + 2.8, G + 1.55, st.z), mats.iron);
  batch.add(placed(new THREE.SphereGeometry(0.18, 10, 8), st.x + 2.8, G + 3.05, st.z), mats.warmGlow, false);
  batch.add(placed(new THREE.BoxGeometry(0.16, 2.6, 0.16), st.x + 2.4, G + 1.5, st.z), mats.iron);
  batch.add(placed(new THREE.BoxGeometry(2.0, 0.85, 0.12), st.x + 2.4, G + 2.85, st.z), mats.gold);
  // Festive wreath on platform lamp
  batch.add(placed(new THREE.TorusGeometry(0.28, 0.07, 6, 14), st.x + 2.8, G + 2.35, st.z + 0.12), mats.pine, false);
  batch.add(placed(new THREE.BoxGeometry(0.14, 0.14, 0.08), st.x + 2.8, G + 2.1, st.z + 0.12), mats.red, false);

  // Crossing post with candy-cane + lantern on the west arc
  const cross = ellipsePoint(0.5, cx, cz, rx + 1.8, rz);
  batch.add(placed(new THREE.BoxGeometry(0.16, 2.4, 0.16), cross.x, G + 1.2, cross.z), mats.candy);
  batch.add(placed(new THREE.BoxGeometry(1.4, 0.12, 0.12), cross.x, G + 2.35, cross.z, cross.yaw), mats.iron);
  batch.add(placed(new THREE.SphereGeometry(0.14, 8, 6), cross.x, G + 2.55, cross.z), mats.warmGlow, false);

  const sign = makeSignMat('ADVENT EXPRESS', 'ALL ABOARD', '#5c1218', '#f0c552');
  addObb(st.x, st.z, 3.6, 1.3, st.yaw, G, G + 1.4);
  return { station: st, signMat: sign, crossing: cross };
}

function makeSpokedWheel(mats, r, thick = 0.12) {
  const g = new THREE.Group();
  // Tire as a thin torus rim so the open spoke face reads clearly from the side
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, r * 0.1, 8, 24), mats.steelBright);
  rim.rotation.y = Math.PI / 2;
  g.add(rim);
  // Thin tread ring
  const tread = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, r * 0.045, 6, 24), mats.locoBlack);
  tread.rotation.y = Math.PI / 2;
  g.add(tread);
  // Red hub + brass axle cap
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.3, thick + 0.06, 12), mats.hubRed);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.13, r * 0.13, thick + 0.1, 8), mats.brass);
  cap.rotation.z = Math.PI / 2;
  g.add(cap);
  // Spokes (radial bars; stick proud of hub face)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(thick * 0.55, r * 0.07, r * 1.55), mats.steelBright);
    spoke.position.set(thick * 0.12, Math.sin(a) * r * 0.4, Math.cos(a) * r * 0.4);
    spoke.rotation.x = a;
    g.add(spoke);
  }
  // Counterweight
  const cw = new THREE.Mesh(new THREE.BoxGeometry(thick * 0.7, r * 0.36, r * 0.48), mats.locoBlack);
  cw.position.set(thick * 0.2, 0, r * 0.4);
  g.add(cw);
  // Crank pin for connecting rods
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, thick + 0.14, 8), mats.brass);
  pin.rotation.z = Math.PI / 2;
  pin.position.set(thick * 0.28, 0, r * 0.55);
  pin.name = 'crankPin';
  g.add(pin);
  g.userData.crankR = r * 0.55;
  return g;
}

function addGarlandRow(parent, mats, z, y, halfW, count = 9) {
  for (let i = 0; i < count; i++) {
    const f = i / (count - 1);
    const x = -halfW + f * halfW * 2;
    const pine = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), mats.pine);
    pine.position.set(x, y, z);
    parent.add(pine);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 5, 4), mats.twinkle[i % 4]);
    bulb.position.set(x, y - 0.08, z + 0.04);
    parent.add(bulb);
  }
}

function makeTrainCar(mats, kind) {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = shadow;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  const wheels = [];
  const driveWheels = [];
  const addBogieWheel = (x, z, r = 0.22) => {
    const w = makeSpokedWheel(mats, r, 0.1);
    w.position.set(x, r, z);
    g.add(w);
    wheels.push(w);
    return w;
  };

  if (kind === 'loco') {
    // Frame / running gear bed
    add(new THREE.BoxGeometry(1.15, 0.2, 4.05), mats.locoBlack, 0, 0.38, -0.05);
    add(new THREE.BoxGeometry(1.25, 0.08, 4.1), mats.steelBright, 0, 0.5, -0.05, 0, 0, 0, false);
    // Buffer beam + cowcatcher (slatted wood/iron)
    add(new THREE.BoxGeometry(1.35, 0.28, 0.18), mats.woodDark, 0, 0.48, 2.15);
    add(new THREE.BoxGeometry(0.2, 0.18, 0.12), mats.brass, -0.55, 0.5, 2.28, 0, 0, 0, false);
    add(new THREE.BoxGeometry(0.2, 0.18, 0.12), mats.brass, 0.55, 0.5, 2.28, 0, 0, 0, false);
    for (let i = -3; i <= 3; i++) {
      add(new THREE.BoxGeometry(0.05, 0.55, 0.55), mats.steelBright, i * 0.16, 0.28, 2.42, 0.55, 0, 0);
    }
    add(new THREE.BoxGeometry(1.1, 0.05, 0.55), mats.iron, 0, 0.08, 2.45);

    // Boiler + rivet rings + brass bands
    add(new THREE.CylinderGeometry(0.5, 0.52, 2.55, 20), mats.locoRed, 0, 1.02, -0.05, Math.PI / 2);
    for (const bz of [-0.95, -0.35, 0.25, 0.85]) {
      add(new THREE.TorusGeometry(0.53, 0.035, 6, 20), mats.boilerBand, 0, 1.02, bz, Math.PI / 2, 0, 0, false);
    }
    // Rivet rows along boiler
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (const bz of [-0.7, 0, 0.7]) {
        add(new THREE.SphereGeometry(0.03, 5, 4), mats.steelBright,
          Math.sin(a) * 0.52, 1.02 + Math.cos(a) * 0.52, bz, 0, 0, 0, false);
      }
    }
    // Smokebox
    add(new THREE.CylinderGeometry(0.52, 0.52, 0.7, 20), mats.locoBlack, 0, 1.02, 1.45, Math.PI / 2);
    // Smokebox door + bolts + number plate
    add(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 18), mats.locoBlack, 0, 1.02, 1.82, Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      add(new THREE.SphereGeometry(0.035, 5, 4), mats.brass,
        Math.sin(a) * 0.4, 1.02 + Math.cos(a) * 0.4, 1.88, 0, 0, 0, false);
    }
    const plateMat = makeNumberPlateMat('12');
    const plate = add(new THREE.CircleGeometry(0.22, 20), plateMat, 0, 1.02, 1.9, 0, 0, 0, false);
    plate.rotation.y = Math.PI;
    // Festive wreath + red bow on smokebox (modest size so it doesn't swallow the nose)
    add(new THREE.TorusGeometry(0.2, 0.045, 6, 14), mats.pine, 0, 0.78, 1.96, 0, 0, 0, false);
    add(new THREE.BoxGeometry(0.1, 0.09, 0.06), mats.red, 0, 0.58, 1.97, 0, 0, 0, false);
    add(new THREE.BoxGeometry(0.06, 0.12, 0.05), mats.red, 0, 0.5, 1.97, 0, 0, 0, false);

    // Flared smokestack with brass lip
    add(new THREE.CylinderGeometry(0.14, 0.2, 0.85, 12), mats.locoBlack, 0, 1.7, 1.25);
    add(new THREE.CylinderGeometry(0.32, 0.18, 0.18, 12), mats.locoBlack, 0, 2.18, 1.25);
    add(new THREE.TorusGeometry(0.3, 0.04, 6, 14), mats.brass, 0, 2.28, 1.25, Math.PI / 2, 0, 0, false);

    // Steam dome + sand dome
    add(new THREE.SphereGeometry(0.22, 12, 10), mats.brass, 0, 1.58, 0.15);
    add(new THREE.CylinderGeometry(0.12, 0.16, 0.12, 10), mats.brass, 0, 1.72, 0.15, 0, 0, 0, false);
    add(new THREE.SphereGeometry(0.16, 10, 8), mats.locoBlack, 0, 1.5, -0.55);
    add(new THREE.CylinderGeometry(0.08, 0.12, 0.1, 8), mats.locoBlack, 0, 1.62, -0.55);

    // Brass bell in yoke
    add(new THREE.BoxGeometry(0.08, 0.28, 0.08), mats.brass, -0.16, 1.72, 0.55, 0, 0, 0, false);
    add(new THREE.BoxGeometry(0.08, 0.28, 0.08), mats.brass, 0.16, 1.72, 0.55, 0, 0, 0, false);
    add(new THREE.BoxGeometry(0.4, 0.06, 0.08), mats.brass, 0, 1.86, 0.55, 0, 0, 0, false);
    add(new THREE.SphereGeometry(0.12, 10, 8), mats.brass, 0, 1.68, 0.55);
    add(new THREE.CylinderGeometry(0.04, 0.05, 0.1, 6), mats.brass, 0, 1.56, 0.55);

    // Ornate brass headlamp + glowing lens + warm cone light
    add(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 12), mats.brass, 0, 1.15, 1.78, Math.PI / 2);
    add(new THREE.SphereGeometry(0.12, 12, 10), mats.warmGlow, 0, 1.15, 1.92, 0, 0, 0, false);
    add(new THREE.TorusGeometry(0.13, 0.025, 6, 12), mats.brass, 0, 1.15, 1.92, 0, 0, 0, false);
    const headSpot = new THREE.SpotLight(0xffd9a0, 12, 18, 0.45, 0.55, 1.2);
    headSpot.position.set(0, 1.15, 1.95);
    headSpot.target.position.set(0, 0.6, 6);
    g.add(headSpot);
    g.add(headSpot.target);
    g.userData.headlight = headSpot;

    // Side running boards + brass handrails
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.22, 0.05, 2.6), mats.wood, side * 0.62, 0.72, 0.1);
      add(new THREE.CylinderGeometry(0.025, 0.025, 2.5, 6), mats.brass, side * 0.72, 1.05, 0.1, Math.PI / 2, 0, 0, false);
      for (const z of [-0.9, 0.1, 1.1]) {
        add(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 5), mats.brass, side * 0.72, 0.88, z, 0, 0, 0, false);
      }
    }
    addGarlandRow(g, mats, 0.55, 0.78, 0.55, 7);
    addGarlandRow(g, mats, -0.55, 0.78, 0.55, 7);

    // Steam cylinders (front)
    add(new THREE.CylinderGeometry(0.17, 0.17, 0.75, 12), mats.steelBright, -0.58, 0.58, 1.58, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.17, 0.17, 0.75, 12), mats.steelBright, 0.58, 0.58, 1.58, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 10), mats.brass, -0.58, 0.58, 1.98, Math.PI / 2, 0, 0, false);
    add(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 10), mats.brass, 0.58, 0.58, 1.98, Math.PI / 2, 0, 0, false);

    // Cab with pitched snow-dusted roof + framed glowing windows
    add(new THREE.BoxGeometry(1.2, 1.15, 1.15), mats.locoRed, 0, 1.18, -1.55);
    add(new THREE.BoxGeometry(1.28, 0.1, 1.25), mats.woodDark, 0, 1.78, -1.55);
    // Pitched roof
    add(new THREE.BoxGeometry(1.35, 0.08, 0.75), mats.locoBlack, 0, 1.95, -1.55, 0, 0, 0.35);
    add(new THREE.BoxGeometry(1.35, 0.08, 0.75), mats.locoBlack, 0, 1.95, -1.55, 0, 0, -0.35);
    add(new THREE.BoxGeometry(1.4, 0.08, 1.3), mats.snow, 0, 2.08, -1.55, 0, 0, 0, false);
    // Window frames + panes
    add(new THREE.BoxGeometry(0.95, 0.5, 0.06), mats.woodDark, 0, 1.35, -0.96);
    add(new THREE.BoxGeometry(0.82, 0.4, 0.05), mats.winGlow, 0, 1.35, -0.92, 0, 0, 0, false);
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.06, 0.5, 0.75), mats.woodDark, side * 0.62, 1.35, -1.55);
      add(new THREE.BoxGeometry(0.05, 0.4, 0.62), mats.winGlow, side * 0.64, 1.35, -1.55, 0, 0, 0, false);
    }
    // Brass whistle
    add(new THREE.CylinderGeometry(0.04, 0.05, 0.28, 8), mats.brass, 0.28, 1.95, -1.1);
    add(new THREE.CylinderGeometry(0.06, 0.04, 0.1, 8), mats.brass, 0.28, 2.12, -1.1);

    // Driving wheels (large) + lead/trail trucks
    const driveZs = [0.2, -0.75];
    for (const side of [-1, 1]) {
      for (const z of driveZs) {
        const w = makeSpokedWheel(mats, 0.44, 0.16);
        w.position.set(side * 0.58, 0.44, z);
        g.add(w);
        wheels.push(w);
        driveWheels.push(w);
      }
      // Lead truck
      const lead = makeSpokedWheel(mats, 0.26, 0.11);
      lead.position.set(side * 0.52, 0.26, 1.4);
      g.add(lead);
      wheels.push(lead);
      // Trailing under cab
      const trail = makeSpokedWheel(mats, 0.28, 0.11);
      trail.position.set(side * 0.52, 0.28, -1.9);
      g.add(trail);
      wheels.push(trail);
    }

    // Animated connecting rods + crossheads (both sides)
    const rodGear = [];
    for (const side of [-1, 1]) {
      const sx = side * 0.74;
      const crosshead = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.18), mats.steelBright);
      crosshead.position.set(sx, 0.58, 1.28);
      g.add(crosshead);
      const mainRod = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 1.05), mats.steelBright);
      mainRod.position.set(sx, 0.5, 0.55);
      g.add(mainRod);
      const sideRod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.95), mats.brass);
      sideRod.position.set(sx, 0.46, -0.28);
      g.add(sideRod);
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.38, 8), mats.steelBright);
      piston.rotation.x = Math.PI / 2;
      piston.position.set(sx, 0.58, 1.48);
      g.add(piston);
      rodGear.push({
        side,
        crosshead,
        mainRod,
        sideRod,
        piston,
        driveZ0: driveZs[0],
        driveZ1: driveZs[1],
        crankR: 0.26,
        crossBaseZ: 1.28,
        driveY: 0.44,
      });
    }
    g.userData.rodGear = rodGear;
    g.userData.stackLocal = new THREE.Vector3(0, 2.35, 1.25);
  } else if (kind === 'tender') {
    add(new THREE.BoxGeometry(1.2, 0.22, 2.4), mats.locoBlack, 0, 0.4, 0);
    add(new THREE.BoxGeometry(1.25, 1.0, 2.35), mats.locoBlack, 0, 1.0, 0);
    // Gold pinstripe trim
    add(new THREE.BoxGeometry(1.28, 0.04, 2.38), mats.brass, 0, 0.55, 0, 0, 0, 0, false);
    add(new THREE.BoxGeometry(1.28, 0.04, 2.38), mats.brass, 0, 1.45, 0, 0, 0, 0, false);
    // Side lettering boards
    for (const side of [-1, 1]) {
      const board = add(new THREE.BoxGeometry(0.04, 0.55, 1.9), mats.tenderLetter, side * 0.64, 1.0, 0, 0, 0, 0, false);
      if (side < 0) board.rotation.y = Math.PI;
    }
    // Heaped coal
    add(new THREE.SphereGeometry(0.55, 10, 8), mats.coalHeap, 0, 1.55, 0.15, 0, 0, 0, false).scale.set(1.4, 0.7, 1.6);
    add(new THREE.SphereGeometry(0.35, 8, 6), mats.coalHeap, 0.2, 1.65, -0.4, 0, 0, 0, false);
    add(new THREE.SphereGeometry(0.3, 8, 6), mats.coalHeap, -0.25, 1.6, -0.2, 0, 0, 0, false);
    // Rear ladder + coupler
    add(new THREE.BoxGeometry(0.35, 1.1, 0.06), mats.steelBright, 0.35, 1.0, -1.25);
    for (let i = 0; i < 5; i++) {
      add(new THREE.BoxGeometry(0.35, 0.04, 0.08), mats.steelBright, 0.35, 0.55 + i * 0.2, -1.22, 0, 0, 0, false);
    }
    add(new THREE.BoxGeometry(0.2, 0.15, 0.35), mats.iron, 0, 0.55, -1.35);
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.25, 8), mats.brass, 0, 0.55, -1.55, Math.PI / 2, 0, 0, false);
    // Bogie trucks
    for (const z of [0.7, -0.7]) {
      add(new THREE.BoxGeometry(1.05, 0.12, 0.55), mats.iron, 0, 0.28, z);
      addBogieWheel(-0.45, z + 0.15, 0.22);
      addBogieWheel(0.45, z + 0.15, 0.22);
      addBogieWheel(-0.45, z - 0.15, 0.22);
      addBogieWheel(0.45, z - 0.15, 0.22);
    }
    addGarlandRow(g, mats, 1.2, 1.48, 0.5, 6);
  } else if (kind === 'coach') {
    add(new THREE.BoxGeometry(1.2, 0.2, 3.1), mats.woodDark, 0, 0.38, 0);
    // Paneled body
    add(new THREE.BoxGeometry(1.28, 1.2, 2.7), mats.coachPanel, 0, 1.1, 0);
    // Clerestory roof + snow cap
    add(new THREE.BoxGeometry(1.05, 0.35, 2.5), mats.redVelvet, 0, 1.85, 0);
    add(new THREE.BoxGeometry(1.38, 0.1, 2.85), mats.locoBlack, 0, 1.72, 0);
    add(new THREE.BoxGeometry(1.42, 0.1, 2.95), mats.snow, 0, 2.05, 0, 0, 0, 0, false);
    add(new THREE.BoxGeometry(1.1, 0.08, 2.55), mats.snow, 0, 2.18, 0, 0, 0, 0, false);
    // Gold pinstripe rails
    add(new THREE.BoxGeometry(1.3, 0.03, 2.72), mats.brass, 0, 0.62, 0, 0, 0, 0, false);
    add(new THREE.BoxGeometry(1.3, 0.03, 2.72), mats.brass, 0, 1.55, 0, 0, 0, 0, false);
    // Arched framed glowing windows
    for (const side of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        add(new THREE.BoxGeometry(0.05, 0.55, 0.55), mats.woodDark, side * 0.66, 1.15, i * 0.75);
        add(new THREE.BoxGeometry(0.04, 0.42, 0.42), mats.winGlow, side * 0.68, 1.12, i * 0.75, 0, 0, 0, false);
        // Arch top
        add(new THREE.SphereGeometry(0.22, 8, 6), mats.winGlow, side * 0.68, 1.38, i * 0.75, 0, 0, 0, false)
          .scale.set(0.2, 0.55, 1);
      }
    }
    // End platforms with brass railings + hanging lanterns
    for (const ez of [-1.55, 1.55]) {
      add(new THREE.BoxGeometry(1.15, 0.08, 0.45), mats.wood, 0, 0.55, ez);
      for (const side of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6), mats.brass, side * 0.5, 0.9, ez, 0, 0, 0, false);
      }
      add(new THREE.CylinderGeometry(0.02, 0.02, 1.05, 6), mats.brass, 0, 1.22, ez, 0, 0, Math.PI / 2, false);
      add(new THREE.SphereGeometry(0.09, 8, 6), mats.warmGlow, 0, 1.15, ez, 0, 0, 0, false);
      add(new THREE.BoxGeometry(0.15, 0.12, 0.2), mats.iron, 0, 0.5, ez + Math.sign(ez) * 0.28);
    }
    // Wreaths on ends + eave garlands
    add(new THREE.TorusGeometry(0.18, 0.05, 6, 12), mats.pine, 0, 1.35, 1.38, 0, 0, 0, false);
    add(new THREE.TorusGeometry(0.18, 0.05, 6, 12), mats.pine, 0, 1.35, -1.38, 0, 0, 0, false);
    addGarlandRow(g, mats, 0, 1.68, 1.15, 11);
    // Bogies
    for (const z of [0.95, -0.95]) {
      add(new THREE.BoxGeometry(1.05, 0.1, 0.5), mats.iron, 0, 0.26, z);
      addBogieWheel(-0.48, z + 0.12, 0.22);
      addBogieWheel(0.48, z + 0.12, 0.22);
      addBogieWheel(-0.48, z - 0.12, 0.22);
      addBogieWheel(0.48, z - 0.12, 0.22);
    }
  } else if (kind === 'flat') {
    add(new THREE.BoxGeometry(1.25, 0.18, 2.5), mats.woodDark, 0, 0.42, 0);
    // Stake sides
    for (const side of [-1, 1]) {
      for (let i = -3; i <= 3; i++) {
        add(new THREE.BoxGeometry(0.06, 0.55, 0.06), mats.wood, side * 0.58, 0.72, i * 0.32);
      }
      add(new THREE.BoxGeometry(0.05, 0.05, 2.3), mats.wood, side * 0.58, 0.98, 0);
    }
    // Ribboned presents
    const gifts = [
      [mats.red, -0.25, 0.78, 0.45, 0.5, 0.45, 0.5],
      [mats.green, 0.28, 0.85, -0.15, 0.4, 0.55, 0.4],
      [mats.blue, -0.15, 0.72, -0.55, 0.35, 0.35, 0.35],
      [mats.gold, 0.2, 0.7, 0.55, 0.3, 0.3, 0.3],
    ];
    for (const [mat, x, y, z, sx, sy, sz] of gifts) {
      add(new THREE.BoxGeometry(sx, sy, sz), mat, x, y, z);
      add(new THREE.BoxGeometry(sx * 0.15, sy + 0.02, sz + 0.02), mats.brass, x, y, z, 0, 0, 0, false);
      add(new THREE.BoxGeometry(sx + 0.02, sy + 0.02, sz * 0.15), mats.brass, x, y, z, 0, 0, 0, false);
    }
    // Lit mini tree
    add(new THREE.CylinderGeometry(0.05, 0.07, 0.25, 6), mats.woodDark, 0.05, 0.65, 0.05);
    add(new THREE.ConeGeometry(0.38, 0.7, 8), mats.pine, 0.05, 1.05, 0.05);
    add(new THREE.ConeGeometry(0.28, 0.5, 8), mats.pine, 0.05, 1.35, 0.05);
    add(new THREE.ConeGeometry(0.2, 0.3, 8), mats.snow, 0.05, 1.55, 0.05, 0, 0, 0, false);
    add(new THREE.OctahedronGeometry(0.1, 0), mats.starGold, 0.05, 1.72, 0.05, 0, 0, 0, false);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(new THREE.SphereGeometry(0.05, 5, 4), mats.twinkle[i % 4],
        0.05 + Math.cos(a) * 0.22, 1.15 + (i % 3) * 0.12, 0.05 + Math.sin(a) * 0.22, 0, 0, 0, false);
    }
    for (const z of [0.75, -0.75]) {
      add(new THREE.BoxGeometry(1.05, 0.1, 0.45), mats.iron, 0, 0.26, z);
      addBogieWheel(-0.48, z, 0.22);
      addBogieWheel(0.48, z, 0.22);
    }
  } else {
    // Cupola caboose
    add(new THREE.BoxGeometry(1.2, 0.2, 2.4), mats.woodDark, 0, 0.38, 0);
    add(new THREE.BoxGeometry(1.28, 1.15, 2.3), mats.cabooseRed, 0, 1.08, 0);
    // Cupola
    add(new THREE.BoxGeometry(0.95, 0.75, 0.95), mats.cabooseRed, 0, 1.9, 0);
    add(new THREE.BoxGeometry(1.35, 0.1, 2.4), mats.snow, 0, 1.7, 0, 0, 0, 0, false);
    add(new THREE.BoxGeometry(1.05, 0.1, 1.05), mats.snow, 0, 2.32, 0, 0, 0, 0, false);
    add(new THREE.BoxGeometry(1.3, 0.04, 2.32), mats.brass, 0, 0.6, 0, 0, 0, 0, false);
    // Upper + lower glowing windows
    add(new THREE.BoxGeometry(0.55, 0.35, 0.06), mats.winGlow, 0, 2.0, 0.5, 0, 0, 0, false);
    add(new THREE.BoxGeometry(0.55, 0.35, 0.06), mats.winGlow, 0, 2.0, -0.5, 0, 0, 0, false);
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.05, 0.35, 0.45), mats.winGlow, side * 0.5, 2.0, 0, 0, 0, 0, false);
      add(new THREE.BoxGeometry(0.05, 0.42, 0.48), mats.winGlow, side * 0.66, 1.15, 0.45, 0, 0, 0, false);
      add(new THREE.BoxGeometry(0.05, 0.42, 0.48), mats.winGlow, side * 0.66, 1.15, -0.45, 0, 0, 0, false);
    }
    // End balcony + railings + tail marker lanterns
    add(new THREE.BoxGeometry(1.15, 0.08, 0.45), mats.wood, 0, 0.55, -1.35);
    for (const side of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 6), mats.brass, side * 0.48, 0.95, -1.35);
      add(new THREE.SphereGeometry(0.1, 8, 6), mats.warmGlow, side * 0.4, 1.35, -1.55, 0, 0, 0, false);
      add(new THREE.BoxGeometry(0.12, 0.18, 0.12), mats.red, side * 0.4, 1.2, -1.55, 0, 0, 0, false);
    }
    add(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), mats.brass, 0, 1.3, -1.35, 0, 0, Math.PI / 2, false);
    add(new THREE.TorusGeometry(0.16, 0.045, 6, 12), mats.pine, 0, 1.4, -1.18, 0, 0, 0, false);
    for (const z of [0.7, -0.55]) {
      add(new THREE.BoxGeometry(1.05, 0.1, 0.45), mats.iron, 0, 0.26, z);
      addBogieWheel(-0.48, z, 0.22);
      addBogieWheel(0.48, z, 0.22);
    }
  }

  g.userData.wheels = wheels;
  g.userData.driveWheels = driveWheels;
  return g;
}

function buildFestiveTrain(parent, batch, mats) {
  const trackMeta = buildTrainTrack(batch, mats);
  // Station sign (non-batched for unique material)
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.85, 0.12), [
    mats.gold, mats.gold, mats.gold, mats.gold, trackMeta.signMat, mats.woodDark,
  ]);
  board.position.set(trackMeta.station.x + 2.4, G + 2.85, trackMeta.station.z);
  board.rotation.y = trackMeta.station.yaw;
  parent.add(board);

  const trainRoot = new THREE.Group();
  trainRoot.name = 'AdventExpress';
  parent.add(trainRoot);

  const kinds = ['loco', 'tender', 'coach', 'coach', 'flat', 'caboose'];
  const cars = kinds.map((k) => {
    const car = makeTrainCar(mats, k);
    trainRoot.add(car);
    return car;
  });

  // Richer steam puffs from the flared stack
  const steam = [];
  const steamGeo = new THREE.SphereGeometry(0.2, 10, 8);
  const steamMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8fc, transparent: true, opacity: 0.6, roughness: 1, depthWrite: false,
  });

  // Per-gap loop fractions so longer loco/tender don't overlap following cars
  const gapAfter = [0.038, 0.028, 0.032, 0.032, 0.028, 0];
  const carOffsets = [];
  {
    let acc = 0;
    for (let i = 0; i < kinds.length; i++) {
      carOffsets.push(acc);
      acc += gapAfter[i];
    }
  }
  let t = 0;
  const speed = 0.032; // loops per second
  const wheelSpin = Math.PI * 22;

  function animateRods(loco, ang) {
    const gear = loco.userData.rodGear;
    if (!gear) return;
    for (const r of gear) {
      const crankZ = Math.sin(ang) * r.crankR;
      const crankY = Math.cos(ang) * r.crankR;
      // Crosshead slides along cylinder axis
      const slide = Math.sin(ang) * 0.2;
      r.crosshead.position.z = r.crossBaseZ + slide;
      r.piston.position.z = r.crossBaseZ + 0.2 + slide * 0.5;
      // Main rod from front drive crank to crosshead
      const z0 = r.driveZ0 + crankZ;
      const y0 = (r.driveY || 0.44) + crankY;
      const z1 = r.crosshead.position.z;
      const y1 = r.crosshead.position.y;
      r.mainRod.position.set(r.side * 0.72, (y0 + y1) / 2, (z0 + z1) / 2);
      r.mainRod.rotation.x = Math.atan2(y1 - y0, z1 - z0);
      r.mainRod.scale.z = Math.max(0.35, Math.hypot(z1 - z0, y1 - y0) / 1.05);
      // Side rod between drive wheels
      const z2 = r.driveZ1 + crankZ;
      const y2 = (r.driveY || 0.44) + crankY;
      r.sideRod.position.set(r.side * 0.72, (y0 + y2) / 2, (z0 + z2) / 2);
      r.sideRod.rotation.x = Math.atan2(y2 - y0, z2 - z0);
      r.sideRod.scale.z = Math.max(0.35, Math.hypot(z2 - z0, y2 - y0) / 0.95);
    }
  }

  function placeCars(time, night = false) {
    const ang = time * wheelSpin;
    for (let i = 0; i < cars.length; i++) {
      const ct = (time - carOffsets[i] + 1) % 1;
      const p = ellipsePoint(ct, TRAIN.cx, TRAIN.cz, TRAIN.rx, TRAIN.rz);
      cars[i].position.set(p.x, G, p.z);
      cars[i].rotation.y = p.yaw;
      for (const w of cars[i].userData.wheels || []) {
        w.rotation.x = ang;
      }
      if (cars[i].userData.rodGear) animateRods(cars[i], ang);
      const hl = cars[i].userData.headlight;
      if (hl) hl.intensity = night ? 32 : 9;
    }
  }
  placeCars(0);

  function update(dt, active, night = false) {
    if (!active) return;
    t = (t + dt * speed) % 1;
    placeCars(t, night);
    // Steam puffs
    if (Math.random() < dt * 10) {
      const loco = cars[0];
      loco.updateMatrixWorld(true);
      const puff = new THREE.Mesh(steamGeo, steamMat.clone());
      const stackLocal = (loco.userData.stackLocal || new THREE.Vector3(0, 2.35, 1.25)).clone();
      stackLocal.applyMatrix4(loco.matrixWorld);
      puff.position.copy(stackLocal);
      parent.add(puff);
      steam.push({
        mesh: puff,
        life: 1.35,
        vx: (Math.random() - 0.5) * 0.5,
        vy: 1.4 + Math.random() * 1.1,
        vz: (Math.random() - 0.5) * 0.5,
      });
    }
    for (let i = steam.length - 1; i >= 0; i--) {
      const s = steam[i];
      s.life -= dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(1 + (1.35 - s.life) * 1.6);
      s.mesh.material.opacity = Math.max(0, s.life * 0.45);
      if (s.life <= 0) {
        parent.remove(s.mesh);
        s.mesh.material.dispose();
        steam.splice(i, 1);
      }
    }
  }

  return { update, cars };
}

// ---- Outdoor Ice Rink (south lawn) --------------------------------------------------------
const RINK = { cx: 38, cz: 261, hw: 7.2, hd: 5.4 };

function makeSkater(mats, palette) {
  const g = new THREE.Group();
  const body = colorMat(palette, 0.65);
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  add(new THREE.SphereGeometry(0.14, 10, 8), colorMat(0xf0c8a8, 0.7), 0, 1.55, 0);
  add(new THREE.CylinderGeometry(0.16, 0.18, 0.7, 10), body, 0, 1.05, 0);
  // Arms
  const leftArm = add(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8), body, -0.28, 1.15, 0);
  const rightArm = add(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8), body, 0.28, 1.15, 0);
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.5, 8), colorMat(0x2a2e38, 0.7), -0.1, 0.45, 0);
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.5, 8), colorMat(0x2a2e38, 0.7), 0.1, 0.45, 0);
  // Skate blades
  add(new THREE.BoxGeometry(0.06, 0.04, 0.38), mats.railSteel, -0.1, 0.06, 0.02, 1, 1, 1);
  add(new THREE.BoxGeometry(0.06, 0.04, 0.38), mats.railSteel, 0.1, 0.06, 0.02, 1, 1, 1);
  // Scarf
  add(new THREE.TorusGeometry(0.17, 0.04, 6, 10), mats.redVelvet, 0, 1.38, 0);
  g.userData.leftArm = leftArm;
  g.userData.rightArm = rightArm;
  return g;
}

function buildIceRink(parent, batch, mats) {
  const { cx, cz, hw, hd } = RINK;
  // Glossy ice slab (slightly above grade so players can walk onto it)
  const iceMesh = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.08, hd * 2), mats.ice);
  iceMesh.position.set(cx, G + 0.05, cz);
  iceMesh.receiveShadow = true;
  parent.add(iceMesh);

  // Snowbanks around the boards
  for (const [sx, sz, sw, sd] of [
    [0, -hd - 0.7, hw + 0.6, 0.7],
    [0, hd + 0.7, hw + 0.6, 0.7],
    [-hw - 0.7, 0, 0.7, hd + 0.4],
    [hw + 0.7, 0, 0.7, hd + 0.4],
  ]) {
    batch.add(placed(new THREE.BoxGeometry(sw * 2, 0.55, sd * 2), cx + sx, G + 0.22, cz + sz), mats.snow, false);
  }

  // Wooden rink boards + top rail (leave a south entry gap)
  for (let i = 0; i < 28; i++) {
    const t = i / 28;
    if (t > 0.42 && t < 0.58) continue; // entry gap on south side
    const a = t * Math.PI * 2;
    // Rounded-rect-ish ring using ellipse around rink
    const px = cx + Math.cos(a) * (hw + 0.15);
    const pz = cz + Math.sin(a) * (hd + 0.15);
    const ang = a + Math.PI / 2;
    batch.add(placed(new THREE.BoxGeometry(1.55, 0.85, 0.12), px, G + 0.5, pz, ang), mats.wood);
    batch.add(placed(new THREE.BoxGeometry(1.55, 0.08, 0.14), px, G + 0.96, pz, ang), mats.woodDark);
  }

  // Corner posts with warm string-light spans
  const posts = [
    [cx - hw - 0.2, cz - hd - 0.2],
    [cx + hw + 0.2, cz - hd - 0.2],
    [cx + hw + 0.2, cz + hd + 0.2],
    [cx - hw - 0.2, cz + hd + 0.2],
  ];
  posts.forEach(([px, pz], i) => {
    batch.add(placed(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 8), px, G + 1.6, pz), mats.iron);
    batch.add(placed(new THREE.SphereGeometry(0.12, 8, 6), px, G + 3.25, pz), mats.warmGlow, false);
    const [nx, nz] = posts[(i + 1) % 4];
    for (let k = 1; k <= 7; k++) {
      const f = k / 8;
      const lx = px + (nx - px) * f;
      const lz = pz + (nz - pz) * f;
      const sag = Math.sin(f * Math.PI) * 0.45;
      batch.add(placed(new THREE.SphereGeometry(0.08, 6, 5), lx, G + 3.05 - sag, lz), mats.twinkle[k % 4], false);
    }
  });

  // Benches outside the north board
  for (const bx of [-3.2, 3.2]) {
    batch.add(placed(new THREE.BoxGeometry(1.8, 0.12, 0.45), cx + bx, G + 0.48, cz - hd - 1.6), mats.wood);
    batch.add(placed(new THREE.BoxGeometry(1.8, 0.55, 0.1), cx + bx, G + 0.85, cz - hd - 1.85), mats.wood);
    batch.add(placed(new THREE.BoxGeometry(0.12, 0.45, 0.12), cx + bx - 0.7, G + 0.25, cz - hd - 1.55), mats.woodDark);
    batch.add(placed(new THREE.BoxGeometry(0.12, 0.45, 0.12), cx + bx + 0.7, G + 0.25, cz - hd - 1.55), mats.woodDark);
  }
  // Brazier for cocoa warmth
  batch.add(placed(new THREE.CylinderGeometry(0.35, 0.42, 0.55, 10), cx, G + 0.35, cz - hd - 2.5), mats.iron);
  batch.add(placed(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 10), cx, G + 0.7, cz - hd - 2.5), mats.warmGlow, false);

  // Soft rink light
  const rinkLight = new THREE.PointLight(0xffd9a0, 28, 22, 1.5);
  rinkLight.position.set(cx, G + 4.2, cz);
  rinkLight.visible = false;
  rinkLight.userData.baseIntensity = 28;
  rinkLight.userData.baseDist = 22;
  parent.add(rinkLight);

  // Animated skaters
  const palettes = [0xb0282f, 0x1e5c36, 0x264173, 0xc9a27a, 0x8f1e24];
  const skaters = palettes.map((hex, i) => {
    const s = makeSkater(mats, hex);
    parent.add(s);
    return {
      mesh: s,
      t: i / palettes.length,
      speed: 0.08 + (i % 3) * 0.015,
      radius: 0.55 + (i % 3) * 0.12,
      armPhase: i * 1.3,
    };
  });

  // Player can walk onto the ice — no solid collider over the surface.
  // Soft edge colliders only on boards (except south entry).
  addObb(cx, cz - hd - 0.2, hw + 0.4, 0.35, 0, G, G + 1.1);
  addObb(cx - hw - 0.2, cz, 0.35, hd * 0.7, 0, G, G + 1.1);
  addObb(cx + hw + 0.2, cz, 0.35, hd * 0.7, 0, G, G + 1.1);

  function update(dt, phase, active) {
    if (!active) return;
    for (const sk of skaters) {
      sk.t = (sk.t + dt * sk.speed) % 1;
      const a = sk.t * Math.PI * 2;
      const px = cx + Math.cos(a) * hw * sk.radius;
      const pz = cz + Math.sin(a) * hd * sk.radius;
      sk.mesh.position.set(px, G + 0.09, pz);
      sk.mesh.rotation.y = a + Math.PI / 2;
      // Gentle arm sway / lean
      const sway = Math.sin(phase * 6 + sk.armPhase) * 0.35;
      if (sk.mesh.userData.leftArm) sk.mesh.userData.leftArm.rotation.z = 0.6 + sway;
      if (sk.mesh.userData.rightArm) sk.mesh.userData.rightArm.rotation.z = -0.6 - sway;
      sk.mesh.rotation.z = Math.sin(phase * 5 + sk.armPhase) * 0.08;
    }
  }

  return { update, light: rinkLight, skaters };
}

// ---- Falling Snow Particle System (active only near the Christmas Village) ----------------
function buildSnowfall(parent) {
  const COUNT = 850;
  const positions = new Float32Array(COUNT * 3);
  const speeds = new Float32Array(COUNT);
  const phases = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    positions[i * 3] = VILLAGE.cx + (Math.random() - 0.5) * 124;
    positions[i * 3 + 1] = G + 0.5 + Math.random() * 24;
    positions[i * 3 + 2] = VILLAGE.cz + (Math.random() - 0.5) * 104;
    speeds[i] = 1.4 + Math.random() * 1.8;
    phases[i] = Math.random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  // Soft circular snowflake sprite texture
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(240,248,255,0.85)');
  g.addColorStop(1, 'rgba(240,248,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);

  const mat = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(c),
    size: 0.32,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  parent.add(points);
  return { points, positions, speeds, phases, count: COUNT };
}

// ---- Main Builder -------------------------------------------------------------------------
export function buildChristmasVillage(scene) {
  const root = new THREE.Group();
  root.name = 'AdventVillage';
  scene.add(root);

  const mats = makeMaterials();
  const batch = makeBatcher();
  let seed = 12252026;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // 1. Twin Grand Welcome Archways (West & East entrances)
  addArchway(root, batch, mats, VILLAGE.westGate.x, VILLAGE.cz, -1);
  addArchway(root, batch, mats, VILLAGE.eastGate.x, VILLAGE.cz, 1);

  // 2. Overhead Twinkling Light-Tunnel Arches along West & East Drive-Through Boulevards
  [-10, -3, 4, 11].forEach((x, i) => addLightArch(batch, mats, x, VILLAGE.cz, 4.35, 5.45, i));
  [65, 72, 79, 86].forEach((x, i) => addLightArch(batch, mats, x, VILLAGE.cz, 4.35, 5.45, i + 2));

  // 3. Giant Candy Canes & Victorian Lanterns lining the entire drive-through avenue + roundabout
  for (const x of [-13.5, -6.5, 0.5, 7.5, 14.5, 61.5, 68.5, 75.5, 82.5, 89.5]) {
    for (const side of [-1, 1]) {
      addCandyCane(batch, mats, x, VILLAGE.cz + side * 4.75, side > 0 ? Math.PI / 2 : -Math.PI / 2, 1.05);
    }
  }
  for (const x of [-9.5, 4.5, 71.5, 85.5]) {
    for (const side of [-1, 1]) {
      addLantern(batch, mats, x, VILLAGE.cz + side * 5.2);
    }
  }
  // Roundabout outer ring candy canes & lanterns (skipping the West & East roadway openings)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.34) continue; // keep west/east entry lanes completely open
    const rx = VILLAGE.cx + Math.cos(a) * 23.6;
    const rz = VILLAGE.cz + Math.sin(a) * 23.6;
    if (i % 2 === 0) addLantern(batch, mats, rx, rz);
    else addCandyCane(batch, mats, rx, rz, -a + Math.PI / 2, 1.15);
  }

  // 4. Towering Centerpiece Christmas Tree Plaza & Spinning Star
  const starGroup = addCenterpieceTree(root, batch, mats);

  // 5. Twenty-four richly detailed Advent houses (timber / brick / plaster / stone)
  const chalets = [
    // West boulevard — south of road (doors 1–4)
    { door: 1, x: -12, z: 211.4, angle: 0, title: 'MULLED WINE', sub: 'DOOR 1', wallHex: 0x8a3a2e, shutterHex: 0x1e5c36, style: 'brick', lodge: true },
    { door: 2, x: -3.5, z: 211.2, angle: 0.04, title: 'GINGERBREAD', sub: 'DOOR 2', wallHex: 0x9c6236, shutterHex: 0x215c38, style: 'plank', lodge: true },
    { door: 3, x: 5, z: 211.4, angle: -0.04, title: 'GENERAL STORE', sub: 'DOOR 3', wallHex: 0xc9b597, shutterHex: 0x8f1e24, style: 'plaster' },
    { door: 4, x: 13.5, z: 211.6, angle: 0.06, title: 'CRECHE STABLE', sub: 'DOOR 4', wallHex: 0x6b452c, shutterHex: 0x1e5c36, style: 'plank' },
    // West boulevard — north of road (doors 5–8)
    { door: 5, x: -12, z: 236.6, angle: Math.PI, title: "SANTA'S GROTTO", sub: 'DOOR 5', wallHex: 0x9e2428, shutterHex: 0x1e5c36, style: 'plank', lodge: true },
    { door: 6, x: -3.5, z: 236.8, angle: Math.PI - 0.04, title: 'PAINTED CHALET', sub: 'DOOR 6', wallHex: 0xe2c4b4, shutterHex: 0x9e2428, style: 'plaster', lodge: true },
    { door: 7, x: 5, z: 236.6, angle: Math.PI + 0.04, title: 'LOOKOUT HUT', sub: 'DOOR 7', wallHex: 0x5a4a3a, shutterHex: 0x24593a, style: 'stone' },
    { door: 8, x: 13.5, z: 236.4, angle: Math.PI - 0.06, title: 'CANAL HOUSE', sub: 'DOOR 8', wallHex: 0x7a3a32, shutterHex: 0x264173, style: 'brick', lodge: true },
    // Plaza ring — keep clear of the 18.5 m roadway (doors 9–18)
    { door: 9, x: 22, z: 200.2, angle: 0.55, title: 'CAPE COD', sub: 'DOOR 9', wallHex: 0xd9cfc0, shutterHex: 0x264173, style: 'plaster' },
    { door: 10, x: 30, z: 196.8, angle: 0.2, title: 'VILLAGE STATION', sub: 'DOOR 10', wallHex: 0x8a3a2e, shutterHex: 0x1e5c36, style: 'brick', lodge: true },
    { door: 11, x: 46, z: 196.8, angle: -0.2, title: 'SWEETSHOP', sub: 'DOOR 11', wallHex: 0xb0282f, shutterHex: 0x1d5b35, style: 'plank' },
    { door: 12, x: 54, z: 200.2, angle: -0.55, title: 'MOUNTAIN CHURCH', sub: 'DOOR 12', wallHex: 0x6e6a64, shutterHex: 0x9e2428, style: 'stone', lodge: true },
    { door: 13, x: 63.2, z: 212.2, angle: -Math.PI / 2, title: 'ELF COTTAGE', sub: 'DOOR 13', wallHex: 0x24593a, shutterHex: 0x9e2428, style: 'plank' },
    { door: 14, x: 63.2, z: 235.8, angle: -Math.PI / 2, title: 'BOOKSHOP', sub: 'DOOR 14', wallHex: 0x6b452c, shutterHex: 0x1e5c36, style: 'plaster', lodge: true },
    { door: 15, x: 54, z: 247.8, angle: Math.PI + 0.55, title: 'SNOW CHAPEL', sub: 'DOOR 15', wallHex: 0xe8e2d6, shutterHex: 0x264173, style: 'plaster', lodge: true },
    { door: 16, x: 46, z: 251.2, angle: Math.PI + 0.2, title: 'SNOW GLOBE', sub: 'DOOR 16', wallHex: 0x265d63, shutterHex: 0x9c2026, style: 'plank' },
    { door: 17, x: 30, z: 251.2, angle: Math.PI - 0.2, title: 'KONDITOREI', sub: 'DOOR 17', wallHex: 0xc9a27a, shutterHex: 0x8f1e24, style: 'plaster' },
    { door: 18, x: 22, z: 247.8, angle: Math.PI - 0.55, title: "SANTA'S WORKSHOP", sub: 'DOOR 18', wallHex: 0x9e2428, shutterHex: 0x1e5c36, style: 'plank', lodge: true },
    // East boulevard (doors 19–24)
    { door: 19, x: 70, z: 211.4, angle: 0, title: 'TOY SHOP', sub: 'DOOR 19', wallHex: 0xc9b597, shutterHex: 0x9e2428, style: 'plank', lodge: true },
    { door: 20, x: 78.5, z: 211.2, angle: 0.05, title: 'TOWNHOUSE', sub: 'DOOR 20', wallHex: 0x7a3a32, shutterHex: 0x1e5c36, style: 'brick', lodge: true },
    { door: 21, x: 87, z: 211.5, angle: -0.03, title: 'CAROUSEL KIOSK', sub: 'DOOR 21', wallHex: 0xb0282f, shutterHex: 0x215c38, style: 'plank' },
    { door: 22, x: 70, z: 236.6, angle: Math.PI, title: 'CHEESE SHOP', sub: 'DOOR 22', wallHex: 0xe2c4b4, shutterHex: 0x8f1e24, style: 'plaster' },
    { door: 23, x: 78.5, z: 236.8, angle: Math.PI - 0.05, title: 'DINER', sub: 'DOOR 23', wallHex: 0x264173, shutterHex: 0x9c2026, style: 'plank', lodge: true },
    { door: 24, x: 87, z: 236.5, angle: Math.PI + 0.03, title: 'ALPINE LODGE', sub: 'DOOR 24', wallHex: 0x6b452c, shutterHex: 0x1e5c36, style: 'fachwerk', lodge: true },
  ];
  chalets.forEach((c, i) => addChalet(root, batch, mats, c, i));

  // 6. Santa's Sleigh (just south of the Advent Express oval) + Gazebo west of the ice rink
  addSantaSleigh(batch, mats, 35.5, 197.5, -0.18);
  addFestiveGazebo(batch, mats, 18, 255.5);

  // 6b. Festive Advent Express (north lawn) + outdoor ice rink (south lawn)
  const train = buildFestiveTrain(root, batch, mats);
  const rink = buildIceRink(root, batch, mats);

  // 7. Mischievous Animated Snowmen scattered along the drive-through lawns (throw snowballs at cars!)
  const snowmanSpecs = [
    [-12.5, 217, 0.35, 1.05],
    [-12.5, 231, Math.PI - 0.35, 1.0],
    [13.5, 217.5, -0.45, 0.95],
    [13.5, 230.5, Math.PI + 0.4, 1.0],
    [26, 206.5, 0.6, 0.95],
    [50, 241.5, Math.PI + 0.6, 0.98],
    [62.5, 217.5, 0.45, 1.0],
    [62.5, 230.5, Math.PI - 0.4, 0.95],
    [88.5, 231, Math.PI + 0.3, 1.1],
    [45.5, 196.5, 0.1, 0.92],
  ];
  const snowmen = snowmanSpecs.map(([sx, sz, sry, sc], i) => createSnowman(root, mats, sx, sz, sry, sc, i));

  // 8. Ring of Snow-Dusted Pine Trees framing the outer park perimeter (zero road overlap!)
  const isClearForTree = (tx, tz) => {
    if (!pointInPolygon(tx, tz, VILLAGE_POLY)) return false;
    // Stay well clear of West/East drive-through road corridor
    if (Math.abs(tz - VILLAGE.cz) < 16.5 && tx > -25 && tx < 102) return false;
    // Stay outside central roundabout & Advent house ring
    if (Math.hypot(tx - VILLAGE.cx, tz - VILLAGE.cz) < 38) return false;
    // Stay clear of sleigh, train oval, gazebo & ice rink
    if (Math.hypot(tx - 38, tz - 197.5) < 9.5) return false;
    if (Math.hypot(tx - TRAIN.cx, tz - TRAIN.cz) < Math.max(TRAIN.rx, TRAIN.rz) + 4) return false;
    if (Math.hypot(tx - 18, tz - 255.5) < 8.5) return false;
    if (Math.abs(tx - RINK.cx) < RINK.hw + 3 && Math.abs(tz - RINK.cz) < RINK.hd + 3) return false;
    return true;
  };
  let planted = 0;
  for (let tries = 0; tries < 550 && planted < 68; tries++) {
    const tx = -22 + rnd() * 121;
    const tz = 176 + rnd() * 96;
    if (!isClearForTree(tx, tz)) continue;
    const h = 5.8 + rnd() * 5.2;
    addSnowPine(batch, mats, tx, tz, h, rnd);
    addObb(tx, tz, 0.45, 0.45, 0, G, G + 3);
    planted++;
  }

  batch.flush(root);

  // 9. Warm Festive Point Lights (enabled dynamically when near the village, boosted at night)
  const lightSpecs = [
    [VILLAGE.cx, G + 8.5, VILLAGE.cz, 0xffd180, 95, 44],
    [VILLAGE.westGate.x, G + 5.2, VILLAGE.cz, 0xffcb78, 40, 26],
    [VILLAGE.eastGate.x, G + 5.2, VILLAGE.cz, 0xffcb78, 40, 26],
    [1, G + 5.2, VILLAGE.cz, 0xffd185, 36, 26],
    [75, G + 5.2, VILLAGE.cz, 0xffd185, 36, 26],
    [38, G + 4.8, 195, 0xffd796, 34, 24],
    [18, G + 4.8, 255, 0xffd796, 34, 24],
    [TRAIN.cx, G + 4.2, TRAIN.cz, 0xffd185, 30, 22],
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
  lights.push(rink.light);

  // 10. Falling Snow Particles
  const snow = buildSnowfall(root);

  // 11. Snowball Fight Engine (active when driving a car inside the Christmas Village!)
  const ballGeo = new THREE.SphereGeometry(0.15, 9, 8);
  const puffGeo = new THREE.SphereGeometry(0.095, 6, 5);
  const splatGeo = new THREE.SphereGeometry(0.15, 9, 7);
  const ballMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: new THREE.Color(0xcfdff2), emissiveIntensity: 0.25, roughness: 0.78,
  });
  const snowballs = [];
  const puffs = [];
  const carSplats = [];
  const _handPos = new THREE.Vector3();
  const _hitLocal = new THREE.Vector3();
  const GRAV = 11.5;

  function spawnBurst(x, y, z) {
    for (let i = 0; i < 10; i++) {
      if (puffs.length >= 90) {
        const old = puffs.shift();
        root.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(puffGeo, ballMat);
      mesh.position.set(x, y, z);
      root.add(mesh);
      const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 1.8 + Math.random() * 3.2;
      puffs.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 1.2 + Math.random() * 2.8,
        vz: Math.sin(ang) * spd,
        life: 0.42 + Math.random() * 0.16,
        maxLife: 0.55,
      });
    }
  }

  function attachCarSplat(car, wx, wy, wz) {
    if (carSplats.length >= 12) {
      const old = carSplats.shift();
      old.mesh.parent?.remove(old.mesh);
    }
    const mesh = new THREE.Mesh(splatGeo, ballMat);
    mesh.scale.set(1.15, 0.28, 1.15);
    car.group.updateMatrixWorld();
    _hitLocal.set(wx, wy, wz);
    car.group.worldToLocal(_hitLocal);
    const { L, W, Ht, hood, bars } = car.spec;
    // Place splat flush on the car's hood or cabin roof (never floating over sloped corners)
    const onHood = !bars && (_hitLocal.x > L * 0.08 || Math.random() < 0.55);
    const lx = onHood
      ? THREE.MathUtils.clamp(_hitLocal.x, L * 0.14, L * 0.36)
      : THREE.MathUtils.clamp(_hitLocal.x, -L * 0.22, L * 0.08);
    const lz = THREE.MathUtils.clamp(_hitLocal.z, -W * 0.28, W * 0.28);
    const ly = onHood ? (hood || Ht * 0.62) + 0.01 : Ht - 0.01;
    mesh.position.set(lx, ly, lz);
    car.group.add(mesh);
    carSplats.push({ mesh, life: 2.6, maxLife: 2.6 });
  }

  function launchSnowball(sm, car) {
    sm.heldBall.getWorldPosition(_handPos);
    const sx = _handPos.x;
    const sy = _handPos.y;
    const sz = _handPos.z;
    const dist = Math.hypot(car.x - sx, car.z - sz);
    const flightT = THREE.MathUtils.clamp(dist / 17.5, 0.28, 1.25);
    // Lead the car's velocity slightly so snowballs land right on moving cars too!
    const cvx = Math.cos(car.heading) * car.speed;
    const cvz = -Math.sin(car.heading) * car.speed;
    const tx = car.x + cvx * flightT * 0.85 + (Math.random() - 0.5) * 0.7;
    const ty = G + Math.min(car.spec.Ht * 0.78, 1.35) + (Math.random() - 0.5) * 0.25;
    const tz = car.z + cvz * flightT * 0.85 + (Math.random() - 0.5) * 0.7;

    const mesh = new THREE.Mesh(ballGeo, ballMat);
    mesh.position.set(sx, sy, sz);
    mesh.castShadow = true;
    root.add(mesh);
    snowballs.push({
      mesh,
      x: sx,
      y: sy,
      z: sz,
      vx: (tx - sx) / flightT,
      vy: (ty - sy + 0.5 * GRAV * flightT * flightT) / flightT,
      vz: (tz - sz) / flightT,
      life: 2.4,
    });
  }

  let nightMode = false;
  function setNight(on) {
    nightMode = !!on;
    const mult = nightMode ? 2.35 : 1;
    const distMult = nightMode ? 1.45 : 1;
    for (const l of lights) {
      l.intensity = l.userData.baseIntensity * mult;
      l.distance = l.userData.baseDist * distMult;
    }
    for (const wm of mats.shopWindows) wm.emissiveIntensity = nightMode ? 1.55 : 0.9;
    mats.winGlow.emissiveIntensity = nightMode ? 2.1 : 1.35;
    mats.starGold.emissiveIntensity = nightMode ? 3.2 : 2.2;
  }

  let phase = 0;
  function update(dt, playerPos, garage, onSnowHit) {
    const dist = Math.hypot(playerPos.x - VILLAGE.cx, playerPos.z - VILLAGE.cz);
    const active = dist < 135;
    for (const l of lights) l.visible = active;
    snow.points.visible = active;
    if (!active) return;

    phase += dt;
    // Spin golden tree star gently
    starGroup.rotation.y = phase * 0.55;
    // Softly twinkle the 4 festive bulb colors out of phase (extra vivid at night!)
    const nBoost = nightMode ? 1.45 : 1;
    mats.twinkle[0].emissiveIntensity = (1.65 + 0.55 * Math.sin(phase * 2.6)) * nBoost;
    mats.twinkle[1].emissiveIntensity = (1.6 + 0.65 * Math.sin(phase * 3.1 + 1.5)) * nBoost;
    mats.twinkle[2].emissiveIntensity = (1.5 + 0.6 * Math.sin(phase * 2.8 + 3.1)) * nBoost;
    mats.twinkle[3].emissiveIntensity = (1.5 + 0.6 * Math.sin(phase * 3.4 + 4.7)) * nBoost;

    // Drift falling snow softly around the village
    const pos = snow.positions;
    for (let i = 0; i < snow.count; i++) {
      const idx = i * 3;
      pos[idx] += Math.sin(phase * 0.9 + snow.phases[i]) * dt * 0.65;
      pos[idx + 1] -= snow.speeds[i] * dt;
      pos[idx + 2] += Math.cos(phase * 0.75 + snow.phases[i]) * dt * 0.5;
      if (pos[idx + 1] < G + 0.1) {
        pos[idx] = VILLAGE.cx + ((i * 73) % 124) - 62 + Math.sin(phase + i) * 3;
        pos[idx + 1] = G + 22 + (i % 5);
        pos[idx + 2] = VILLAGE.cz + ((i * 41) % 104) - 52;
      }
    }
    snow.points.geometry.attributes.position.needsUpdate = true;

    // Advent Express + ice skaters
    train.update(dt, true, nightMode);
    rink.update(dt, phase, true);

    // ---- Snowmen tracking & snowball throws whenever driving a car through the village ----
    const car = garage?.car;
    const carInVillage = !!(car && inChristmasVillage(car.x, car.z));
    for (const sm of snowmen) {
      const dx = carInVillage ? car.x - sm.x : 0;
      const dz = carInVillage ? car.z - sm.z : 0;
      const dCar = carInVillage ? Math.hypot(dx, dz) : 999;

      // Turn snowman upper torso smoothly toward passing car, or relax back to base pose
      const wantYaw = dCar < 36 ? Math.atan2(dx, dz) - sm.baseYaw : 0;
      let diff = ((wantYaw - sm.torso.rotation.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      sm.torso.rotation.y += diff * Math.min(1, dt * 6);

      if (sm.windup > 0) {
        sm.windup -= dt;
        const p = 1 - Math.max(0, sm.windup) / 0.36;
        sm.throwArm.rotation.x = -p * 1.15; // cock throwing arm back
        sm.heldBall.visible = true;
        if (sm.windup <= 0) {
          sm.heldBall.visible = false;
          sm.follow = 0.26;
          if (carInVillage && dCar < 38) launchSnowball(sm, car);
        }
      } else if (sm.follow > 0) {
        sm.follow -= dt;
        const p = Math.max(0, sm.follow) / 0.26;
        sm.throwArm.rotation.x = 1.05 * p; // whip arm forward on release
      } else {
        sm.throwArm.rotation.x *= Math.max(0, 1 - dt * 8);
        sm.heldBall.visible = false;
        if (carInVillage && dCar > 4 && dCar < 34) {
          sm.cooldown -= dt;
          if (sm.cooldown <= 0) {
            sm.windup = 0.36;
            sm.cooldown = 1.75 + Math.random() * 1.65;
          }
        }
      }
    }

    // Advance airborne snowballs & check impacts against the car or ground
    for (let i = snowballs.length - 1; i >= 0; i--) {
      const b = snowballs[i];
      b.life -= dt;
      b.vy -= GRAV * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, b.y, b.z);

      let hitCar = false;
      if (car) {
        const dx = b.x - car.x;
        const dz = b.z - car.z;
        const c = Math.cos(car.heading);
        const s = Math.sin(car.heading);
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        const hitR = 0.35;
        if (
          Math.abs(lx) < car.spec.L * 0.5 + hitR &&
          Math.abs(lz) < car.spec.W * 0.5 + hitR &&
          b.y >= G + 0.15 &&
          b.y <= G + car.spec.Ht + 0.45
        ) {
          hitCar = true;
        }
      }

      if (hitCar || b.y <= G + 0.12 || b.life <= 0) {
        if (hitCar) {
          spawnBurst(b.x, b.y, b.z);
          attachCarSplat(car, b.x, b.y, b.z);
          onSnowHit?.({ cockpit: !garage.chase, car });
        } else if (b.y <= G + 0.12) {
          spawnBurst(b.x, G + 0.14, b.z);
        }
        root.remove(b.mesh);
        snowballs.splice(i, 1);
      }
    }

    // Animate snowburst splash particles
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.life -= dt;
      if (p.life <= 0) {
        root.remove(p.mesh);
        puffs.splice(i, 1);
        continue;
      }
      p.vy -= 9.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(G + 0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const sc = Math.max(0.05, p.life / p.maxLife);
      p.mesh.scale.setScalar(sc);
    }

    // Gently melt snow splats stuck on the car body
    for (let i = carSplats.length - 1; i >= 0; i--) {
      const sp = carSplats[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.mesh.parent?.remove(sp.mesh);
        carSplats.splice(i, 1);
        continue;
      }
      if (sp.life < 0.7) {
        const f = sp.life / 0.7;
        sp.mesh.scale.set(1.25 * f, 0.36 * f, 1.25 * f);
      }
    }
  }

  return { root, update, setNight, snowmen, snowballs };
}
