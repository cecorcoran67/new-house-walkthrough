// Traditional Chinese pentatonic Web Audio ensemble for the Los Reyes Chinatown district.
// Synthesizes plucked guzheng strings, lyrical bamboo dizi flute with gentle vibrato,
// rolling pentatonic arpeggios, wooden muyu clapper, and soft bronze temple gong accents.
// Plays a random traditional piece on entering Chinatown, advances seamlessly to another
// piece when one ends, and fades out smoothly upon leaving.

const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);

// Each note is [midi, beats, optionalArpeggioMidis, optionalAccent ('gong' | 'wood')]
export const CHINESE_TUNES = [
  {
    name: '茉莉花 · Jasmine Flower',
    bpm: 96,
    wood: true,
    notes: [
      // Iconic Mo Li Hua opening phrase in C major pentatonic (C D E G A)
      [64, 1, [48, 55, 60], 'gong'], [64, 0.5], [67, 0.5], [69, 0.5], [72, 0.5], [72, 0.5], [69, 0.5],
      [67, 1.5, [55, 60, 64]], [67, 0.5], [69, 1], [67, 1],
      [64, 1, [48, 55, 60]], [64, 0.5], [67, 0.5], [69, 0.5], [72, 0.5], [72, 0.5], [69, 0.5],
      [67, 2.5, [55, 60, 64]], [64, 0.5], [67, 1],
      [67, 1, [53, 57, 60]], [67, 1], [67, 1], [64, 0.5], [67, 0.5],
      [69, 1, [57, 60, 64]], [69, 1], [67, 2, [55, 60, 64]],
      [64, 1, [48, 55, 60]], [62, 0.5], [64, 0.5], [67, 1], [64, 0.5], [62, 0.5],
      [60, 1.5, [48, 52, 55]], [62, 0.5], [60, 2],
      // Second lyrical half
      [64, 1, [55, 60, 64]], [62, 1], [60, 1], [64, 0.5], [62, 0.5],
      [60, 1.5, [48, 55, 60]], [57, 0.5], [55, 2, [48, 55, 60]],
      [60, 1, [48, 55, 60]], [62, 0.5], [64, 0.5], [67, 1], [64, 0.5], [62, 0.5],
      [60, 1, [53, 57, 60]], [62, 1], [64, 1], [67, 1],
      [69, 1.5, [57, 60, 64]], [67, 0.5], [64, 1], [62, 1],
      [60, 3.5, [48, 55, 60, 64], 'gong'], [60, 0.5],
    ],
  },
  {
    name: '彩云追月 · Clouds Chasing the Moon',
    bpm: 102,
    wood: true,
    notes: [
      // Graceful Cantonese pentatonic melody (G A B D E)
      [67, 1.5, [55, 62, 67], 'gong'], [69, 0.5], [71, 1], [74, 1],
      [76, 2, [52, 59, 64]], [74, 1], [71, 1],
      [69, 1.5, [57, 62, 69]], [67, 0.5], [64, 1], [67, 1],
      [69, 3, [50, 57, 62]], [67, 1],
      [71, 1.5, [55, 62, 67]], [74, 0.5], [76, 1], [79, 1],
      [76, 1.5, [52, 59, 64]], [74, 0.5], [71, 1], [69, 1],
      [71, 1, [55, 62, 67]], [69, 0.5], [67, 0.5], [64, 1], [62, 1],
      [67, 4, [55, 59, 62, 67]],
      [74, 1.5, [50, 57, 62]], [76, 0.5], [79, 1], [76, 1],
      [74, 1.5, [55, 62, 67]], [71, 0.5], [69, 1], [67, 1],
      [64, 1, [52, 59, 64]], [67, 1], [69, 1], [71, 1],
      [67, 4, [55, 62, 67], 'gong'],
    ],
  },
  {
    name: '喜洋洋 · Joyful Lantern Festival',
    bpm: 126,
    wood: true,
    notes: [
      // Lively festive D pentatonic celebration (D E F# A B)
      [74, 0.5, [50, 57, 62], 'gong'], [74, 0.5], [76, 0.5], [74, 0.5], [71, 1], [69, 1],
      [66, 0.5, [54, 57, 62]], [69, 0.5], [71, 0.5], [74, 0.5], [71, 2],
      [69, 0.5, [57, 62, 66]], [71, 0.5], [69, 0.5], [66, 0.5], [64, 1], [62, 1],
      [64, 1, [52, 57, 64]], [66, 1], [69, 2],
      [74, 0.5, [50, 57, 62]], [76, 0.5], [78, 0.5], [76, 0.5], [74, 1], [71, 1],
      [74, 0.5, [57, 62, 66]], [71, 0.5], [69, 0.5], [66, 0.5], [69, 2],
      [71, 0.5, [55, 62, 67]], [74, 0.5], [71, 0.5], [69, 0.5], [66, 1], [64, 1],
      [62, 3, [50, 57, 62, 66], 'gong'], [69, 1],
      [71, 1, [55, 62, 67]], [74, 1], [76, 1], [74, 1],
      [71, 0.5, [50, 57, 62]], [69, 0.5], [66, 1], [64, 1], [62, 1],
      [66, 1, [57, 62, 66]], [69, 1], [71, 1], [69, 1],
      [74, 4, [50, 57, 62], 'gong'],
    ],
  },
  {
    name: '高山流水 · High Mountains & Flowing Water',
    bpm: 84,
    wood: false,
    notes: [
      // Serene classical guzheng contemplation in G pentatonic
      [62, 1.5, [50, 55, 62], 'gong'], [64, 0.5], [67, 2],
      [69, 1.5, [55, 62, 67]], [71, 0.5], [74, 2],
      [76, 1, [52, 59, 64]], [74, 1], [71, 1], [69, 1],
      [67, 3, [55, 62, 67]], [64, 1],
      [62, 1, [50, 57, 62]], [64, 1], [67, 1.5], [69, 0.5],
      [71, 2, [55, 59, 62]], [69, 1], [67, 1],
      [64, 1.5, [52, 57, 64]], [62, 0.5], [59, 1], [62, 1],
      [67, 4, [55, 62, 67, 71], 'gong'],
    ],
  },
];

export class ChineseMusicPlayer {
  constructor(ctx, dest, noiseBuf) {
    this.ctx = ctx;
    this.noiseBuf = noiseBuf;
    this.out = ctx.createGain();
    this.out.gain.value = 0;

    // Warm silk-and-bamboo master tone shaping
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5200;
    lp.Q.value = 0.65;
    lp.connect(this.out);
    this.out.connect(dest);
    this.bus = lp;

    this.active = false;
    this.tuneIdx = -1;
    this.lastIdx = -1;
    this.noteIdx = 0;
    this.nextTime = 0;
    this.beatCount = 0;
  }

  get currentName() {
    return this.tuneIdx >= 0 ? CHINESE_TUNES[this.tuneIdx].name : '';
  }

  pickRandom() {
    let idx = Math.floor(Math.random() * CHINESE_TUNES.length);
    if (CHINESE_TUNES.length > 1 && idx === this.lastIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (CHINESE_TUNES.length - 1))) % CHINESE_TUNES.length;
    }
    this.lastIdx = this.tuneIdx = idx;
    this.noteIdx = 0;
    this.beatCount = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    return CHINESE_TUNES[idx].name;
  }

  /** Enter or leave Chinatown. Returns newly started piece title when entering, else ''. */
  setActive(on) {
    const t = this.ctx.currentTime;
    if (on && !this.active) {
      this.active = true;
      const name = this.pickRandom();
      this.out.gain.cancelScheduledValues(t);
      this.out.gain.setTargetAtTime(0.64, t, 0.35);
      return name;
    }
    if (!on && this.active) {
      this.active = false;
      this.out.gain.cancelScheduledValues(t);
      this.out.gain.setTargetAtTime(0, t, 0.28);
    }
    return '';
  }

  /** Called every animation frame; schedules upcoming notes 0.22 s ahead on Web Audio clock. */
  update() {
    if (!this.active || this.tuneIdx < 0 || this.ctx.state !== 'running') return '';
    const now = this.ctx.currentTime;
    if (this.nextTime < now - 0.5) this.nextTime = now + 0.05;

    let started = '';
    while (this.nextTime < now + 0.22) {
      const tune = CHINESE_TUNES[this.tuneIdx];
      if (this.noteIdx >= tune.notes.length) {
        started = this.pickRandom();
        this.nextTime = Math.max(now + 1.0, this.nextTime + 1.15);
        continue;
      }
      const [midi, beats, arp, accent] = tune.notes[this.noteIdx++];
      const dur = (beats * 60) / tune.bpm;
      this.playGuzhengNote(midi, this.nextTime, dur);
      if (beats >= 1.5) this.playDiziVoice(midi, this.nextTime + 0.03, dur);
      if (arp) this.playGuzhengArpeggio(arp, this.nextTime);
      if (accent === 'gong') this.playSoftGong(this.nextTime);
      else if (tune.wood && Math.floor(this.beatCount) !== Math.floor(this.beatCount + beats)) {
        this.playWoodblock(this.nextTime, Math.floor(this.beatCount) % 2 === 0);
      }
      this.beatCount += beats;
      this.nextTime += dur;
    }
    return started;
  }

  /** Plucked silk-string guzheng tone: bright string attack with decaying lowpass harmonic sweep. */
  playGuzhengNote(midi, t, dur) {
    const { ctx } = this;
    const hz = midiHz(midi);
    const tail = Math.max(dur + 0.55, 0.85);

    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(Math.min(5800, hz * 8.5), t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(420, hz * 1.6), t + Math.min(tail, 1.1));
    filt.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.24, t + 0.009);
    env.gain.exponentialRampToValueAtTime(0.065, t + Math.min(dur * 0.75 + 0.14, 0.48));
    env.gain.exponentialRampToValueAtTime(0.0007, t + tail);

    filt.connect(env);
    env.connect(this.bus);

    // Sawtooth + octave-up triangle captures the metallic/silk shimmer of plucked guzheng strings
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.setValueAtTime(hz * 1.008, t); // subtle characteristic string-pluck pitch settle
    o1.frequency.exponentialRampToValueAtTime(hz, t + 0.035);
    o1.connect(filt);
    o1.start(t);
    o1.stop(t + tail + 0.05);

    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.32, t);
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(hz * 2, t);
    o2.connect(g2);
    g2.connect(filt);
    o2.start(t);
    o2.stop(t + tail + 0.05);
  }

  /** Airy bamboo dizi flute sustain with expressive vibrato on longer lyrical notes. */
  playDiziVoice(midi, t, dur) {
    const { ctx } = this;
    const hz = midiHz(midi);

    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(hz, t);

    // Subtle 5.5 Hz bamboo flute vibrato
    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    vib.frequency.setValueAtTime(5.5, t);
    vibG.gain.setValueAtTime(hz * 0.0065, t);
    vib.connect(vibG);
    vibG.connect(o.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.085, t + Math.min(0.16, dur * 0.35));
    env.gain.setValueAtTime(0.075, t + Math.max(0.18, dur * 0.75));
    env.gain.exponentialRampToValueAtTime(0.0006, t + dur + 0.24);

    o.connect(env);
    env.connect(this.bus);
    o.start(t);
    vib.start(t);
    o.stop(t + dur + 0.28);
    vib.stop(t + dur + 0.28);
  }

  /** Rolling pentatonic guzheng sweep (each string strummed ~42 ms apart). */
  playGuzhengArpeggio(midis, t0) {
    const { ctx } = this;
    midis.forEach((m, i) => {
      const t = t0 + i * 0.042;
      const hz = midiHz(m);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.078, t + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0007, t + 1.15);
      env.connect(this.bus);

      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(hz, t);
      o.connect(env);
      o.start(t);
      o.stop(t + 1.2);
    });
  }

  /** Crisp wooden muyu / temple clapper pulse. */
  playWoodblock(t, high) {
    const { ctx } = this;
    const o = ctx.createOscillator();
    o.type = 'sine';
    const base = high ? 940 : 720;
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(base * 0.74, t + 0.045);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.045, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.06);

    o.connect(g);
    g.connect(this.out);
    o.start(t);
    o.stop(t + 0.068);
  }

  /** Warm, resonant soft bronze temple gong shimmer on major phrase downbeats. */
  playSoftGong(t) {
    const { ctx } = this;
    const partials = [164, 248, 392, 540];
    for (let i = 0; i < partials.length; i++) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(partials[i], t);
      const g = ctx.createGain();
      const peak = 0.036 / (i + 1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 1.65 - i * 0.25);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 1.72);
    }
  }
}
