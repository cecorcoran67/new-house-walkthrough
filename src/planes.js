import * as THREE from 'three';
import { colorMat } from './materials.js';

// Periodic twin-engine commercial airliners cruising overhead across the Los Reyes sky
// (approaching / departing nearby SJO airport), complete with swept wings, twin jet pods,
// subtle twin condensation contrails, blinking red/green wingtip navigation lights & white
// anti-collision strobe beacon that pop brightly at night, plus distant jet passby audio.

const LIVERIES = [
  { tail: 0xc81d25, stripe: 0x1a468a, belly: 0xd6dce2 }, // Red & navy international
  { tail: 0x1a4a8c, stripe: 0xe6b422, belly: 0xd9dde2 }, // Royal blue & gold
  { tail: 0x0f7a5a, stripe: 0xf08c24, belly: 0xdbe0de }, // Tropical emerald & amber
];

function buildAirliner(livery) {
  const root = new THREE.Group();
  root.name = 'OverheadAirliner';
  // Local +X = nose forward, +Y = up, +Z = starboard (right wing)
  const white = colorMat(0xf4f6f8, 0.32, 0.22);
  const belly = colorMat(livery.belly, 0.36, 0.32);
  const tailMat = colorMat(livery.tail, 0.35, 0.2);
  const stripeMat = colorMat(livery.stripe, 0.35, 0.2);
  const darkMetal = colorMat(0x282d34, 0.4, 0.65);
  const cabinGlass = new THREE.MeshStandardMaterial({
    color: 0x182636, emissive: new THREE.Color(0xffe0a3), emissiveIntensity: 0.7, roughness: 0.2,
  });

  const mk = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    root.add(m);
    return m;
  };

  // Fuselage tube + tapered nose & tail cones (~32 m scale so it reads crisply at 120-180 m altitude!)
  mk(new THREE.CylinderGeometry(1.75, 1.75, 22, 14), white, 0, 0, 0, 0, 0, Math.PI / 2);
  mk(new THREE.SphereGeometry(1.75, 12, 10).scale(2.5, 0.96, 0.98), white, 11.0, -0.05, 0);
  mk(new THREE.ConeGeometry(1.75, 8.5, 14), white, -15.2, 0.25, 0, 0, 0, Math.PI / 2);
  // Belly fairing & airline livery cheatline stripe
  mk(new THREE.BoxGeometry(20, 0.45, 3.55), stripeMat, 0.5, -0.15, 0);
  mk(new THREE.BoxGeometry(17, 0.4, 3.58), cabinGlass, 1.5, 0.42, 0);
  // Cockpit windshield wrap
  mk(new THREE.BoxGeometry(1.8, 0.65, 2.35), darkMetal, 12.6, 0.55, 0);

  // Swept main wings (left -Z, right +Z) + upturned winglets + twin underwing turbofan pods
  for (const side of [-1, 1]) {
    mk(new THREE.BoxGeometry(4.4, 0.34, 15.5), belly, -0.8, -0.55, side * 8.4, 0, -side * 0.34, 0);
    // Upturned winglet in livery tail color
    mk(new THREE.BoxGeometry(1.8, 2.1, 0.26), tailMat, -3.5, 0.45, side * 15.7, side * 0.22, -side * 0.25, 0);
    // Underwing jet engine nacelle + intake ring
    mk(new THREE.CylinderGeometry(0.95, 0.82, 4.2, 12), white, 1.6, -1.65, side * 5.6, 0, 0, Math.PI / 2);
    mk(new THREE.CylinderGeometry(0.84, 0.84, 0.4, 12), darkMetal, 3.65, -1.65, side * 5.6, 0, 0, Math.PI / 2);
    // Horizontal tail stabilizer
    mk(new THREE.BoxGeometry(2.6, 0.22, 6.2), belly, -14.8, 0.55, side * 3.4, 0, -side * 0.36, 0);
  }

  // Swept vertical tail fin in bold airline livery
  const finShape = new THREE.Shape();
  finShape.moveTo(-3.2, 0);
  finShape.lineTo(2.4, 0);
  finShape.lineTo(-0.6, 6.4);
  finShape.lineTo(-3.6, 6.4);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.34, bevelEnabled: false });
  finGeo.center();
  mk(finGeo, tailMat, -14.4, 3.8, 0);

  // Twin soft white condensation contrails trailing behind the turbofans
  const trailMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.26, depthWrite: false,
  });
  for (const side of [-1, 1]) {
    mk(new THREE.ConeGeometry(1.7, 95, 7), trailMat, -48, -1.5, side * 5.6, 0, 0, -Math.PI / 2);
  }

  // Aviation navigation & strobe lights (Port = Red, Starboard = Green, Strobe = White, Belly Beacon = Red)
  const navRed = new THREE.MeshBasicMaterial({ color: 0xff2820 });
  const navGreen = new THREE.MeshBasicMaterial({ color: 0x24ff62 });
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2218 });

  mk(new THREE.SphereGeometry(0.45, 7, 6), navRed, -3.4, -0.35, -15.8);
  mk(new THREE.SphereGeometry(0.45, 7, 6), navGreen, -3.4, -0.35, 15.8);
  const strobeL = mk(new THREE.SphereGeometry(0.72, 8, 6), strobeMat, -3.8, -0.25, -15.9);
  const strobeR = mk(new THREE.SphereGeometry(0.72, 8, 6), strobeMat, -3.8, -0.25, 15.9);
  const beacon = mk(new THREE.SphereGeometry(0.68, 8, 6), beaconMat, 0.2, -1.9, 0);

  return { root, strobeL, strobeR, beacon, cabinGlass, trailMat };
}

export class Airplanes {
  constructor(scene) {
    this.scene = scene;
    this.models = LIVERIES.map((liv) => {
      const m = buildAirliner(liv);
      m.root.visible = false;
      scene.add(m.root);
      return m;
    });
    this.active = null;
    this.nextIn = 1.5; // First plane flies over shortly after loading so it's easy to spot!
    this.blink = 0;
    this.night = false;
    this.liveryIdx = 0;
  }

  setNight(on) {
    this.night = !!on;
    for (const m of this.models) {
      m.cabinGlass.emissiveIntensity = this.night ? 2.4 : 0.7;
      m.trailMat.opacity = this.night ? 0.1 : 0.26;
    }
  }

  spawn(anchorPos) {
    const model = this.models[this.liveryIdx % this.models.length];
    this.liveryIdx++;
    // Pick a scenic flight corridor passing right over Los Reyes near the player
    const heading = (Math.random() - 0.5) * Math.PI * 2;
    const alt = 105 + Math.random() * 55;
    const span = 780;
    const cx = anchorPos.x + (Math.random() - 0.5) * 90;
    const cz = anchorPos.z + (Math.random() - 0.5) * 90;
    const dx = Math.cos(heading);
    const dz = -Math.sin(heading);

    this.active = {
      model,
      x: cx - dx * span,
      y: alt,
      z: cz - dz * span,
      dx,
      dz,
      heading,
      speed: 58 + Math.random() * 18, // crisp realistic visual cruise speed across the sky
      traveled: 0,
      maxDist: span * 2,
      bank: (Math.random() - 0.5) * 0.08,
    };
    model.root.visible = true;
    model.root.position.set(this.active.x, this.active.y, this.active.z);
    model.root.rotation.set(this.active.bank, heading, 0.03);
  }

  update(dt, playerPos, sound) {
    this.blink += dt;

    if (!this.active) {
      this.nextIn -= dt;
      if (this.nextIn <= 0) this.spawn(playerPos);
      sound?.setJetLevel(0);
      return;
    }

    const a = this.active;
    const step = a.speed * dt;
    a.x += a.dx * step;
    a.z += a.dz * step;
    a.traveled += step;

    const m = a.model;
    m.root.position.set(a.x, a.y, a.z);

    // Authentic aviation double-flash wingtip strobes & pulsing red belly beacon
    const cyc = this.blink % 1.35;
    const strobeOn = (cyc < 0.09) || (cyc > 0.19 && cyc < 0.27);
    const beaconOn = (this.blink % 1.1) < 0.14;
    m.strobeL.visible = m.strobeR.visible = strobeOn;
    m.beacon.visible = beaconOn;

    // Subtle distance-attenuated distant jet passby hum when flying overhead
    const dist = Math.hypot(a.x - playerPos.x, a.y - playerPos.y, a.z - playerPos.z);
    const level = Math.max(0, 1 - dist / 460) ** 1.6;
    sound?.setJetLevel(level);

    if (a.traveled >= a.maxDist) {
      m.root.visible = false;
      this.active = null;
      this.nextIn = 14 + Math.random() * 18; // Next plane arrives every 14–32 seconds
    }
  }
}
