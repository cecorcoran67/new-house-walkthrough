import * as THREE from 'three';
import { H } from './house.js';

// Exterior holiday C9/C7 roofline Christmas light strands mounted cleanly along the house's
// architectural fascias, overhangs, terrace canopy, and rear master balcony rail.
//
// Rendering architecture (5 draw calls total, zero per-frame CPU loops):
//   1. Batched curved cord mesh (dark evergreen insulated outdoor cable with natural catenary sag)
//   2. InstancedMesh for fascia mounting clips
//   3. InstancedMesh for weatherproof C9 bulb sockets
//   4. InstancedMesh for faceted glass C9 bulbs (unlit clearcoated colored glass in Day;
//      vivid emissive incandescent glow with per-bulb organic twinkle in Night)
//   5. InstancedMesh for camera-facing additive glow halos (Night-only, twinkle-synced)
//   + 7 well-placed night-only PointLights for subtle warm festive spill along exterior walls/fascia.

// Repeating classic holiday C9 glass palette:
// [dayGlassHex, nightGlowHex, warmCoreMix, glowBoost]
const BULB_PALETTE = [
  [0xc81c26, 0xff2830, 0.34, 1.05], // Ruby Red
  [0xf6ebd4, 0xffdf9a, 0.62, 1.08], // Warm White (frosted pearl glass)
  [0x148c3e, 0x1ee862, 0.28, 1.00], // Emerald Green
  [0xe69412, 0xffb622, 0.44, 1.06], // Amber Gold
  [0x1962dc, 0x2fa0ff, 0.30, 1.02], // Sapphire Blue
  [0xf6ebd4, 0xffdf9a, 0.62, 1.08], // Warm White
];

// Exact exterior roofline & fascia perimeter segments traced from src/house.js buildSlabsAndRoofs().
// Every segment sits flush on an exterior fascia edge with outward normal pointing away from the
// house so zero cords, sockets, or bulbs float or clip into walls, louvers, or windows.
const LIGHT_RUNS = [
  // ---- Tier 1: Front-west single-storey wing (roof: x -9.9..-0.5, z 6.6..13.5, y 3.0..3.45) ----
  { name: 'west-wing-front',      a: [-9.9, 13.5],  b: [-0.5, 13.5],   y: H.gc + 0.02, n: [0, 1],  sag: 0.044 },
  { name: 'west-wing-east-ret',   a: [-0.5, 13.5],  b: [-0.5, 12.16],  y: H.gc + 0.02, n: [1, 0],  sag: 0.032 },
  { name: 'west-wing-west',       a: [-9.9, 6.6],   b: [-9.9, 13.5],   y: H.gc + 0.02, n: [-1, 0], sag: 0.042 },
  // Courtyard-facing north fascia sits higher on the 0.45 m fascia to stay cleanly above the y=3.0 louver gate
  { name: 'west-wing-courtyard',  a: [-9.9, 6.6],   b: [-0.76, 6.6],   y: H.gc + 0.16, n: [0, -1], sag: 0.030 },

  // ---- Tier 2: Front-east carport overhang (roof: x 3.1..14.6, z 7.6..15.2, y 3.35..3.80) ----
  { name: 'carport-west-ret',     a: [3.1, 12.16],  b: [3.1, 15.2],    y: 3.37,        n: [-1, 0], sag: 0.038 },
  { name: 'carport-front',        a: [3.1, 15.2],   b: [14.6, 15.2],   y: 3.37,        n: [0, 1],  sag: 0.044 },
  { name: 'carport-east',         a: [14.6, 15.2],  b: [14.6, 7.6],    y: 3.37,        n: [1, 0],  sag: 0.042 },
  { name: 'carport-north-ret',    a: [14.6, 7.6],   b: [12.16, 7.6],   y: 3.37,        n: [0, -1], sag: 0.036 },

  // ---- Tier 3: West-rear single-storey wing (roof: x -9.6..-3.7, z -13.7..-2.1, y 3.0..3.45) ----
  { name: 'west-rear-west',       a: [-9.6, -2.2],  b: [-9.6, -13.7],  y: H.gc + 0.02, n: [-1, 0], sag: 0.042 },
  { name: 'west-rear-north',      a: [-9.6, -13.7], b: [-3.76, -13.7], y: H.gc + 0.02, n: [0, -1], sag: 0.042 },

  // ---- Tier 4: Rear dark-steel terrace canopy (roof: x -3.7..8.6, z -14.8..-8.1/-9.6, y 3.0..3.25) ----
  { name: 'terrace-west-ret',     a: [-3.7, -13.76], b: [-3.7, -14.8], y: H.gc + 0.02, n: [-1, 0], sag: 0.028 },
  { name: 'terrace-north',        a: [-3.7, -14.8],  b: [8.6, -14.8],  y: H.gc + 0.02, n: [0, -1], sag: 0.044 },
  { name: 'terrace-east',         a: [8.6, -14.8],   b: [8.6, -9.66],  y: H.gc + 0.02, n: [1, 0],  sag: 0.040 },

  // ---- Tier 5: Rear master balcony top rail (glassRail: x 3.05..12.05 at z -9.45, east x 12.05) ----
  { name: 'balcony-north',        a: [3.10, -9.473], b: [12.073, -9.473], y: H.f2 + 1.065, n: [0, -1], sag: 0.032, clipSpan: 1.5, bulbStep: 0.38 },
  { name: 'balcony-east',         a: [12.073, -9.473], b: [12.073, -8.14], y: H.f2 + 1.065, n: [1, 0], sag: 0.028, clipSpan: 1.35, bulbStep: 0.38 },

  // ---- Tier 6: Upper-storey continuous roof perimeter (y 6.30..6.70) ----
  // Entry / foyer tower overhang (R4: x -0.9..3.0, z 5.5..12.9)
  { name: 'entry-tower-front',    a: [-0.9, 12.9],  b: [3.0, 12.9],    y: H.uc + 0.02, n: [0, 1],  sag: 0.042 },
  { name: 'entry-tower-east-tip', a: [3.0, 12.9],   b: [3.0, 12.14],   y: H.uc + 0.02, n: [1, 0],  sag: 0.022 },
  // Along z=8.8..12.12 the spine wall outer face sits at x=3.10 up to y=6.30, so clip onto x=3.10 ledge
  { name: 'entry-tower-east-wall', a: [3.10, 12.12], b: [3.10, 8.82],  y: H.uc + 0.01, n: [1, 0],  sag: 0.036 },
  // Upper east wing front & side (R3 + R2 + R1)
  { name: 'upper-east-front',     a: [3.12, 8.8],   b: [13.3, 8.8],    y: H.uc + 0.02, n: [0, 1],  sag: 0.044 },
  { name: 'upper-east-side',      a: [13.3, 8.8],   b: [13.3, -10.8],  y: H.uc + 0.02, n: [1, 0],  sag: 0.044 },
  // Upper rear pool-facing cantilever (R1)
  { name: 'upper-rear',           a: [13.3, -10.8], b: [-4.8, -10.8],  y: H.uc + 0.02, n: [0, -1], sag: 0.044 },
  // Upper west step-in + stair tower perimeter (R1 west + R5)
  { name: 'upper-west-step',      a: [-4.8, -10.8], b: [-4.8, -2.5],   y: H.uc + 0.02, n: [-1, 0], sag: 0.042 },
  { name: 'stair-tower-rear',     a: [-4.8, -2.5],  b: [-9.5, -2.5],   y: H.uc + 0.02, n: [0, -1], sag: 0.040 },
  { name: 'stair-tower-west',     a: [-9.5, -2.5],  b: [-9.5, 3.9],    y: H.uc + 0.02, n: [-1, 0], sag: 0.042 },
  { name: 'stair-tower-front',    a: [-9.5, 3.9],   b: [-4.8, 3.9],    y: H.uc + 0.02, n: [0, 1],  sag: 0.042 },
  // Upper courtyard north edge (R1 south) & entry tower west overhang (R2 + R4 west)
  { name: 'upper-courtyard',      a: [-4.8, 3.8],   b: [-0.9, 3.8],    y: H.uc + 0.02, n: [0, 1],  sag: 0.038 },
  { name: 'entry-tower-west',     a: [-0.9, 3.8],   b: [-0.9, 12.9],   y: H.uc + 0.02, n: [-1, 0], sag: 0.042 },
];

// Subtle warm festive night-only point lights washing exterior walls/fascia
const NIGHT_SPILL_LIGHTS = [
  { pos: [-5.2, 2.82, 14.05],  color: 0xffcf88, intensity: 4.8, distance: 11.5 }, // front west wing
  { pos: [1.05, 6.12, 13.45],  color: 0xffd496, intensity: 5.2, distance: 11.5 }, // entry tower overhang
  { pos: [8.85, 3.22, 15.75],  color: 0xffcf88, intensity: 5.4, distance: 12.5 }, // front carport overhang
  { pos: [8.40, 6.12, 9.35],   color: 0xffd290, intensity: 4.4, distance: 10.5 }, // upper east front
  { pos: [-7.15, 6.12, 4.45],  color: 0xffd290, intensity: 4.0, distance: 10.0 }, // upper stair tower front
  { pos: [2.60, 5.85, -11.45], color: 0xffcf88, intensity: 5.6, distance: 14.5 }, // rear upper + balcony + terrace
  { pos: [13.85, 5.85, -1.0],  color: 0xffd290, intensity: 4.2, distance: 12.5 }, // east side facade
];

// Deterministic hash for per-bulb twinkle phase & rate
function hash01(i) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Classic vintage C9 elongated faceted strawberry/teardrop glass bulb profile.
// Origin (y = 0) is the top collar where the bulb meets the socket; tip hangs down to y = -0.098.
function buildC9BulbGeometry() {
  const profile = [
    new THREE.Vector2(0.009,  0.000), // screw-neck collar tucked into socket
    new THREE.Vector2(0.014, -0.010),
    new THREE.Vector2(0.022, -0.024),
    new THREE.Vector2(0.027, -0.040), // widest faceted shoulder
    new THREE.Vector2(0.025, -0.056),
    new THREE.Vector2(0.019, -0.072),
    new THREE.Vector2(0.011, -0.086),
    new THREE.Vector2(0.004, -0.095),
    new THREE.Vector2(0.000, -0.099), // gently rounded tip
  ];
  // 10 radial segments give crisp vintage diamond-cut C9 glass facets
  const geo = new THREE.LatheGeometry(profile, 10);
  geo.computeVertexNormals();
  return geo;
}

// Weatherproof dark-green C9 socket with top wire-saddle cap & lower flanged rim.
// Origin (y = 0) attaches directly to the cord; bottom rim sits at y = -0.036.
function buildSocketGeometry() {
  const profile = [
    new THREE.Vector2(0.000,  0.008),
    new THREE.Vector2(0.013,  0.008),
    new THREE.Vector2(0.015,  0.000),
    new THREE.Vector2(0.014, -0.016),
    new THREE.Vector2(0.016, -0.028),
    new THREE.Vector2(0.017, -0.035),
    new THREE.Vector2(0.011, -0.037),
    new THREE.Vector2(0.000, -0.037),
  ];
  const geo = new THREE.LatheGeometry(profile, 8);
  geo.computeVertexNormals();
  return geo;
}

// Small molded fascia mounting clip gripping the outer-bottom lip of the fascia.
function buildClipGeometry() {
  const geo = new THREE.BoxGeometry(0.024, 0.038, 0.032);
  geo.translate(0, 0.004, 0.008);
  return geo;
}

// Appends a segmented cylindrical tube along a polyline of 3D points into shared arrays.
function appendCordPolyline(points, radius, radSegs, positions, normals, indices) {
  if (points.length < 2) return;
  const baseVert = positions.length / 3;
  const row = radSegs + 1;

  const tan = new THREE.Vector3();
  const sideA = new THREE.Vector3();
  const sideB = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  const altRef = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i === 0) tan.subVectors(points[1], points[0]);
    else if (i === points.length - 1) tan.subVectors(points[i], points[i - 1]);
    else tan.subVectors(points[i + 1], points[i - 1]);
    if (tan.lengthSq() < 1e-10) tan.set(1, 0, 0);
    else tan.normalize();

    const ref = Math.abs(tan.y) > 0.9 ? altRef : upRef;
    sideA.crossVectors(tan, ref).normalize();
    sideB.crossVectors(tan, sideA).normalize();

    for (let j = 0; j <= radSegs; j++) {
      const ang = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const nx = ca * sideA.x + sa * sideB.x;
      const ny = ca * sideA.y + sa * sideB.y;
      const nz = ca * sideA.z + sa * sideB.z;
      positions.push(p.x + nx * radius, p.y + ny * radius, p.z + nz * radius);
      normals.push(nx, ny, nz);
    }
  }

  for (let i = 0; i < points.length - 1; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = baseVert + i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
}

// Generates all cord geometry, clip transforms, and bulb/socket placements from LIGHT_RUNS.
function buildStrandLayout() {
  const cordOffset = 0.026; // sits 2.6 cm outside fascia face — flush, zero clipping
  const clipOffset = 0.006; // clip hugs fascia outer edge
  const cordRadius = 0.0115;

  const cordPos = [];
  const cordNorm = [];
  const cordIdx = [];

  const clips = []; // { x, y, z, yaw }
  const bulbs = []; // { cordPos: Vector3, nx, nz, paletteIdx }

  let bulbCounter = 0;

  for (const run of LIGHT_RUNS) {
    const [ax, az] = run.a;
    const [bx, bz] = run.b;
    const [nx, nz] = run.n;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;

    const clipSpanTarget = run.clipSpan ?? 1.42;
    const numBays = Math.max(1, Math.round(len / clipSpanTarget));
    const bayLen = len / numBays;
    const sag = run.sag ?? 0.042;
    const bulbStepTarget = run.bulbStep ?? 0.36;
    const bulbsPerBay = Math.max(2, Math.round(bayLen / bulbStepTarget));
    const clipYaw = Math.atan2(nx, nz);

    const cordPts = [];

    for (let bay = 0; bay <= numBays; bay++) {
      const tClip = bay / numBays;
      const cx = ax + dx * tClip + nx * clipOffset;
      const cz = az + dz * tClip + nz * clipOffset;
      clips.push({ x: cx, y: run.y, z: cz, yaw: clipYaw });
    }

    for (let bay = 0; bay < numBays; bay++) {
      const t0 = bay / numBays;
      const t1 = (bay + 1) / numBays;
      const subSegs = 6;
      const startSub = bay === 0 ? 0 : 1;
      for (let s = startSub; s <= subSegs; s++) {
        const u = s / subSegs;
        const t = t0 + (t1 - t0) * u;
        const drop = 4 * u * (1 - u) * sag;
        cordPts.push(new THREE.Vector3(
          ax + dx * t + nx * cordOffset,
          run.y - 0.008 - drop,
          az + dz * t + nz * cordOffset
        ));
      }

      // Place sockets + C9 bulbs evenly inside each sag bay (avoiding clip overlap at endpoints)
      for (let k = 0; k < bulbsPerBay; k++) {
        const u = (k + 0.5) / bulbsPerBay;
        const t = t0 + (t1 - t0) * u;
        const drop = 4 * u * (1 - u) * sag;
        bulbs.push({
          pos: new THREE.Vector3(
            ax + dx * t + nx * cordOffset,
            run.y - 0.008 - drop,
            az + dz * t + nz * cordOffset
          ),
          nx,
          nz,
          paletteIdx: bulbCounter % BULB_PALETTE.length,
        });
        bulbCounter++;
      }
    }

    appendCordPolyline(cordPts, cordRadius, 5, cordPos, cordNorm, cordIdx);
  }

  // Tiny connecting jumper cord at the 10 cm jog between entry-tower-east-tip and entry-tower-east-wall
  appendCordPolyline(
    [
      new THREE.Vector3(3.0 + cordOffset, H.uc + 0.012, 12.14),
      new THREE.Vector3(3.05 + cordOffset, H.uc + 0.006, 12.13),
      new THREE.Vector3(3.10 + cordOffset, H.uc + 0.002, 12.12),
    ],
    cordRadius,
    5,
    cordPos,
    cordNorm,
    cordIdx
  );

  const cordGeo = new THREE.BufferGeometry();
  cordGeo.setAttribute('position', new THREE.Float32BufferAttribute(cordPos, 3));
  cordGeo.setAttribute('normal', new THREE.Float32BufferAttribute(cordNorm, 3));
  cordGeo.setIndex(cordIdx);

  return { cordGeo, clips, bulbs };
}

function createBulbMaterial(sharedUniforms) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.92,
    envMapIntensity: 1.65,
  });

  mat.customProgramCacheKey = () => 'house-christmas-c9-bulb-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uNight = sharedUniforms.uNight;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aNightColor;
        attribute vec4 aBulbData;
        varying vec3 vNightColor;
        varying vec4 vBulbData;
        varying float vBulbH;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vNightColor = aNightColor;
        vBulbData = aBulbData;
        vBulbH = clamp(-position.y / 0.099, 0.0, 1.0);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uNight;
        varying vec3 vNightColor;
        varying vec4 vBulbData;
        varying float vBulbH;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // Realistic unlit colored-glass depth in daylight: thicker rim deepens tint,
          // translucent glass center subtly lightens with sky/sun bounce (zero emissive glow).
          vec3 nDir = normalize(vNormal);
          vec3 vDir = normalize(vViewPosition);
          float ndotv = clamp(abs(dot(nDir, vDir)), 0.0, 1.0);
          float glassDepth = mix(0.76, 1.08, pow(ndotv, 0.65));
          diffuseColor.rgb *= mix(glassDepth, 1.0, uNight);
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uNight > 0.001) {
          float phase = vBulbData.x;
          float speed = vBulbData.y;
          float coreMix = vBulbData.z;
          float boost = vBulbData.w;

          // Gentle organic twinkle & occasional soft sparkle shimmer
          float wave = 0.65 * sin(uTime * speed + phase) + 0.35 * sin(uTime * speed * 1.73 + phase * 2.17);
          float sparkle = pow(max(0.0, sin(uTime * 1.08 + phase * 3.7)), 16.0) * 0.42;
          float twinkle = (0.85 + 0.15 * wave + sparkle) * boost;

          vec3 nDir = normalize(normal);
          vec3 vDir = normalize(vViewPosition);
          float centerView = pow(clamp(abs(dot(nDir, vDir)), 0.0, 1.0), 0.72);
          float filamentBand = exp(-pow((vBulbH - 0.48) / 0.32, 2.0));
          float hotCore = centerView * (0.45 + 0.55 * filamentBand);

          vec3 incandescent = mix(vNightColor, vec3(1.0, 0.96, 0.86), coreMix * hotCore);
          totalEmissiveRadiance += incandescent * (3.65 * twinkle * (0.72 + 0.48 * hotCore)) * uNight;
        }`
      );
  };

  return mat;
}

function createHaloMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uNight: sharedUniforms.uNight,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aHaloCenter;
      attribute vec3 aNightColor;
      attribute vec4 aBulbData;
      varying vec2 vUv;
      varying vec3 vColor;
      varying vec4 vBulbData;

      void main() {
        vUv = uv;
        vColor = aNightColor;
        vBulbData = aBulbData;

        // Billboard around each bulb's world center in view space
        vec4 mvCenter = modelViewMatrix * vec4(aHaloCenter, 1.0);
        // Tiny forward bias so the glass bulb itself does not z-occlude its own soft halo
        mvCenter.z += 0.045;
        float radius = 0.30 * (0.94 + 0.08 * aBulbData.w);
        mvCenter.xy += position.xy * radius;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNight;
      varying vec2 vUv;
      varying vec3 vColor;
      varying vec4 vBulbData;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r2 = dot(p, p);
        if (r2 >= 1.0) discard;

        float phase = vBulbData.x;
        float speed = vBulbData.y;
        float coreMix = vBulbData.z;
        float boost = vBulbData.w;

        float wave = 0.65 * sin(uTime * speed + phase) + 0.35 * sin(uTime * speed * 1.73 + phase * 2.17);
        float sparkle = pow(max(0.0, sin(uTime * 1.08 + phase * 3.7)), 16.0) * 0.42;
        float twinkle = (0.85 + 0.15 * wave + sparkle) * boost;

        // Crisp tight bright core + smooth outer bloom corona that vanishes cleanly before quad edge
        float edgeFade = smoothstep(1.0, 0.22, r2);
        float core = exp(-r2 * 10.5) * 0.72;
        float corona = exp(-r2 * 2.8) * 0.34;
        float alpha = (core + corona) * edgeFade * twinkle * uNight;

        vec3 col = mix(vColor, vec3(1.0, 0.96, 0.88), coreMix * 0.55 * exp(-r2 * 8.0));
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

export class HouseChristmasLights {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'HouseExteriorChristmasLights';
    scene.add(this.group);

    this.time = 0;
    this.isNight = false;
    this.uniforms = {
      uTime: { value: 0 },
      uNight: { value: 0 },
    };

    const { cordGeo, clips, bulbs } = buildStrandLayout();
    this.bulbCount = bulbs.length;
    this.clipCount = clips.length;
    this.runCount = LIGHT_RUNS.length;

    // 1. Batched dark-evergreen outdoor insulated cord mesh
    const cordMat = new THREE.MeshStandardMaterial({
      color: 0x162b1c,
      roughness: 0.60,
      metalness: 0.08,
    });
    const cordMesh = new THREE.Mesh(cordGeo, cordMat);
    cordMesh.name = 'ChristmasLightCords';
    cordMesh.castShadow = false;
    cordMesh.receiveShadow = true;
    this.group.add(cordMesh);

    // 2. Instanced fascia mounting clips
    const clipMat = new THREE.MeshStandardMaterial({
      color: 0x1d2620,
      roughness: 0.54,
      metalness: 0.18,
    });
    const clipMesh = new THREE.InstancedMesh(buildClipGeometry(), clipMat, clips.length);
    clipMesh.name = 'ChristmasLightClips';
    clipMesh.castShadow = false;
    clipMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      clipMesh.setMatrixAt(i, dummy.matrix);
    }
    clipMesh.instanceMatrix.needsUpdate = true;
    this.group.add(clipMesh);

    // 3. Instanced weatherproof dark-green C9 sockets
    const socketMat = new THREE.MeshStandardMaterial({
      color: 0x183420,
      roughness: 0.50,
      metalness: 0.10,
    });
    const socketMesh = new THREE.InstancedMesh(buildSocketGeometry(), socketMat, bulbs.length);
    socketMesh.name = 'ChristmasLightSockets';
    socketMesh.castShadow = false;
    socketMesh.receiveShadow = true;

    // 4. Instanced faceted glass C9 bulbs (shared Day/Night physical shader)
    const bulbGeo = buildC9BulbGeometry();
    const bulbMat = createBulbMaterial(this.uniforms);
    const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbs.length);
    bulbMesh.name = 'ChristmasLightBulbs';
    bulbMesh.castShadow = false;
    bulbMesh.receiveShadow = false;

    // 5. Night-only additive glow halos (camera-facing quads instanced at each bulb center)
    const haloGeo = new THREE.PlaneGeometry(2, 2);
    const haloMat = createHaloMaterial(this.uniforms);
    const haloMesh = new THREE.InstancedMesh(haloGeo, haloMat, bulbs.length);
    haloMesh.name = 'ChristmasLightHalos';
    haloMesh.visible = false;
    haloMesh.frustumCulled = false;
    haloMesh.renderOrder = 3;

    const nightColors = new Float32Array(bulbs.length * 3);
    const bulbData = new Float32Array(bulbs.length * 4);
    const haloCenters = new Float32Array(bulbs.length * 3);

    const dayCol = new THREE.Color();
    const nightCol = new THREE.Color();
    const tiltAxis = new THREE.Vector3();
    const upVec = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion();
    const bulbOffsetLocal = new THREE.Vector3();
    const haloOffsetLocal = new THREE.Vector3();
    const tiltRad = 0.22; // ~12.5° gentle outward angle so bulbs read crisply against the fascia

    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i];
      const [dayHex, nightHex, coreMix, glowBoost] = BULB_PALETTE[b.paletteIdx];

      // Tilt the socket + bulb slightly outward along the fascia outward normal (nx, nz)
      // Cross (0, -1, 0) with (nx, 0, nz) gives the horizontal axis perpendicular to the normal
      tiltAxis.set(-b.nz, 0, b.nx);
      if (tiltAxis.lengthSq() > 1e-6) {
        tiltAxis.normalize();
        quat.setFromAxisAngle(tiltAxis, tiltRad);
      } else {
        quat.identity();
      }
      // Subtle organic per-bulb yaw twist so glass facets catch varied sun glints
      const yawQ = new THREE.Quaternion().setFromAxisAngle(upVec, hash01(i + 7) * Math.PI * 2);

      // Socket transform
      dummy.position.copy(b.pos);
      dummy.quaternion.copy(quat);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      socketMesh.setMatrixAt(i, dummy.matrix);

      // Bulb screws into bottom of socket (0.032 m down along tilted axis)
      bulbOffsetLocal.set(0, -0.032, 0).applyQuaternion(quat);
      dummy.position.copy(b.pos).add(bulbOffsetLocal);
      dummy.quaternion.copy(quat).multiply(yawQ);
      dummy.updateMatrix();
      bulbMesh.setMatrixAt(i, dummy.matrix);

      // Daytime glass albedo
      dayCol.setHex(dayHex);
      bulbMesh.setColorAt(i, dayCol);

      // Night incandescent color (linear RGB for shader uniform/attribute)
      nightCol.setHex(nightHex);
      nightColors[i * 3 + 0] = nightCol.r;
      nightColors[i * 3 + 1] = nightCol.g;
      nightColors[i * 3 + 2] = nightCol.b;

      // Per-bulb deterministic twinkle phase & organic speed
      bulbData[i * 4 + 0] = hash01(i * 3 + 11) * Math.PI * 2;
      bulbData[i * 4 + 1] = 1.45 + hash01(i * 5 + 19) * 1.85;
      bulbData[i * 4 + 2] = coreMix;
      bulbData[i * 4 + 3] = glowBoost * (0.94 + hash01(i * 7 + 29) * 0.12);

      // Halo center sits at the middle of the glass bulb (0.078 m down from cord)
      haloOffsetLocal.set(0, -0.078, 0).applyQuaternion(quat);
      haloCenters[i * 3 + 0] = b.pos.x + haloOffsetLocal.x;
      haloCenters[i * 3 + 1] = b.pos.y + haloOffsetLocal.y;
      haloCenters[i * 3 + 2] = b.pos.z + haloOffsetLocal.z;

      // Identity instanceMatrix for halo (shader positions via aHaloCenter)
      dummy.position.set(0, 0, 0);
      dummy.quaternion.identity();
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      haloMesh.setMatrixAt(i, dummy.matrix);
    }

    socketMesh.instanceMatrix.needsUpdate = true;
    bulbMesh.instanceMatrix.needsUpdate = true;
    if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;
    haloMesh.instanceMatrix.needsUpdate = true;

    const nightColorAttr = new THREE.InstancedBufferAttribute(nightColors, 3);
    const bulbDataAttr = new THREE.InstancedBufferAttribute(bulbData, 4);
    bulbGeo.setAttribute('aNightColor', nightColorAttr);
    bulbGeo.setAttribute('aBulbData', bulbDataAttr);

    haloGeo.setAttribute('aHaloCenter', new THREE.InstancedBufferAttribute(haloCenters, 3));
    haloGeo.setAttribute('aNightColor', nightColorAttr);
    haloGeo.setAttribute('aBulbData', bulbDataAttr);

    this.group.add(socketMesh, bulbMesh, haloMesh);
    this.haloMesh = haloMesh;
    this.bulbMesh = bulbMesh;

    // 6. Night-only exterior warm spill lights
    this.spillLights = NIGHT_SPILL_LIGHTS.map((spec, idx) => {
      const l = new THREE.PointLight(spec.color, 0, spec.distance, 1.7);
      l.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      l.visible = false;
      l.userData.baseIntensity = spec.intensity;
      l.userData.phase = idx * 1.17;
      this.group.add(l);
      return l;
    });
  }

  setNight(on) {
    this.isNight = !!on;
    this.uniforms.uNight.value = this.isNight ? 1.0 : 0.0;
    this.haloMesh.visible = this.isNight;
    for (const l of this.spillLights) {
      l.visible = this.isNight;
      l.intensity = this.isNight ? l.userData.baseIntensity : 0;
    }
  }

  update(dt) {
    if (!this.isNight) return;
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    // Gentle synchronized warm spill shimmer (subtle ±5%)
    for (const l of this.spillLights) {
      const shimmer = 1.0 + 0.05 * Math.sin(this.time * 1.85 + l.userData.phase);
      l.intensity = l.userData.baseIntensity * shimmer;
    }
  }
}
