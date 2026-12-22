// Paints a composed scene (at bloom progress p) into a 2D canvas.
// The glyph renderer turns this small painting into a mosaic of code
// characters; the garden uses it for thumbnails.

import { headGeometry, css, mulc, mixc, clamp, lerp, smooth, easeOut, easeOutBack, easeInOut } from './flora.js';
import { WORLD_H } from './arrange.js';

export function viewFor(w, h, pad = 0.03) {
  const s = Math.min(w / 1, h / WORLD_H) * (1 - pad * 2);
  return { s, ox: (w - s) / 2, oy: (h - WORLD_H * s) / 2 };
}

// The area the fully bloomed scene covers. Stems may run off the bottom of
// the frame, but only so far, so the flowers stay large.
export function sceneBounds(scene) {
  if (scene.bounds) return scene.bounds;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  };
  const addPts = (pts, step = 2) => { for (let i = 0; i < pts.length; i += step) add(pts[i], pts[i + 1]); };
  const stems = [];
  for (const it of scene.items) {
    switch (it.k) {
      case 'poly': case 'leaf': addPts(it.pts); break;
      case 'dots': addPts(it.list, 3); break;
      case 'spike': addPts(it.pts); addPts(it.florets, 4); break;
      case 'stem': stems.push(it.pts); break;
      case 'head':
        for (const pr of headGeometry(it.head, 1, 1, 6)) if (pr.pts) addPts(pr.pts);
        break;
      default: break;
    }
  }
  if (!Number.isFinite(x0)) { x0 = 0; y0 = 0; x1 = 1; y1 = WORLD_H; }
  const cap = y1 + (y1 - y0) * 0.45;
  for (const pts of stems) for (let i = 0; i < pts.length; i += 2) add(pts[i], Math.min(pts[i + 1], cap));
  scene.bounds = { x0, y0, x1, y1 };
  return scene.bounds;
}

// Fit the scene into a w×h canvas, centred, with some breathing room.
export function fitView(w, h, scene, pad = 0.07, maxZoom = 2.4) {
  const b = sceneBounds(scene);
  const bw = Math.max(0.05, b.x1 - b.x0), bh = Math.max(0.05, b.y1 - b.y0);
  const base = viewFor(w, h, 0.03).s;
  const s = Math.min((w * (1 - 2 * pad)) / bw, (h * (1 - 2 * pad)) / bh, base * maxZoom);
  return { s, ox: w / 2 - ((b.x0 + b.x1) / 2) * s, oy: h * 0.5 - ((b.y0 + b.y1) / 2) * s };
}

function path(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

function linear(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, css(c));
  return g;
}

export function paintScene(ctx, scene, p, view, opts = {}) {
  const detail = opts.detail || 10;
  ctx.save();
  ctx.setTransform(view.s, 0, 0, view.s, view.ox, view.oy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const px = 1 / view.s;
  for (const it of scene.items) {
    const lp = clamp((p - it.t0) / Math.max(1e-6, it.t1 - it.t0));
    if (lp <= 0) continue;
    switch (it.k) {
      case 'poly': drawPoly(ctx, it, lp, px); break;
      case 'leaf': drawLeaf(ctx, it, lp, px); break;
      case 'stem': drawStem(ctx, it, lp, px); break;
      case 'head': drawHead(ctx, it, lp, px, detail); break;
      case 'dots': drawDots(ctx, it, lp, px); break;
      case 'spike': drawSpike(ctx, it, lp, px); break;
      default: break;
    }
  }
  ctx.restore();
}

function withAnim(ctx, it, lp, fn) {
  ctx.save();
  const a = smooth(clamp(lp * 1.6));
  ctx.globalAlpha = a * (it.alpha ?? 1);
  if (it.anim === 'rise') {
    ctx.translate(0, (1 - easeOut(lp)) * 0.05);
  } else if (it.anim === 'scale' && it.origin) {
    const s = Math.max(0.001, easeOutBack(lp));
    ctx.translate(it.origin[0], it.origin[1]);
    ctx.scale(s, s);
    ctx.translate(-it.origin[0], -it.origin[1]);
  }
  fn();
  ctx.restore();
}

function drawPoly(ctx, it, lp, px) {
  withAnim(ctx, it, lp, () => {
    path(ctx, it.pts);
    const g = it.grad;
    ctx.fillStyle = g ? linear(ctx, g[0], g[1], g[2], g[3], g[4]) : css(it.color || [200, 200, 200]);
    ctx.fill();
    if (it.veins) {
      const v = it.veins;
      ctx.save();
      path(ctx, it.pts);
      ctx.clip();
      ctx.strokeStyle = css(v.color, 0.55);
      ctx.lineWidth = 0.8 * px;
      for (let i = 0; i < v.n; i++) {
        const a = (i / v.n) * Math.PI * 2 + 0.1;
        ctx.beginPath();
        ctx.moveTo(v.cx, v.cy);
        ctx.lineTo(v.cx + Math.cos(a) * v.rx, v.cy + Math.sin(a) * v.ry);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (it.stroke) {
      ctx.strokeStyle = css(it.stroke[0], it.stroke[2] ?? 0.8);
      ctx.lineWidth = it.stroke[1] * px;
      path(ctx, it.pts);
      ctx.stroke();
    }
  });
}

function drawLeaf(ctx, it, lp, px) {
  ctx.save();
  const s = Math.max(0.001, easeOutBack(lp));
  const o = it.origin || it.base;
  ctx.translate(o[0], o[1]);
  ctx.scale(s, s);
  ctx.translate(-o[0], -o[1]);
  ctx.globalAlpha = smooth(clamp(lp * 2));
  path(ctx, it.pts);
  ctx.fillStyle = linear(ctx, it.base[0], it.base[1], it.tip[0], it.tip[1], [[0, it.c0], [1, it.c1]]);
  ctx.fill();
  if (it.edge) {
    ctx.strokeStyle = css(it.edge, 0.6);
    ctx.lineWidth = 0.8 * px;
    ctx.stroke();
  }
  if (it.vein && it.spine) {
    ctx.strokeStyle = css(it.vein, 0.55);
    ctx.lineWidth = 0.7 * px;
    ctx.beginPath();
    const sp = it.spine;
    ctx.moveTo(sp[0][0], sp[0][1]);
    for (let i = 1; i < sp.length - 1; i++) ctx.lineTo(sp[i][0], sp[i][1]);
    ctx.stroke();
  }
  ctx.restore();
}

function polyPrefix(pts, f) {
  // first fraction f of a polyline (by point count)
  const n = pts.length / 2;
  const x = f * (n - 1);
  const i = Math.floor(x), fr = x - i;
  const out = pts.slice(0, (i + 1) * 2);
  if (i < n - 1 && fr > 0) out.push(lerp(pts[2 * i], pts[2 * i + 2], fr), lerp(pts[2 * i + 1], pts[2 * i + 3], fr));
  return out;
}

function strokeLine(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
}

function drawStem(ctx, it, lp, px) {
  const pts = polyPrefix(it.pts, easeInOut(lp));
  if (pts.length < 4) return;
  if (it.ws) {
    // tapering branch: segment by segment
    const n = pts.length / 2;
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = css(pass ? it.c1 : it.c0, pass ? 0.9 : 1);
      for (let i = 0; i < n - 1; i++) {
        const w = it.ws[Math.min(i, it.ws.length - 1)];
        ctx.lineWidth = Math.max(px, pass ? w * 0.4 : w);
        const ox = pass ? -w * 0.18 : 0;
        ctx.beginPath();
        ctx.moveTo(pts[2 * i] + ox, pts[2 * i + 1] + ox);
        ctx.lineTo(pts[2 * i + 2] + ox, pts[2 * i + 3] + ox);
        ctx.stroke();
      }
    }
    return;
  }
  ctx.strokeStyle = css(it.c0);
  ctx.lineWidth = Math.max(px, it.w);
  strokeLine(ctx, pts);
  ctx.strokeStyle = css(it.c1, 0.85);
  ctx.lineWidth = Math.max(px * 0.6, it.w * 0.38);
  ctx.save();
  ctx.translate(-it.w * 0.18, 0);
  strokeLine(ctx, pts);
  ctx.restore();
}

function drawDots(ctx, it, lp, px) {
  const list = it.list;
  const n = list.length / 3;
  const shown = Math.ceil(n * smooth(lp));
  for (let i = 0; i < shown; i++) {
    const x = list[3 * i], y = list[3 * i + 1], r = Math.max(px * 0.6, list[3 * i + 2]);
    ctx.fillStyle = css(i % 3 === 0 && it.shade ? it.shade : it.color);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSpike(ctx, it, lp, px) {
  const stemP = clamp(lp * 1.6);
  const pts = polyPrefix(it.pts, easeInOut(stemP));
  if (pts.length >= 4) {
    ctx.strokeStyle = css(it.c0);
    ctx.lineWidth = Math.max(px, it.w);
    strokeLine(ctx, pts);
  }
  const fl = it.florets;
  const n = fl.length / 4;
  const shown = Math.floor(n * clamp((lp - 0.3) / 0.7));
  for (let i = 0; i < shown; i++) {
    const c = it.cols[fl[4 * i + 3]];
    ctx.fillStyle = css(c);
    ctx.beginPath();
    ctx.ellipse(fl[4 * i], fl[4 * i + 1], Math.max(px * 0.6, fl[4 * i + 2]), Math.max(px * 0.6, fl[4 * i + 2] * 1.25), 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHead(ctx, it, lp, px, detail) {
  const g = clamp(lp * 1.35);
  const open = easeInOut(clamp((lp - 0.1) / 0.9));
  const scaleK = lerp(0.3, 1, easeOutBack(g));
  const prims = headGeometry(it.head, open, scaleK, detail);
  ctx.save();
  ctx.globalAlpha = smooth(clamp(lp * 3));
  for (const pr of prims) {
    switch (pr.k) {
      case 'petal': drawPetal(ctx, pr, px); break;
      case 'disc': drawDisc(ctx, pr, px); break;
      case 'stamen': {
        ctx.strokeStyle = css(pr.color);
        ctx.lineWidth = Math.max(px * 0.7, pr.w);
        strokeLine(ctx, pr.pts);
        if (pr.endR > 0) {
          ctx.fillStyle = css(pr.endColor);
          ctx.beginPath();
          ctx.arc(pr.end[0], pr.end[1], Math.max(px * 0.7, pr.endR), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'dots': {
        ctx.fillStyle = css(pr.color);
        const l = pr.list;
        for (let i = 0; i < l.length; i += 3) {
          ctx.beginPath();
          ctx.arc(l[i], l[i + 1], Math.max(px * 0.5, l[i + 2]), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      default: break;
    }
  }
  ctx.restore();
}

function drawPetal(ctx, pr, px) {
  const k = pr.shade;
  path(ctx, pr.pts);
  ctx.fillStyle = linear(ctx, pr.base[0], pr.base[1], pr.tip[0], pr.tip[1], [
    [0, mulc(pr.c0, k)],
    [0.42, mulc(pr.c1, k)],
    [1, mulc(pr.c2, k)],
  ]);
  ctx.fill();
  // outer petals get a dark edge; inner rims catch the light instead
  if (pr.li) {
    ctx.strokeStyle = css(mixc(pr.c2, [255, 240, 235], 0.15), 0.42 / (1 + pr.li * 0.25));
    ctx.lineWidth = 1.1 * px;
  } else {
    ctx.strokeStyle = css(pr.edge, 0.5);
    ctx.lineWidth = 0.75 * px;
  }
  ctx.stroke();
  if (pr.vein) {
    ctx.strokeStyle = css(pr.vein, 0.55);
    ctx.lineWidth = 0.8 * px;
    ctx.beginPath();
    ctx.moveTo(pr.base[0], pr.base[1]);
    ctx.lineTo(pr.mid[0], pr.mid[1]);
    ctx.stroke();
  }
  if (pr.spot) {
    ctx.fillStyle = css(pr.spot, 0.85);
    const bx = pr.base[0], by = pr.base[1];
    const dx = pr.tip[0] - bx, dy = pr.tip[1] - by;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    for (let j = 0; j < 9; j++) {
      const t = 0.12 + ((j * 0.137 + pr.seed) % 0.42);
      const side = Math.sin(j * 2.3 + pr.seed * 3) * pr.w * 0.45 * (1 - t);
      ctx.beginPath();
      ctx.arc(bx + dx * t + nx * side, by + dy * t + ny * side, Math.max(px * 0.5, pr.w * 0.06), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawDisc(ctx, pr, px) {
  path(ctx, pr.pts);
  const g = ctx.createRadialGradient(pr.cen[0], pr.cen[1], 0, pr.cen[0], pr.cen[1], pr.r * 1.05);
  g.addColorStop(0, css(pr.cIn));
  g.addColorStop(0.7, css(pr.cOut));
  g.addColorStop(1, css(pr.rim));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = css(mixc(pr.rim, [0, 0, 0], 0.4), 0.6);
  ctx.lineWidth = 0.7 * px;
  ctx.stroke();
  if (pr.seeds) {
    ctx.fillStyle = css(pr.seed, 0.9);
    const s = pr.seeds;
    for (let i = 0; i < s.length; i += 3) {
      const r = Math.max(px * 0.45, s[i + 2]);
      ctx.fillRect(s[i] - r, s[i + 1] - r, r * 2, r * 2);
    }
  }
}
