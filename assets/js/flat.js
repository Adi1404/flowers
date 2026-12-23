// The flat looks, Code and Silk: the first version's two renderers, drawing a
// bouquet's main flower as big as its part of the screen allows.

import { compose } from './arrange.js';
import { paintScene, fitView } from './paint.js';
import { makeGlyphRenderer, glyphCharset } from './glyph.js';
import { SilkRenderer, silkStill } from './silk.js';
import { Petals, petalCount } from './petals.js';
import { codeFor, CodeTyper } from './codegen.js';
import { glyphStill } from './still.js';
import { clamp, smooth, mixc } from './flora.js';

export class FlatStage {
  // frame: the element holding .cv-glyph, .cv-glow, .cv-silk, .cv-petals and .code
  constructor(frame, { onProgress, her = '' } = {}) {
    this.frame = frame;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.glyphCv = frame.querySelector('.cv-glyph');
    this.silkCv = frame.querySelector('.cv-silk');
    this.glowCv = frame.querySelector('.cv-glow');
    this.petalCv = frame.querySelector('.cv-petals');
    this.pctx = this.petalCv.getContext('2d');
    this.code = frame.querySelector('.code');
    this.typer = new CodeTyper(frame.querySelector('.code code'));
    this.onProgress = onProgress;
    this.her = her;
    this.glyph = null;
    this.silk = null;
    this.raf = 0;
    this.size = '';
    this.loop = this.loop.bind(this);
    this.onVis = () => {
      if (!this.plan) return;
      if (document.hidden) this.pausedAt = performance.now();
      else if (this.pausedAt) {
        this.t0 += performance.now() - this.pausedAt;
        this.pausedAt = 0;
      }
    };
    document.addEventListener('visibilitychange', this.onVis);
  }

  // hold: get everything ready and draw the first moment, but wait for start()
  show(plan, { play = true, hold = false } = {}) {
    this.stop();
    this.plan = plan;
    this.scene = compose(plan);
    this.frame.dataset.style = plan.style;
    this.dur = plan.style === 'glyph' ? 7800 : 9800;
    this.instant = !play || this.reduced;
    const pal = this.scene.pal;
    const colours = pal.florets ? pal.florets.slice(1) : [pal.mid, pal.tip, mixc(pal.base, pal.mid, 0.5)];
    this.petals = this.reduced ? null : new Petals(petalCount(plan.style, plan.n || 1), colours, plan.seed);
    this.typer.set(codeFor(plan, this.scene, this.her));
    this.code.classList.remove('rest');
    clearTimeout(this.restTimer);
    this.restTimer = 0;
    this.done = false;
    this.cache = null;
    this.size = '';
    this.layout();
    this.t0 = performance.now() - (this.instant ? this.dur : 0);
    if (hold) {
      this.holding = true;
      this.draw(this.instant ? 1 : 0, performance.now(), 0);
    } else this.start();
  }

  start() {
    if (!this.plan) return;
    if (this.holding) {
      this.holding = false;
      this.t0 = performance.now() - (this.instant ? this.dur : 0);
    }
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
  replay() {
    if (!this.plan) return;
    this.instant = this.reduced;
    this.done = false;
    this.cache = null;
    this.code.classList.remove('rest');
    clearTimeout(this.restTimer);
    this.restTimer = 0;
    this.size = '';
    this.layout();
    this.t0 = performance.now() - (this.instant ? this.dur : 0);
    this.start();
  }
  // jump to the fully open picture (for saving it)
  complete() {
    if (!this.plan) return;
    const now = performance.now();
    if (now - this.t0 < this.dur) this.t0 = now - this.dur;
    this.draw(1, now, 0);
  }

  layout(force = false) {
    if (!this.plan) return;
    const r = this.frame.getBoundingClientRect();
    const w = Math.max(200, Math.floor(r.width)), h = Math.max(240, Math.floor(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = `${w}x${h}@${dpr}|${this.plan.seed}`;
    if (size === this.size && !force) return;
    this.size = size;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.petalCv.width = Math.round(w * dpr);
    this.petalCv.height = Math.round(h * dpr);
    this.petalCv.style.width = `${w}px`;
    this.petalCv.style.height = `${h}px`;
    this.pctx.clearRect(0, 0, this.petalCv.width, this.petalCv.height);
    if (this.plan.style === 'glyph') {
      if (!this.glyph) {
        this.glyph = makeGlyphRenderer(this.glyphCv);
        document.fonts?.load('700 12px "JetBrains Mono"').then(() => { this.glyph.atlasDirty = true; }).catch(() => {});
      }
      this.glyph.setGlyphs(glyphCharset(this.her || ''));
      this.glyph.resize(w, h, dpr, w < 520 ? 4.4 : 5.2);
      this.view = fitView(this.glyph.cols, this.glyph.rows, this.scene, 0.06);
      this.cache = null;
    } else {
      if (!this.silk) this.silk = new SilkRenderer(this.silkCv, this.glowCv);
      this.silk.resize(w, h, dpr);
      this.silk.prepare(this.scene, fitView(this.silk.w, this.silk.h, this.scene, 0.07), w < 520 ? 0.85 : 1);
      this.done = false;
    }
  }

  loop(now) {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const p = clamp((now - this.t0) / this.dur);
    this.draw(p, now, dt);
    this.typer.show(p / 0.86);
    this.onProgress?.(p);
    if (p >= 1 && !this.restTimer && !this.code.classList.contains('rest')) {
      this.restTimer = setTimeout(() => { this.code.classList.add('rest'); }, 3800);
    }
    if (p >= 1 && !this.petals && this.done) this.stop(); // nothing moves any more
  }

  draw(p, now, dt) {
    if (this.plan.style === 'glyph') this.drawGlyph(p, now / 1000, dt);
    else this.drawSilk(p, now, dt);
  }

  drawGlyph(p, t, dt) {
    const g = this.glyph, ctx = g.sctx;
    ctx.clearRect(0, 0, g.cols, g.rows);
    if (p < 1 || !this.cache) {
      paintScene(ctx, this.scene, p, this.view, { detail: 10 });
      if (p >= 1) {
        const c = document.createElement('canvas');
        c.width = g.cols;
        c.height = g.rows;
        c.getContext('2d').drawImage(g.scene, 0, 0);
        this.cache = c;
      }
    } else ctx.drawImage(this.cache, 0, 0);
    if (this.petals) {
      this.petals.step(dt);
      this.petals.drawCells(ctx, g.cols, g.rows, smooth(clamp(p * 2)));
    }
    g.draw(t, 1);
    if (p >= 1) this.done = true;
  }

  drawSilk(p, now, dt) {
    const s = this.silk;
    if (!this.done) {
      s.drawTo(p);
      if (!this.lastGlow || now - this.lastGlow > 450) { s.glowNow(); this.lastGlow = now; }
      if (p >= 1) { s.finish(); this.done = true; }
    }
    if (this.petals) {
      const c = this.pctx;
      c.clearRect(0, 0, this.petalCv.width, this.petalCv.height);
      this.petals.step(dt);
      this.petals.drawSoft(c, this.petalCv.width, this.petalCv.height, this.dpr, smooth(clamp(p * 1.4)));
    }
  }

  // the canvases that make the picture, bottom first (for saving it)
  layers() {
    if (!this.plan) return [];
    return this.plan.style === 'glyph' ? [this.glyphCv] : [this.glowCv, this.silkCv, this.petalCv];
  }

  dispose() {
    this.stop();
    clearTimeout(this.restTimer);
    document.removeEventListener('visibilitychange', this.onVis);
  }
}

// A still picture of a plan on a canvas (black behind it): gallery thumbnails.
export function paintPlan(cv, plan, her = '', { cell = 6, density = 0.35 } = {}) {
  const scene = compose(plan);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, cv.width, cv.height);
  if (plan.style === 'silk') silkStill(ctx, scene, fitView(cv.width, cv.height, scene, 0.07), 1, density);
  else glyphStill(ctx, scene, cv.width, cv.height, cell, glyphCharset(her || ''), plan.seed);
}
