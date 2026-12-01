import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addObb } from './obstacles.js';
import { H } from './house.js';

// CC0 Advent Village kit (3DAssets.dev Christmas Village pack).
// Local copies live in public/models/advent-village/ — see LICENSE.txt there.
// threejsassets.com Advent/Christmas GLBs need a signed-in account or API key
// and were not bundled; this kit restyles the drive-through precinct as an
// Advent village of 24 numbered houses around the existing plaza & roads.

const BASE = import.meta.env.BASE_URL || './';
const ROOT = `${BASE}models/advent-village/`;
const G = H.grade;

const FILES = {
  cottage: 'cottage.glb',
  tree: 'tree.glb',
  fir: 'fir.glb',
  snowman: 'snowman.glb', // decorative only; throwing snowmen stay procedural
  sleigh: 'sleigh.glb',
  reindeer: 'reindeer.glb',
  lamppost: 'lamppost.glb',
  candyCane: 'candy-cane.glb',
  stall: 'stall.glb',
  garland: 'garland.glb',
  wreath: 'wreath.glb',
  giftSquare: 'gift-square.glb',
  giftTall: 'gift-tall.glb',
  giftHatbox: 'gift-hatbox.glb',
  giftSack: 'gift-sack.glb',
  northPole: 'north-pole.glb',
  bench: 'bench.glb',
  fence: 'fence.glb',
  lantern: 'lantern.glb',
};

const HOUSE_SCALE = 3.2;
const TREE_SCALE = 6.2;
const PROP_SCALE = 2.4;

/** 24 Advent doors — numbered cottages framing the drive-through & plaza. */
export const ADVENT_DOORS = [
  // West boulevard (south facing road)
  { n: 1, x: -11, z: 211.2, ry: 0 },
  { n: 2, x: -3.2, z: 211.0, ry: 0.04 },
  { n: 3, x: 5.2, z: 211.2, ry: -0.04 },
  { n: 4, x: 13.2, z: 211.4, ry: 0.08 },
  // West boulevard (north)
  { n: 5, x: -11, z: 236.8, ry: Math.PI },
  { n: 6, x: -3.2, z: 237.0, ry: Math.PI - 0.04 },
  { n: 7, x: 5.2, z: 236.8, ry: Math.PI + 0.04 },
  { n: 8, x: 13.2, z: 236.6, ry: Math.PI - 0.06 },
  // Plaza ring (outside the 18.5 m roadway)
  { n: 9, x: 22, z: 200.5, ry: 0.55 },
  { n: 10, x: 38, z: 196.2, ry: 0 },
  { n: 11, x: 54, z: 200.5, ry: -0.55 },
  { n: 12, x: 62.5, z: 212.5, ry: -Math.PI / 2 },
  { n: 13, x: 62.5, z: 235.5, ry: -Math.PI / 2 },
  { n: 14, x: 54, z: 247.5, ry: Math.PI + 0.55 },
  { n: 15, x: 38, z: 251.8, ry: Math.PI },
  { n: 16, x: 22, z: 247.5, ry: Math.PI - 0.55 },
  { n: 17, x: 13.5, z: 235.5, ry: Math.PI / 2 },
  { n: 18, x: 13.5, z: 212.5, ry: Math.PI / 2 },
  // East boulevard
  { n: 19, x: 70, z: 211.2, ry: 0 },
  { n: 20, x: 78.5, z: 211.0, ry: 0.05 },
  { n: 21, x: 87, z: 211.3, ry: -0.03 },
  { n: 22, x: 70, z: 236.8, ry: Math.PI },
  { n: 23, x: 78.5, z: 237.0, ry: Math.PI - 0.05 },
  { n: 24, x: 87, z: 236.7, ry: Math.PI + 0.03 },
];

const HOUSE_TINTS = [
  0xc9a27a, 0xb0282f, 0x24593a, 0xc9b597, 0x264173, 0x8a5836,
  0x9e2428, 0x265d63, 0x6b452c, 0x8c232d, 0x1e5c36, 0x9c6236,
];

function doorPlaque(n) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7f141b';
  ctx.beginPath();
  const r = 18;
  ctx.moveTo(8 + r, 8);
  ctx.arcTo(120, 8, 120, 120, r);
  ctx.arcTo(120, 120, 8, 120, r);
  ctx.arcTo(8, 120, 8, 8, r);
  ctx.arcTo(8, 8, 120, 8, r);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#efc24d';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#efc24d';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.55,
    metalness: 0.08,
    emissive: new THREE.Color(0x3a1014),
    emissiveIntensity: 0.35,
  });
}

function prep(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
        m.side = THREE.FrontSide;
      }
    }
  });
  return root;
}

function cloneAt(template, x, y, z, ry = 0, scale = 1) {
  const g = template.clone(true);
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.scale.setScalar(scale);
  return g;
}

function tintCottage(root, hex) {
  const target = new THREE.Color(hex);
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const wasArray = Array.isArray(o.material);
    const mats = wasArray ? o.material : [o.material];
    const next = mats.map((m) => {
      const c = m.clone();
      if (!c.color) return c;
      // Keep snow / dark / emissive bits; tint mid-value wall colors
      const lum = c.color.r * 0.3 + c.color.g * 0.59 + c.color.b * 0.11;
      if (lum > 0.18 && lum < 0.82 && c.color.g < 0.85) {
        c.color.copy(target);
        c.color.offsetHSL(0, 0, (lum - 0.45) * 0.25);
      }
      return c;
    });
    o.material = wasArray ? next : next[0];
  });
}

async function loadTemplates() {
  const loader = new GLTFLoader();
  const out = {};
  await Promise.all(
    Object.entries(FILES).map(async ([key, file]) => {
      const gltf = await loader.loadAsync(`${ROOT}${file}`);
      out[key] = prep(gltf.scene);
    }),
  );
  return out;
}

function placeHouse(parent, templates, door) {
  const house = cloneAt(templates.cottage, door.x, G, door.z, door.ry, HOUSE_SCALE);
  tintCottage(house, HOUSE_TINTS[(door.n - 1) % HOUSE_TINTS.length]);
  parent.add(house);

  // Number plaque on the street-facing facade
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), doorPlaque(door.n));
  const forward = new THREE.Vector3(Math.sin(door.ry), 0, Math.cos(door.ry));
  plaque.position.set(
    door.x + forward.x * 1.15 * HOUSE_SCALE * 0.35,
    G + 1.55 * HOUSE_SCALE * 0.42,
    door.z + forward.z * 1.15 * HOUSE_SCALE * 0.35,
  );
  plaque.rotation.y = door.ry;
  parent.add(plaque);

  // Small wreath above the door
  const wreath = cloneAt(
    templates.wreath,
    door.x + forward.x * 1.05,
    G + 2.35 * HOUSE_SCALE * 0.55,
    door.z + forward.z * 1.05,
    door.ry,
    1.6,
  );
  parent.add(wreath);

  addObb(door.x, door.z, 3.2, 2.6, door.ry, G, G + 6.5);
}

/**
 * Loads CC0 Advent kit GLBs into the existing village root.
 * Roads, snow, light arches, and throwing snowmen stay in christmas.js.
 * @param {THREE.Object3D} root
 * @param {{ cx:number, cz:number, westGate:{x:number,z:number}, eastGate:{x:number,z:number} }} village
 */
export async function dressAdventVillage(root, village, { onReady } = {}) {
  const { cx, cz, westGate, eastGate } = village;
  const templates = await loadTemplates();
  const kit = new THREE.Group();
  kit.name = 'AdventVillageKit';
  root.add(kit);

  // 24 numbered Advent cottages
  for (const door of ADVENT_DOORS) placeHouse(kit, templates, door);

  // Plaza island (replaces procedural plaza when legacy decor is hidden)
  const stone = new THREE.Mesh(
    new THREE.CylinderGeometry(12.6, 12.9, 0.24, 36),
    new THREE.MeshStandardMaterial({ color: 0x8a8680, roughness: 0.92 }),
  );
  stone.position.set(cx, G + 0.12, cz);
  stone.receiveShadow = true;
  kit.add(stone);
  const snowPad = new THREE.Mesh(
    new THREE.CylinderGeometry(12.2, 12.3, 0.28, 36),
    new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.88 }),
  );
  snowPad.position.set(cx, G + 0.14, cz);
  snowPad.receiveShadow = true;
  kit.add(snowPad);
  const curb = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 4.9, 0.55, 16),
    new THREE.MeshStandardMaterial({ color: 0x9e2428, roughness: 0.7 }),
  );
  curb.position.set(cx, G + 0.275, cz);
  kit.add(curb);

  // Hero tree on the plaza island
  const tree = cloneAt(templates.tree, cx, G + 0.35, cz, 0, TREE_SCALE);
  kit.add(tree);
  // Spinning gold star above the kit tree
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({
      color: 0xffd76a,
      emissive: new THREE.Color(0xffb020),
      emissiveIntensity: 2.2,
      metalness: 0.55,
      roughness: 0.28,
    }),
  );
  star.position.set(cx, G + 0.35 + 2.5 * TREE_SCALE + 0.6, cz);
  star.name = 'AdventStar';
  kit.add(star);
  // Gift collar
  const gifts = [
    [templates.giftSquare, -2.2, 0.4],
    [templates.giftTall, 1.8, -1.2],
    [templates.giftHatbox, -0.6, 2.1],
    [templates.giftSack, 2.4, 1.4],
  ];
  for (const [tpl, ox, oz] of gifts) {
    kit.add(cloneAt(tpl, cx + ox, G + 0.35, cz + oz, Math.random() * 1.2, PROP_SCALE));
  }

  // Santa sleigh + reindeer on the north lawn
  kit.add(cloneAt(templates.sleigh, 35.5, G, 194.8, -0.2, PROP_SCALE * 1.35));
  for (let i = 0; i < 4; i++) {
    kit.add(cloneAt(templates.reindeer, 35.5 - 2.4 - i * 2.1, G, 193.6 - i * 0.15, -0.15, PROP_SCALE));
  }
  kit.add(cloneAt(templates.northPole, 42, G, 195.5, 0.4, PROP_SCALE));

  // Market stalls framing the south lawn
  kit.add(cloneAt(templates.stall, 30, G, 255.2, Math.PI, PROP_SCALE));
  kit.add(cloneAt(templates.stall, 46, G, 255.2, Math.PI, PROP_SCALE));
  kit.add(cloneAt(templates.bench, 38, G, 252.8, 0, PROP_SCALE));

  // Lampposts & candy canes along clear verges (GLB accents; procedural arches remain)
  for (const x of [-12, -4, 4, 12, 64, 72, 80, 88]) {
    for (const side of [-1, 1]) {
      const z = cz + side * 5.35;
      kit.add(cloneAt(templates.lamppost, x + (side > 0 ? 0.4 : -0.4), G, z, 0, 1.55));
      kit.add(cloneAt(templates.candyCane, x + (side > 0 ? -1.1 : 1.1), G, z + side * 0.2, side > 0 ? 0 : Math.PI, 2.1));
    }
  }

  // Snowy fir ring outside the plaza road
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.32) continue;
    const r = 27.5 + (i % 3) * 1.4;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    kit.add(cloneAt(templates.fir, x, G, z, a, 2.8 + (i % 4) * 0.35));
  }

  // Decorative snowmen (static) near east & west gates — throwing ones stay procedural
  kit.add(cloneAt(templates.snowman, westGate.x + 3.5, G, cz - 6.5, 0.4, 1.7));
  kit.add(cloneAt(templates.snowman, eastGate.x - 3.5, G, cz + 6.5, Math.PI - 0.3, 1.7));

  // Fence snippets near gates
  for (const side of [-1, 1]) {
    kit.add(cloneAt(templates.fence, westGate.x - 1.5, G, cz + side * 6.8, Math.PI / 2, 2.2));
    kit.add(cloneAt(templates.fence, eastGate.x + 1.5, G, cz + side * 6.8, Math.PI / 2, 2.2));
  }

  // Lanterns on plaza curb
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    kit.add(cloneAt(
      templates.lantern,
      cx + Math.cos(a) * 11.2,
      G + 0.2,
      cz + Math.sin(a) * 11.2,
      a,
      1.8,
    ));
  }

  onReady?.(kit);
  return kit;
}
