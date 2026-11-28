import * as THREE from 'three';

// Dedicated high-detail GT3 race cockpit shown in first-person driving mode.
// Built in the GT car's local frame (+X = nose, +Y = up, +Z = right), fitting inside
// the real GLB body shell, roll cage (Cabin_2), window net, aero mirrors, and wiper.

function makeCanvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function createCarbonTexture() {
  const tex = makeCanvasTex(128, 128, (ctx, s) => {
    ctx.fillStyle = '#1d2027';
    ctx.fillRect(0, 0, s, s);
    const step = 16;
    for (let y = 0; y < s; y += step) {
      for (let x = 0; x < s; x += step) {
        const phase = ((x / step) + (y / step)) % 2;
        const g = ctx.createLinearGradient(x, y, x + step, y + step);
        if (phase === 0) {
          g.addColorStop(0, '#3a404d');
          g.addColorStop(0.5, '#252932');
          g.addColorStop(1, '#171a20');
        } else {
          g.addColorStop(0, '#191c23');
          g.addColorStop(0.5, '#323744');
          g.addColorStop(1, '#1e222a');
        }
        ctx.fillStyle = g;
        ctx.fillRect(x, y, step - 1, step - 1);
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function createAlcantaraTexture() {
  const tex = makeCanvasTex(128, 128, (ctx, s) => {
    ctx.fillStyle = '#1e2025';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 4200; i++) {
      const v = 24 + ((i * 37) % 20);
      ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
      ctx.fillRect((i * 73) % s, (i * 41) % s, 2, 2);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function createHubBadgeTexture() {
  return makeCanvasTex(256, 256, (ctx, s) => {
    ctx.fillStyle = '#101218';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#d4a437';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.44, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#d4a437';
    ctx.font = 'bold 26px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MYRKWELL', s / 2, 92);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 84px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText('55', s / 2, 178);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px ui-monospace, Menlo, monospace';
    ctx.fillText('GT PRO', s / 2, 212);
  });
}

function createSwitchPanelTexture() {
  return makeCanvasTex(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#14171e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#475060';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#f4c430';
    ctx.font = 'bold 22px ui-monospace, Menlo, monospace';
    ctx.fillText('MYRKWELL GT3 · AUX', 26, 42);
    ctx.fillStyle = '#2d3340';
    ctx.fillRect(24, 54, w - 48, 2);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 18px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ['IGN', 'START', 'FUEL', 'FAN'].forEach((lbl, i) => ctx.fillText(lbl, 76 + i * 116, 172));
    ['PIT', 'RAIN', 'WPR', 'TC+', 'ABS', 'KILL'].forEach((lbl, i) => ctx.fillText(lbl, 56 + i * 79, 294));
  });
}

function createRightPodTexture() {
  return makeCanvasTex(384, 256, (ctx, w, h) => {
    ctx.fillStyle = '#14171e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#475060';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#f4c430';
    ctx.font = 'bold 22px ui-monospace, Menlo, monospace';
    ctx.fillText('CHASSIS · BIAS', 26, 42);
    ctx.fillStyle = '#2d3340';
    ctx.fillRect(24, 54, w - 48, 2);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 18px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ['BBAL', 'ARB F', 'ARB R'].forEach((lbl, i) => ctx.fillText(lbl, 80 + i * 112, 224));
  });
}

function createMirrorScreenTexture() {
  return makeCanvasTex(384, 96, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.58);
    sky.addColorStop(0, '#3a4a63');
    sky.addColorStop(0.65, '#8c7a6b');
    sky.addColorStop(1, '#c99b6d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.58);

    const road = ctx.createLinearGradient(0, h * 0.58, 0, h);
    road.addColorStop(0, '#36393f');
    road.addColorStop(1, '#1c1e22');
    ctx.fillStyle = road;
    ctx.fillRect(0, h * 0.58, w, h * 0.42);

    // Rear wing blade & swan-neck mounts in the lower third
    ctx.fillStyle = '#0e1014';
    ctx.fillRect(46, h * 0.62, w - 92, 9);
    ctx.fillRect(w * 0.34, h * 0.62, 7, 30);
    ctx.fillRect(w * 0.66 - 7, h * 0.62, 7, 30);

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(16, 16, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 12px ui-monospace, Menlo, monospace';
    ctx.fillText('REAR CAM 120°', 26, 20);
    ctx.fillStyle = '#f4c430';
    ctx.fillText('CLEAR', w - 54, 20);
  });
}

function createTelemetryDash() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  let lastKey = '';

  const render = (state) => {
    const kmh = Math.round(Math.abs(state.speed) * 3.6);
    const rev = state.speed < -0.25;
    const cuts = [0, 32, 58, 84, 110, 132, 165];
    let gear = 'N';
    let rpmNorm = 0.14;
    if (rev) {
      gear = 'R';
      rpmNorm = Math.min(0.88, 0.22 + (kmh / 28) * 0.6);
    } else if (kmh > 1 || state.throttle > 0.05) {
      let g = 1;
      for (let i = 1; i < cuts.length; i++) {
        if (kmh >= cuts[i] && i < 6) g = i + 1;
      }
      gear = String(g);
      const lo = cuts[g - 1];
      const hi = cuts[g];
      const frac = Math.max(0, Math.min(1, (kmh - lo) / Math.max(1, hi - lo)));
      rpmNorm = Math.min(1, 0.24 + frac * 0.72 + (state.throttle > 0.05 ? 0.06 : 0));
    }

    const rpm = Math.round(1400 + rpmNorm * 7400);
    const thr = Math.max(0, Math.min(1, state.throttle));
    const brk = state.brake ? 1 : 0;
    const key = `${kmh}|${gear}|${Math.round(rpmNorm * 30)}|${Math.round(thr * 10)}|${brk}`;
    if (key === lastKey) return rpmNorm;
    lastKey = key;

    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, 512, 256);

    // Top 24-segment RPM sweep bar
    const segs = 24;
    const lit = Math.round(rpmNorm * segs);
    for (let i = 0; i < segs; i++) {
      const sx = 14 + i * 20.2;
      const sh = 14 + Math.min(10, i * 0.6);
      const sy = 34 - sh;
      ctx.fillStyle = i < lit
        ? (i < 13 ? '#e2e8f0' : i < 18 ? '#22c55e' : i < 21 ? '#f59e0b' : '#ef4444')
        : '#1b202a';
      ctx.fillRect(sx, sy, 16, sh);
    }

    // Header row
    ctx.fillStyle = '#1f2633';
    ctx.fillRect(14, 42, 484, 2);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 13px ui-monospace, Menlo, monospace';
    ctx.fillText('#55 MYRKWELL GT PRO', 16, 60);
    ctx.fillStyle = '#f4c430';
    ctx.textAlign = 'right';
    ctx.fillText(`${rpm} RPM`, 496, 60);
    ctx.textAlign = 'left';

    // Center Gear Box
    ctx.fillStyle = '#0f141d';
    ctx.fillRect(194, 70, 124, 128);
    ctx.strokeStyle = rpmNorm > 0.88 ? '#ef4444' : '#d4a437';
    ctx.lineWidth = 3;
    ctx.strokeRect(194, 70, 124, 128);
    ctx.fillStyle = rpmNorm > 0.88 ? '#f87171' : '#f8fafc';
    ctx.font = 'bold 94px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(gear, 256, 166);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px ui-monospace, Menlo, monospace';
    ctx.fillText('GEAR', 256, 189);

    // Left column: Speed + Driving Aids
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px ui-monospace, Menlo, monospace';
    ctx.fillText('SPEED KM/H', 18, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px ui-monospace, Menlo, monospace';
    ctx.fillText(String(kmh).padStart(3, ' '), 14, 140);

    const drawBadge = (x, y, label, val, col) => {
      ctx.fillStyle = '#121824';
      ctx.fillRect(x, y, 52, 34);
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 52, 4);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
      ctx.fillText(label, x + 6, y + 16);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 14px ui-monospace, Menlo, monospace';
      ctx.fillText(val, x + 6, y + 30);
    };
    drawBadge(18, 162, 'TC', '03', '#38bdf8');
    drawBadge(76, 162, 'ABS', '02', '#f59e0b');
    drawBadge(134, 162, 'MAP', '01', '#22c55e');

    // Right column: Tire Temps + Live THR / BRK bars
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px ui-monospace, Menlo, monospace';
    ctx.fillText('TYRES °C', 332, 86);
    const tyres = [
      ['FL', '84°', 332, 95],
      ['FR', '86°', 388, 95],
      ['RL', '82°', 332, 147],
      ['RR', '83°', 388, 147],
    ];
    for (const [lbl, val, tx, ty] of tyres) {
      ctx.fillStyle = '#11251b';
      ctx.fillRect(tx, ty, 48, 42);
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx, ty, 48, 42);
      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
      ctx.fillText(lbl, tx + 6, ty + 14);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px ui-monospace, Menlo, monospace';
      ctx.fillText(val, tx + 6, ty + 33);
    }

    const drawBar = (x, frac, col, lbl) => {
      ctx.fillStyle = '#141922';
      ctx.fillRect(x, 80, 18, 108);
      const bh = Math.round(frac * 104);
      ctx.fillStyle = col;
      ctx.fillRect(x + 2, 186 - bh, 14, bh);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
      ctx.fillText(lbl, x + 1, 202);
    };
    drawBar(452, brk, '#ef4444', 'BRK');
    drawBar(476, thr, '#22c55e', 'THR');

    ctx.fillStyle = '#111620';
    ctx.fillRect(14, 214, 484, 30);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 13px ui-monospace, Menlo, monospace';
    ctx.fillText('BBAL 56.5%   OIL 94°C   H2O 88°C   FUEL 42.4L', 26, 234);

    tex.needsUpdate = true;
    return rpmNorm;
  };

  render({ speed: 0, throttle: 0, brake: false });
  return { tex, render };
}

function makeYokeShape() {
  // Sculpted GT3 butterfly wheel silhouette (0.285m wide x 0.19m tall)
  const s = new THREE.Shape();
  s.moveTo(-0.112, 0.074);
  s.quadraticCurveTo(0, 0.092, 0.112, 0.074);
  s.quadraticCurveTo(0.144, 0.064, 0.146, 0.022);
  s.lineTo(0.138, -0.05);
  s.quadraticCurveTo(0.13, -0.09, 0.088, -0.094);
  s.lineTo(0.046, -0.078);
  s.quadraticCurveTo(0, -0.068, -0.046, -0.078);
  s.lineTo(-0.088, -0.094);
  s.quadraticCurveTo(-0.13, -0.09, -0.138, -0.05);
  s.lineTo(-0.146, 0.022);
  s.quadraticCurveTo(-0.144, 0.064, -0.112, 0.074);

  for (const side of [-1, 1]) {
    const hole = new THREE.Path();
    hole.moveTo(side * 0.062, 0.038);
    hole.lineTo(side * 0.106, 0.032);
    hole.lineTo(side * 0.104, -0.034);
    hole.lineTo(side * 0.06, -0.038);
    hole.closePath();
    s.holes.push(hole);
  }
  return s;
}

/**
 * Builds the first-person GT3 race cockpit group.
 * Returns { group, steering, updateTelemetry }.
 */
export function buildGTCockpit() {
  const root = new THREE.Group();
  root.name = 'GT_Cockpit_HD';

  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: createCarbonTexture(),
    roughness: 0.26,
    metalness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.05,
  });
  const alcantaraMat = new THREE.MeshStandardMaterial({
    map: createAlcantaraTexture(),
    color: 0x26282e,
    roughness: 0.94,
    metalness: 0.03,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x22262f, roughness: 0.32, metalness: 0.85 });
  const billet = new THREE.MeshStandardMaterial({ color: 0xcbd2dc, roughness: 0.24, metalness: 0.92 });
  const goldAnod = new THREE.MeshStandardMaterial({ color: 0xdca938, roughness: 0.24, metalness: 0.9 });
  const stitchGold = new THREE.MeshStandardMaterial({ color: 0xe8bc4c, roughness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.25 });

  const addBox = (parent, sx, sy, sz, x, y, z, mat, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  // ---- 1. Sculpted Anti-Glare Alcantara Upper Dash & Windscreen Cowl ----
  addBox(root, 0.54, 0.052, 1.54, 0.94, 0.798, 0, alcantaraMat, 0, 0, -0.05);
  const dashLip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.52, 16), alcantaraMat);
  dashLip.rotation.x = Math.PI / 2;
  dashLip.position.set(0.675, 0.812, 0);
  root.add(dashLip);
  addBox(root, 0.004, 0.004, 1.48, 0.658, 0.829, 0, stitchGold);

  // Recessed windshield defroster louver vents
  addBox(root, 0.08, 0.008, 0.92, 1.06, 0.824, 0, darkMetal, 0, 0, -0.05);
  for (let i = -8; i <= 8; i++) {
    addBox(root, 0.072, 0.01, 0.008, 1.06, 0.827, i * 0.052, alcantaraMat, 0, 0, -0.05);
  }

  // Lower carbon dash bulkhead, center tunnel & floor tub
  addBox(root, 0.14, 0.36, 1.52, 0.76, 0.61, 0, carbonMat, 0, 0, 0.15);
  addBox(root, 1.35, 0.24, 0.32, 0.36, 0.26, 0, carbonMat);
  addBox(root, 1.6, 0.04, 1.54, 0.36, 0.13, 0, darkMetal);

  // Carbon door cards & Alcantara sill bolsters (the real GLB Cabin_2 roll cage frames the A-pillars!)
  for (const side of [-1, 1]) {
    addBox(root, 1.3, 0.42, 0.06, 0.28, 0.61, side * 0.77, carbonMat);
    addBox(root, 1.25, 0.05, 0.08, 0.30, 0.818, side * 0.75, alcantaraMat);
  }

  // ---- 2. Hooded Carbon Instrument Binnacle + Live MoTeC Telemetry Screen ----
  // Positioned cleanly above the steering wheel bridge so 100% of the screen is always readable
  const binnacle = new THREE.Group();
  binnacle.position.set(0.715, 0.868, 0);
  root.add(binnacle);

  // Sculpted carbon glare hood
  addBox(binnacle, 0.135, 0.014, 0.285, 0.01, 0.068, 0, carbonMat, 0, 0, -0.05);
  addBox(binnacle, 0.125, 0.125, 0.014, 0.015, 0.008, -0.136, carbonMat, 0, 0, 0.14);
  addBox(binnacle, 0.125, 0.125, 0.014, 0.015, 0.008, 0.136, carbonMat, 0, 0, 0.14);
  // Machined display chassis + recessed OLED screen
  addBox(binnacle, 0.022, 0.124, 0.258, 0.028, 0.004, 0, darkMetal, 0, 0, 0.14);

  const telemetry = createTelemetryDash();
  const screenPivot = new THREE.Group();
  screenPivot.position.set(0.015, 0.004, 0);
  screenPivot.rotation.z = 0.14;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.242, 0.116),
    new THREE.MeshBasicMaterial({ map: telemetry.tex }),
  );
  screen.rotation.y = -Math.PI / 2;
  screenPivot.add(screen);
  binnacle.add(screenPivot);

  // 15 progressive 3D shift-light LEDs embedded across the carbon hood brow
  const shiftLeds = [];
  const ledGeo = new THREE.BoxGeometry(0.007, 0.007, 0.009);
  for (let i = 0; i < 15; i++) {
    const col = i < 5 ? 0x22c55e : i < 10 ? 0xf59e0b : 0xef4444;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x161920,
      emissive: col,
      emissiveIntensity: 0.08,
      roughness: 0.2,
    });
    const led = new THREE.Mesh(ledGeo, mat);
    led.position.set(-0.052, 0.062, -0.105 + i * 0.015);
    binnacle.add(led);
    shiftLeds.push(mat);
  }

  // ---- 3. Angled Left-Side GT3 Switch Console (cleanly proud of the lower dash) ----
  const consoleGrp = new THREE.Group();
  consoleGrp.position.set(0.615, 0.725, -0.355);
  consoleGrp.rotation.set(0, 0.34, 0.16);
  root.add(consoleGrp);

  addBox(consoleGrp, 0.022, 0.15, 0.23, 0, 0, 0, carbonMat);
  const labelPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.218, 0.138),
    new THREE.MeshBasicMaterial({ map: createSwitchPanelTexture() }),
  );
  labelPlate.position.set(-0.012, 0, 0);
  labelPlate.rotation.y = -Math.PI / 2;
  consoleGrp.add(labelPlate);

  // 4 toggle switches (2 with red flip safety guards) across upper row
  for (let i = 0; i < 4; i++) {
    const z = -0.075 + i * 0.05;
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.008, 10), billet);
    nut.rotation.z = Math.PI / 2;
    nut.position.set(-0.015, 0.022, z);
    consoleGrp.add(nut);

    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.003, 0.018, 8), billet);
    lever.rotation.z = Math.PI / 2 + 0.35;
    lever.position.set(-0.023, 0.026, z);
    consoleGrp.add(lever);

    if (i < 2) addBox(consoleGrp, 0.02, 0.024, 0.014, -0.019, 0.03, z, redMat);
  }
  // 5 backlit tactile push buttons + 1 red rotary master kill knob on lower row
  [0xf59e0b, 0x38bdf8, 0xe2e8f0, 0x22c55e, 0xa855f7].forEach((hex, i) => {
    const z = -0.084 + i * 0.034;
    const mat = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.7, roughness: 0.28 });
    addBox(consoleGrp, 0.01, 0.013, 0.013, -0.016, -0.032, z, mat);
  });
  const killKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.015, 14), redMat);
  killKnob.rotation.z = Math.PI / 2;
  killKnob.position.set(-0.018, -0.032, 0.086);
  consoleGrp.add(killKnob);

  // ---- 4. Angled Right-Side Chassis / Brake-Bias Rotary Pod ----
  const rightPod = new THREE.Group();
  rightPod.position.set(0.615, 0.725, 0.34);
  rightPod.rotation.set(0, -0.34, 0.16);
  root.add(rightPod);

  addBox(rightPod, 0.022, 0.135, 0.185, 0, 0, 0, carbonMat);
  const rightPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.174, 0.124),
    new THREE.MeshBasicMaterial({ map: createRightPodTexture() }),
  );
  rightPlate.position.set(-0.012, 0, 0);
  rightPlate.rotation.y = -Math.PI / 2;
  rightPod.add(rightPlate);

  for (let i = 0; i < 3; i++) {
    const z = -0.052 + i * 0.052;
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.016, 18), i === 0 ? goldAnod : billet);
    dial.rotation.z = Math.PI / 2;
    dial.position.set(-0.018, -0.002, z);
    rightPod.add(dial);
    addBox(rightPod, 0.004, 0.014, 0.003, -0.027, 0.005, z, darkMetal);
  }

  // ---- 5. Overhead Digital Rearview Monitor (tucked right under roll-cage header) ----
  const mirrorGrp = new THREE.Group();
  mirrorGrp.position.set(0.62, 1.132, 0);
  mirrorGrp.rotation.z = -0.06;
  root.add(mirrorGrp);

  addBox(mirrorGrp, 0.02, 0.036, 0.02, 0.02, 0.028, 0, darkMetal);
  addBox(mirrorGrp, 0.016, 0.056, 0.236, 0, 0, 0, carbonMat);
  const mirrorScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.222, 0.046),
    new THREE.MeshBasicMaterial({ map: createMirrorScreenTexture() }),
  );
  mirrorScreen.position.set(-0.009, 0, 0);
  mirrorScreen.rotation.y = -Math.PI / 2;
  mirrorGrp.add(mirrorScreen);

  // ---- 6. Animated GT3 Carbon Butterfly Steering Wheel (turns with steering!) ----
  const column = new THREE.Group();
  column.position.set(0.515, 0.732, 0);
  column.rotation.z = -0.22;
  root.add(column);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 16), darkMetal);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set(0.12, 0, 0);
  column.add(shaft);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 18), goldAnod);
  collar.rotation.z = Math.PI / 2;
  collar.position.set(0.024, 0, 0);
  column.add(collar);

  const rim = new THREE.Group();
  rim.rotation.y = Math.PI / 2;
  column.add(rim);

  const spinner = new THREE.Group();
  spinner.name = 'GT_SteeringWheel';
  rim.add(spinner);

  const yokeGeo = new THREE.ExtrudeGeometry(makeYokeShape(), {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 3,
  });
  yokeGeo.translate(0, 0, -0.007);
  spinner.add(new THREE.Mesh(yokeGeo, carbonMat));

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0165, 0.108, 8, 14), alcantaraMat);
    grip.position.set(side * 0.129, -0.006, -0.002);
    grip.rotation.z = side * 0.06;
    spinner.add(grip);

    const accent = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.003, 8, 16), goldAnod);
    accent.rotation.x = Math.PI / 2;
    accent.position.set(side * 0.131, 0.04, -0.002);
    spinner.add(accent);
  }
  // Top-dead-center metallic gold marker
  addBox(spinner, 0.015, 0.022, 0.024, 0, 0.078, -0.001, goldAnod);

  // Billet center hub with #55 MYRKWELL emblem
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.037, 0.018, 24), darkMetal);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, 0.004, -0.006);
  spinner.add(hub);
  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.003, 8, 24), goldAnod);
  hubRing.position.set(0, 0.004, -0.0155);
  spinner.add(hubRing);
  const badge = new THREE.Mesh(
    new THREE.CircleGeometry(0.032, 24),
    new THREE.MeshBasicMaterial({ map: createHubBadgeTexture() }),
  );
  badge.position.set(0, 0.004, -0.016);
  badge.rotation.y = Math.PI;
  spinner.add(badge);

  // Backlit race buttons & rotary thumb dials
  const wheelBtns = [
    [-0.082, 0.05, 0xef4444],
    [-0.048, 0.052, 0x38bdf8],
    [0.048, 0.052, 0xfacc15],
    [0.082, 0.05, 0x22c55e],
    [-0.084, -0.054, 0xf97316],
    [0.084, -0.054, 0xe2e8f0],
  ];
  const btnGeo = new THREE.CylinderGeometry(0.007, 0.0075, 0.008, 12);
  for (const [bx, by, hex] of wheelBtns) {
    const bm = new THREE.Mesh(
      btnGeo,
      new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.65, roughness: 0.28 }),
    );
    bm.rotation.x = Math.PI / 2;
    bm.position.set(bx, by, -0.013);
    spinner.add(bm);
  }
  for (let i = -1; i <= 1; i++) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0115, 0.01, 14), i === 0 ? goldAnod : billet);
    r.rotation.x = Math.PI / 2;
    r.position.set(i * 0.032, -0.048, -0.013);
    spinner.add(r);
  }

  // Dual machined magnetic shift paddles tucked behind spokes
  for (const side of [-1, 1]) {
    addBox(spinner, 0.044, 0.062, 0.005, side * 0.089, 0.01, 0.022, billet, 0, side * -0.14, side * 0.1);
  }

  const updateTelemetry = (state) => {
    const rpmNorm = telemetry.render(state);
    const activeCount = Math.max(0, Math.round(((rpmNorm - 0.35) / 0.65) * shiftLeds.length));
    for (let i = 0; i < shiftLeds.length; i++) {
      shiftLeds[i].emissiveIntensity = i < activeCount ? 2.6 : 0.06;
    }
  };

  return { group: root, steering: spinner, updateTelemetry };
}
