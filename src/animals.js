import * as THREE from 'three';
import { colorMat, drawnMaterial } from './materials.js';
import { solidAt, insideFence } from './obstacles.js';
import { H } from './house.js';
import { POOL } from './site.js';

// Neighborhood wandering animals: a Holstein spotted dairy cow and a strutting farm chicken
// that roam freely around Los Reyes gardens, sidewalks, and lawns with articulated limbs,
// grazing/pecking behaviors, car/honk awareness, and distance-attenuated moo & cluck calls.

const G = H.grade;

function makeCowHideMat() {
  const mat = drawnMaterial(512, 512, (ctx, w, h) => {
    // Warm creamy ivory coat base with subtle vertical fur shading
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#eee8dc');
    bg.addColorStop(0.5, '#f6f2e9');
    bg.addColorStop(1, '#e6dfd1');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Organic irregular Holstein cowhide patches (multi-lobe clustered blobs, not geometric ovals)
    let seed = 4219;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

    const paintPatch = (cx, cy, radius, lobes, col) => {
      ctx.fillStyle = col;
      for (const ox of [-w, 0, w]) {
        for (const oy of [-h, 0, h]) {
          for (let i = 0; i < lobes; i++) {
            const a = (i / lobes) * Math.PI * 2 + rnd() * 0.6;
            const d = radius * (0.12 + rnd() * 0.58);
            const r = radius * (0.28 + rnd() * 0.36);
            ctx.beginPath();
            ctx.ellipse(
              cx + ox + Math.cos(a) * d,
              cy + oy + Math.sin(a) * d * 0.78,
              r * (0.85 + rnd() * 0.45),
              r * (0.7 + rnd() * 0.4),
              rnd() * Math.PI,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
        }
      }
    };

    // Soft dark charcoal-brown edge halo + deep velvet black Holstein saddle & flank markings
    const patches = [
      [96, 130, 86, 14],
      [285, 92, 92, 16],
      [430, 210, 74, 12],
      [165, 315, 95, 15],
      [355, 365, 84, 14],
      [48, 420, 62, 10],
      [255, 225, 48, 9],
      [460, 445, 58, 10],
    ];
    for (const [cx, cy, r, lobes] of patches) {
      paintPatch(cx, cy, r * 1.05, lobes, 'rgba(34,30,28,0.35)');
      paintPatch(cx, cy, r, lobes, '#17171a');
    }

    // Fine short-hair fur grain strokes across the entire hide
    for (let i = 0; i < 4200; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const len = 3 + rnd() * 7;
      ctx.strokeStyle = rnd() > 0.5 ? 'rgba(255,252,244,0.12)' : 'rgba(60,52,44,0.09)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len * 0.3, y + len);
      ctx.stroke();
    }
  }, { material: { roughness: 0.86, metalness: 0.02 } });
  return mat;
}

function makeCowHeadMat() {
  return drawnMaterial(256, 256, (ctx, w, h) => {
    // Classic Holstein face: glossy black cheeks/temples with a clean white blaze down the forehead
    ctx.fillStyle = '#18181c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f5f1e8';
    ctx.beginPath();
    ctx.moveTo(w * 0.42, 0);
    ctx.bezierCurveTo(w * 0.34, h * 0.32, w * 0.44, h * 0.65, w * 0.46, h);
    ctx.lineTo(w * 0.56, h);
    ctx.bezierCurveTo(w * 0.58, h * 0.65, w * 0.66, h * 0.32, w * 0.58, 0);
    ctx.closePath();
    ctx.fill();
  }, { material: { roughness: 0.82 } });
}

function buildCowModel() {
  const root = new THREE.Group();
  root.name = 'NeighborhoodCow';
  const hide = makeCowHideMat();
  const headHide = makeCowHeadMat();
  const black = colorMat(0x18181c, 0.78);
  const cream = colorMat(0xf4efe6, 0.84);
  const muzzleMat = colorMat(0xebaba5, 0.42); // soft moist-sheen pink nose
  const innerEarMat = colorMat(0xe6a19c, 0.68);
  const udderMat = colorMat(0xf0b8b2, 0.62);
  const hornMat = colorMat(0xdcd0b6, 0.52);
  const hornTipMat = colorMat(0x5a4d3f, 0.5);
  const hoofMat = colorMat(0x23201e, 0.45);
  const eyeMat = colorMat(0x0b0a0c, 0.08, 0.12);
  const scleraMat = colorMat(0xf7f5ef, 0.25);
  const leatherMat = colorMat(0x5c3318, 0.78);
  const brassMat = colorMat(0xd8a838, 0.26, 0.82);

  const mk = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  // One seamless sculpted organic bovine torso facing +X (Lathe profile rotated horizontally — zero seams!)
  const body = new THREE.Group();
  root.add(body);
  const torsoPts = [
    [-0.90, 0.001],
    [-0.87, 0.17],
    [-0.78, 0.32],
    [-0.62, 0.41], // rounded rump & muscular hips
    [-0.38, 0.445],
    [-0.08, 0.47], // deep barrel / belly
    [0.24, 0.46],
    [0.50, 0.435], // broad muscular shoulders
    [0.70, 0.37],
    [0.83, 0.26], // chest / brisket
    [0.90, 0.12],
    [0.93, 0.001],
  ].map(([x, r]) => new THREE.Vector2(r, x));
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 28);
  torsoGeo.rotateZ(-Math.PI / 2); // align lathe axis along +X (tail -> chest)
  torsoGeo.scale(1.0, 1.05, 0.85); // anatomically deeper top-to-bottom than side-to-side
  body.add(mk(torsoGeo, hide, 0, 1.15, 0));

  // Sculpted pink udder + 4 teats tucked naturally under rear belly
  const udder = new THREE.Group();
  udder.position.set(-0.36, 0.72, 0);
  body.add(udder);
  udder.add(mk(new THREE.SphereGeometry(0.18, 14, 10).scale(1.18, 0.74, 0.92), udderMat, 0, 0, 0));
  for (const [tx, tz] of [[0.06, 0.065], [0.06, -0.065], [-0.06, 0.055], [-0.06, -0.055]]) {
    udder.add(mk(new THREE.CylinderGeometry(0.02, 0.014, 0.09, 7), udderMat, tx, -0.11, tz));
  }

  // 4 Anatomical articulated legs with rounded shoulder/hip sockets so they blend seamlessly into the torso
  const legSpecs = [
    [0.50, 0.185, 0, true, false],
    [0.50, -0.185, Math.PI, true, true],
    [-0.52, 0.195, Math.PI, false, true],
    [-0.52, -0.195, 0, false, false],
  ];
  const legs = legSpecs.map(([lx, lz, phase, isFront, spotted]) => {
    const piv = new THREE.Group();
    piv.position.set(lx, 0.96, lz);
    const legMat = spotted ? hide : cream;
    const topR = isFront ? 0.125 : 0.145;
    // Rounded hip/shoulder ball socket hides cylinder cap seamlessly inside the body flank
    piv.add(mk(new THREE.SphereGeometry(topR * 1.02, 12, 10), legMat, 0, -0.02, 0));
    // Muscular upper leg / shoulder haunch
    piv.add(mk(new THREE.CylinderGeometry(topR, 0.08, 0.44, 12), legMat, 0, -0.22, 0));
    // Knee / hock joint sphere
    piv.add(mk(new THREE.SphereGeometry(0.078, 10, 8), cream, isFront ? 0.01 : -0.02, -0.45, 0));
    // Slender lower cannon bone
    piv.add(mk(new THREE.CylinderGeometry(0.066, 0.054, 0.39, 10), cream, isFront ? 0.005 : -0.01, -0.64, 0));
    // Fetlock ankle & dark cloven split hooves (two toes resting flush on grade!)
    piv.add(mk(new THREE.SphereGeometry(0.056, 8, 8), cream, 0.01, -0.83, 0));
    for (const tz of [-0.028, 0.028]) {
      piv.add(mk(new THREE.CylinderGeometry(0.032, 0.044, 0.11, 8), hoofMat, 0.025, -0.905, tz));
    }
    root.add(piv);
    return { piv, phase };
  });

  // Articulated sculpted neck + flush leather collar + swinging brass cowbell + organic bovine head
  const neck = new THREE.Group();
  neck.position.set(0.68, 1.24, 0);
  body.add(neck);

  // Seamless capsule-like muscular neck bridging shoulders into the skull (rounded caps = zero flat rims!)
  neck.add(mk(new THREE.CylinderGeometry(0.20, 0.28, 0.50, 16), hide, 0.20, 0.08, 0, 0, 0, -0.78));
  neck.add(mk(new THREE.SphereGeometry(0.275, 14, 12), hide, 0.03, -0.04, 0));
  neck.add(mk(new THREE.SphereGeometry(0.205, 14, 12), black, 0.38, 0.21, 0));
  // Soft hanging dewlap fold underneath throat
  neck.add(mk(new THREE.SphereGeometry(0.15, 12, 10).scale(1.55, 0.62, 0.52), cream, 0.19, -0.10, 0, 0, 0, 0.22));

  // Saddle-leather neck strap aligned perpendicular to the tilted neck axis + gleaming brass cowbell
  const collar = new THREE.Group();
  collar.position.set(0.23, 0.10, 0);
  collar.rotation.z = -0.78;
  neck.add(collar);
  collar.add(mk(new THREE.TorusGeometry(0.245, 0.026, 10, 24), leatherMat, 0, 0, 0, Math.PI / 2, 0, 0));

  const bell = new THREE.Group();
  bell.position.set(0.35, -0.10, 0);
  neck.add(bell);
  bell.add(mk(new THREE.CylinderGeometry(0.032, 0.058, 0.11, 10).scale(0.8, 1, 1.15), brassMat, 0, -0.05, 0));
  bell.add(mk(new THREE.SphereGeometry(0.02, 8, 6), hornTipMat, 0, -0.11, 0));

  // Organic head group (angled naturally slightly downward like a real dairy cow)
  const head = new THREE.Group();
  head.position.set(0.45, 0.23, 0);
  head.rotation.z = -0.36;
  neck.add(head);

  // Sculpted cranium + tapered nasal bridge + soft forehead white blaze
  head.add(mk(new THREE.SphereGeometry(0.23, 18, 14).scale(1.12, 0.98, 0.94), headHide, 0, 0.02, 0));
  head.add(mk(new THREE.CylinderGeometry(0.125, 0.185, 0.36, 16).scale(0.95, 1, 0.92), black, 0.22, -0.03, 0, 0, 0, -Math.PI / 2));
  // Distinct creamy white forehead blaze stripe
  head.add(mk(new THREE.SphereGeometry(0.09, 12, 10).scale(2.1, 0.45, 0.58), cream, 0.14, 0.115, 0, 0, 0, -0.22));
  // Rounded lower jaw / cheek contour
  head.add(mk(new THREE.SphereGeometry(0.14, 12, 10).scale(1.45, 0.72, 0.85), black, 0.14, -0.09, 0));

  // Broad, soft, moist-sheen pink rounded muzzle + curved dark nostrils + gentle lower lip
  head.add(mk(new THREE.SphereGeometry(0.148, 16, 12).scale(0.88, 0.86, 1.18), muzzleMat, 0.42, -0.04, 0));
  head.add(mk(new THREE.SphereGeometry(0.085, 12, 10).scale(0.8, 0.55, 0.95), muzzleMat, 0.39, -0.13, 0));

  const ears = [];
  for (const side of [-1, 1]) {
    // Recessed dark oval nostrils on the pink muzzle
    head.add(mk(new THREE.SphereGeometry(0.026, 8, 8).scale(0.7, 1.2, 0.85), black, 0.525, -0.01, side * 0.072, 0, 0, 0.3));

    // Expressive glossy dark bovine eyes with subtle white rim & catchlight highlight
    head.add(mk(new THREE.SphereGeometry(0.048, 12, 10), black, 0.13, 0.08, side * 0.165));
    head.add(mk(new THREE.SphereGeometry(0.038, 12, 10), scleraMat, 0.145, 0.075, side * 0.175));
    head.add(mk(new THREE.SphereGeometry(0.031, 12, 10), eyeMat, 0.156, 0.075, side * 0.184));
    head.add(mk(new THREE.SphereGeometry(0.009, 6, 6), scleraMat, 0.172, 0.09, side * 0.205));

    // Cupped leaf-shaped articulated ears (dark outer ear + soft pink inner lining)
    const earPiv = new THREE.Group();
    earPiv.position.set(-0.04, 0.13, side * 0.17);
    earPiv.rotation.set(side * 0.25, side * -0.15, 0.12);
    earPiv.add(mk(new THREE.SphereGeometry(0.09, 12, 10).scale(0.68, 0.34, 1.65), black, 0, 0, side * 0.11));
    earPiv.add(mk(new THREE.SphereGeometry(0.068, 10, 8).scale(0.58, 0.22, 1.35), innerEarMat, 0.018, -0.008, side * 0.11));
    head.add(earPiv);
    ears.push({ piv: earPiv, side });

    // Graceful upward-curving crescent ivory horns (curving outward & skyward with tapered dark tips)
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.03, 0.17, side * 0.10),
      new THREE.Vector3(-0.02, 0.22, side * 0.19),
      new THREE.Vector3(0.01, 0.30, side * 0.24),
      new THREE.Vector3(0.04, 0.39, side * 0.21),
    ]);
    head.add(mk(new THREE.TubeGeometry(hornCurve, 14, 0.026, 8, false), hornMat, 0, 0, 0));
    head.add(mk(new THREE.ConeGeometry(0.024, 0.085, 8), hornTipMat, 0.052, 0.425, side * 0.195, side * -0.35, 0, -0.3));
  }

  // Graceful curved swishing tail with dark flowing tuft
  const tail = new THREE.Group();
  tail.position.set(-0.88, 1.24, 0);
  body.add(tail);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.11, -0.12, 0),
    new THREE.Vector3(-0.16, -0.38, 0),
    new THREE.Vector3(-0.14, -0.64, 0),
  ]);
  tail.add(mk(new THREE.TubeGeometry(tailCurve, 10, 0.022, 7, false), cream, 0, 0, 0));
  tail.add(mk(new THREE.ConeGeometry(0.062, 0.22, 9), black, -0.14, -0.71, 0, Math.PI, 0, 0));

  return { root, body, legs, neck, bell, ears, tail };
}

function buildChickenModel() {
  const root = new THREE.Group();
  root.name = 'NeighborhoodChicken';
  const feather = colorMat(0xf8f6f0, 0.85);
  const wingMat = colorMat(0xebe5d8, 0.88);
  const combMat = colorMat(0xd41c24, 0.52);
  const beakMat = colorMat(0xf0a624, 0.5);
  const black = colorMat(0x141416, 0.5);

  const mk = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  // Plump feathered body (scaled generously ~0.58 m tall so she's super visible from streets & cars!)
  const body = new THREE.Group();
  body.position.y = 0.34;
  root.add(body);
  body.add(mk(new THREE.SphereGeometry(0.24, 12, 10).scale(1.32, 0.96, 0.92), feather, 0, 0, 0));

  // Fanned tail feathers
  for (let i = -1; i <= 1; i++) {
    body.add(mk(new THREE.BoxGeometry(0.26, 0.22, 0.05), feather, -0.32, 0.14, i * 0.06, i * 0.18, 0, 0.58));
  }

  // Articulated flapping wings
  const wings = [-1, 1].map((side) => {
    const piv = new THREE.Group();
    piv.position.set(0.02, 0.06, side * 0.21);
    piv.add(mk(new THREE.SphereGeometry(0.16, 9, 8).scale(1.35, 0.72, 0.28), wingMat, -0.02, -0.04, side * 0.02));
    body.add(piv);
    return { piv, side };
  });

  // Articulated bobbing & pecking head/neck group
  const head = new THREE.Group();
  head.position.set(0.24, 0.14, 0);
  body.add(head);
  head.add(mk(new THREE.CylinderGeometry(0.075, 0.105, 0.2, 9), feather, 0.02, 0.08, 0, 0, 0, -0.25));
  head.add(mk(new THREE.SphereGeometry(0.115, 10, 9), feather, 0.07, 0.21, 0));
  // Bright scarlet comb & wattle
  for (let i = 0; i < 3; i++) {
    head.add(mk(new THREE.SphereGeometry(0.045 - i * 0.005, 7, 6), combMat, 0.02 + i * 0.045, 0.33 + (i === 1 ? 0.02 : 0), 0));
  }
  head.add(mk(new THREE.SphereGeometry(0.036, 7, 6).scale(0.9, 1.3, 0.8), combMat, 0.15, 0.14, 0));
  // Golden pointed beak & beady eyes
  head.add(mk(new THREE.ConeGeometry(0.042, 0.14, 6), beakMat, 0.22, 0.2, 0, 0, 0, -Math.PI / 2));
  for (const sz of [-0.088, 0.088]) {
    head.add(mk(new THREE.SphereGeometry(0.022, 6, 6), black, 0.12, 0.23, sz));
  }

  // Two animated orange legs & splayed feet
  const legs = [-1, 1].map((side, i) => {
    const piv = new THREE.Group();
    piv.position.set(0, 0.26, side * 0.09);
    piv.add(mk(new THREE.CylinderGeometry(0.022, 0.02, 0.24, 6), beakMat, 0, -0.12, 0));
    piv.add(mk(new THREE.BoxGeometry(0.14, 0.024, 0.08), beakMat, 0.04, -0.25, 0));
    root.add(piv);
    return { piv, phase: i * Math.PI };
  });

  return { root, body, head, wings, legs };
}

function inPool(x, z) {
  return x > POOL.x0 - 1.2 && x < POOL.x1 + 1.2 && z > POOL.z0 - 1.2 && z < POOL.z1 + 1.2;
}

export class Animals {
  constructor(scene) {
    this.cow = {
      kind: 'cow',
      model: buildCowModel(),
      x: -10.5,
      z: 20.5,
      yaw: 0.4,
      speed: 1.35,
      radius: 1.05,
      state: 'walk',
      timer: 4.5,
      step: 0,
      soundCooldown: 4,
      homeX: 6,
      homeZ: 42,
      roamR: 135,
    };
    this.chicken = {
      kind: 'chicken',
      model: buildChickenModel(),
      x: 16.5,
      z: 19.5,
      yaw: 2.5,
      speed: 1.65,
      radius: 0.42,
      state: 'walk',
      timer: 3.2,
      step: 0,
      flap: 0,
      soundCooldown: 3,
      homeX: 10,
      homeZ: 34,
      roamR: 115,
    };
    this.list = [this.cow, this.chicken];
    for (const a of this.list) {
      a.model.root.position.set(a.x, G, a.z);
      a.model.root.rotation.y = a.yaw;
      scene.add(a.model.root);
    }
  }

  canStand(x, z, radius) {
    if (!insideFence(x, z) || inPool(x, z)) return false;
    // Stay outside the interior footprint of the main house
    if (x > -10 && x < 14 && z > -15 && z < 13) return false;
    return !solidAt(x, z, radius, G, G + 1.8);
  }

  update(dt, player, garage, sound) {
    const p = player.pos;
    const car = garage?.car;

    for (const a of this.list) {
      a.timer -= dt;
      a.soundCooldown -= dt;

      // React gently if an approaching car or horn comes close!
      let startled = false;
      if (car) {
        const dc = Math.hypot(a.x - car.x, a.z - car.z);
        if (dc < 9.5 && (Math.abs(car.speed) > 1.5 || sound?.honking)) {
          const away = Math.atan2(-(a.z - car.z), a.x - car.x);
          a.yaw = away + (Math.random() - 0.5) * 0.4;
          a.state = 'scurry';
          a.timer = 1.6;
          if (a.kind === 'chicken') a.flap = 1.4;
          startled = true;
          if (a.soundCooldown <= 0.8) {
            if (a.kind === 'cow') sound?.moo(dc);
            else sound?.cluck(dc);
            a.soundCooldown = 3.2;
          }
        }
      }

      // Ambient moo / cluck when the player walks or drives close by
      const dp = Math.hypot(a.x - p.x, a.z - p.z);
      if (!startled && dp < 28 && a.soundCooldown <= 0) {
        if (a.kind === 'cow') sound?.moo(dp);
        else sound?.cluck(dp);
        a.soundCooldown = 5.5 + Math.random() * 6.5;
      }

      // State transitions: stroll <-> graze/peck
      if (a.timer <= 0) {
        if (a.state === 'idle') {
          a.state = 'walk';
          a.timer = 3.5 + Math.random() * 5.5;
          // Drift gently back toward the neighborhood if wandering far
          const dHome = Math.hypot(a.x - a.homeX, a.z - a.homeZ);
          if (dHome > a.roamR) {
            a.yaw = Math.atan2(-(a.homeZ - a.z), a.homeX - a.x) + (Math.random() - 0.5) * 0.8;
          } else {
            a.yaw += (Math.random() - 0.5) * 1.4;
          }
        } else {
          a.state = 'idle';
          a.timer = 2.2 + Math.random() * 3.0;
        }
      }

      // Movement & obstacle steering
      const moving = a.state === 'walk' || a.state === 'scurry';
      if (moving) {
        const spd = a.state === 'scurry' ? a.speed * 2.15 : a.speed;
        const nx = a.x + Math.cos(a.yaw) * spd * dt;
        const nz = a.z - Math.sin(a.yaw) * spd * dt;
        if (this.canStand(nx, nz, a.radius)) {
          a.x = nx;
          a.z = nz;
          a.yaw += Math.sin(a.step * 0.25) * dt * 0.28;
          a.step += dt * spd * (a.kind === 'cow' ? 4.4 : 8.5);
        } else {
          // Turn cleanly away from fences, houses, or trees
          a.yaw += (a.kind === 'cow' ? 1.15 : -1.35) + (Math.random() - 0.5) * 0.5;
        }
      } else {
        a.step += dt * 3.0;
      }

      // Apply transform & lively procedural animation
      const m = a.model;
      m.root.position.set(a.x, G, a.z);
      m.root.rotation.y = a.yaw;

      if (a.kind === 'cow') {
        const amp = moving ? 0.36 : 0;
        for (const l of m.legs) l.piv.rotation.z = Math.sin(a.step + l.phase) * amp;
        m.body.position.y = moving ? Math.abs(Math.sin(a.step)) * 0.032 : 0;
        // Dip head to graze grass when paused
        const wantNeck = a.state === 'idle' ? -0.74 + Math.sin(a.step * 1.6) * 0.07 : Math.sin(a.step * 0.5) * 0.05;
        m.neck.rotation.z += (wantNeck - m.neck.rotation.z) * Math.min(1, dt * 4.5);
        m.tail.rotation.x = Math.sin(a.step * 1.4) * 0.32;
        if (m.bell) m.bell.rotation.z = Math.sin(a.step * 1.1) * (moving ? 0.28 : 0.06) - m.neck.rotation.z * 0.7;
        if (m.ears) {
          for (const e of m.ears) {
            const twitch = Math.pow(Math.max(0, Math.sin(a.step * 0.7 + e.side * 1.3)), 12);
            e.piv.rotation.x = e.side * (0.25 + twitch * 0.28);
          }
        }
      } else {
        const amp = moving ? 0.62 : 0;
        for (const l of m.legs) l.piv.rotation.z = Math.sin(a.step + l.phase) * amp;
        m.body.position.y = 0.34 + (moving ? Math.abs(Math.sin(a.step)) * 0.045 : 0);
        // Classic chicken head-bob when walking, rapid ground pecks when idle
        if (a.state === 'idle') {
          const peck = Math.max(0, Math.sin(a.step * 2.8)) ** 3;
          m.head.rotation.z = -peck * 1.15;
          m.head.position.x = 0.24;
        } else {
          m.head.rotation.z = Math.sin(a.step) * 0.14;
          m.head.position.x = 0.24 + Math.sin(a.step * 2) * 0.045;
        }
        a.flap = Math.max(0, a.flap - dt);
        const flapAng = a.flap > 0 ? Math.abs(Math.sin(a.step * 4.5)) * 1.1 : 0.05;
        for (const w of m.wings) w.piv.rotation.x = w.side * flapAng;
      }
    }
  }
}
