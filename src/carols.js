// Festive polyphonic Web Audio Christmas carol music box for the Los Reyes Christmas Village.
// Plays a random recognizable carol whenever the player enters the village, seamlessly picking
// another random carol if one finishes while still inside, and fading out cleanly on exit.

const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);

// Each note is [midi, beats, optionalChordMidiArray]
export const CAROLS = [
  {
    name: 'Jingle Bells',
    bpm: 136,
    sleigh: true,
    notes: [
      [71, 1, [55, 59, 62]], [71, 1], [71, 2],
      [71, 1, [55, 59, 62]], [71, 1], [71, 2],
      [71, 1, [55, 59, 62]], [74, 1], [67, 1.5], [69, 0.5],
      [71, 4, [55, 59, 62]],
      [72, 1, [60, 64, 67]], [72, 1], [72, 1.5], [72, 0.5],
      [72, 1, [55, 59, 62]], [71, 1], [71, 1], [71, 0.5], [71, 0.5],
      [71, 1, [57, 61, 64]], [69, 1], [69, 1], [71, 1],
      [69, 2, [50, 54, 57]], [74, 2, [50, 54, 60]],
      [71, 1, [55, 59, 62]], [71, 1], [71, 2],
      [71, 1, [55, 59, 62]], [71, 1], [71, 2],
      [71, 1, [55, 59, 62]], [74, 1], [67, 1.5], [69, 0.5],
      [71, 4, [55, 59, 62]],
      [72, 1, [60, 64, 67]], [72, 1], [72, 1.5], [72, 0.5],
      [72, 1, [55, 59, 62]], [71, 1], [71, 1], [71, 0.5], [71, 0.5],
      [74, 1, [50, 54, 60]], [74, 1], [72, 1], [69, 1],
      [67, 4, [55, 59, 62]],
    ],
  },
  {
    name: 'We Wish You a Merry Christmas',
    bpm: 132,
    sleigh: true,
    notes: [
      [62, 1],
      [67, 1, [55, 59, 62]], [67, 0.5], [69, 0.5], [67, 0.5], [66, 0.5],
      [64, 1, [52, 55, 60]], [64, 1], [64, 1],
      [69, 1, [57, 60, 64]], [69, 0.5], [71, 0.5], [69, 0.5], [67, 0.5],
      [66, 1, [50, 54, 57]], [62, 1], [62, 1],
      [71, 1, [55, 59, 62]], [71, 0.5], [72, 0.5], [71, 0.5], [69, 0.5],
      [67, 1, [52, 55, 59]], [64, 1], [62, 0.5], [62, 0.5],
      [64, 1, [57, 60, 64]], [69, 1, [50, 54, 57]], [66, 1],
      [67, 2, [55, 59, 62]], [62, 1],
      [67, 1, [55, 59, 62]], [67, 1], [67, 1],
      [66, 2, [50, 54, 57]], [66, 1],
      [67, 1, [52, 55, 59]], [66, 1], [64, 1],
      [62, 2, [50, 54, 57]], [69, 1],
      [71, 1, [55, 59, 62]], [69, 0.5], [69, 0.5], [67, 0.5], [67, 0.5],
      [74, 1, [50, 54, 57]], [62, 1], [62, 0.5], [62, 0.5],
      [64, 1, [57, 60, 64]], [69, 1, [50, 54, 60]], [66, 1],
      [67, 3, [55, 59, 62]],
    ],
  },
  {
    name: 'Silent Night',
    bpm: 88,
    sleigh: false,
    notes: [
      [67, 1.5, [48, 52, 55]], [69, 0.5], [67, 1],
      [64, 3, [48, 52, 55]],
      [67, 1.5, [48, 52, 55]], [69, 0.5], [67, 1],
      [64, 3, [48, 52, 55]],
      [74, 2, [55, 59, 62]], [74, 1],
      [71, 3, [55, 59, 62]],
      [72, 2, [48, 52, 55]], [72, 1],
      [67, 3, [48, 52, 55]],
      [69, 2, [53, 57, 60]], [69, 1],
      [72, 1.5, [53, 57, 60]], [71, 0.5], [69, 1],
      [67, 1.5, [48, 52, 55]], [69, 0.5], [67, 1],
      [64, 3, [48, 52, 55]],
      [69, 2, [53, 57, 60]], [69, 1],
      [72, 1.5, [53, 57, 60]], [71, 0.5], [69, 1],
      [67, 1.5, [48, 52, 55]], [69, 0.5], [67, 1],
      [64, 3, [48, 52, 55]],
      [74, 2, [55, 59, 62]], [74, 1],
      [77, 1.5, [55, 59, 62]], [74, 0.5], [71, 1],
      [72, 3, [48, 52, 55]],
      [76, 3, [48, 52, 55]],
      [72, 1, [48, 52, 55]], [67, 1], [64, 1],
      [67, 1.5, [55, 59, 62]], [65, 0.5], [62, 1],
      [60, 4, [48, 52, 55]],
    ],
  },
  {
    name: 'Deck the Halls',
    bpm: 134,
    sleigh: true,
    notes: [
      [72, 1.5, [53, 57, 60]], [70, 0.5], [69, 1], [67, 1],
      [65, 1, [53, 57, 60]], [67, 1], [69, 1], [65, 1],
      [67, 0.5, [58, 62, 65]], [69, 0.5], [70, 0.5], [67, 0.5], [69, 1.5, [53, 57, 60]], [67, 0.5],
      [65, 1, [48, 52, 55]], [64, 1], [65, 2, [53, 57, 60]],
      [72, 1.5, [53, 57, 60]], [70, 0.5], [69, 1], [67, 1],
      [65, 1, [53, 57, 60]], [67, 1], [69, 1], [65, 1],
      [67, 0.5, [58, 62, 65]], [69, 0.5], [70, 0.5], [67, 0.5], [69, 1.5, [53, 57, 60]], [67, 0.5],
      [65, 1, [48, 52, 55]], [64, 1], [65, 2, [53, 57, 60]],
      [67, 1.5, [48, 52, 55]], [69, 0.5], [70, 1], [67, 1],
      [69, 1.5, [53, 57, 60]], [70, 0.5], [72, 1], [67, 1],
      [69, 0.5, [55, 59, 62]], [71, 0.5], [72, 1], [74, 0.5, [53, 57, 60]], [76, 0.5], [77, 1],
      [76, 1, [48, 52, 55]], [74, 1], [72, 2],
      [72, 1.5, [53, 57, 60]], [70, 0.5], [69, 1], [67, 1],
      [65, 1, [53, 57, 60]], [67, 1], [69, 1], [65, 1],
      [74, 0.5, [58, 62, 65]], [74, 0.5], [74, 0.5], [74, 0.5], [72, 1.5, [53, 57, 60]], [70, 0.5],
      [69, 1, [48, 52, 55]], [67, 1], [65, 2, [53, 57, 60]],
    ],
  },
  {
    name: 'Joy to the World',
    bpm: 116,
    sleigh: false,
    notes: [
      [74, 2, [50, 54, 57]], [73, 1.5], [71, 0.5],
      [69, 3, [50, 54, 57]], [67, 1],
      [66, 2, [55, 59, 62]], [64, 2, [57, 61, 64]],
      [62, 3, [50, 54, 57]], [69, 1],
      [71, 3, [55, 59, 62]], [71, 1],
      [73, 3, [57, 61, 64]], [73, 1],
      [74, 4, [50, 54, 57]],
      [74, 0.5, [50, 54, 57]], [74, 0.5], [73, 0.5], [71, 0.5], [69, 1.5], [67, 0.5], [66, 1],
      [74, 0.5, [50, 54, 57]], [74, 0.5], [73, 0.5], [71, 0.5], [69, 1.5], [67, 0.5], [66, 1],
      [66, 0.5, [50, 54, 57]], [66, 0.5], [66, 0.5], [66, 0.5], [66, 0.5], [67, 0.5], [69, 1.5],
      [67, 0.5, [57, 61, 64]], [66, 0.5], [64, 0.5], [64, 0.5], [64, 0.5], [64, 0.5], [66, 0.5], [67, 1.5],
      [66, 0.5, [50, 54, 57]], [64, 0.5], [62, 1], [74, 2, [55, 59, 62]], [71, 1],
      [69, 1.5, [50, 54, 57]], [67, 0.5], [66, 1], [67, 1],
      [66, 2, [57, 61, 64]], [64, 2],
      [62, 4, [50, 54, 57]],
    ],
  },
];

export class CarolPlayer {
  constructor(ctx, dest, noiseBuf) {
    this.ctx = ctx;
    this.noiseBuf = noiseBuf;
    this.out = ctx.createGain();
    this.out.gain.value = 0;

    // Warm musical tone filter for celesta + soft chords
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4600;
    lp.Q.value = 0.6;
    lp.connect(this.out);
    this.out.connect(dest);
    this.bus = lp;

    this.active = false;
    this.carolIdx = -1;
    this.lastIdx = -1;
    this.noteIdx = 0;
    this.nextTime = 0;
    this.beatCount = 0;
  }

  get currentName() {
    return this.carolIdx >= 0 ? CAROLS[this.carolIdx].name : '';
  }

  pickRandom() {
    let idx = Math.floor(Math.random() * CAROLS.length);
    if (CAROLS.length > 1 && idx === this.lastIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (CAROLS.length - 1))) % CAROLS.length;
    }
    this.lastIdx = this.carolIdx = idx;
    this.noteIdx = 0;
    this.beatCount = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    return CAROLS[idx].name;
  }

  /** Enter or leave the Christmas Village zone. Returns newly started carol name when entering, else ''. */
  setActive(on) {
    const t = this.ctx.currentTime;
    if (on && !this.active) {
      this.active = true;
      const name = this.pickRandom();
      this.out.gain.cancelScheduledValues(t);
      this.out.gain.setTargetAtTime(0.62, t, 0.35);
      return name;
    }
    if (!on && this.active) {
      this.active = false;
      this.out.gain.cancelScheduledValues(t);
      this.out.gain.setTargetAtTime(0, t, 0.25);
    }
    return '';
  }

  /** Called every animation frame; schedules upcoming notes 0.22 s ahead on Web Audio clock. */
  update() {
    if (!this.active || this.carolIdx < 0 || this.ctx.state !== 'running') return '';
    const now = this.ctx.currentTime;
    if (this.nextTime < now - 0.5) this.nextTime = now + 0.05;

    let started = '';
    while (this.nextTime < now + 0.22) {
      const carol = CAROLS[this.carolIdx];
      if (this.noteIdx >= carol.notes.length) {
        // Finished this carol — pause 1.2 s and seamlessly pick a fresh random carol
        started = this.pickRandom();
        this.nextTime = Math.max(now + 1.0, this.nextTime + 1.1);
        continue;
      }
      const [midi, beats, chord] = carol.notes[this.noteIdx++];
      const dur = (beats * 60) / carol.bpm;
      this.playBellNote(midi, this.nextTime, dur);
      if (chord) this.playChord(chord, this.nextTime, Math.max(dur, 1.35));
      if (carol.sleigh && Math.floor(this.beatCount) !== Math.floor(this.beatCount + beats)) {
        this.playSleighBell(this.nextTime);
      }
      this.beatCount += beats;
      this.nextTime += dur;
    }
    return started;
  }

  playBellNote(midi, t, dur) {
    const { ctx } = this;
    const hz = midiHz(midi);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.22, t + 0.014);
    env.gain.exponentialRampToValueAtTime(0.06, t + Math.min(dur * 0.85, 0.35));
    env.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(dur + 0.22, 0.42));
    env.connect(this.bus);

    // Warm celesta fundamental
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(hz, t);
    o1.connect(env);
    o1.start(t);
    o1.stop(t + Math.max(dur + 0.28, 0.48));

    // Shimmering bell overtone (octave above, faster decay)
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.08, t);
    g2.gain.exponentialRampToValueAtTime(0.0005, t + Math.min(dur * 0.7 + 0.12, 0.4));
    o2.type = 'sine';
    o2.frequency.setValueAtTime(hz * 2, t);
    o2.connect(g2);
    g2.connect(this.bus);
    o2.start(t);
    o2.stop(t + Math.min(dur * 0.7 + 0.16, 0.45));
  }

  playChord(midis, t, dur) {
    const { ctx } = this;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.068, t + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.35);
    env.connect(this.bus);

    for (const m of midis) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(midiHz(m), t);
      o.connect(env);
      o.start(t);
      o.stop(t + dur + 0.4);
    }
  }

  playSleighBell(t) {
    if (!this.noiseBuf) return;
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(6400, t);
    bp.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.045, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.out);
    src.start(t, Math.random() * 0.5, 0.1);
  }
}
