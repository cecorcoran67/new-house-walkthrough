import natureUrl from './audio/nature.mp3';
import roadUrl from './audio/road.mp3';
import v8IdleUrl from './audio/v8-idle.mp3';
import v8RevsUrl from './audio/v8-revs.mp3';
import i4IdleUrl from './audio/i4-idle.mp3';
import i4RevsUrl from './audio/i4-revs.mp3';
import doorUrl from './audio/door.mp3';
import thudUrl from './audio/thud.mp3';
import { CarolPlayer } from './carols.js';
import { ChineseMusicPlayer } from './chinese_music.js';

// Real recordings, all public domain (CC0) from freesound.org, trimmed and levelled:
//   nature  "Tropical Birds" by dubminister (#214676), from a balcony in Jacó, Costa Rica
//   road    "Car interior driving 02" by Daphne_in_Wonderland (#383476)
//   v8Idle  "F150-Startup-idle" by Therancher01 (#610773), a Ford 4.6 V8
//   v8Revs  "med" by cr4sht3st (#157144), a GM LS6 V8 held near 2900 rpm
//   i4Idle  "Peugeot 308 Idle Interior Loop" by Nox_Sound (#522223)
//   i4Revs  "412_midhigh" by Mihacappy (#872218), a four-cylinder held near 3200 rpm
//   door    "Peugeot 106 Door Close" by Nox_Sound (#465611)
//   thud    "Thud1" by nebulasnails (#405539)
// Each vehicle type pairs those real combustion recordings with its own Web Audio harmonic voice,
// exhaust EQ, gearbox ratios, turbo/gearbox whine, exhaust pops, entry sound, and custom horn.

const SOUNDS = {
  nature: [natureUrl, 60],
  road: [roadUrl, 20],
  v8Idle: [v8IdleUrl, 6.0285],
  v8Revs: [v8RevsUrl, 4.1244],
  i4Idle: [i4IdleUrl, 5.934],
  i4Revs: [i4RevsUrl, 2.9441],
  door: [doorUrl],
  thud: [thudUrl],
};
const LEAD = 0.15;

// Underlying sample pairs
const BANKS = {
  v8: { idle: 'v8Idle', revs: 'v8Revs', idleRpm: 675, revsRpm: 2870 },
  i4: { idle: 'i4Idle', revs: 'i4Revs', idleRpm: 750, revsRpm: 3220 },
};

// Distinct acoustic profile per vehicle type
export const VEHICLE_PROFILES = {
  // Black #55 GT3 Race Car: screaming flat-plane race V8, straight-cut sequential gear whine, lift-off exhaust pops
  gt3: {
    bank: 'v8', sampleMix: 0.72, pitch: 1.38, idleRpm: 1450, span: 4800,
    gears: [7.5, 13.5, 19.5, 26, 33, 42], cabinCutoff: 3400, eqFreq: 460, eqGain: 6.5,
    synthMix: 0.34, orderA: 2.0, orderB: 4.0, waveA: 'sawtooth', waveB: 'sawtooth', filterBase: 360, filterSpan: 2400,
    gearWhine: 0.14, whineRange: [340, 1720], pops: 0.9, entry: 'race',
    horn: { freqs: [494, 622], wave: 'sawtooth', gain: 0.24, dur: 0.36 },
  },
  // Corvette C8 Stingray: muscular mid-engine LT2 V8 bark & chesty growl
  c8: {
    bank: 'v8', sampleMix: 0.85, pitch: 1.12, idleRpm: 840, span: 3500,
    gears: [6.2, 11.5, 17, 23, 29, 36], cabinCutoff: 2400, eqFreq: 220, eqGain: 5.5,
    synthMix: 0.22, orderA: 1.5, orderB: 3.0, waveA: 'sawtooth', waveB: 'triangle', filterBase: 240, filterSpan: 1550,
    pops: 0.55, entry: 'door',
    horn: { freqs: [415, 523], wave: 'sawtooth', gain: 0.22, dur: 0.34 },
  },
  // 2026 Chevrolet Tahoe: deep bass-rich 6.2L full-size SUV V8 burble
  tahoe: {
    bank: 'v8', sampleMix: 0.92, pitch: 0.8, idleRpm: 580, span: 1950,
    gears: [5.5, 10.5, 16, 22, 29], cabinCutoff: 980, eqFreq: 115, eqGain: 6.5,
    synthMix: 0.16, orderA: 0.75, orderB: 1.5, waveA: 'triangle', waveB: 'sawtooth', filterBase: 140, filterSpan: 620,
    entry: 'door',
    horn: { freqs: [262, 330], wave: 'sawtooth', gain: 0.25, dur: 0.42 },
  },
  // 2025 BAIC BJ30: modern 1.5T hybrid crossover with quiet EV creep & subtle turbo spool whistle
  bj30: {
    bank: 'i4', sampleMix: 0.76, pitch: 0.96, idleRpm: 720, span: 2450,
    gears: [5.2, 9.8, 15, 21, 27], cabinCutoff: 1450, eqFreq: 310, eqGain: 2.0,
    synthMix: 0.12, orderA: 1.0, orderB: 2.0, waveA: 'triangle', waveB: 'sine', filterBase: 260, filterSpan: 950,
    turboWhine: 0.085, hybridEv: true, entry: 'door',
    horn: { freqs: [440, 554], wave: 'square', gain: 0.19, dur: 0.3 },
  },
  // Honda Super Cub 110: unmistakable air-cooled single-cylinder 4-stroke putt-putt thumper
  moped: {
    bank: 'i4', sampleMix: 0.16, pitch: 1.48, idleRpm: 1100, span: 3600,
    gears: [4.2, 7.8, 11.6, 16.5], cabinCutoff: 4200, eqFreq: 520, eqGain: 5.0,
    synthMix: 0.48, orderA: 0.5, orderB: 1.0, waveA: 'sawtooth', waveB: 'square', filterBase: 280, filterSpan: 1150,
    thumper: true, entry: 'kickstand',
    horn: { freqs: [698, 706], wave: 'square', gain: 0.17, dur: 0.24, nasal: 1150 },
  },
  // Resort Electric Golf Cart: smooth DC electric motor whine, controller hum, reverse safety beep
  electric: {
    bank: null, sampleMix: 0, pitch: 1, idleRpm: 0, span: 0,
    gears: [10], cabinCutoff: 5000, eqFreq: 600, eqGain: 0,
    electric: true, entry: 'click',
    horn: { freqs: [587, 594], wave: 'square', gain: 0.16, dur: 0.26, nasal: 950 },
  },
  // Exotic Huracán-style Supercar: howling high-revving V10 shriek
  v10: {
    bank: 'v8', sampleMix: 0.68, pitch: 1.5, idleRpm: 1150, span: 4700,
    gears: [7, 12.8, 18.5, 24.5, 31, 38], cabinCutoff: 3200, eqFreq: 640, eqGain: 6.0,
    synthMix: 0.32, orderA: 2.5, orderB: 5.0, waveA: 'sawtooth', waveB: 'triangle', filterBase: 420, filterSpan: 2800,
    pops: 0.7, entry: 'race',
    horn: { freqs: [494, 659], wave: 'sawtooth', gain: 0.22, dur: 0.34 },
  },
  // Porsche 911 Sports Car: metallic flat-6 boxer rasp & crisp intake snarl
  flat6: {
    bank: 'v8', sampleMix: 0.74, pitch: 1.24, idleRpm: 880, span: 3900,
    gears: [6.2, 11.4, 16.8, 22.4, 28, 34], cabinCutoff: 2700, eqFreq: 540, eqGain: 5.5,
    synthMix: 0.28, orderA: 1.5, orderB: 2.98, waveA: 'sawtooth', waveB: 'sawtooth', filterBase: 320, filterSpan: 2100,
    pops: 0.45, entry: 'door',
    horn: { freqs: [410, 515], wave: 'sawtooth', gain: 0.21, dur: 0.32 },
  },
  // Pickup Truck: gritty turbodiesel clatter/knock, heavy low torque rumble, turbo spool
  diesel: {
    bank: 'v8', sampleMix: 0.82, pitch: 0.76, idleRpm: 620, span: 1850,
    gears: [4.8, 9.2, 14.2, 19.5, 25], cabinCutoff: 1500, eqFreq: 180, eqGain: 5.0,
    synthMix: 0.24, orderA: 1.0, orderB: 2.0, waveA: 'sawtooth', waveB: 'square', filterBase: 220, filterSpan: 900,
    dieselKnock: 0.16, turboWhine: 0.11, entry: 'door',
    horn: { freqs: [247, 311], wave: 'sawtooth', gain: 0.26, dur: 0.44 },
  },
  // Mid-size SUV: smooth resonant V6 growl
  v6: {
    bank: 'i4', sampleMix: 0.84, pitch: 0.85, idleRpm: 700, span: 2650,
    gears: [5.2, 9.8, 15.2, 21, 26], cabinCutoff: 1400, eqFreq: 210, eqGain: 4.5,
    synthMix: 0.18, orderA: 1.5, orderB: 3.0, waveA: 'triangle', waveB: 'sawtooth', filterBase: 210, filterSpan: 1100,
    entry: 'door',
    horn: { freqs: [330, 415], wave: 'sawtooth', gain: 0.22, dur: 0.35 },
  },
  // Everyday Sedan: balanced commuter 4-cylinder
  i4: {
    bank: 'i4', sampleMix: 0.9, pitch: 1.0, idleRpm: 750, span: 2500,
    gears: [5, 9.5, 15, 22], cabinCutoff: 1550, eqFreq: 280, eqGain: 1.5,
    synthMix: 0.08, orderA: 1.0, orderB: 2.0, waveA: 'triangle', waveB: 'sine', filterBase: 250, filterSpan: 1000,
    entry: 'door',
    horn: { freqs: [392, 494], wave: 'square', gain: 0.2, dur: 0.32 },
  },
  // Costa Rican Red Taxi: slightly rawer high-mileage I4 + signature double-beep taxi horn
  taxi: {
    bank: 'i4', sampleMix: 0.9, pitch: 1.05, idleRpm: 780, span: 2650,
    gears: [5, 9.5, 15, 22], cabinCutoff: 1950, eqFreq: 360, eqGain: 3.0,
    synthMix: 0.11, orderA: 1.0, orderB: 2.0, waveA: 'sawtooth', waveB: 'triangle', filterBase: 300, filterSpan: 1200,
    entry: 'door',
    horn: { freqs: [415, 523], wave: 'square', gain: 0.21, dur: 0.16, double: true },
  },
  // Compact Hatchback: peppy high-revving 3/4-cylinder econobox
  hatch: {
    bank: 'i4', sampleMix: 0.84, pitch: 1.19, idleRpm: 820, span: 3100,
    gears: [4.6, 8.8, 13.8, 19.5, 24], cabinCutoff: 1850, eqFreq: 420, eqGain: 3.5,
    synthMix: 0.14, orderA: 1.5, orderB: 2.5, waveA: 'triangle', waveB: 'sawtooth', filterBase: 320, filterSpan: 1400,
    entry: 'door',
    horn: { freqs: [466, 587], wave: 'square', gain: 0.19, dur: 0.28 },
  },
  // Classic 4x4 (FJ40): vintage carbureted straight-6 tractor-like chug & mechanical hum
  classic4x4: {
    bank: 'i4', sampleMix: 0.72, pitch: 0.74, idleRpm: 620, span: 1850,
    gears: [4.2, 8, 12.2, 16.5], cabinCutoff: 1350, eqFreq: 195, eqGain: 5.0,
    synthMix: 0.22, orderA: 0.75, orderB: 1.5, waveA: 'sawtooth', waveB: 'triangle', filterBase: 190, filterSpan: 760,
    dieselKnock: 0.08, entry: 'door',
    horn: { freqs: [311, 370], wave: 'sawtooth', gain: 0.22, dur: 0.36 },
  },
  // 1970s Old Pickup: raw vintage carbureted utility truck rumble
  oldPickup: {
    bank: 'i4', sampleMix: 0.74, pitch: 0.82, idleRpm: 660, span: 2050,
    gears: [4.4, 8.2, 12.5, 16.8], cabinCutoff: 1450, eqFreq: 240, eqGain: 4.5,
    synthMix: 0.2, orderA: 1.0, orderB: 1.5, waveA: 'sawtooth', waveB: 'square', filterBase: 220, filterSpan: 860,
    entry: 'door',
    horn: { freqs: [294, 355], wave: 'sawtooth', gain: 0.22, dur: 0.36 },
  },
  // Classic W123 Sedan: warm vintage European inline-6 / mechanical saloon purr
  classic: {
    bank: 'i4', sampleMix: 0.8, pitch: 0.88, idleRpm: 680, span: 2150,
    gears: [4.8, 9, 13.8, 18.5], cabinCutoff: 1200, eqFreq: 175, eqGain: 4.0,
    synthMix: 0.16, orderA: 1.5, orderB: 2.25, waveA: 'triangle', waveB: 'sine', filterBase: 190, filterSpan: 880,
    entry: 'door',
    horn: { freqs: [330, 392], wave: 'sawtooth', gain: 0.21, dur: 0.34 },
  },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function radioLoop(ctx, seconds, sample) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const fade = Math.floor(ctx.sampleRate * 0.03);
  for (let i = 0; i < n; i++) d[i] = sample(i / ctx.sampleRate);
  for (let i = 0; i < fade; i++) {
    const a = i / fade;
    d[i] *= a;
    d[n - 1 - i] *= a;
  }
  return buf;
}

export const STATIONS = [
  { name: 'Radio off' },
  {
    name: 'Los Reyes FM',
    loop: (ctx) => radioLoop(ctx, 6, (t) => {
      const notes = [261.6, 329.6, 392, 523.3, 392, 329.6];
      const hz = notes[Math.floor(t * 2) % notes.length];
      return Math.sin(t * hz * Math.PI * 2) * 0.22 * (0.6 + 0.4 * Math.sin(t * 3));
    }),
  },
  {
    name: 'Pacific Heat',
    loop: (ctx) => radioLoop(ctx, 8, (t) => {
      const a = Math.sin(t * 110 * Math.PI * 2) * 0.12;
      const b = Math.sin(t * 164.8 * Math.PI * 2) * 0.1;
      const surf = (Math.random() * 2 - 1) * 0.04 * (0.5 + 0.5 * Math.sin(t * 0.4));
      return a + b + surf;
    }),
  },
  {
    name: 'Tico Talk',
    loop: (ctx) => radioLoop(ctx, 4, (t) => {
      const speech = (Math.random() * 2 - 1) * (0.5 + 0.5 * Math.sin(t * 7.5)) * 0.14;
      const sting = Math.sin(t * 880 * Math.PI * 2) * Math.max(0, 0.08 - (t % 2)) * 0.5;
      return speech + sting;
    }),
  },
];

function gain(ctx, value, to) {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(to);
  return g;
}
function lowpass(ctx, to) {
  const f = ctx.createBiquadFilter();
  f.frequency.value = 18000;
  f.Q.value = 0.5;
  f.connect(to);
  return f;
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.car = null;
    this.craft = null;
    this.gear = 0;
    this.rpm = 0;
    this.prevLoad = 0;
    this.nextPopAt = 0;
    this.nextBeepAt = 0;
    this.station = 0;
    this.honkUntil = 0;
    this.inChristmas = false;
    this.carols = null;
    this.inChinatown = false;
    this.chineseMusic = null;
    this.onCarol = null;
    this.files = Object.fromEntries(Object.entries(SOUNDS).map(([name, [url]]) => [name, fetch(url).then((r) => r.arrayBuffer())]));
  }

  /** Resolve the acoustic profile for any Car instance (defaults cleanly to i4). */
  profileFor(car) {
    const key = car?.spec?.engine || 'i4';
    return VEHICLE_PROFILES[key] || VEHICLE_PROFILES[key === 'v8' ? 'c8' : 'i4'];
  }

  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!this.ctx && AC) this.build(new AC());
    if (this.ctx && this.ctx.state !== 'running' && !document.hidden) this.ctx.resume();
  }

  setMuted(on) {
    this.muted = on;
    this.master?.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  pause(on) {
    if (!this.ctx) return;
    if (on) this.ctx.suspend();
    else this.ctx.resume();
  }

  build(ctx) {
    this.ctx = ctx;
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    const limiter = ctx.createDynamicsCompressor();
    limiter.connect(ctx.destination);
    this.master = gain(ctx, this.muted ? 0 : 1, limiter);

    this.nature = gain(ctx, 0, this.master);
    this.muffle = lowpass(ctx, this.nature);
    this.motor = gain(ctx, 0, this.master);
    this.road = gain(ctx, 0, this.motor);
    this.cabin = lowpass(ctx, this.motor);

    // Per-vehicle exhaust character EQ shaping both recordings and harmonic synth voice
    this.toneEQ = ctx.createBiquadFilter();
    this.toneEQ.type = 'peaking';
    this.toneEQ.frequency.value = 300;
    this.toneEQ.Q.value = 1.1;
    this.toneEQ.gain.value = 0;
    this.toneEQ.connect(this.cabin);

    this.engine = gain(ctx, 0.5, this.toneEQ);
    this.buildVehicleSynth(ctx);
    this.buildRotor(ctx);
    this.buildRadio(ctx);
    this.buildJet(ctx);
    this.buildRoomba(ctx);
    this.carols = new CarolPlayer(ctx, this.master, this.noiseBuf);
    if (this.inChristmas) {
      const started = this.carols.setActive(true);
      if (started) this.onCarol?.(started);
    }
    this.chineseMusic = new ChineseMusicPlayer(ctx, this.master, this.noiseBuf);
    if (this.inChinatown) {
      const started = this.chineseMusic.setActive(true);
      if (started) this.onCarol?.(started);
    }

    const into = { nature: this.muffle, road: this.road };
    this.level = {};
    this.source = {};
    this.shots = {};
    for (const name in SOUNDS) if (SOUNDS[name][1]) this.level[name] = gain(ctx, into[name] ? 1 : 0, into[name] ?? this.engine);
    this.ready = Promise.all(
      Object.entries(SOUNDS).map(async ([name, [, cycle]]) => {
        const buffer = await ctx.decodeAudioData(await this.files[name]);
        if (!cycle) return void (this.shots[name] = buffer);
        const src = ctx.createBufferSource();
        Object.assign(src, { buffer, loop: true, loopStart: LEAD, loopEnd: LEAD + cycle });
        src.connect(this.level[name]);
        src.start(0, LEAD);
        this.source[name] = src;
      }),
    ).catch(() => {});
  }

  /** Continuous procedural voice bank layered per vehicle: harmonic exhaust, gear/EV/turbo whine, and diesel/thumper pulse. */
  buildVehicleSynth(ctx) {
    // 1. Harmonic combustion / thumper / flat-plane / V10 / flat-6 voice
    this.synthGain = gain(ctx, 0, this.toneEQ);
    this.synthFilter = ctx.createBiquadFilter();
    this.synthFilter.type = 'lowpass';
    this.synthFilter.frequency.value = 600;
    this.synthFilter.Q.value = 1.6;
    this.synthFilter.connect(this.synthGain);

    this.oscA = ctx.createOscillator();
    this.oscB = ctx.createOscillator();
    this.oscAGain = gain(ctx, 0.65, this.synthFilter);
    this.oscBGain = gain(ctx, 0.35, this.synthFilter);
    this.oscA.type = 'sawtooth';
    this.oscB.type = 'triangle';
    this.oscA.frequency.value = 55;
    this.oscB.frequency.value = 110;
    this.oscA.connect(this.oscAGain);
    this.oscB.connect(this.oscBGain);
    this.oscA.start();
    this.oscB.start();

    // 2. Whine voice (GT3 straight-cut sequential gearbox, electric traction motor, or turbocharger spool)
    this.whineGain = gain(ctx, 0, this.cabin);
    this.whineFilter = ctx.createBiquadFilter();
    this.whineFilter.type = 'bandpass';
    this.whineFilter.frequency.value = 900;
    this.whineFilter.Q.value = 2.4;
    this.whineFilter.connect(this.whineGain);

    this.whineOsc = ctx.createOscillator();
    this.whineOsc.type = 'triangle';
    this.whineOsc.frequency.value = 400;
    this.whineOsc.connect(this.whineFilter);
    this.whineOsc.start();

    this.whineHarmOsc = ctx.createOscillator();
    this.whineHarmGain = gain(ctx, 0.35, this.whineFilter);
    this.whineHarmOsc.type = 'sine';
    this.whineHarmOsc.frequency.value = 1200;
    this.whineHarmOsc.connect(this.whineHarmGain);
    this.whineHarmOsc.start();

    // 3. Diesel clatter / single-cylinder pulse noise burst buffer (shared with exhaust pops)
    const n = ctx.sampleRate;
    this.noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;

    const clatterSrc = ctx.createBufferSource();
    clatterSrc.buffer = this.noiseBuf;
    clatterSrc.loop = true;
    const clatterBp = ctx.createBiquadFilter();
    clatterBp.type = 'bandpass';
    clatterBp.frequency.value = 1350;
    clatterBp.Q.value = 1.8;
    this.clatterAmp = gain(ctx, 0, this.cabin);
    this.clatterPulse = gain(ctx, 0.5, this.clatterAmp);
    clatterSrc.connect(clatterBp);
    clatterBp.connect(this.clatterPulse);
    clatterSrc.start();

    this.clatterLfo = ctx.createOscillator();
    this.clatterLfo.type = 'sawtooth';
    this.clatterLfo.frequency.value = 24;
    const lfoDepth = gain(ctx, 0.5, this.clatterPulse.gain);
    this.clatterLfo.connect(lfoDepth);
    this.clatterLfo.start();
  }

  buildRotor(ctx) {
    const n = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 90;
    bp.Q.value = 0.7;
    this.rotorGain = gain(ctx, 0, this.master);
    src.connect(bp);
    bp.connect(this.rotorGain);
    src.start();
    this.rotorFilter = bp;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 24;
    this.thumpGain = gain(ctx, 0, this.rotorGain);
    osc.connect(this.thumpGain);
    osc.start();
    this.rotorOsc = osc;
  }

  buildRadio(ctx) {
    this.radioGain = gain(ctx, 0, this.cabin);
    this.radioSrc = STATIONS.slice(1).map((st) => {
      const src = ctx.createBufferSource();
      src.buffer = st.loop(ctx);
      src.loop = true;
      const g = gain(ctx, 0, this.radioGain);
      src.connect(g);
      src.start();
      return g;
    });
  }

  /** Soft distant jet turbine passby rumble for periodic overhead airliners. */
  buildJet(ctx) {
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 210;
    bp.Q.value = 0.7;
    this.jetFilter = bp;
    this.jetGain = gain(ctx, 0, this.master);
    src.connect(bp);
    bp.connect(this.jetGain);
    src.start();
  }

  setJetLevel(level) {
    if (!this.ctx || !this.jetGain) return;
    const t = this.ctx.currentTime;
    this.jetGain.gain.setTargetAtTime(clamp(level, 0, 1) * 0.14, t, 0.25);
    if (this.jetFilter) this.jetFilter.frequency.setTargetAtTime(160 + level * 170, t, 0.25);
  }

  /** Soft indoor electric suction & brushless motor hum for the house Roomba. */
  buildRoomba(ctx) {
    if (!this.noiseBuf) return;
    this.roombaGain = gain(ctx, 0, this.master);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 1.6;
    src.connect(bp);
    bp.connect(this.roombaGain);
    src.start();

    const motor = ctx.createOscillator();
    const mg = gain(ctx, 0.18, this.roombaGain);
    motor.type = 'triangle';
    motor.frequency.value = 235;
    motor.connect(mg);
    motor.start();
  }

  setRoombaLevel(level) {
    if (!this.ctx || !this.roombaGain) return;
    this.roombaGain.gain.setTargetAtTime(clamp(level, 0, 1) * 0.055, this.ctx.currentTime, 0.15);
  }

  cycleRadio() {
    this.station = (this.station + 1) % STATIONS.length;
    return STATIONS[this.station];
  }

  get honking() {
    return performance.now() < this.honkUntil;
  }

  /** Plays a vehicle-specific horn tuned to whichever car/moped/cart is currently being driven. */
  horn() {
    if (!this.ctx) return;
    const p = this.profileFor(this.car);
    const h = p.horn || { freqs: [392, 311], wave: 'square', gain: 0.22, dur: 0.34 };
    const t0 = this.ctx.currentTime;
    const blasts = h.double ? [0, h.dur + 0.08] : [0];

    for (const offset of blasts) {
      const t = t0 + offset;
      const out = gain(this.ctx, h.gain, this.master);
      let dest = out;
      if (h.nasal) {
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = h.nasal;
        bp.Q.value = 2.2;
        bp.connect(out);
        dest = bp;
      }
      for (const hz of h.freqs) {
        const o = this.ctx.createOscillator();
        o.type = h.wave || 'square';
        o.frequency.value = hz;
        o.connect(dest);
        o.start(t);
        o.stop(t + h.dur + 0.08);
      }
      out.gain.setTargetAtTime(0, t + h.dur * 0.72, 0.035);
    }
    const totalMs = (h.double ? h.dur * 2 + 0.16 : h.dur + 0.08) * 1000;
    this.honkUntil = performance.now() + totalMs;
  }

  /** Short filtered exhaust crackle / pop for race cars and sports cars on upshifts or throttle lift-off. */
  exhaustPop(intensity = 0.6) {
    if (!this.ctx || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 220 + Math.random() * 240;
    bp.Q.value = 1.4;
    const out = gain(this.ctx, 0.32 * intensity, this.cabin);
    src.connect(bp);
    bp.connect(out);
    out.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    src.start(t, Math.random() * 0.5, 0.09);
    src.onended = () => out.disconnect();
  }

  /** Distinct entry cue: door slam for closed cars, starter blip for GT3/V10, kickstand click for moped/cart. */
  playEntryCue(profile) {
    if (!this.ctx) return;
    const mode = profile?.entry || 'door';
    if (mode === 'door') {
      this.play('door', 0.6);
      return;
    }
    const t = this.ctx.currentTime;
    if (mode === 'race') {
      this.play('door', 0.45);
      // Short crisp motorsport starter crank + ignition bark
      const o = this.ctx.createOscillator();
      const out = gain(this.ctx, 0.16, this.cabin);
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(140, t + 0.08);
      o.frequency.exponentialRampToValueAtTime(340, t + 0.28);
      o.connect(out);
      out.gain.setTargetAtTime(0, t + 0.24, 0.04);
      o.start(t + 0.08);
      o.stop(t + 0.36);
      return;
    }
    // Lightweight mechanical click for moped kickstand or golf-cart key switch
    const o = this.ctx.createOscillator();
    const out = gain(this.ctx, 0.14, this.master);
    o.type = mode === 'kickstand' ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(mode === 'kickstand' ? 420 : 880, t);
    o.frequency.exponentialRampToValueAtTime(mode === 'kickstand' ? 160 : 520, t + 0.06);
    o.connect(out);
    out.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.start(t);
    o.stop(t + 0.08);
  }

  /** Clean periodic golf-cart reverse safety chime. */
  reverseBeep() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const out = gain(this.ctx, 0.09, this.master);
    o.type = 'sine';
    o.frequency.value = 1950;
    o.connect(out);
    out.gain.setTargetAtTime(0, t + 0.13, 0.015);
    o.start(t);
    o.stop(t + 0.19);
  }

  chime() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const out = gain(this.ctx, 0.18, this.master);
    [523, 659, 784].forEach((hz, i) => {
      const o = this.ctx.createOscillator();
      o.frequency.value = hz;
      o.connect(out);
      o.start(t + i * 0.07);
      o.stop(t + i * 0.07 + 0.22);
    });
    out.gain.setTargetAtTime(0, t + 0.4, 0.05);
  }

  /** Playful snowy thwump + crunch when a Christmas Village snowman hits your car with a snowball. */
  snowSplat() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // Soft low-mid body thump on car roof/windshield
    const thump = this.ctx.createOscillator();
    const thumpOut = gain(this.ctx, 0.24, this.master);
    thump.type = 'sine';
    thump.frequency.setValueAtTime(145 + Math.random() * 25, t);
    thump.frequency.exponentialRampToValueAtTime(48, t + 0.11);
    thump.connect(thumpOut);
    thumpOut.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    thump.start(t);
    thump.stop(t + 0.15);

    // Crisp snowy crunch burst
    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750 + Math.random() * 450, t);
      bp.Q.value = 1.1;
      const out = gain(this.ctx, 0.26, this.master);
      src.connect(bp);
      bp.connect(out);
      out.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      src.start(t, Math.random() * 0.4, 0.16);
    }
  }

  /** Resonant bovine "Moooo!" from the roaming neighborhood cow (distance-attenuated). */
  moo(dist = 8) {
    if (!this.ctx) return;
    const vol = clamp(1 - dist / 32, 0, 1) * 0.22;
    if (vol < 0.01) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(116, t);
    o.frequency.linearRampToValueAtTime(138, t + 0.25);
    o.frequency.linearRampToValueAtTime(126, t + 0.65);
    o.frequency.linearRampToValueAtTime(94, t + 1.05);
    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(360, t);
    f1.frequency.linearRampToValueAtTime(480, t + 0.35);
    f1.frequency.linearRampToValueAtTime(300, t + 1.05);
    f1.Q.value = 3.2;
    const env = gain(this.ctx, 0.0001, this.master);
    env.gain.linearRampToValueAtTime(vol, t + 0.12);
    env.gain.setValueAtTime(vol, t + 0.65);
    env.gain.exponentialRampToValueAtTime(0.0008, t + 1.15);
    o.connect(f1);
    f1.connect(env);
    o.start(t);
    o.stop(t + 1.2);
  }

  /** Staccato "Bawk-bawk-bawk!" from the roaming neighborhood chicken (distance-attenuated). */
  cluck(dist = 6) {
    if (!this.ctx) return;
    const vol = clamp(1 - dist / 26, 0, 1) * 0.17;
    if (vol < 0.01) return;
    const t0 = this.ctx.currentTime;
    const count = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const t = t0 + i * 0.14;
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(620 + Math.random() * 70, t);
      o.frequency.exponentialRampToValueAtTime(330, t + 0.085);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1350;
      bp.Q.value = 2.6;
      const env = gain(this.ctx, 0.0001, this.master);
      env.gain.linearRampToValueAtTime(vol, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 0.095);
      o.connect(bp);
      bp.connect(env);
      o.start(t);
      o.stop(t + 0.11);
    }
  }

  setChristmasZone(inVillage) {
    const next = !!inVillage;
    if (next === this.inChristmas) return '';
    this.inChristmas = next;
    if (!this.carols) return '';
    return this.carols.setActive(next);
  }

  setChinatownZone(inTown) {
    const next = !!inTown;
    if (next === this.inChinatown) return '';
    this.inChinatown = next;
    if (!this.chineseMusic) return '';
    return this.chineseMusic.setActive(next);
  }

  update(dt, outside, garage, heli) {
    const { ctx } = this;
    if (!ctx) return;
    const t = ctx.currentTime;
    const set = (param, value, lag = 0.06) => param.setTargetAtTime(value, t, lag);
    const rate = (name, value) => this.source[name] && set(this.source[name].playbackRate, value, 0.03);
    const craft = heli?.craft;
    const car = craft ? null : garage.car;
    const cabin = (car && !garage.chase) || (craft && !heli.chase);

    const nextCarol = this.carols?.update();
    if (nextCarol) this.onCarol?.(nextCarol);
    const nextChinese = this.chineseMusic?.update();
    if (nextChinese) this.onCarol?.(nextChinese);

    const inMusicZone = this.inChristmas || this.inChinatown;
    const natureScale = inMusicZone ? 0.25 : 1;
    set(this.nature.gain, craft || !outside ? 0 : (cabin ? 0.3 : car ? 0.55 : 0.8) * natureScale, craft ? 0.08 : 0.35);
    set(this.muffle.frequency, cabin ? 1400 : 18000, 0.2);

    if (car !== this.car || craft !== this.craft) {
      const nextProf = car ? this.profileFor(car) : null;
      if (car || craft) this.playEntryCue(nextProf || { entry: 'door' });
      else this.play('door', 0.45);
      this.car = car;
      this.craft = craft;
      this.gear = 0;
      this.prevLoad = 0;
      if (car && nextProf && !nextProf.electric) {
        this.rpm = nextProf.idleRpm + 500;
        if (this.oscA) this.oscA.type = nextProf.waveA || 'sawtooth';
        if (this.oscB) this.oscB.type = nextProf.waveB || 'triangle';
      }
    }

    if (this.rotorGain) {
      const rpm = craft ? craft.rotor : 0;
      set(this.rotorGain.gain, rpm > 0.04 ? 0.08 + rpm * 0.45 : 0, 0.1);
      if (this.thumpGain) set(this.thumpGain.gain, rpm * 0.22, 0.1);
      if (this.rotorOsc) set(this.rotorOsc.frequency, 18 + rpm * 16, 0.08);
      if (this.rotorFilter) set(this.rotorFilter.frequency, 70 + rpm * 50, 0.1);
    }

    set(this.motor.gain, car ? 0.62 : 0, 0.12);
    if (this.radioGain) {
      set(this.radioGain.gain, car && this.station && !inMusicZone ? 0.55 : 0, 0.12);
      this.radioSrc?.forEach((g, i) => set(g.gain, this.station === i + 1 ? 1 : 0, 0.08));
    }

    if (!car) {
      set(this.synthGain.gain, 0, 0.06);
      set(this.whineGain.gain, 0, 0.06);
      set(this.clatterAmp.gain, 0, 0.06);
      return;
    }

    const p = this.profileFor(car);
    const v = Math.abs(car.speed);

    // Tune exhaust EQ & cabin lowpass for this specific vehicle
    set(this.toneEQ.frequency, p.eqFreq, 0.08);
    set(this.toneEQ.gain, p.eqGain, 0.08);
    set(this.cabin.frequency, cabin && !car.spec.open ? p.cabinCutoff : 18000, 0.18);

    // ---- Pure Electric Vehicle (Resort Golf Cart) ----
    if (p.electric) {
      for (const bank of Object.values(BANKS)) {
        set(this.level[bank.idle].gain, 0);
        set(this.level[bank.revs].gain, 0);
      }
      set(this.synthGain.gain, 0, 0.05);
      set(this.clatterAmp.gain, 0, 0.05);

      const pace = clamp(v / Math.max(1, car.spec.top), 0, 1);
      const motorHz = 145 + pace * 780 + car.load * 55;
      set(this.whineOsc.frequency, motorHz, 0.03);
      set(this.whineHarmOsc.frequency, motorHz * 3.0, 0.03);
      set(this.whineFilter.frequency, 320 + pace * 2200, 0.05);
      set(this.whineGain.gain, 0.018 + pace * 0.14 + car.load * 0.06, 0.05);

      // Authentic reverse safety beep when backing up the golf cart
      if (car.speed < -0.15 && performance.now() > this.nextBeepAt) {
        this.reverseBeep();
        this.nextBeepAt = performance.now() + 620;
      }

      set(this.road.gain, pace ** 1.3 * (car.paved ? 0.5 : 0.85));
      rate('road', 0.7 + pace * 0.45);
      if (car.bump > 1) this.play('thud', Math.min(1, car.bump / 6) * 0.8);
      car.bump = 0;
      return;
    }

    // ---- Combustion & Hybrid Vehicles ----
    const gears = p.gears;
    const prevGear = this.gear;
    if (this.gear < gears.length - 1 && v > gears[this.gear] * 0.9) this.gear++;
    else if (this.gear > 0 && v < gears[this.gear - 1] * 0.56) this.gear--;

    // Trigger crisp upshift / lift-off exhaust pop on GT3 / C8 / V10 / Flat-6
    const now = performance.now();
    if (p.pops && now > this.nextPopAt) {
      if (this.gear > prevGear && car.load > 0.3) {
        this.exhaustPop(p.pops);
        this.nextPopAt = now + 260;
      } else if (this.prevLoad > 0.55 && car.load === 0 && v > 7) {
        this.exhaustPop(p.pops * 0.85);
        this.nextPopAt = now + 180 + Math.random() * 140;
      }
    }
    this.prevLoad = car.load;

    const gearCeil = gears[this.gear];
    const target = p.idleRpm + p.span * Math.min(1, v / gearCeil) + car.load * (p.span * 0.12);
    this.rpm += (target - this.rpm) * Math.min(1, dt * (p.pops ? 10 : 7));

    // Real sample layer (pitched & mixed per vehicle profile)
    const bank = BANKS[p.bank];
    const rpmNorm = clamp((this.rpm - p.idleRpm) / Math.max(1, p.span), 0, 1);
    const blend = clamp((this.rpm - p.idleRpm * 1.15) / Math.max(1, p.idleRpm), 0, 1) * (Math.PI / 2);
    // Hybrid BJ30 gently hushes combustion below 3 m/s when off-throttle
    const hybridMute = p.hybridEv && v < 3.2 && car.load < 0.2 ? 0.25 : 1;

    for (const [bKey, b] of Object.entries(BANKS)) {
      const on = bKey === p.bank ? p.sampleMix * hybridMute : 0;
      set(this.level[b.idle].gain, on * Math.cos(blend));
      set(this.level[b.revs].gain, on * Math.sin(blend));
    }
    rate(bank.idle, clamp((this.rpm / bank.idleRpm) * p.pitch, 0.55, 2.6));
    rate(bank.revs, clamp((this.rpm / bank.revsRpm) * p.pitch, 0.4, 2.2));
    set(this.engine.gain, (0.48 + car.load * 0.48) * hybridMute);

    // Dedicated procedural harmonic voice per vehicle (GT3 scream, Super Cub thumper, V10 wail, Flat-6 rasp, Tahoe bass)
    const revHz = this.rpm / 60;
    const freqA = clamp(revHz * p.orderA, 16, 1400);
    const freqB = clamp(revHz * p.orderB, 24, 2800);
    set(this.oscA.frequency, freqA, 0.025);
    set(this.oscB.frequency, freqB, 0.025);
    set(this.synthFilter.frequency, p.filterBase + rpmNorm * p.filterSpan + car.load * 450, 0.04);
    set(this.synthGain.gain, p.synthMix * (0.45 + rpmNorm * 0.55 + car.load * 0.42) * hybridMute, 0.04);

    // Secondary mechanical character layer: GT3 straight-cut gear whine, BJ30/diesel turbo spool, or BJ30 low-speed EV hum
    if (p.gearWhine) {
      const sp = clamp(v / car.spec.top, 0, 1);
      const hz = p.whineRange[0] + sp * (p.whineRange[1] - p.whineRange[0]);
      set(this.whineOsc.frequency, hz, 0.03);
      set(this.whineHarmOsc.frequency, hz * 2.0, 0.03);
      set(this.whineFilter.frequency, hz * 1.15, 0.04);
      set(this.whineGain.gain, sp > 0.02 ? p.gearWhine * (0.25 + sp * 0.85) : 0, 0.05);
    } else if (p.turboWhine) {
      const spool = clamp(rpmNorm * 0.7 + car.load * 0.55, 0, 1);
      const evCreep = p.hybridEv && v > 0.2 && v < 4.5 ? 0.05 : 0;
      const hz = evCreep > 0 ? 180 + v * 75 : 1550 + spool * 2100;
      set(this.whineOsc.frequency, hz, 0.05);
      set(this.whineHarmOsc.frequency, hz * 1.5, 0.05);
      set(this.whineFilter.frequency, hz, 0.06);
      set(this.whineGain.gain, evCreep > 0 ? evCreep : p.turboWhine * spool * car.load, 0.08);
    } else {
      set(this.whineGain.gain, 0, 0.06);
    }

    // Diesel injector clatter or air-cooled single-cylinder thumper pulse
    if (p.dieselKnock || p.thumper) {
      const pulseHz = p.thumper ? clamp(revHz * 0.5, 14, 90) : clamp(revHz * 2.0, 18, 95);
      set(this.clatterLfo.frequency, pulseHz, 0.03);
      const level = p.thumper ? 0.14 * (0.55 + rpmNorm * 0.55) : p.dieselKnock * (1.0 - rpmNorm * 0.45);
      set(this.clatterAmp.gain, level, 0.05);
    } else {
      set(this.clatterAmp.gain, 0, 0.06);
    }

    const pace = Math.min(1, v / 20);
    set(this.road.gain, pace ** 1.3 * (car.paved ? 0.85 : 1.1));
    rate('road', (0.75 + pace * 0.5) * (car.paved ? 1 : 0.8));

    if (car.bump > 1) this.play('thud', Math.min(1, car.bump / 6) * 0.8);
    car.bump = 0;
  }

  play(name, level) {
    const buffer = this.shots[name];
    if (!buffer) return;
    const src = this.ctx.createBufferSource();
    const out = gain(this.ctx, level, this.master);
    src.buffer = buffer;
    src.connect(out);
    src.onended = () => out.disconnect();
    src.start();
  }
}
