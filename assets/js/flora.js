// Flower geometry. A head is one or more rings of petals living in their own
// 3D space (z = the way the flower faces). Each frame we bend, open and cup the
// petals, then project them flat. Both renderers (glyph mosaic, silk threads)
// draw from the same projected shapes.

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);
export const easeOut = t => 1 - (1 - t) ** 3;
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

// ---------- colour ----------
const HEXC = new Map();
export function hex(h) {
  if (Array.isArray(h)) return h;
  let c = HEXC.get(h);
  if (!c) {
    c = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    HEXC.set(h, c);
  }
  return c;
}
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const ch = v => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
export const css = (c, a = 1) => `rgba(${ch(c[0])},${ch(c[1])},${ch(c[2])},${a})`;

// ---------- petal outlines: t in [0,1] base→tip, returns half-width 0..1 ----------
const RAW = {
  tulip: t => Math.pow(Math.sin(Math.PI * t), 0.62) * Math.pow(0.3 + 0.7 * t, 0.75),
  lance: t => Math.sin(Math.PI * Math.pow(t, 0.72)) * Math.pow(1 - t, 0.22),
  strap: t => Math.sqrt(clamp(t / 0.12)) * Math.sqrt(clamp(1 - Math.pow(clamp((t - 0.8) / 0.2), 2))),
  spoon: t => (t < 0.55
    ? Math.pow(Math.sin((Math.PI / 2) * (t / 0.55)), 0.85)
    : Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.55) / 0.45, 2)))),
  ovate: t => Math.pow(Math.sin(Math.PI * t), 0.72) * (1.15 - 0.5 * t),
  pointed: t => Math.pow(Math.sin(Math.PI * t), 0.85) * (1 - 0.4 * t),
  leaf: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.9),
  round: t => Math.sqrt(Math.max(0, Math.sin(Math.PI * t))),
  oval: t => Math.pow(Math.sin(Math.PI * t), 0.8),
};
export const PROFILE = {};
for (const [k, f] of Object.entries(RAW)) {
  let m = 0;
  for (let i = 0; i <= 200; i++) m = Math.max(m, f(i / 200));
  PROFILE[k] = t => f(t) / m;
}

const LIGHT = (() => {
  const v = [-0.4, -0.78, 0.48];
  const m = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / m, v[1] / m, v[2] / m];
})();

export function bezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}

export function polyArea(pts) {
  let s = 0;
  const n = pts.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) s += pts[2 * j] * pts[2 * i + 1] - pts[2 * i] * pts[2 * j + 1];
  return s / 2;
}

// ---------- heads ----------
// Random choices are made once here, so the head can be re-shaped every frame
// while it opens without flickering.
export function prepareHead(sp, o, rng) {
  const petals = [];
  sp.layers.forEach((ly, li) => {
    const ph = (ly.phase || 0) * DEG + rng.range(-0.2, 0.2);
    for (let k = 0; k < ly.n; k++) {
      petals.push({
        li, ly,
        th: ph + (k / ly.n) * TAU + rng.range(-1, 1) * (ly.jit ?? 0.09),
        lk: 1 + rng.range(-1, 1) * (ly.lj ?? 0.07),
        wk: 1 + rng.range(-1, 1) * 0.08,
        aj: rng.range(-1, 1) * (ly.aj ?? 5) * DEG,
        cj: rng.range(-1, 1) * 7 * DEG,
        rp: rng.range(0, TAU),
        rp2: rng.range(0, TAU),
        asym: rng.range(-0.07, 0.07),
        tone: rng.range(-0.05, 0.05),
      });
    }
  });
  let stam = null;
  const S = sp.stamens;
  if (S) {
    stam = [];
    for (let k = 0; k < S.n; k++) {
      stam.push({ th: (k / S.n) * TAU + rng.range(-0.3, 0.3), a: (S.a + rng.range(-8, 8)) * DEG, len: S.len * rng.range(0.85, 1.08), bend: rng.range(-0.3, 0.3) });
    }
    if (S.pistil) stam.push({ pistil: true, th: rng.range(0, TAU), a: (S.a + 14) * DEG, len: S.pistil.len, bend: rng.range(-0.2, 0.2) });
  }
  const col = sp.column ? { th: rng.range(0, TAU), a: sp.column.a * DEG, len: sp.column.len * rng.range(0.92, 1.05), bend: rng.range(0.15, 0.35) } : null;
  return {
    sp, pal: o.pal,
    x: o.x, y: o.y, size: o.size, tilt: o.tilt, rot: o.rot,
    openMax: o.openMax ?? 1,
    petals, stam, col,
    seedRot: rng.range(0, TAU),
  };
}

// Where the stem meets the head (just behind its centre).
export function attachPoint(h, back = 0.12) {
  const st = Math.sin(h.tilt), cr = Math.cos(h.rot), sr = Math.sin(h.rot);
  const y1 = back * st;
  return [h.x - h.size * y1 * sr, h.y + h.size * y1 * cr];
}

// Returns drawable primitives, back to front.
export function headGeometry(h, open = 1, scaleK = 1, N = 12) {
  const sp = h.sp, pal = h.pal;
  const size = h.size * scaleK;
  const ct = Math.cos(h.tilt), st = Math.sin(h.tilt);
  const cr = Math.cos(h.rot), sr = Math.sin(h.rot);
  const hx = h.x, hy = h.y;
  const eo = easeOut(clamp(open) * h.openMax);
  const bias = Math.max(0, ct) * 0.2;
  const out = [];
  const P = (X, Y, Z) => {
    const y1 = Y * ct - Z * st;
    return [hx + size * (X * cr - y1 * sr), hy + size * (X * sr + y1 * cr), Y * st + Z * ct];
  };

  const AR = new Float64Array(N + 1), AZ = new Float64Array(N + 1), AA = new Float64Array(N + 1);

  for (const pt of h.petals) {
    const ly = pt.ly;
    const prof = PROFILE[ly.prof] || PROFILE.oval;
    const grow = lerp(0.52, 1, eo);
    const u0base = ly.u0 || 0;
    const u0 = u0base * lerp(0.7, 1, eo);
    const span = (ly.L - u0base) * pt.lk * grow;
    const W = ly.W * pt.wk * lerp(0.6, 1, eo);
    const a0 = lerp(sp.closedA, ly.a, eo) * DEG + pt.aj * eo;
    const curl = (ly.curl * DEG + pt.cj) * eo;
    const cup = (ly.cup ?? 0.3) * lerp(1.5, 1, eo);
    const ruf = (ly.ruffle || 0) * (0.3 + 0.7 * eo);
    const rf = ly.rf || 9;
    const notch = ly.notch || 0;
    const wrap = ly.wrap || 0; // 0: flat petal, 1: curved round the flower's axis
    const cT = Math.cos(pt.th), sT = Math.sin(pt.th);

    // walk the bending mid-line of the petal
    let r = u0 * Math.cos(a0), z = u0 * Math.sin(a0);
    const ds = span / N;
    for (let i = 0; i <= N; i++) {
      const a = a0 + curl * (i / N);
      AR[i] = r; AZ[i] = z; AA[i] = a;
      r += Math.cos(a) * ds;
      z += Math.sin(a) * ds;
    }

    const left = [], right = [];
    const push = (arr, i, t, v) => {
      const a = AA[i], ca = Math.cos(a), sa = Math.sin(a);
      const lift = cup * (v * v) / Math.max(W, 1e-4) + (ruf ? ruf * W * 0.3 * Math.sin(t * rf * 1.7 + pt.rp) * t * t : 0);
      const nb = notch ? notch * span * Math.exp(-((v / (0.3 * W + 1e-4)) ** 2)) * smooth(clamp((t - 0.7) / 0.3)) : 0;
      const R = AR[i] - nb * ca - lift * sa;
      const Z = AZ[i] - nb * sa + lift * ca;
      let X = R * cT - v * sT, Y = R * sT + v * cT;
      if (wrap) {
        const phi = v / Math.max(R, 0.06);
        X += (R * Math.cos(pt.th + phi) - X) * wrap;
        Y += (R * Math.sin(pt.th + phi) - Y) * wrap;
      }
      const y1 = Y * ct - Z * st;
      arr.push(hx + size * (X * cr - y1 * sr), hy + size * (X * sr + y1 * cr));
    };
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const w = W * prof(t);
      const wl = w * (1 + pt.asym) * (ruf ? 1 + ruf * Math.sin(t * rf * Math.PI + pt.rp) * t * t : 1);
      const wr = w * (1 - pt.asym) * (ruf ? 1 + ruf * Math.sin(t * rf * Math.PI + pt.rp2) * t * t : 1);
      push(left, i, t, wl);
      push(right, i, t, -wr);
    }
    const pts = left;
    for (let i = right.length - 2; i >= 0; i -= 2) pts.push(right[i], right[i + 1]);

    const at = i => P(AR[i] * cT, AR[i] * sT, AZ[i]);
    const base = at(0), tip = at(N), mid = at(N >> 1);

    // light the petal by its normal at the middle
    const am = AA[N >> 1];
    const nX = -Math.sin(am) * cT, nY = -Math.sin(am) * sT, nZ = Math.cos(am);
    const ny1 = nY * ct - nZ * st;
    let vx = nX * cr - ny1 * sr, vy = nX * sr + ny1 * cr, vz = nY * st + nZ * ct;
    const back = vz < 0;
    if (back) { vx = -vx; vy = -vy; vz = -vz; }
    const lam = Math.max(0, vx * LIGHT[0] + vy * LIGHT[1] + vz * LIGHT[2]);
    let k = (0.8 + 0.36 * lam) * (1 + pt.tone);
    if (back) k *= sp.backK ?? 0.85;
    if (sp.innerDark) k *= 1 - sp.innerDark * pt.li;

    out.push({
      k: 'petal', pts, base, tip, mid,
      depth: mid[2] + pt.li * bias,
      shade: k, w: W * size, seed: pt.rp, back, li: pt.li, nl: sp.layers.length,
      // inner rings are small and mostly "base", so lift their base colour
      c0: pt.li ? mixc(pal.base, pal.mid, Math.min(0.6, pt.li * 0.16)) : pal.base, c1: pal.mid, c2: pal.tip, edge: pal.edge,
      spot: sp.spots ? pal.spot : null, vein: pal.vein || null,
    });
  }

  if (sp.disc && eo > 0.02) {
    const d = sp.disc, dc = pal.disc;
    const rd = d.r * lerp(0.55, 1, eo), hz = d.h;
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU;
      const q = P(rd * Math.cos(a), rd * Math.sin(a), hz);
      pts.push(q[0], q[1]);
    }
    const cen = P(0, 0, hz + rd * 0.15);
    let seeds = null;
    if (d.seeds) {
      seeds = [];
      const n = Math.round(d.seeds * (0.4 + 0.6 * eo));
      for (let i = 1; i <= n; i++) {
        const rr = rd * 0.93 * Math.sqrt(i / n), a = i * 2.39996323 + h.seedRot;
        const q = P(rr * Math.cos(a), rr * Math.sin(a), hz + 0.02 * (1 - rr / rd));
        seeds.push(q[0], q[1], (0.3 + 0.7 * Math.sqrt(i / n)) * size * (d.seedR || 0.02));
      }
    }
    out.push({ k: 'disc', pts, cen, r: rd * size, depth: cen[2] + bias * sp.layers.length + 0.06, cIn: dc.cIn, cOut: dc.cOut, rim: dc.rim, seed: dc.seed, seeds });
  }

  if (h.stam && eo > 0.25) {
    const S = sp.stamens, g = smooth(clamp((eo - 0.25) / 0.75)), sc = pal.stamen;
    for (const s of h.stam) {
      const pl = [];
      let end = null;
      for (let i = 0; i <= 6; i++) {
        const t = i / 6, len = s.len * g * t, a = s.a - s.bend * t * t;
        const q = P(len * Math.cos(a) * Math.cos(s.th), len * Math.cos(a) * Math.sin(s.th), 0.04 + len * Math.sin(a));
        pl.push(q[0], q[1]);
        end = q;
      }
      out.push({
        k: 'stamen', pts: pl, w: (s.pistil ? 1.3 : 1) * (S.w || 0.012) * size,
        color: s.pistil ? sc.pc : sc.c, end,
        endR: (s.pistil ? 0.8 : 1) * (S.antherR || 0.045) * size * g,
        endColor: s.pistil ? sc.pt : sc.a,
        depth: 40 + end[2],
      });
    }
  }

  if (h.col && eo > 0.3) {
    const C = sp.column, g = smooth(clamp((eo - 0.3) / 0.7)), cc = pal.column, s = h.col;
    const pl = [];
    const pollen = [];
    let end = null;
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, len = s.len * g * t, a = s.a - s.bend * t * t;
      const q = P(len * Math.cos(a) * Math.cos(s.th), len * Math.cos(a) * Math.sin(s.th), 0.04 + len * Math.sin(a));
      pl.push(q[0], q[1]);
      end = q;
      if (t > 0.55 && t < 0.92) {
        for (let j = 0; j < 3; j++) {
          const ang = j * 2.1 + i;
          pollen.push(q[0] + Math.cos(ang) * size * 0.05, q[1] + Math.sin(ang) * size * 0.05, size * 0.022);
        }
      }
    }
    out.push({ k: 'stamen', pts: pl, w: C.w * size, color: cc.c, end, endR: size * 0.035 * g, endColor: cc.stigma, depth: 40 + end[2] });
    if (pollen.length) out.push({ k: 'dots', list: pollen, color: cc.pollen, depth: 41 + end[2] });
  }

  out.sort((a, b) => a.depth - b.depth);
  return out;
}

// ---------- leaves & ribbons (flat shapes along a curved spine) ----------
// ang is measured from straight up, clockwise positive.
export function leafShape(base, ang, L, W, bend, profName = 'leaf', o = {}) {
  const prof = PROFILE[profName] || PROFILE.leaf;
  const N = o.N || 14;
  const dx = Math.sin(ang), dy = -Math.cos(ang);
  const px = Math.cos(ang), py = Math.sin(ang);
  const spine = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    spine.push([base[0] + dx * L * t + px * bend * L * t * t, base[1] + dy * L * t + py * bend * L * t * t]);
  }
  const left = [], right = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = spine[Math.max(0, i - 1)], b = spine[Math.min(N, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    const nx = -ty, ny = tx;
    const w = W * prof(t) * (1 + (o.wave || 0) * Math.sin(t * 11 + (o.phase || 0)));
    const wl = w * (1 - (o.twist || 0) * t);
    left.push(spine[i][0] + nx * wl, spine[i][1] + ny * wl);
    right.push(spine[i][0] - nx * w, spine[i][1] - ny * w);
  }
  const pts = left.slice();
  for (let i = N; i >= 0; i--) pts.push(right[2 * i], right[2 * i + 1]);
  return { pts, base: spine[0], tip: spine[N], mid: spine[N >> 1], spine };
}
