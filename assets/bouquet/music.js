// A small music box, played with Web Audio: sine "tines" that ring and fade,
// in a soft room. Only old public-domain tunes, and one written for this page.
// Notes: "E5:0.5" = E in octave 5 for half a beat; "r:1" = rest; "C4+E4:2" = both.

const TUNES = {
  // traditional
  twinkle: {
    bpm: 100, shift: 0,
    voices: [
      ['C5 C5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:2 G5 G5 F5 F5 E5 E5 D5:2 G5 G5 F5 F5 E5 E5 D5:2 C5 C5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:2', 0.5],
      ['C3:2 E3:2 F3:2 C3:2 F3:2 C3:2 G3:2 C3:2 C3:2 F3:2 C3:2 G3:2 C3:2 F3:2 C3:2 G3:2 C3:2 E3:2 F3:2 C3:2 F3:2 C3:2 G3:2 C3:2', 0.26],
    ],
  },
  // Brahms, Wiegenlied (1868)
  lullaby: {
    bpm: 84, shift: 12,
    voices: [
      ['E4:0.5 E4:0.5 G4:2 E4:0.5 E4:0.5 G4:2 E4:0.5 G4:0.5 C5:1 B4:1.5 A4:0.5 A4:1 G4:1 D4:0.5 E4:0.5 F4:1 D4:1 D4:0.5 E4:0.5 F4:2 D4:0.5 F4:0.5 B4:0.5 A4:0.5 G4:1 B4:1 C5:2 C4:0.5 C4:0.5 C5:2 A4:0.5 F4:0.5 G4:2 E4:0.5 C4:0.5 F4:1 G4:1 A4:1 G4:2 C4:0.5 C4:0.5 C5:2 A4:0.5 F4:0.5 G4:2 E4:0.5 C4:0.5 F4:1 E4:1 D4:1 C4:2', 0.5],
      ['r:1 C3:3 C3:3 F3:3 C3:3 G2:3 G2:3 G2:3 C3:3 F3:3 C3:3 F3:3 C3:3 F3:3 C3:3 G2:3 C3:2', 0.24],
    ],
  },
  // Beethoven, Für Elise (1810), the opening
  elise: {
    bpm: 132, shift: 0,
    voices: [
      ['E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4:1 r:0.5 C4:0.5 E4:0.5 A4:0.5 B4:1 r:0.5 E4:0.5 G#4:0.5 B4:0.5 C5:1 r:0.5 E4:0.5 E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4:1 r:0.5 C4:0.5 E4:0.5 A4:0.5 B4:1 r:0.5 E4:0.5 C5:0.5 B4:0.5 A4:2', 0.48],
      ['r:1 r:3 A2:0.5 E3:0.5 A3:0.5 r:1.5 E2:0.5 E3:0.5 G#3:0.5 r:1.5 A2:0.5 E3:0.5 A3:0.5 r:1.5 r:3 A2:0.5 E3:0.5 A3:0.5 r:1.5 E2:0.5 E3:0.5 G#3:0.5 r:1.5 A2:0.5 E3:0.5 A3:0.5 r:0.5', 0.26],
    ],
  },
  // Pachelbel, Canon in D (c. 1680): the bass, two of his lines, then broken chords
  canon: {
    bpm: 60, shift: 0,
    voices: [
      ['F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2 D5:2 C#5:2 B4:2 A4:2 G4:2 F#4:2 G4:2 E4:2 D5:0.5 F#5:0.5 A5:0.5 F#5:0.5 C#5:0.5 E5:0.5 A5:0.5 E5:0.5 B4:0.5 D5:0.5 F#5:0.5 D5:0.5 A4:0.5 C#5:0.5 F#5:0.5 C#5:0.5 B4:0.5 D5:0.5 G5:0.5 D5:0.5 A4:0.5 D5:0.5 F#5:0.5 D5:0.5 B4:0.5 D5:0.5 G5:0.5 B5:0.5 A5:0.5 G5:0.5 E5:0.5 C#5:0.5', 0.46],
      ['D3:2 A2:2 B2:2 F#2:2 G2:2 D2:2 G2:2 A2:2 D3:2 A2:2 B2:2 F#2:2 G2:2 D2:2 G2:2 A2:2 D3:2 A2:2 B2:2 F#2:2 G2:2 D2:2 G2:2 A2:2', 0.28],
    ],
  },
  // written for this page
  dreamy: {
    bpm: 72, shift: 0,
    voices: [
      ['G5:1.5 E5:0.5 C6:2 B5:1 A5:1 E5:2 F5:1.5 A5:0.5 C6:1 A5:1 G5:3 r:1 E6:1.5 D6:0.5 C6:1 G5:1 A5:2 C6:1 B5:1 A5:1.5 G5:0.5 F5:1 E5:1 D5:2 G5:2', 0.42],
      ['C4:0.5 G4:0.5 C5:0.5 E5:0.5 G5:0.5 E5:0.5 C5:0.5 G4:0.5 A3:0.5 E4:0.5 A4:0.5 C5:0.5 E5:0.5 C5:0.5 A4:0.5 E4:0.5 F3:0.5 C4:0.5 F4:0.5 A4:0.5 C5:0.5 A4:0.5 F4:0.5 C4:0.5 G3:0.5 D4:0.5 G4:0.5 B4:0.5 D5:0.5 B4:0.5 G4:0.5 D4:0.5 C4:0.5 G4:0.5 C5:0.5 E5:0.5 G5:0.5 E5:0.5 C5:0.5 G4:0.5 A3:0.5 E4:0.5 A4:0.5 C5:0.5 E5:0.5 C5:0.5 A4:0.5 E4:0.5 F3:0.5 C4:0.5 F4:0.5 A4:0.5 C5:0.5 A4:0.5 F4:0.5 C4:0.5 G3:0.5 D4:0.5 G4:0.5 B4:0.5 D5:0.5 B4:0.5 G4:0.5 D4:0.5', 0.2],
    ],
  },
};
export const TUNE_IDS = Object.keys(TUNES);

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midiOf(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return null;
  return 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

// [{ beat, notes: [midi], vel }], and the tune's length in beats
export function score(id) {
  const tune = TUNES[id];
  if (!tune) return null;
  const events = [];
  let length = 0;
  for (const [line, vel] of tune.voices) {
    let beat = 0;
    for (const tok of line.trim().split(/\s+/)) {
      const [name, d] = tok.split(':');
      const dur = d ? Number(d) : 1;
      if (name !== 'r') {
        const notes = name.split('+').map(midiOf).filter((n) => n != null).map((n) => n + tune.shift);
        if (notes.length) events.push({ beat, notes, vel: vel / Math.sqrt(notes.length) });
      }
      beat += dur;
    }
    length = Math.max(length, beat);
  }
  events.sort((a, b) => a.beat - b.beat);
  return { events, length, spb: 60 / tune.bpm };
}

const PARTIALS = [[1, 1, 1], [2, 0.2, 0.7], [3.01, 0.07, 0.45], [4.17, 0.05, 0.22]]; // ratio, level, how long it rings

export class MusicBox {
  constructor() {
    this.ctx = null;
    this.tune = null;
    this.timer = 0;
    this.onVis = () => {
      if (!this.ctx || !this.tune) return;
      if (document.hidden) this.ctx.suspend();
      else this.ctx.resume();
    };
  }

  get playing() {
    return !!this.tune;
  }

  // Call from a tap: browsers only let sound start from one.
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!this.ctx) {
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      const dry = ctx.createGain();
      dry.gain.value = 0.85;
      const wet = ctx.createGain();
      wet.gain.value = 0.32;
      const room = ctx.createConvolver();
      room.buffer = this.roomTone(2.4);
      this.bus = ctx.createGain();
      const soft = ctx.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 6500;
      this.bus.connect(soft);
      soft.connect(dry);
      soft.connect(room);
      room.connect(wet);
      dry.connect(this.master);
      wet.connect(this.master);
      this.master.connect(ctx.destination);
      document.addEventListener('visibilitychange', this.onVis);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  roomTone(sec) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    return buf;
  }

  play(id) {
    const s = score(id);
    if (!s || !this.unlock()) return false;
    this.stop(true);
    const ctx = this.ctx, now = ctx.currentTime;
    this.tune = { id, ...s, start: now + 0.25, idx: 0 };
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0.2, now + 1.2);
    this.timer = setInterval(() => this.tick(), 60);
    this.tick();
    return true;
  }

  tick() {
    const t = this.tune;
    if (!t) return;
    const ahead = this.ctx.currentTime + 0.3, loop = (t.length + 2) * t.spb; // a short breath, then again
    for (;;) {
      if (t.idx >= t.events.length) {
        if (t.start + loop > ahead) return;
        t.start += loop;
        t.idx = 0;
      }
      const e = t.events[t.idx], at = t.start + e.beat * t.spb;
      if (at > ahead) return;
      if (at >= this.ctx.currentTime - 0.05) for (const n of e.notes) this.note(at, n, e.vel);
      t.idx++;
    }
  }

  note(t, midi, vel) {
    const ctx = this.ctx, f = 440 * Math.pow(2, (midi - 69) / 12);
    const ring = Math.min(3.4, Math.max(0.9, 2.7 - (midi - 64) * 0.045)); // low tines ring longer
    const out = ctx.createGain();
    out.gain.value = vel;
    out.connect(this.bus);
    for (const [ratio, level, keep] of PARTIALS) {
      if (f * ratio > 12000) continue;
      const o = ctx.createOscillator(), g = ctx.createGain(), end = t + ring * keep;
      o.frequency.value = f * ratio;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, end);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(end + 0.05);
    }
  }

  stop(now = false) {
    clearInterval(this.timer);
    this.timer = 0;
    this.tune = null;
    if (!this.ctx) return;
    const g = this.master.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + (now ? 0.05 : 0.6));
  }

  dispose() {
    this.stop(true);
    document.removeEventListener('visibilitychange', this.onVis);
    this.ctx?.close();
    this.ctx = null;
  }
}
