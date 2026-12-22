// The room around the flowers: a slow drift of warm dust motes on a full
// screen canvas. Candle rays and silk light-streaks are plain CSS, switched by
// classes on <body>, so they cost almost nothing.

import { makeRng } from './rng.js';
import { css, hex } from './flora.js';

export class Atmos {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.motes = [];
    this.colour = hex('#ffcf94');
    this.resize();
  }

  setMode({ style, golden, tint }) {
    const b = document.body.classList;
    b.toggle('mode-glyph', style === 'glyph');
    b.toggle('mode-silk', style === 'silk');
    b.toggle('golden', !!golden);
    this.colour = golden ? hex('#ffd77a') : tint || hex('#ffcf94');
    const rng = makeRng(`motes|${style}|${golden}`);
    const n = golden ? 60 : 36;
    this.motes = Array.from({ length: n }, () => ({
      x: rng(), y: rng(), r: rng.range(0.4, 1.6), vy: rng.range(0.004, 0.016),
      vx: rng.range(-0.004, 0.004), ph: rng.range(0, 6.28), f: rng.range(0.3, 1.2), a: rng.range(0.15, 0.55),
    }));
  }

  resize() {
    const k = Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = Math.round(window.innerWidth * k);
    this.h = Math.round(window.innerHeight * k);
    this.k = k;
    this.canvas.width = this.w;
    this.canvas.height = this.h;
  }

  frame(dt, t) {
    const { ctx, w, h, k } = this;
    ctx.clearRect(0, 0, w, h);
    for (const m of this.motes) {
      m.y -= m.vy * dt;
      m.x += m.vx * dt + Math.sin(t * 0.3 + m.ph) * 0.0004;
      if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
      const a = m.a * (0.55 + 0.45 * Math.sin(t * m.f + m.ph));
      ctx.fillStyle = css(this.colour, a);
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.r * k, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
