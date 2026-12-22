// Falling petals. On code-text days they are drawn into the small scene
// painting, so each one turns into a bright character; on silk days they are
// soft glowing petals drifting over the flowers. More days, more petals.

import { makeRng } from './rng.js';
import { css, mixc } from './flora.js';

export function petalCount(style, n) {
  return style === 'glyph' ? Math.min(70, 10 + Math.floor(n / 2)) : Math.min(42, 6 + Math.floor(n / 3));
}

export class Petals {
  constructor(count, colours, seed) {
    this.rng = makeRng(`${seed}|petals`);
    this.colours = colours;
    this.list = Array.from({ length: count }, () => this.spawn(true));
  }

  spawn(initial) {
    const r = this.rng;
    return {
      x: r.range(-0.04, 1.04),
      y: initial ? r.range(-0.3, 1.05) : r.range(-0.2, -0.04),
      vy: r.range(0.02, 0.05),
      sway: r.range(0.008, 0.03), freq: r.range(0.35, 1.0), ph: r.range(0, 6.28),
      size: r.range(0.6, 1.45), rot: r.range(0, 6.28), vr: r.range(-1.2, 1.2),
      c: r.pick(this.colours), a: r.range(0.5, 1),
    };
  }

  step(dt) {
    for (const p of this.list) {
      p.y += p.vy * dt;
      p.ph += p.freq * dt;
      p.rot += p.vr * dt;
      if (p.y > 1.06) Object.assign(p, this.spawn(false));
    }
  }

  // Code-text days: one or two cells, square like pixels.
  drawCells(ctx, cols, rows, fade = 1) {
    for (const p of this.list) {
      const x = Math.round((p.x + Math.sin(p.ph) * p.sway) * cols);
      const y = Math.round(p.y * rows);
      const s = p.size > 1.15 ? 2 : 1;
      ctx.fillStyle = css(p.c, p.a * fade);
      ctx.fillRect(x, y, s, s);
    }
  }

  // Silk days: a soft oval with a brighter heart, glowing.
  drawSoft(ctx, w, h, k, fade = 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.list) {
      const x = (p.x + Math.sin(p.ph) * p.sway) * w, y = p.y * h;
      const r = (2.2 + p.size * 2.6) * k;
      ctx.setTransform(Math.cos(p.rot), Math.sin(p.rot), -Math.sin(p.rot) * 0.55, Math.cos(p.rot) * 0.55, x, y);
      ctx.fillStyle = css(p.c, 0.16 * p.a * fade);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css(mixc(p.c, [255, 255, 255], 0.35), 0.55 * p.a * fade);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
