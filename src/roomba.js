import * as THREE from 'three';
import { colliders } from './builder.js';

// Periodic robotic floor vacuum ("Roomba") + sleek auto-empty charging base inside the house.
// Lives in the Foyer beside the walnut console, periodically undocks to clean the Foyer,
// Dining Room, Living Room, and Kitchen floors, bounces cleanly off walls, furniture, and the
// player's feet, then navigates back to its dock to recharge before starting its next cycle.

const DOCK = { x: 2.66, z: 6.75, dirX: -1, dirZ: 0 };
const PARK = { x: 2.40, z: 6.75 }; // resting position on the charging contacts
const RADIUS = 0.18;

// Cleanable ground-floor interior polygon bounds (Foyer, Dining, Living Room, Kitchen)
function insideHouseFloor(x, z) {
  if (x < -3.45 || x > 7.85 || z < -7.85 || z > 11.45) return false;
  // Keep out of the Foyer courtyard cutout & closed bedrooms/pantry beyond open floor
  if (x < -0.25 && z > 3.25) return false;
  if (x > 2.85 && z > -0.35) return false;
  return true;
}

function blockedAt(x, z, playerPos) {
  if (!insideHouseFloor(x, z)) return true;
  // Don't drive over the charging tower itself (except when docking on the pad)
  if (x > 2.52 && z > DOCK.z - 0.24 && z < DOCK.z + 0.24) return true;
  // Check floor-level architectural walls & furniture colliders (duck cleanly under high floating consoles)
  const pad = RADIUS + 0.03;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.y0 > 0.14 || c.y1 < 0.01) continue;
    if (x + pad > c.x0 && x - pad < c.x1 && z + pad > c.z0 && z - pad < c.z1) return true;
  }
  // Gently bounce off the player's shoes if walking right beside it on the ground floor
  if (playerPos && playerPos.y < 1.2 && Math.hypot(x - playerPos.x, z - playerPos.z) < RADIUS + 0.34) {
    return true;
  }
  return false;
}

function buildDock() {
  const g = new THREE.Group();
  g.name = 'RoombaDock';
  const matte = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.48, metalness: 0.25 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x626770, roughness: 0.28, metalness: 0.72 });
  const copper = new THREE.MeshStandardMaterial({ color: 0xc88a4b, roughness: 0.28, metalness: 0.85 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x68f0a8, emissiveIntensity: 1.6 });

  const mk = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // Auto-empty clean base tower flush against the Foyer wall
  mk(new THREE.BoxGeometry(0.22, 0.42, 0.28), matte, 0.08, 0.21, 0);
  mk(new THREE.BoxGeometry(0.23, 0.022, 0.29), trim, 0.08, 0.425, 0);
  // Subtle ribbed vertical styling lines on the tower face
  for (let i = -2; i <= 2; i++) {
    mk(new THREE.BoxGeometry(0.012, 0.32, 0.012), trim, -0.032, 0.22, i * 0.045);
  }
  // Low-profile ramp tray with twin copper charging contacts
  mk(new THREE.BoxGeometry(0.36, 0.018, 0.32), matte, -0.16, 0.009, 0);
  for (const sz of [-0.055, 0.055]) {
    mk(new THREE.BoxGeometry(0.055, 0.008, 0.024), copper, -0.14, 0.02, sz);
  }
  // Status LED strip on front top of the base tower
  const dockLed = mk(new THREE.BoxGeometry(0.01, 0.012, 0.07), ledMat, -0.032, 0.385, 0);
  dockLed.castShadow = false;

  g.position.set(DOCK.x, 0, DOCK.z);
  return { root: g, ledMat };
}

function buildRoombaMesh() {
  const root = new THREE.Group();
  root.name = 'HouseRoomba';

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.36, metalness: 0.38 });
  const topDiscMat = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.24, metalness: 0.62 });
  const bronzeRingMat = new THREE.MeshStandardMaterial({ color: 0x8c7051, roughness: 0.3, metalness: 0.75 });
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.55, metalness: 0.18 });
  const brushMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.65 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xe8fbff, emissive: 0x4de8ff, emissiveIntensity: 2.2 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: 0xfff0c8, emissiveIntensity: 1.8 });

  const mk = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = root) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Main low-profile circular chassis (+X is forward)
  mk(new THREE.CylinderGeometry(RADIUS, RADIUS * 0.98, 0.068, 28), bodyMat, 0, 0.044, 0);
  // Brushed graphite top faceplate + metallic accent bevel ring
  mk(new THREE.CylinderGeometry(RADIUS * 0.86, RADIUS * 0.90, 0.012, 28), topDiscMat, 0, 0.082, 0);
  mk(new THREE.TorusGeometry(RADIUS * 0.88, 0.006, 8, 32), bronzeRingMat, 0, 0.082, 0, Math.PI / 2, 0, 0);
  // Front wrap-around spring-loaded bumper arc
  mk(new THREE.CylinderGeometry(RADIUS + 0.005, RADIUS + 0.005, 0.056, 20, 1, true, -Math.PI * 0.45, Math.PI * 0.9), bumperMat, 0.004, 0.042, 0, 0, Math.PI / 2, 0);

  // Glowing circular CLEAN button / status LED ring
  const ring = mk(new THREE.TorusGeometry(0.036, 0.0055, 8, 24), ledMat, 0.048, 0.089, 0, Math.PI / 2, 0, 0);
  ring.castShadow = false;

  // Raised LiDAR laser navigation turret with spinning sensor lens
  const turret = new THREE.Group();
  turret.position.set(-0.038, 0.098, 0);
  root.add(turret);
  mk(new THREE.CylinderGeometry(0.048, 0.052, 0.026, 20), bodyMat, 0, 0, 0, 0, 0, 0, turret);
  mk(new THREE.CylinderGeometry(0.044, 0.044, 0.006, 20), bronzeRingMat, 0, 0.014, 0, 0, 0, 0, turret);
  const lidarSpin = new THREE.Group();
  turret.add(lidarSpin);
  mk(new THREE.BoxGeometry(0.086, 0.012, 0.016), headlightMat, 0, 0.001, 0, 0, 0, 0, lidarSpin);

  // Subtle front obstacle-avoidance LED light bar
  const beam = mk(new THREE.BoxGeometry(0.008, 0.012, 0.048), headlightMat, RADIUS + 0.003, 0.046, 0);
  beam.castShadow = false;

  // 3-arm spinning edge-sweeper brush peeking out the front-right underside
  const brush = new THREE.Group();
  brush.position.set(0.115, 0.014, 0.11);
  root.add(brush);
  mk(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 8), bodyMat, 0, 0, 0, 0, 0, 0, brush);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const arm = new THREE.Group();
    arm.rotation.y = a;
    mk(new THREE.BoxGeometry(0.085, 0.005, 0.009), brushMat, 0.045, 0, 0, 0, 0, 0, arm);
    brush.add(arm);
  }

  return { root, ledMat, lidarSpin, brush };
}

export class Roomba {
  constructor(scene) {
    this.dock = buildDock();
    this.model = buildRoombaMesh();
    scene.add(this.dock.root, this.model.root);

    this.x = PARK.x;
    this.z = PARK.z;
    this.yaw = Math.PI; // facing -X out into the Foyer
    this.state = 'docked'; // 'docked' | 'undocking' | 'cleaning' | 'reversing' | 'turning' | 'returning'
    this.timer = 2.0; // starts its first cleaning run 2 s after launch so it's easy to spot!
    this.cleanLeft = 0;
    this.turnTarget = 0;
    this.turnSpeed = 2.2;
    this.blink = 0;
    this.sweepDir = 1;

    this.sync();
  }

  sync() {
    this.model.root.position.set(this.x, 0, this.z);
    this.model.root.rotation.y = this.yaw;
  }

  update(dt, playerPos, sound) {
    this.blink += dt;
    const { ledMat, lidarSpin, brush } = this.model;

    if (this.state === 'docked') {
      // Soft breathing emerald green charging LED
      const pulse = 1.0 + Math.sin(this.blink * 2.4) * 0.55;
      ledMat.emissive.setHex(0x2be07a);
      ledMat.emissiveIntensity = pulse;
      this.dock.ledMat.emissiveIntensity = 1.2 + Math.sin(this.blink * 2.4) * 0.4;
      sound?.setRoombaLevel(0);

      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'undocking';
        this.timer = 1.3;
        this.cleanLeft = 52 + Math.random() * 26;
      }
      this.sync();
      return;
    }

    // Active motor: spin LiDAR sensor & side edge-sweeper brush
    lidarSpin.rotation.y += dt * 11;
    brush.rotation.y += dt * 14;

    if (this.state === 'undocking') {
      ledMat.emissive.setHex(0x4de8ff);
      ledMat.emissiveIntensity = 2.0;
      const spd = 0.28;
      this.x -= spd * dt;
      this.timer -= dt;
      if (this.timer <= 0 || this.x <= 1.85) {
        this.state = 'cleaning';
        this.yaw = Math.PI + (Math.random() - 0.5) * 1.6;
      }
    } else if (this.state === 'cleaning') {
      ledMat.emissive.setHex(0x4de8ff);
      ledMat.emissiveIntensity = 2.1;
      this.cleanLeft -= dt;
      if (this.cleanLeft <= 0) {
        this.state = 'returning';
      } else {
        const spd = 0.44;
        const nx = this.x + Math.cos(this.yaw) * spd * dt;
        const nz = this.z - Math.sin(this.yaw) * spd * dt;
        if (!blockedAt(nx, nz, playerPos)) {
          this.x = nx;
          this.z = nz;
        } else {
          // Classic Roomba bump -> brief reverse -> crisp turn to a fresh floor sweep line
          this.state = 'reversing';
          this.timer = 0.26;
          this.sweepDir = Math.random() < 0.72 ? this.sweepDir : -this.sweepDir;
          this.turnTarget = this.yaw + this.sweepDir * (1.35 + Math.random() * 1.15);
        }
      }
    } else if (this.state === 'reversing') {
      ledMat.emissive.setHex(0x4de8ff);
      const spd = 0.24;
      const nx = this.x - Math.cos(this.yaw) * spd * dt;
      const nz = this.z + Math.sin(this.yaw) * spd * dt;
      if (!blockedAt(nx, nz, null)) {
        this.x = nx;
        this.z = nz;
      }
      this.timer -= dt;
      if (this.timer <= 0) this.state = 'turning';
    } else if (this.state === 'turning') {
      const diff = this.turnTarget - this.yaw;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), this.turnSpeed * dt);
      this.yaw += step;
      if (Math.abs(diff) < 0.04) {
        this.yaw = this.turnTarget;
        this.state = 'cleaning';
      }
    } else if (this.state === 'returning') {
      // Soft pulsing amber LED while homing back to the charging dock
      ledMat.emissive.setHex(0xffa732);
      ledMat.emissiveIntensity = 1.6 + Math.sin(this.blink * 5) * 0.6;

      // Steer first to an approach point right in front of the Foyer dock, then glide onto the contacts
      const distPark = Math.hypot(PARK.x - this.x, PARK.z - this.z);
      const tx = distPark > 0.75 ? 1.55 : PARK.x;
      const tz = distPark > 0.75 ? DOCK.z : PARK.z;
      const wantYaw = Math.atan2(-(tz - this.z), tx - this.x);
      let dYaw = wantYaw - this.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.yaw += Math.sign(dYaw) * Math.min(Math.abs(dYaw), 2.4 * dt);

      const spd = distPark < 0.6 ? 0.24 : 0.42;
      const nx = this.x + Math.cos(this.yaw) * spd * dt;
      const nz = this.z - Math.sin(this.yaw) * spd * dt;
      if (distPark < 0.55 || !blockedAt(nx, nz, playerPos)) {
        this.x = nx;
        this.z = nz;
      } else {
        // Detour smoothly around furniture on the way home
        this.yaw += 0.9 * dt * 2.5;
        const dx = this.x + Math.cos(this.yaw) * spd * dt;
        const dz = this.z - Math.sin(this.yaw) * spd * dt;
        if (!blockedAt(dx, dz, null)) {
          this.x = dx;
          this.z = dz;
        }
      }

      if (Math.hypot(PARK.x - this.x, PARK.z - this.z) < 0.14) {
        this.x = PARK.x;
        this.z = PARK.z;
        this.yaw = Math.PI;
        this.state = 'docked';
        this.timer = 32 + Math.random() * 22; // periodic recharge pause before next floor cleaning cycle
      }
    }

    // Distance-attenuated gentle indoor electric vacuum hum
    if (playerPos) {
      const dist = Math.hypot(this.x - playerPos.x, playerPos.y, this.z - playerPos.z);
      const level = Math.max(0, 1 - dist / 11) ** 1.7;
      sound?.setRoombaLevel(level);
    }
    this.sync();
  }
}
