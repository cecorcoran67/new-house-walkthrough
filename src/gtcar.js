import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildGTCockpit } from './gtcar_cockpit.js';

// GT race car imported from satyam-fp/gt-car-from-scratch (public/models/gtcar.glb + livery_black.jpg).
// glTF root GTCar is +Y up, nose along +Z, left along +X; rotated +90 deg around Y to match
// this project's car axes (+X = nose, +Y = up, +Z = right).

const BASE = import.meta.env.BASE_URL || './';
const MODEL_URL = `${BASE}models/gtcar.glb`;
const LIVERY_URL = `${BASE}models/livery_black.jpg`;

const HIDDEN_RE = /^(ShapeB|ShapeC)$|Blur|Streak|LampSpill|RoadSpill/;
const WHEEL_NODES = [
  { name: 'WheelFrontL', front: true },
  { name: 'WheelFrontR', front: true },
  { name: 'WheelRearL', front: false },
  { name: 'WheelRearR', front: false },
];

export const GT_SPEC = {
  name: 'GT race car',
  L: 4.66,
  W: 2.2,
  Ht: 1.24,
  wb: 2.8,
  wheelR: 0.384,
  belt: 0.78,
  hood: 0.66,
  roof: 1.2,
  cowl: 1.5,
  wsTop: 2.35,
  rearTop: 1.1,
  rearBase: 0.2,
  seats: 1,
  top: 40,
  accel: 13.5,
  engine: 'gt3',
  pace: 14,
  // Custom HD first-person race cockpit (swaps in on cockpit view while keeping real exterior/cage).
  open: true,
  steerRatio: 2.6,
  chaseBack: 4.95,
  chaseHigh: 1.95,
  chaseLook: 0.95,
  eye: [0.08, 0.965, 0],
};

let liveryPromise = null;
function loadBlackLivery() {
  if (!liveryPromise) {
    liveryPromise = new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(
        LIVERY_URL,
        (tex) => {
          tex.flipY = false;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 8;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        reject,
      );
    });
  }
  return liveryPromise;
}

/**
 * Synchronously returns a Car-compatible { group, spec, paint, tail, backup } whose GLB geometry
 * and black #55 livery populate asynchronously once loaded.
 */
export function assembleGTCar() {
  const group = new THREE.Group();
  const tail = new THREE.MeshStandardMaterial({ color: 0x8a0d0d, emissive: 0x9c0a06, emissiveIntensity: 0.7, roughness: 0.25 });
  const backup = new THREE.MeshStandardMaterial({ color: 0xdcdcd6, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.25 });
  const paint = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.22,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.15,
  });

  const hdCockpit = buildGTCockpit();
  hdCockpit.group.visible = false;
  group.add(hdCockpit.group);

  const hideInCockpit = [];
  let cockpitOn = false;
  const applyCockpit = (on) => {
    cockpitOn = on;
    hdCockpit.group.visible = on;
    for (const obj of hideInCockpit) obj.visible = !on;
  };

  group.userData = {
    wheels: [],
    lamps: { tail, backup },
    brakeMaterials: [],
    steering: hdCockpit.steering,
    onCockpit: applyCockpit,
    onDrive: (state) => {
      if (cockpitOn) hdCockpit.updateTelemetry(state);
    },
  };

  const loader = new GLTFLoader();
  Promise.all([
    new Promise((resolve, reject) => loader.load(MODEL_URL, resolve, undefined, reject)),
    loadBlackLivery(),
  ])
    .then(([gltf, liveryTex]) => {
      paint.map = liveryTex;
      paint.needsUpdate = true;

      const root = gltf.scene;
      // glTF (+Z nose, +Y up, +X left) -> project (+X nose, +Y up, +Z right)
      root.rotation.y = Math.PI / 2;

      const hidden = new Set();
      root.traverse((obj) => {
        if (HIDDEN_RE.test(obj.name)) {
          obj.visible = false;
          hidden.add(obj);
        }
      });

      const brakeMats = new Set();
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        // Skip hidden aero variants and motion-blur stand-ins
        for (let p = obj; p; p = p.parent) if (hidden.has(p)) return;

        obj.castShadow = false;
        obj.receiveShadow = true;

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        let isGlass = false;
        let isCage = false;
        const next = mats.map((m) => {
          if (!m) return m;
          if (m.name === 'Paint') return paint;
          if (m.name === 'Brakelight' || m.name === 'Taillens') {
            if (!m.emissive) m.emissive = new THREE.Color(0x9c0a06);
            brakeMats.add(m);
            return m;
          }
          if (m.name === 'Glass') {
            isGlass = true;
            m.envMapIntensity = 1.6;
            m.needsUpdate = true;
          }
          if (m.name === 'Cage') isCage = true;
          return m;
        });
        obj.material = Array.isArray(obj.material) ? next : next[0];

        // In first-person cockpit view, hide low-poly exterior cabin clutter, dark glass, and opaque
        // sun-strip while keeping the real roll cage, exterior fenders/hood, mirrors, wiper, and window net.
        const pName = obj.parent?.name || '';
        if (
          isGlass
          || obj.name === 'CabinLining'
          || pName === 'SunStrip'
          || obj.name === 'SunStrip'
          || (pName === 'Cabin' && !isCage)
        ) {
          hideInCockpit.push(obj);
        }
      });

      group.add(root);
      group.updateMatrixWorld(true);

      // Ground the tire bottoms to y = 0 in group-local space (measuring visible wheel meshes)
      const box = new THREE.Box3();
      const tmpBox = new THREE.Box3();
      for (const { name } of WHEEL_NODES) {
        const w = root.getObjectByName(name);
        if (!w) continue;
        w.traverse((c) => {
          if (c.isMesh && c.visible && !HIDDEN_RE.test(c.name)) {
            tmpBox.setFromObject(c);
            box.union(tmpBox);
          }
        });
      }
      if (!box.isEmpty()) {
        const minLocal = group.worldToLocal(box.min.clone());
        root.position.y -= minLocal.y;
        group.updateMatrixWorld(true);
      }

      // Reparent each wheel's rolling parts into an axis-aligned pivot in group's (+X/+Y/+Z) frame
      // so drive.js rolls about Z and steers front wheels about Y while calipers stay stationary.
      const wheels = [];
      for (const { name, front } of WHEEL_NODES) {
        const wheelNode = root.getObjectByName(name);
        if (!wheelNode) continue;

        const center = new THREE.Vector3();
        wheelNode.getWorldPosition(center);
        group.worldToLocal(center);

        const pivot = new THREE.Group();
        pivot.name = `${name}_Pivot`;
        pivot.position.copy(center);
        group.add(pivot);
        pivot.updateMatrixWorld(true);

        const moving = wheelNode.children.filter(
          (c) => !HIDDEN_RE.test(c.name) && !/BrakePad/i.test(c.name),
        );
        for (const child of moving) pivot.attach(child);
        wheels.push({ grp: pivot, front });
      }

      group.userData.wheels = wheels;
      group.userData.brakeMaterials = [...brakeMats];
      applyCockpit(cockpitOn);
    })
    .catch((err) => {
      console.error('Failed to load GT race car:', err);
    });

  return { group, spec: GT_SPEC, paint, tail, backup };
}
