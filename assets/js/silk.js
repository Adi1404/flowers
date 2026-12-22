// The "silk" look: each petal is embroidered in light. Hundreds of fine
// translucent threads fan out from its base, its rim is edged with short
// glowing fibres, and a soft bloom sits under everything. Threads are made
// once, each with a moment on the bloom timeline, then stitched in order, a
// few hundred per frame.

import { headGeometry, css, mulc, mixc, clamp, polyArea } from './flora.js';
import { makeRng } from './rng.js';

const MAX_STROKES = 60000;
const WHITE = [255, 255, 255];
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const brighter = (a, b) => (lum(a) >= lum(b) ? a : b);
const A = a => Math.round(a * 1000) / 1000;

export class SilkRenderer {
  constructor(canvas, glowCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.glow = glowCanvas;
    this.gctx = glowCanvas.getContext('2d');
    this.strokes = [];
    this.drawn = 0;
    this.small = [document.createElement('canvas'), document.createElement('canvas')];
  }

  resize(cssW, cssH, dpr) {
    this.k = Math.min(dpr || 1, 2);
    for (const cv of [this.canvas, this.glow]) {
      cv.width = Math.round(cssW * this.k);
      cv.height = Math.round(cssH * this.k);
      cv.style.width = `${cssW}px`;
      cv.style.height = `${cssH}px`;
    }
    this.w = this.canvas.width;
    this.h = this.canvas.height;
  }

  prepare(scene, view, density = 1) {
    this.strokes = buildStrokes(scene, view, this.k, density);
    this.reset();
  }

  reset() {
    this.drawn = 0;
    this.ctx.clearRect(0, 0, this.w, this.h);
    this.gctx.clearRect(0, 0, this.w, this.h);
  }

  get done() { return this.drawn >= this.strokes.length; }

  // Stitch every thread whose moment is at or before p (0..1).
  drawTo(p) {
    const S = this.strokes;
    const from = this.drawn;
    if (from >= S.length || S[from].t > p) return false;
    let j = from;
    while (j < S.length && S[j].t <= p) j++;
    stitch(this.ctx, S, from, j);
    this.drawn = j;
    return true;
  }

  finish() {
    if (!this.done) {
      stitch(this.ctx, this.strokes, this.drawn, this.strokes.length);
      this.drawn = this.strokes.length;
    }
    this.glowNow();
  }

  glowNow() {
    this.gctx.clearRect(0, 0, this.w, this.h);
    bloom(this.canvas, this.gctx, this.w, this.h, this.small);
  }
}

// Draw a whole scene at once (garden thumbnails, the postcard).
export function silkStill(ctx, scene, view, k = 1, density = 0.4) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const off = document.createElement('canvas');
  off.width = w; off.height = h;
  const S = buildStrokes(scene, view, k, density);
  stitch(off.getContext('2d'), S, 0, S.length);
  ctx.save();
  bloom(off, ctx, w, h, [document.createElement('canvas'), document.createElement('canvas')]);
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(off, 0, 0);
  ctx.restore();
}

function stitch(ctx, S, from, to) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let mode = '';
  for (let i = from; i < to; i++) {
    const s = S[i];
    if (s.m !== mode) { mode = s.m; ctx.globalCompositeOperation = mode; }
    ctx.strokeStyle = s.c;
    ctx.lineWidth = s.w;
    ctx.beginPath();
    const p = s.p;
    ctx.moveTo(p[0], p[1]);
    if (s.q) ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]);
    else for (let j = 2; j < p.length; j += 2) ctx.lineTo(p[j], p[j + 1]);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

// Soft bloom: shrink the drawing, then blow it back up (smoothing blurs it).
function bloom(src, g, w, h, small) {
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.globalCompositeOperation = 'lighter';
  [[3, 0.6], [5, 0.55]].forEach(([shift, alpha], i) => {
    const sm = small[i];
    const sw = Math.max(1, w >> shift), sh = Math.max(1, h >> shift);
    if (sm.width !== sw || sm.height !== sh) { sm.width = sw; sm.height = sh; }
    const sc = sm.getContext('2d');
    sc.clearRect(0, 0, sw, sh);
    sc.imageSmoothingEnabled = true;
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(src, 0, 0, sw, sh);
    g.globalAlpha = alpha;
    g.drawImage(sm, 0, 0, w, h);
  });
  g.restore();
}

// ---------- making the threads ----------

function buildStrokes(scene, view, k, density) {
  const rng = makeRng(`${scene.plan.seed}|silk`);
  const all = [];
  const X = x => view.ox + x * view.s;
  const Y = y => view.oy + y * view.s;
  const C = { rng, X, Y, s: view.s, k, density };

  for (const it of scene.items) {
    const S = [];
    switch (it.k) {
      case 'stem': stemStrokes(S, it, C); break;
      case 'leaf': leafStrokes(S, it, C); break;
      case 'dots': dotStrokes(S, it.list, it.color, C); break;
      case 'spike': spikeStrokes(S, it, C); break;
      case 'poly': polyStrokes(S, it, C); break;
      case 'head': {
        // back petals are stitched first, so the front ones lie on top
        const prims = headGeometry(it.head, 1, 1, 18);
        const np = prims.length;
        prims.forEach((pr, i) => {
          const ta = np > 1 ? (i / (np - 1)) * 0.55 : 0, tb = ta + 0.45;
          if (pr.k === 'petal') petalStrokes(S, pr, C, ta, tb);
          else if (pr.k === 'disc') discStrokes(S, pr, C);
          else if (pr.k === 'stamen') stamenStrokes(S, pr, C);
          else if (pr.k === 'dots') dotStrokes(S, pr.list, pr.color, C, 0.75);
        });
        break;
      }
      default: break;
    }
    const t0 = it.t0 ?? 0, span = Math.max(0.01, (it.t1 ?? 1) - t0);
    for (const st of S) { st.t = t0 + span * st.t; all.push(st); }
  }

  let out = all;
  if (out.length > MAX_STROKES) {
    const keep = MAX_STROKES / out.length;
    out = out.filter(() => rng() < keep);
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

const Q = (m, c, w, x0, y0, cx, cy, x1, y1, t) => ({ m, c, w, q: true, p: [x0, y0, cx, cy, x1, y1], t });
const L = (m, c, w, p, t) => ({ m, c, w, q: false, p, t });

function toScreen(pts, X, Y) {
  const P = new Array(pts.length);
  for (let i = 0; i < pts.length; i += 2) { P[i] = X(pts[i]); P[i + 1] = Y(pts[i + 1]); }
  return P;
}

// Short fibres standing out from an outline, leaning outwards. An open
// outline (part of a rim) needs the orientation of the whole shape.
function fur(S, P, C, colour, step, lenRange, alphaRange, tRange, shade = 1, orientOf = null) {
  const { rng, k } = C;
  const n = P.length / 2;
  const open = !!orientOf;
  const orient = Math.sign(polyArea(orientOf || P)) || 1;
  for (let i = 0; i < (open ? n - 1 : n); i++) {
    const j = (i + 1) % n;
    const x0 = P[2 * i], y0 = P[2 * i + 1];
    const dx = P[2 * j] - x0, dy = P[2 * j + 1] - y0;
    const seg = Math.hypot(dx, dy);
    if (seg < 1e-6) continue;
    const ux = dx / seg, uy = dy / seg;
    const nx = uy * orient, ny = -ux * orient;
    const cnt = Math.floor(seg / step + rng());
    for (let e = 0; e < cnt; e++) {
      const d = rng() * seg;
      const px = x0 + ux * d, py = y0 + uy * d;
      const len = rng.range(lenRange[0], lenRange[1]) * k;
      const a = rng.range(-0.55, 0.55), ca = Math.cos(a), sa = Math.sin(a);
      const fx = nx * ca - ny * sa, fy = nx * sa + ny * ca;
      S.push(Q('lighter', css(colour, A(rng.range(alphaRange[0], alphaRange[1]) * shade)), rng.range(0.35, 0.75) * k,
        px - fx * len * 0.35, py - fy * len * 0.35,
        px + fx * len * 0.15 + uy * 0.6, py + fy * len * 0.15 - ux * 0.6,
        px + fx * len * 0.65, py + fy * len * 0.65,
        rng.range(tRange[0], tRange[1])));
    }
  }
}

function petalStrokes(S, pr, C, ta = 0, tb = 1) {
  const { rng, X, Y, s, k, density } = C;
  const P = toScreen(pr.pts, X, Y);
  const n = P.length / 2;
  const N = n / 2 - 1;
  const bx = X(pr.base[0]), by = Y(pr.base[1]);
  const tx = X(pr.tip[0]), ty = Y(pr.tip[1]);
  const mx = X(pr.mid[0]), my = Y(pr.mid[1]);
  const ax = tx - bx, ay = ty - by;
  const L2 = ax * ax + ay * ay || 1;
  const area = Math.abs(polyArea(P));
  const sh = pr.shade;
  const c0 = mulc(pr.c0, sh), c1 = mulc(pr.c1, sh), c2 = mulc(pr.c2, sh);
  const wpx = Math.max(1, pr.w * s);
  const across = (i, v) => {
    const r = 2 * N + 1 - i;
    return [P[2 * i] + (P[2 * r] - P[2 * i]) * v, P[2 * i + 1] + (P[2 * r + 1] - P[2 * i + 1]) * v];
  };

  // the body: threads that follow the petal's own curve from base to rim,
  // in three lengths of colour (base, middle, tip)
  const cnt = Math.round(clamp((area / (k * k)) * 0.07 * density, 18, 260));
  const cuts = [0, Math.round(N * 0.42), Math.round(N * 0.75), N];
  const cols = [mixc(c0, c1, 0.5), mixc(c1, c2, 0.35), mixc(c1, c2, 0.85)];
  for (let i = 0; i < cnt; i++) {
    const v0 = rng.range(0.02, 0.98), v1 = clamp(v0 + rng.range(-0.08, 0.08), 0.01, 0.99);
    const end = N - (rng.chance(0.35) ? rng.int(1, Math.max(1, Math.round(N * 0.3))) : 0);
    const a = rng.chance(0.25) ? rng.int(1, 3) : 0;
    const alpha = A(rng.range(0.07, 0.16));
    const lw = rng.range(0.45, 1.0) * k;
    const lag = rng.range(0, 0.35);
    for (let c = 0; c < 3; c++) {
      const i0 = Math.max(a, cuts[c]), i1 = Math.min(end, cuts[c + 1]);
      if (i1 - i0 < 1) continue;
      const poly = [];
      for (let j = i0; j <= i1; j++) {
        const q = across(j, v0 + ((v1 - v0) * j) / N);
        poly.push(q[0], q[1]);
      }
      S.push(L('source-over', css(cols[c], alpha), lw, poly, ta + (tb - ta) * clamp(c * 0.2 + lag)));
    }
  }
  // a brighter midrib
  const rib = pr.vein || mixc(c1, c2, 0.6);
  for (let i = 0; i < 6; i++) {
    const f = rng.range(0.45, 0.85);
    S.push(Q('lighter', css(rib, 0.06), rng.range(0.7, 1.4) * k,
      bx, by, mx + rng.range(-2, 2) * k, my + rng.range(-2, 2) * k,
      bx + ax * f + rng.range(-0.12, 0.12) * wpx, by + ay * f + rng.range(-0.12, 0.12) * wpx, ta + (tb - ta) * rng.range(0.25, 0.85)));
  }
  // freckles (lilies)
  if (pr.spot) {
    const len = Math.sqrt(L2);
    const nx = -ay / len, ny = ax / len;
    for (let j = 0; j < 16; j++) {
      const t = rng.range(0.1, 0.5);
      const side = rng.range(-0.42, 0.42) * wpx * (1 - t);
      const x = bx + ax * t + nx * side, y = by + ay * t + ny * side;
      const r = rng.range(0.8, 1.6) * k;
      S.push(Q('source-over', css(pr.spot, A(rng.range(0.55, 0.85))), r * 1.6, x - r * 0.3, y, x, y + 0.1, x + r * 0.3, y, ta + (tb - ta) * rng.range(0.6, 1)));
    }
  }
  // the glowing rim: only the outer part of the outline, softer on inner
  // rings, shorter fibres on small petals
  const i0 = Math.ceil(N * 0.3);
  const rim = [];
  for (let i = i0; i <= 2 * N + 1 - i0; i++) rim.push(P[2 * i], P[2 * i + 1]);
  const inner = 1 / (1 + (pr.li || 0) * 0.9);
  const furC = mixc(brighter(pr.edge, pr.c2), WHITE, 0.4);
  const fk = clamp(wpx / (28 * k), 0.3, 1);
  fur(S, rim, C, furC, (1.8 * k) / (density * inner), [1 * fk, 3.8 * fk], [0.08, 0.26],
    [ta + (tb - ta) * 0.45, tb], clamp(sh, 0.45, 1.05) * inner, P);
}

function stemStrokes(S, it, C, tScale = 1) {
  const { rng, X, Y, s, k } = C;
  const P = toScreen(it.pts, X, Y);
  const n = P.length / 2;
  const wAt = i => (it.ws ? it.ws[Math.min(i, it.ws.length - 1)] : it.w) * s;
  const lines = Math.round(clamp((wAt(0) / k) * 2.4, 5, 24));
  const chunk = 3;
  for (let l = 0; l < lines; l++) {
    const off = rng() - 0.5;
    const col = css(mixc(it.c0, it.c1, rng()), A(rng.range(0.14, 0.28)));
    const lw = rng.range(0.5, 1.0) * k;
    const lag = rng.range(0, 0.15);
    for (let a = 0; a < n - 1; a += chunk) {
      const b = Math.min(n - 1, a + chunk);
      const poly = [];
      for (let i = a; i <= b; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
        const tx = P[2 * i1] - P[2 * i0], ty = P[2 * i1 + 1] - P[2 * i0 + 1];
        const m = Math.hypot(tx, ty) || 1;
        const w = wAt(i);
        poly.push(P[2 * i] - (ty / m) * off * w, P[2 * i + 1] + (tx / m) * off * w);
      }
      S.push(L('screen', col, lw, poly, clamp((a / (n - 1)) * 0.85 + lag) * tScale));
    }
  }
}

// Leaves and ribbons: long threads running lengthwise, like satin stitch.
function leafStrokes(S, it, C) {
  const { rng, X, Y, k, density } = C;
  const sp = it.spine;
  const N = sp.length - 1;
  const P = toScreen(it.pts, X, Y);
  const area = Math.abs(polyArea(P));
  const cnt = Math.round(clamp((area / (k * k)) * 0.05 * density, 14, 240));
  const across = (i, v) => {
    const r = 2 * N + 1 - i;
    return [P[2 * i] + (P[2 * r] - P[2 * i]) * v, P[2 * i + 1] + (P[2 * r + 1] - P[2 * i + 1]) * v];
  };
  for (let c = 0; c < cnt; c++) {
    const v0 = rng.range(0.04, 0.96), v1 = clamp(v0 + rng.range(-0.06, 0.06), 0.02, 0.98);
    const a = rng.int(0, Math.max(0, N - 3));
    const b = Math.min(N, a + rng.int(3, Math.max(3, Math.round(N * 0.75))));
    const poly = [];
    for (let i = a; i <= b; i++) {
      const q = across(i, v0 + ((v1 - v0) * (i - a)) / Math.max(1, b - a));
      poly.push(q[0], q[1]);
    }
    S.push(L('screen', css(mixc(it.c0, it.c1, (a + b) / (2 * N)), A(rng.range(0.08, 0.18))), rng.range(0.45, 0.9) * k,
      poly, clamp((a / N) * 0.75 + rng.range(0, 0.15))));
  }
  if (it.vein) {
    for (let l = 0; l < 3; l++) {
      for (let a = 0; a < N; a += 3) {
        const poly = [];
        for (let i = a; i <= Math.min(N - 1, a + 3); i++) poly.push(X(sp[i][0]) + rng.range(-0.5, 0.5), Y(sp[i][1]) + rng.range(-0.5, 0.5));
        if (poly.length >= 4) S.push(L('lighter', css(it.vein, 0.12), 0.7 * k, poly, (a / N) * 0.8));
      }
    }
  }
  fur(S, P, C, mixc(it.c1, WHITE, 0.25), (4.5 * k) / density, [0.8, 2.4], [0.05, 0.14], [0.5, 1]);
}

function discStrokes(S, pr, C) {
  const { rng, X, Y, s, k } = C;
  const cx = X(pr.cen[0]), cy = Y(pr.cen[1]);
  const P = toScreen(pr.pts, X, Y);
  const n = P.length / 2;
  const R = pr.r * s;
  const cnt = Math.round(clamp(((R * R) / (k * k)) * 0.6, 40, 700));
  for (let i = 0; i < cnt; i++) {
    const j = Math.floor(rng() * n);
    const f = rng.range(0.3, 1);
    const ex = cx + (P[2 * j] - cx) * f, ey = cy + (P[2 * j + 1] - cy) * f;
    S.push(Q('source-over', css(mixc(pr.cIn, pr.cOut, f), A(rng.range(0.12, 0.22))), rng.range(0.5, 1.1) * k,
      cx + rng.range(-1, 1) * k, cy + rng.range(-1, 1) * k, (cx + ex) / 2, (cy + ey) / 2, ex, ey, rng.range(0.35, 0.85)));
  }
  if (pr.seeds) {
    const sd = pr.seeds;
    for (let i = 0; i < sd.length; i += 3) {
      const x = X(sd[i]), y = Y(sd[i + 1]), r = Math.max(0.7 * k, sd[i + 2] * s);
      S.push(Q('lighter', css(pr.seed, 0.42), r * 1.5, x, y, x + 0.2, y, x + 0.4, y, 0.55 + 0.45 * (i / sd.length)));
    }
  }
  fur(S, P, C, mixc(pr.rim, WHITE, 0.15), 2.4 * k, [1, 3], [0.1, 0.24], [0.6, 1]);
}

function stamenStrokes(S, pr, C) {
  const { X, Y, s, k } = C;
  const P = toScreen(pr.pts, X, Y);
  const w = Math.max(0.7 * k, pr.w * s);
  S.push(L('lighter', css(pr.color, 0.16), w * 2.4, P, 0.7));
  S.push(L('lighter', css(mixc(pr.color, WHITE, 0.2), 0.5), w, P, 0.72));
  if (pr.endR > 0) {
    const x = X(pr.end[0]), y = Y(pr.end[1]), r = Math.max(1.2 * k, pr.endR * s);
    S.push(Q('lighter', css(pr.endColor, 0.85), r * 2, x - r * 0.3, y, x, y + 0.1, x + r * 0.3, y, 0.85));
    S.push(Q('lighter', css(mixc(pr.endColor, WHITE, 0.4), 0.2), r * 3.6, x, y, x + 0.1, y, x + 0.2, y, 0.9));
  }
}

function dotStrokes(S, list, colour, C, t0 = 0) {
  const { rng, X, Y, s, k } = C;
  const n = list.length / 3;
  for (let i = 0; i < list.length; i += 3) {
    const x = X(list[i]), y = Y(list[i + 1]), r = Math.max(0.8 * k, list[i + 2] * s);
    const t = t0 + (1 - t0) * (i / 3 / Math.max(1, n));
    S.push(Q('lighter', css(colour, A(rng.range(0.5, 0.8))), r * 1.8, x, y, x + 0.1, y, x + 0.2, y, t));
    S.push(Q('lighter', css(colour, 0.1), r * 4.2, x, y, x + 0.1, y, x + 0.2, y, t));
  }
}

function spikeStrokes(S, it, C) {
  const { rng, X, Y, s, k } = C;
  stemStrokes(S, { pts: it.pts, w: it.w, c0: it.c0, c1: it.c1 }, C, 0.55);
  const fl = it.florets;
  const n = fl.length / 4;
  for (let i = 0; i < fl.length; i += 4) {
    const x = X(fl[i]), y = Y(fl[i + 1]), r = Math.max(1, fl[i + 2] * s);
    const c = it.cols[fl[i + 3]];
    const t = 0.3 + 0.7 * (i / 4 / Math.max(1, n));
    S.push(Q('screen', css(c, 0.7), r * 1.6, x, y - r * 0.35, x + 0.2, y, x, y + r * 0.35, t));
    for (let j = 0; j < 3; j++) {
      const a = rng.range(0, Math.PI * 2), l = r * rng.range(0.8, 1.6);
      S.push(Q('lighter', css(mixc(c, WHITE, 0.45), 0.2), 0.5 * k, x, y, x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l, Math.min(1, t + 0.04)));
    }
  }
}

function polyStrokes(S, it, C) {
  const { rng, X, Y, k, density } = C;
  const P = toScreen(it.pts, X, Y);
  const n = P.length / 2;
  const area = Math.abs(polyArea(P));
  const fallback = it.color || [180, 160, 150];
  const stops = it.grad ? it.grad[4] : [[0, fallback], [1, fallback]];
  const first = stops[0][1], last = stops[stops.length - 1][1];
  const cnt = Math.round(clamp((area / (k * k)) * 0.08 * density, 16, 800));
  let cx = 0, cy = 0;
  for (let i = 0; i < n; i++) { cx += P[2 * i]; cy += P[2 * i + 1]; }
  cx /= n; cy /= n;
  const alphaK = it.alpha ?? 1;
  for (let i = 0; i < cnt; i++) {
    const j = Math.floor(rng() * n), f = rng.range(0.3, 1);
    const sx = cx + rng.range(-2, 2) * k, sy = cy + rng.range(-2, 2) * k;
    const ex = cx + (P[2 * j] - cx) * f, ey = cy + (P[2 * j + 1] - cy) * f;
    S.push(Q('screen', css(mixc(first, last, f), A(rng.range(0.05, 0.12) * alphaK)), rng.range(0.5, 1) * k,
      sx, sy, (sx + ex) / 2 + rng.range(-1.5, 1.5) * k, (sy + ey) / 2 + rng.range(-1.5, 1.5) * k, ex, ey, rng.range(0, 0.8)));
  }
  if (it.veins) {
    const v = it.veins;
    for (let i = 0; i < v.n; i++) {
      const a = (i / v.n) * Math.PI * 2 + 0.1;
      if (v.skip != null) {
        let d = Math.abs(a - v.skip);
        d = Math.min(d, Math.PI * 2 - d);
        if (d < 0.2) continue;
      }
      S.push(L('lighter', css(v.color, 0.14), 0.8 * k, [X(v.cx), Y(v.cy), X(v.cx + Math.cos(a) * v.rx * 0.97), Y(v.cy + Math.sin(a) * v.ry * 0.97)], rng.range(0.4, 0.9)));
    }
  }
  fur(S, P, C, mixc(brighter(first, last), WHITE, 0.25), 3 * k, [1, 3], [0.06, 0.15], [0.5, 1]);
}
