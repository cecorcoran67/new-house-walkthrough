import * as THREE from 'three';
import { buildHouse, H } from './house.js';
import { buildSite } from './site.js';
import { furnishGround } from './furnish_ground.js';
import { furnishUpper } from './furnish_upper.js';
import { updateDoors, colliders, doors } from './builder.js';
import { Player } from './player.js';
import { initTouch } from './touch.js';
import { buildWorld, streetAt, LOT, attribution } from './world.js';
import { pointInPolygon } from './obstacles.js';
import { Garage } from './drive.js';
import { headlamp } from './cars.js';
import { updateVehicleMirrors } from './moped.js';
import { Traffic } from './traffic.js';
import { Parked } from './parked.js';
import { Sound, STATIONS } from './sound.js';
import { Minimap } from './minimap.js';
import { Helipad, PAD } from './heli.js';
import { inChristmasVillage, VILLAGE } from './christmas.js';
import { inChinatown, CHINATOWN } from './chinatown.js';
import { Animals } from './animals.js';
import { Airplanes } from './planes.js';
import { Roomba } from './roomba.js';
import { beachAt } from './coast.js';
import { Life } from './life.js';
import { Pinball } from './pinball.js';
import { Superhero } from './superhero.js';
import { InflatableSanta, SANTA_SPOT } from './santa.js';
import { HouseChristmasLights } from './house_lights.js';

const canvas = document.getElementById('scene');
// Phones and short windows skip MSAA and use a smaller shadow map; the fill rate of a 4096 soft map dominates there.
const compact = Math.min(window.innerWidth, window.innerHeight) <= 720;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !compact, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, compact ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe9cfae, 90, 520);
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 5200);

// ---- Golden-hour sky + sun, matching the reference renders -----------------
const sunDir = new THREE.Vector3(-0.62, 0.3, 0.72).normalize();

// Painted equirectangular sky: blue zenith, peach horizon, sun glow and warm-lit clouds.
function makeSky() {
  const W = 2048;
  const Hh = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Hh;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, Hh);
  g.addColorStop(0, '#2f6fc4');
  g.addColorStop(0.28, '#5d9be0');
  g.addColorStop(0.42, '#a9cdee');
  g.addColorStop(0.495, '#f6dcb8');
  g.addColorStop(0.5, '#f3c592');
  g.addColorStop(0.52, '#8f8a78');
  g.addColorStop(1, '#5d6650');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, Hh);

  // Sun position in equirect space (same mapping three.js uses for sampling)
  const su = Math.atan2(sunDir.z, sunDir.x) / (Math.PI * 2) + 0.5;
  const sv = Math.asin(sunDir.y) / Math.PI + 0.5;
  const sx = su * W;
  const sy = (1 - sv) * Hh;
  for (const off of [-W, 0, W]) {
    const glow = ctx.createRadialGradient(sx + off, sy, 0, sx + off, sy, 330);
    glow.addColorStop(0, 'rgba(255,244,214,1)');
    glow.addColorStop(0.06, 'rgba(255,225,170,0.85)');
    glow.addColorStop(0.35, 'rgba(255,190,120,0.25)');
    glow.addColorStop(1, 'rgba(255,170,100,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, Hh * 0.5);
  }

  // Clouds: clusters of soft puffs, lit warm from below like the dusk renders
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 24; i++) {
    const cx = rnd() * W;
    const cy = Hh * (0.1 + rnd() * 0.33);
    const scale = 0.5 + (cy / (Hh * 0.5)) * 0.9;
    const puffs = 7 + Math.floor(rnd() * 9);
    for (let j = 0; j < puffs; j++) {
      const px = cx + (rnd() - 0.5) * 300 * scale;
      const py = cy + (rnd() - 0.5) * 34 * scale;
      const r = (26 + rnd() * 52) * scale;
      for (const off of [-W, 0, W]) {
        const pg = ctx.createRadialGradient(px + off, py - r * 0.25, 0, px + off, py, r);
        pg.addColorStop(0, 'rgba(255,250,244,0.42)');
        pg.addColorStop(0.55, 'rgba(255,224,190,0.2)');
        pg.addColorStop(1, 'rgba(255,205,160,0)');
        ctx.fillStyle = pg;
        ctx.fillRect(px + off - r, py - r, r * 2, r * 2);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const moonDir = new THREE.Vector3(-0.48, 0.44, 0.76).normalize();

function makeNightSky() {
  const W = 2048;
  const Hh = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Hh;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, Hh);
  g.addColorStop(0, '#030712');
  g.addColorStop(0.28, '#081228');
  g.addColorStop(0.45, '#112240');
  g.addColorStop(0.5, '#1a2d4c');
  g.addColorStop(0.53, '#0b1220');
  g.addColorStop(1, '#060a12');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, Hh);

  // Crisp twinkling starfield across the upper dome
  let seed = 7731;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 950; i++) {
    const sx = rnd() * W;
    const sy = rnd() * Hh * 0.47;
    const bright = 0.35 + rnd() * 0.65;
    const r = rnd() < 0.08 ? 1.8 : rnd() < 0.3 ? 1.2 : 0.75;
    const tint = rnd();
    ctx.fillStyle = tint < 0.2
      ? `rgba(195,220,255,${bright})`
      : tint < 0.35
        ? `rgba(255,240,210,${bright})`
        : `rgba(255,255,255,${bright})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing full moon + soft silver-blue atmospheric halo
  const mu = Math.atan2(moonDir.z, moonDir.x) / (Math.PI * 2) + 0.5;
  const mv = Math.asin(moonDir.y) / Math.PI + 0.5;
  const mx = mu * W;
  const my = (1 - mv) * Hh;
  for (const off of [-W, 0, W]) {
    const halo = ctx.createRadialGradient(mx + off, my, 12, mx + off, my, 210);
    halo.addColorStop(0, 'rgba(242,248,255,0.95)');
    halo.addColorStop(0.09, 'rgba(215,232,255,0.62)');
    halo.addColorStop(0.32, 'rgba(130,170,225,0.18)');
    halo.addColorStop(1, 'rgba(70,110,180,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, Hh * 0.5);
    ctx.fillStyle = '#f6f9ff';
    ctx.beginPath();
    ctx.arc(mx + off, my, 15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle moonlit midnight cloud wisps
  for (let i = 0; i < 16; i++) {
    const cx = rnd() * W;
    const cy = Hh * (0.14 + rnd() * 0.3);
    const puffs = 5 + Math.floor(rnd() * 6);
    for (let j = 0; j < puffs; j++) {
      const px = cx + (rnd() - 0.5) * 260;
      const py = cy + (rnd() - 0.5) * 28;
      const r = 28 + rnd() * 48;
      for (const off of [-W, 0, W]) {
        const pg = ctx.createRadialGradient(px + off, py, 0, px + off, py, r);
        pg.addColorStop(0, 'rgba(145,175,220,0.12)');
        pg.addColorStop(1, 'rgba(80,110,160,0)');
        ctx.fillStyle = pg;
        ctx.fillRect(px + off - r, py - r, r * 2, r * 2);
      }
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const skyTex = makeSky();
scene.background = skyTex;
scene.backgroundIntensity = 0.85;
// Image-based lighting from the same sky gives soft fill and glass/paint reflections
const pmrem = new THREE.PMREMGenerator(renderer);
const dayEnvTex = pmrem.fromEquirectangular(skyTex).texture;
let nightSkyTex = null;
let nightEnvTex = null;
scene.environment = dayEnvTex;
scene.environmentIntensity = 0.7;

const sun = new THREE.DirectionalLight(0xffcf9c, 2.9);
sun.castShadow = true;
sun.shadow.mapSize.set(compact ? 2048 : 4096, compact ? 2048 : 4096);
Object.assign(sun.shadow.camera, { near: 1, far: 200 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

// Dynamic vehicle headlight beam active when driving at night
const headlightBeam = new THREE.SpotLight(0xfff6e0, 95, 52, Math.PI / 4.2, 0.65, 1.35);
headlightBeam.visible = false;
scene.add(headlightBeam, headlightBeam.target);

// Nothing that casts a shadow moves, so the shadow map is only re-rendered when its patch of
// ground changes: a tight, sharp patch over the lot at home, and a wider one that follows you
// in 24 m steps out on the estate.
let isNight = false;
const shadowPatch = { x: NaN, z: NaN, half: 0 };
function focusShadows(pos, force = false) {
  const away = Math.max(Math.abs(pos.x), Math.abs(pos.z)) > (shadowPatch.half === 34 ? 38 : 30);
  const half = away ? 70 : 34;
  const x = away ? Math.round(pos.x / 24) * 24 : 0;
  const z = away ? Math.round(pos.z / 24) * 24 : 0;
  if (!force && x === shadowPatch.x && z === shadowPatch.z && half === shadowPatch.half) return;
  Object.assign(shadowPatch, { x, z, half });
  sun.target.position.set(x, 0, z);
  sun.position.copy(isNight ? moonDir : sunDir).multiplyScalar(90).add(sun.target.position);
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half });
  sun.shadow.camera.updateProjectionMatrix();
  renderer.shadowMap.needsUpdate = true;
}
const hemi = new THREE.HemisphereLight(0xcfdcff, 0x8c7b66, 0.5);
scene.add(hemi);

// Warm interior fill lights (no shadows, to stay fast)
const lamps = [
  [0, 5.4, -5.2, 26, 13], [-1.5, 2.6, 0.5, 9, 8], [5.6, 2.6, -6, 12, 9], [1.3, 4.6, 8.8, 14, 10],
  [-1, 5.8, 0.6, 10, 9], [5.6, 5.8, -4.8, 10, 9], [5.6, 5.8, 4, 9, 9], [-6.6, 5.4, 0.6, 12, 10],
  [-6.3, 2.6, 9.8, 8, 8], [-6.4, 2.6, -10.3, 8, 8], [5.4, 2.6, 4.7, 8, 8], [10, 2.6, -6, 8, 8],
  [1.2, 2.6, -11.5, 12, 10], [7.4, 2.9, 11.2, 12, 11],
  [-1.3, 2.15, -4.8, 6, 8], [-1.6, 2.05, -0.1, 6.5, 7.5], [4.45, 1.85, -6.0, 5.5, 5.5], [5.2, 1.9, -9.05, 4.0, 4.5],
  [4.9, 1.48, -2.95, 4.5, 4.2], [-3.05, 0.42, -4.6, 2.8, 4.0],
];
const houseLights = [];
for (const [x, y, z, intensity, dist] of lamps) {
  const l = new THREE.PointLight(0xffd3a3, intensity, dist, 1.6);
  l.position.set(x, y, z);
  l.userData.baseIntensity = intensity;
  scene.add(l);
  houseLights.push(l);
}

// ---- World -----------------------------------------------------------------
const house = buildHouse(scene);
furnishGround(house);
furnishUpper(house);
buildSite(scene);
const world = buildWorld(scene);
const life = new Life(scene);
const animals = new Animals(scene);
const planes = new Airplanes(scene);
const roomba = new Roomba(scene);

const player = new Player(camera, canvas);
const superhero = new Superhero(scene, {
  onLoaded: () => {
    superhero.setNight(isNight);
    focusShadows(player.pos, true);
  },
});
const santa = new InflatableSanta(scene);
const exteriorLights = new HouseChristmasLights(scene);
focusShadows(player.pos, true);
const garage = new Garage(scene, camera, player);
const traffic = new Traffic(scene, camera, garage, player);
const parked = new Parked(scene, camera, garage, player);
const heli = new Helipad(scene, camera, player);

// ---- HUD -------------------------------------------------------------------
const menuBtn = document.getElementById('menu-btn');
const menuPanel = document.getElementById('menu-panel');
const atlas = document.getElementById('atlas');
const mapBtn = document.getElementById('map-btn');
const placeLabel = document.getElementById('place');
const metersLabel = document.getElementById('meters');
const minimap = new Minimap(document.getElementById('map'), document.getElementById('atlas-map'));
initTouch(player, canvas, document.getElementById('stick'));

// Phones and tablets have no pointer lock (iOS Safari lacks the API entirely), so they get
// an on-screen joystick and drag-to-look instead of mouse capture.
let touchMode = matchMedia('(pointer: coarse)').matches || !canvas.requestPointerLock;
const setTouchMode = (on) => document.body.classList.toggle('touch', (touchMode = on));
setTouchMode(touchMode);
// Touchscreen laptops: switch over the first time a finger is used.
window.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && setTouchMode(true), true);

let menuOpen = false;
function setMenuOpen(open, { restoreFocus = false } = {}) {
  const next = !!open;
  if (next && minimap.wide) closeAtlas();
  if (next && player.locked) document.exitPointerLock?.();
  menuOpen = next;
  menuPanel.classList.toggle('hidden', !menuOpen);
  menuPanel.setAttribute('aria-hidden', String(!menuOpen));
  menuPanel.inert = !menuOpen;
  menuBtn.setAttribute('aria-expanded', String(menuOpen));
  menuBtn.setAttribute('aria-label', menuOpen ? 'Close menu' : 'Open menu');
  document.body.classList.toggle('menu-open', menuOpen);
  if (menuOpen) {
    player.keys.clear();
  } else if (restoreFocus) {
    menuBtn.focus();
  }
}
function closeMenu(opts) {
  if (menuOpen) setMenuOpen(false, opts);
}
function toggleMenu() {
  setMenuOpen(!menuOpen);
}

function enter() {
  closeMenu();
  if (!touchMode) player.lock();
}
document.getElementById('start').addEventListener('click', enter);
document.getElementById('credit').textContent = `${attribution} · Sounds: freesound.org (CC0) · Textures: polyhaven.com (CC0) · Superhero base: Quaternius (CC0 1.0) · Advent Village: procedural Three.js (inspired by threejsassets.com/advent)`;

// Getting in and out of the cars: E on a keyboard, or the button that appears beside a car.
const actBtn = document.getElementById('act');
const viewBtn = document.getElementById('view');
function riding() {
  return heli.craft || garage.car;
}
function toggleRide() {
  if (pinball.playing) return pinball.exit();
  if (heli.craft) return heli.toggle();
  if (garage.car) return garage.toggle();
  if (pinball.nearby()) return pinball.enter();
  const h = heli.nearby();
  const c = garage.nearby();
  if (h && (!c || Math.hypot(player.pos.x - h.x, player.pos.z - h.z) <= Math.hypot(player.pos.x - c.x, player.pos.z - c.z))) {
    return heli.enter();
  }
  return garage.toggle();
}
function toggleView() {
  if (heli.craft) heli.toggleView();
  else garage.toggleView();
}
actBtn.addEventListener('click', () => toggleRide());
viewBtn.addEventListener('click', () => toggleView());
document.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyE') toggleRide();
  if (e.code === 'KeyC') toggleView();
  if (e.code === 'KeyK' && garage.car) flashRadio(sound.cycleRadio());
  if (e.code === 'KeyH' && garage.car) sound.horn();
});
const climbBtn = document.getElementById('climb');
const downBtn = document.getElementById('down');
const hold = (btn, dir) => {
  const set = (on) => { heli.touchClimb = on ? dir : (heli.touchClimb === dir ? 0 : heli.touchClimb); };
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
  btn.addEventListener('pointerup', () => set(false));
  btn.addEventListener('pointerleave', () => set(false));
  btn.addEventListener('pointercancel', () => set(false));
};
hold(climbBtn, 1);
hold(downBtn, -1);
function updateCarButtons() {
  const nearHeli = !riding() && !pinball.playing && heli.nearby();
  const nearCar = !riding() && !pinball.playing && garage.nearby();
  const nearPin = !riding() && !pinball.playing && pinball.nearby();
  const label = pinball.playing
    ? 'Step away'
    : heli.craft
      ? (heli.heli.airborne ? 'Land to get out' : 'Get out')
      : garage.car
        ? 'Get out'
        : nearPin
          ? 'Play Space Mission'
          : nearHeli
            ? 'Fly the helicopter'
            : nearCar
              ? `Drive the ${nearCar.name}`
              : '';
  actBtn.hidden = !label;
  viewBtn.hidden = !riding();
  climbBtn.hidden = downBtn.hidden = !(heli.craft && touchMode);
  document.getElementById('horn').hidden = document.getElementById('tune').hidden = !garage.car;
  const showFlip = pinball.playing && touchMode;
  document.getElementById('flip-l').hidden = document.getElementById('flip-r').hidden = document.getElementById('plunge').hidden = !showFlip;
  document.body.classList.toggle('driving', !!garage.car);
  document.body.classList.toggle('pinball', pinball.playing);
  document.getElementById('crosshair').hidden = pinball.playing;
  if (label && actBtn.dataset.label !== label) actBtn.firstElementChild.textContent = actBtn.dataset.label = label;
}

// Sound can only start from a tap, click or key press; M or the button on the start card mutes it.
const sound = new Sound();
for (const type of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, () => sound.unlock(), true);
document.addEventListener('visibilitychange', () => sound.pause(document.hidden));
const soundBtn = document.getElementById('sound');
function toggleSound() {
  sound.setMuted(!sound.muted);
  soundBtn.textContent = sound.muted ? 'Unmute sound' : 'Mute sound'; // names what a press will do
  soundBtn.setAttribute('aria-pressed', String(sound.muted));
}
soundBtn.addEventListener('click', toggleSound);
document.addEventListener('keydown', (e) => e.code === 'KeyM' && !e.repeat && toggleSound());

// Day / Night atmosphere toggle (N key or HUD button)
const nightBtn = document.getElementById('night-btn');
const nightCardBtn = document.getElementById('night-card');
function setNight(on, toast = false) {
  isNight = !!on;
  if (isNight && !nightSkyTex) {
    nightSkyTex = makeNightSky();
    nightEnvTex = pmrem.fromEquirectangular(nightSkyTex).texture;
  }
  scene.background = isNight ? nightSkyTex : skyTex;
  scene.backgroundIntensity = isNight ? 1.0 : 0.85;
  scene.environment = isNight ? nightEnvTex : dayEnvTex;
  scene.environmentIntensity = isNight ? 0.36 : 0.7;
  scene.fog.color.setHex(isNight ? 0x0b1426 : 0xe9cfae);
  renderer.toneMappingExposure = isNight ? 0.96 : 0.8;

  sun.color.setHex(isNight ? 0x8fb4ff : 0xffcf9c);
  sun.intensity = isNight ? 0.52 : 2.9;
  hemi.color.setHex(isNight ? 0x2c4575 : 0xcfdcff);
  hemi.groundColor.setHex(isNight ? 0x151c29 : 0x8c7b66);
  hemi.intensity = isNight ? 0.44 : 0.5;

  for (const l of houseLights) l.intensity = l.userData.baseIntensity * (isNight ? 1.48 : 1);
  headlamp.emissiveIntensity = isNight ? 2.8 : 0.7;
  world.setNight(isNight);
  planes.setNight(isNight);
  superhero.setNight(isNight);
  santa.setNight(isNight);
  exteriorLights.setNight(isNight);
  focusShadows(player.pos, true);

  nightBtn.firstElementChild.textContent = isNight ? 'Day' : 'Night';
  nightBtn.setAttribute('aria-pressed', String(isNight));
  nightCardBtn.textContent = isNight ? 'Day mode' : 'Night mode';
  nightCardBtn.setAttribute('aria-pressed', String(isNight));
  if (toast) announce(isNight ? 'Night mode' : 'Day mode');
}
nightBtn.addEventListener('click', (e) => { e.stopPropagation(); setNight(!isNight, true); });
nightCardBtn.addEventListener('click', () => setNight(!isNight, true));
document.addEventListener('keydown', (e) => e.code === 'KeyN' && !e.repeat && setNight(!isNight, true));

// Playful melting windshield snow-splat when a snowman nails your car in first-person cockpit view
const splatsEl = document.getElementById('splats');
function spawnWindshieldSplat() {
  if (!splatsEl) return;
  const el = document.createElement('div');
  el.className = 'snow-splat';
  const size = 90 + Math.random() * 70;
  const left = 18 + Math.random() * 64;
  const top = 16 + Math.random() * 44;
  el.style.width = `${size}px`;
  el.style.height = `${size * (0.85 + Math.random() * 0.25)}px`;
  el.style.left = `${left}%`;
  el.style.top = `${top}%`;
  splatsEl.append(el);
  requestAnimationFrame(() => {
    el.style.transform = 'translate(-50%, -50%) scale(1)';
  });
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.top = `${top + 10}%`;
  }, 450);
  setTimeout(() => el.remove(), 2200);
}
function handleSnowHit({ cockpit }) {
  sound.snowSplat();
  if (cockpit) spawnWindshieldSplat();
}

const radioHud = document.getElementById('radio');
let radioHide = 0;
function flashRadio(station) {
  radioHud.textContent = station.name;
  radioHud.classList.add('show');
  clearTimeout(radioHide);
  radioHide = setTimeout(() => radioHud.classList.remove('show'), 2600);
}
sound.onCarol = (name) => flashRadio({ name: `♪ ${name}` });
document.getElementById('tune').addEventListener('click', () => garage.car && flashRadio(sound.cycleRadio()));
document.getElementById('horn').addEventListener('click', () => garage.car && sound.horn());

const splashEl = document.getElementById('splash');
let lastDistrict = '';
let splashHide = 0;
let splashHold = 0; // while this is in the future, place-name toasts must not cover an announcement
function districtOf(place) {
  if (!place) return '';
  if (/^(Jacó|Playa |Pacific|Los Reyes|Garden)/.test(place)) return place.replace(/ ·.*/, '');
  if (INDOORS.has(place) || place === 'Stairs' || place === 'Second floor') return 'Home';
  return place;
}
function paintSplash(name) {
  splashEl.textContent = name;
  splashEl.classList.add('show');
  clearTimeout(splashHide);
  splashHide = setTimeout(() => {
    splashEl.classList.remove('show');
    splashHold = 0;
  }, 2400);
}
function flashDistrict(name) {
  if (!name || name === lastDistrict || performance.now() < splashHold) return;
  lastDistrict = name;
  paintSplash(name);
}
// Souvenir and waypoint lines stay up for the full toast, even though the place name updates the same frame.
function announce(name) {
  if (!name) return;
  splashHold = performance.now() + 2400;
  paintSplash(name);
}

const haulEl = document.getElementById('haul');
function paintHaul() {
  haulEl.textContent = `Souvenirs ${life.found}/${life.total}`;
}
paintHaul();

const gpsEl = document.getElementById('gps');
let waypoint = null;
function mapYaw() {
  return heli.craft ? heli.heli.heading - Math.PI / 2 : garage.car ? garage.car.heading - Math.PI / 2 : player.yaw;
}
document.getElementById('atlas-map').addEventListener('click', (e) => {
  e.stopPropagation();
  const hit = minimap.pick(e, player.pos.x, player.pos.z, mapYaw(), garage, heli);
  if (hit) waypoint = hit;
});
document.getElementById('atlas-map').style.cursor = 'crosshair';
document.getElementById('atlas-map').title = 'Click to set a destination';

menuBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
menuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleMenu();
});
menuPanel.addEventListener('pointerdown', (e) => e.stopPropagation());
menuPanel.addEventListener('click', (e) => e.stopPropagation());
document.addEventListener('click', (e) => {
  if (!menuOpen) return;
  if (menuPanel.contains(e.target) || menuBtn.contains(e.target)) return;
  closeMenu();
});
canvas.addEventListener('click', () => {
  if (minimap.wide) return;
  if (menuOpen) {
    closeMenu();
    return;
  }
  touchMode || player.lock();
});
player.onLockChange = (locked) => {
  if (locked) closeMenu();
};

function openAtlas() {
  closeMenu();
  if (player.locked) document.exitPointerLock();
  minimap.wide = true;
  atlas.classList.remove('hidden');
  mapBtn.setAttribute('aria-expanded', 'true');
  mapBtn.setAttribute('aria-label', 'Close larger map');
  minimap.resize();
  document.getElementById('atlas-close').focus();
}
function closeAtlas() {
  minimap.wide = false;
  atlas.classList.add('hidden');
  mapBtn.setAttribute('aria-expanded', 'false');
  mapBtn.setAttribute('aria-label', 'Open larger map');
  player.keys.clear();
  mapBtn.blur();
}
mapBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (minimap.wide) closeAtlas();
  else openAtlas();
});
document.getElementById('atlas-close').addEventListener('click', (e) => {
  e.stopPropagation();
  closeAtlas();
});
atlas.addEventListener('click', (e) => {
  if (e.target === atlas) closeAtlas();
});
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape') return;
  if (minimap.wide) {
    e.preventDefault();
    closeAtlas();
  } else if (menuOpen) {
    e.preventDefault();
    closeMenu({ restoreFocus: true });
  }
});

const ROOMS = [
  // [name, x0, x1, z0, z1, floor]  (first match wins)
  ['Stair hall', -9, -3.6, -2, 3.4, 0], ['Stair landing', -9, -3.6, -2, 3.4, 1],
  ['Guest bedroom', -9, -3.6, 7, 12.5, 0], ['Guest bath', -3.6, -0.4, 9.2, 12, 0], ['Vestibule', -3.6, -0.4, 7, 9.2, 0],
  ['Pool bedroom', -9, -3.6, -13, -7.5, 0], ['Bath', -9, -6, -7.5, -2, 0], ['Closet', -6, -3.6, -5.5, -2, 0], ['Hall', -6, -3.6, -7.5, -5.5, 0],
  ['Foyer', -0.4, 3, 3.4, 12, 0], ['Dining', -3.6, 3, -2.5, 3.4, 0], ['Living room', -3.6, 3, -8, -2.5, 0],
  ['Kitchen', 3, 8, -9.5, -2.5, 0], ['Pantry', 3, 8, -2.5, -0.2, 0], ['Powder room', 8, 10.5, -2.5, -0.2, 0],
  ['Gym', 8, 12, -9.5, -2.5, 0], ['Service hall', 3, 12, -2.5, 1.8, 0], ['Games room', 3, 8, 1.8, 7.5, 0], ['Office', 8, 12, 1.8, 7.5, 0],
  ['Covered terrace', -3.6, 8.6, -14.9, -8, 0], ['Carport', 3, 14.6, 7.5, 15.2, 0], ['Entry porch', -1.2, 3, 12, 14.4, 0],
  ['Pool', -2.5, 8.5, -22, -16, 0], ['Gazebo', -9.3, -5.5, -19.1, -15.3, 0], ['Fire pit', 9.5, 13.9, -22.3, -17.5, 0],
  ['Upstairs lounge', -3.6, 3, -2.5, 3.4, 1], ['Gallery', -0.4, 3, 3.4, 5.5, 1], ['Corridor', 3, 12, -1.4, 0.6, 1],
  ['Master bedroom', 3, 8.2, -8, -1.4, 1], ['Master bath', 8.2, 12, -8, -4.6, 1], ['Master closet', 8.2, 12, -4.6, -1.4, 1],
  ['Master balcony', 3, 12, -9.5, -8, 1], ['Bedroom 3', 3, 8.5, 0.6, 7.5, 1], ['Bath 3', 8.5, 12, 0.6, 4, 1], ['Closet 3', 8.5, 12, 4, 7.5, 1],
];
// Everywhere under the roof and behind glass; the rest of ROOMS (terrace, carport, pool...) is open air.
const OPEN_AIR = ['Covered terrace', 'Carport', 'Entry porch', 'Pool', 'Gazebo', 'Fire pit', 'Master balcony'];
const INDOORS = new Set(['Stairs', 'Second floor', ...ROOMS.map((r) => r[0]).filter((name) => !OPEN_AIR.includes(name))]);

function currentRoom() {
  const { x, y, z } = player.pos;
  const coast = beachAt(x, z);
  const christmas = inChristmasVillage(x, z) ? 'Advent Village' : '';
  const chinatown = inChinatown(x, z) ? 'Chinatown' : '';
  if (heli.craft || y > H.grade + 4) return coast || christmas || chinatown || streetAt(x, z) || 'Los Reyes';
  const floor = y > 2.4 ? 1 : 0;
  const onStairs = x > -9 && x < -6.3 && z > -2 && z < 1.5 && y > 0.1 && y < 3.25;
  if (onStairs) return 'Stairs';
  for (const [name, x0, x1, z0, z1, f] of ROOMS) {
    if (f === floor && x >= x0 && x <= x1 && z >= z0 && z <= z1) return name;
  }
  if (floor === 1) return 'Second floor';
  return coast || christmas || chinatown || streetAt(x, z) || (pointInPolygon(x, z, LOT) ? 'Garden' : 'Los Reyes');
}

// Places to jump to, from the buttons on the start card or number keys 1-9 / 0.
const SPOTS = [
  ['Street', 1.2, H.grade, 19, 0],
  ['Foyer', 1.3, 0, 10.5, 0],
  ['Living room', 0.5, 0, -1, 0],
  ['Stairs', -5, 0, 2.6, Math.PI / 2],
  ['Upstairs lounge', -1, H.f2, 1, Math.PI],
  ['Master bedroom', 6.5, H.f2, -3, 0],
  ['Terrace', 2, 0, -12.5, Math.PI], // looking back at the house
  ['Cars', 9.5, H.grade, 17.5, 0.35],
  ['Helicopter', PAD.x + 0.4, H.grade, PAD.z - 2.2, Math.PI],
  ['Advent Village', VILLAGE.westGate.x - 10, H.grade, VILLAGE.cz, -Math.PI / 2],
  ['Chinatown', CHINATOWN.westGate.x - 10, H.grade, CHINATOWN.cz, -Math.PI / 2],
];
const places = document.getElementById('places');
SPOTS.forEach(([name, ...spot], i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = name;
  if (i < 10) {
    const k = document.createElement('kbd');
    k.textContent = i < 9 ? String(i + 1) : '0';
    b.append(k);
  }
  const go = () => {
    if (pinball.playing) pinball.exit();
    garage.recall(); // step out of any car, and bring cars left out on the estate back home
    heli.recall();
    player.teleport(...spot);
  };
  b.addEventListener('click', () => {
    go();
    enter();
  });
  places.append(b);
  if (i < 10) {
    const key = i < 9 ? `Digit${i + 1}` : 'Digit0';
    document.addEventListener('keydown', (e) => e.code === key && go());
  }
});

// Portrait phones get a taller field of view so the view never narrows below the landscape one.
function fitCamera() {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.fov = Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(34)) / Math.min(1, aspect))));
  camera.updateProjectionMatrix();
}
fitCamera();
const pinball = new Pinball(scene, player, sound, { onToast: announce, restoreView: () => fitCamera() });
const holdPin = (id, set) => {
  const btn = document.getElementById(id);
  const on = (v) => set(v);
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); on(true); });
  btn.addEventListener('pointerup', () => on(false));
  btn.addEventListener('pointerleave', () => on(false));
  btn.addEventListener('pointercancel', () => on(false));
};
holdPin('flip-l', (v) => { pinball.touchLeft = v; });
holdPin('flip-r', (v) => { pinball.touchRight = v; });
holdPin('plunge', (v) => { pinball.touchPlunge = v; });
window.addEventListener('resize', () => {
  fitCamera();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- Loop ------------------------------------------------------------------
const clock = new THREE.Clock();
let lastRoom = '';
let santaShadowAccum = 0;
renderer.shadowMap.autoUpdate = false;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  parked.update();
  const picked = life.update(dt, player, garage, sound.honking);
  if (picked) {
    sound.chime();
    paintHaul();
    announce(life.found === life.total ? 'All souvenirs found' : `Souvenir ${life.found} of ${life.total}`);
  }
  traffic.crowd = life.crowd;
  // The atlas freezes the player; leave the traffic where it is so cars do not drive into a frozen walker.
  if (!minimap.wide) traffic.update(dt);
  if (minimap.wide) {
    if (heli.craft) heli.heli.spin(dt, heli.heli.airborne ? 1 : 0.1);
  } else if (heli.craft) heli.update(dt);
  else if (pinball.playing) {
    heli.heli.spin(dt, 0.1);
    pinball.update(dt);
  } else {
    heli.heli.spin(dt, 0.1);
    if (garage.car) garage.update(dt);
    else player.update(dt);
    pinball.idle(dt);
  }
  updateDoors(player.pos, dt);
  world.christmas.update(dt, player.pos, garage, handleSnowHit);
  world.chinatown.update(dt, player.pos);
  animals.update(dt, player, garage, sound);
  planes.update(dt, player.pos, sound);
  roomba.update(dt, player.pos, sound);
  santa.update(dt);
  exteriorLights.update(dt);
  santaShadowAccum += dt;
  if (santaShadowAccum >= 0.55 && Math.hypot(camera.position.x - SANTA_SPOT.x, camera.position.z - SANTA_SPOT.z) < 38) {
    santaShadowAccum = 0;
    renderer.shadowMap.needsUpdate = true;
  }
  // Keep live vehicle headlight SpotLight mounted on the driven vehicle's nose at night
  if (isNight && garage.car) {
    const car = garage.car;
    const cos = Math.cos(car.heading);
    const sin = Math.sin(car.heading);
    const nose = car.spec.L * 0.46;
    headlightBeam.visible = true;
    headlightBeam.position.set(car.x + cos * nose, H.grade + 0.92, car.z - sin * nose);
    headlightBeam.target.position.set(car.x + cos * (nose + 18), H.grade + 0.15, car.z - sin * (nose + 18));
    headlightBeam.target.updateMatrixWorld();
  } else {
    headlightBeam.visible = false;
  }
  focusShadows(player.pos);
  const flying = !!heli.craft;
  scene.fog.near = flying ? 220 : 90;
  scene.fog.far = flying ? 3200 : 520;
  updateCarButtons();
  const place = currentRoom();
  const startedCarol = sound.setChristmasZone(inChristmasVillage(player.pos.x, player.pos.z) && !flying);
  if (startedCarol) flashRadio({ name: `♪ ${startedCarol}` });
  const startedChinese = sound.setChinatownZone(inChinatown(player.pos.x, player.pos.z) && !flying);
  if (startedChinese) flashRadio({ name: `♪ ${startedChinese}` });
  sound.update(dt, !INDOORS.has(place), garage, heli);
  flashDistrict(districtOf(place));
  const yaw = mapYaw();
  if (waypoint && Math.hypot(player.pos.x - waypoint.x, player.pos.z - waypoint.z) < 10) {
    waypoint = null;
    announce('Waypoint reached');
  }
  gpsEl.hidden = !waypoint;
  if (waypoint) {
    const metres = Math.hypot(player.pos.x - waypoint.x, player.pos.z - waypoint.z);
    gpsEl.textContent = metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.round(metres)} m`;
  }
  minimap.draw(dt, player.pos.x, player.pos.z, yaw, garage, heli, { waypoint, souvenirs: life.leftovers() });
  const speed = heli.craft
    ? Math.hypot(heli.heli.speed, heli.heli.vy)
    : garage.car
      ? Math.abs(garage.car.speed)
      : 0;
  if (place !== lastRoom) {
    placeLabel.textContent = place;
    lastRoom = place;
  }
  // Speed sits outside the live region so a screen reader is not spoken to on every km/h.
  const meters = pinball.playing
    ? pinball.hudLine()
    : heli.craft
      ? ` · ${Math.round(heli.heli.y - H.grade)} m · ${Math.round(speed * 3.6)} km/h`
      : garage.car
        ? ` · ${Math.round(speed * 3.6)} km/h`
        : '';
  if (metersLabel.textContent !== meters) metersLabel.textContent = meters;
  updateVehicleMirrors(renderer, scene, camera, garage.homeCars);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);

// Exposed for debugging / automated checks from the console.
window.__house = { scene, camera, renderer, player, superhero, santa, exteriorLights, garage, traffic, parked, heli, sound, world, life, animals, planes, roomba, pinball, colliders, doors, THREE, setNight };
// Debug camera: __house.cam(x, y, z, lookX, lookY, lookZ) parks a free camera; __house.walk() resumes walking.
const walkUpdate = player.update.bind(player);
window.__house.cam = (x, y, z, tx, ty, tz) => {
  closeMenu();
  player.update = () => {};
  camera.position.set(x, y, z);
  camera.lookAt(tx, ty, tz);
};
window.__house.walk = () => {
  player.update = walkUpdate;
};
