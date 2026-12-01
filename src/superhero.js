import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { addObb } from './obstacles.js';
import { M } from './materials.js';
import { H } from './house.js';

// Sentinel Superhero standing guard in front of the house.
// Base sculpted humanoid: Quaternius Universal Base Characters (Superhero_Male_FullBody, CC0 1.0).
// Posed, textured (1024px Cycles-baked PBR maps), outfitted (hair, domino mask, 3D chest emblem,
// armored utility belt, gauntlets, V-cut boot cuffs, flowing cape), and Draco-compressed in Blender 5.2
// via tools/blender/build_superhero.py.

const BASE = import.meta.env.BASE_URL || './';
const MODEL_URL = `${BASE}models/superhero.glb`;
const DRACO_PATH = `${BASE}draco/gltf/`;

export const SUPERHERO_SPOT = {
  x: -2.05,
  y: H.grade,
  z: 16.05,
  yaw: 0.28, // angled slightly toward the street entry approach (1.2, 19)
};

function makeContactShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 6, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.48)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.24)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const mat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -20,
  });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.95), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(0, 0.015, 0.05);
  return disc;
}

export class Superhero {
  constructor(scene, { onLoaded } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'FrontYardSuperhero';
    this.group.position.set(SUPERHERO_SPOT.x, SUPERHERO_SPOT.y, SUPERHERO_SPOT.z);
    this.group.rotation.y = SUPERHERO_SPOT.yaw;
    scene.add(this.group);

    this.loaded = false;

    // Soft grounded contact shadow beneath the boots
    this.group.add(makeContactShadow());

    // Low-profile architectural lawn uplight matching the front facade uplights (illuminates hero at night)
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.07, 12), M.darkSteel);
    lampBase.position.set(0.18, 0.035, 0.85);
    lampBase.receiveShadow = true;
    this.group.add(lampBase);
    const lampLens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 12), M.glow);
    lampLens.position.set(0.18, 0.072, 0.85);
    this.group.add(lampLens);

    this.nightLight = new THREE.PointLight(0xffe1b8, 0, 5.5, 1.8);
    this.nightLight.position.set(0.22, 0.95, 1.05);
    this.group.add(this.nightLight);

    // Solid obstacle footprint so the player, vehicles, and wandering animals steer cleanly around him
    addObb(SUPERHERO_SPOT.x, SUPERHERO_SPOT.z, 0.42, 0.34, SUPERHERO_SPOT.yaw, H.grade, H.grade + 2.0);

    const draco = new DRACOLoader();
    draco.setDecoderPath(DRACO_PATH);
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);

    loader.load(
      MODEL_URL,
      (gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!m) continue;
            m.envMapIntensity = m.metalness > 0.5 ? 1.25 : 0.85;
            if (m.map) m.map.anisotropy = 8;
            m.needsUpdate = true;
          }
        });

        // Precisely ground the boot soles to y = 0 in local space
        this.group.add(root);
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        if (!box.isEmpty()) {
          const minLocal = this.group.worldToLocal(box.min.clone());
          root.position.y -= minLocal.y;
          root.updateMatrixWorld(true);
        }

        this.loaded = true;
        draco.dispose();
        onLoaded?.(this);
      },
      undefined,
      (err) => {
        console.error('Failed to load superhero GLB:', err);
        draco.dispose();
      },
    );
  }

  setNight(on) {
    this.nightLight.intensity = on ? 4.8 : 0;
  }
}
