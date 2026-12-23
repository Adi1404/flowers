// Compositions: how a day's flowers are arranged. The world is 1 wide, 1.4 tall.
// Every item carries a window [t0, t1] of the bloom timeline (0..1).

import { SPECIES } from './species.js';
import { prepareHead, attachPoint, leafShape, bezier, hex, mixc, mulc, lerp, clamp, TAU } from './flora.js';
import { makeRng } from './rng.js';

export const WORLD_H = 1.4;

const WRAPS = {
  kraft: { label: 'kraft paper', back0: '#8a6446', back1: '#553a27', backEdge: '#3b281b', tissue: '#ead0c8', tissue2: '#d6aaa6', a0: '#8c6445', a1: '#5f422d', b0: '#b88c62', b1: '#8a6343', fold: '#4f3524', edge: '#4a3223', ribbon: '#f2a6b7', ribbonShade: '#c3687f', ribbonLabel: 'satin pink' },
  cream: { label: 'cream paper', back0: '#e3d6c3', back1: '#a8957d', backEdge: '#7d6b56', tissue: '#f1c9cf', tissue2: '#e0a8b2', a0: '#d9c9b2', a1: '#a69279', b0: '#f1e6d6', b1: '#c9b79f', fold: '#8f7c64', edge: '#8a7761', ribbon: '#c83b5a', ribbonShade: '#8f2338', ribbonLabel: 'velvet red' },
  blush: { label: 'blush paper', back0: '#d9a1ab', back1: '#9c6670', backEdge: '#74464f', tissue: '#f6e6dc', tissue2: '#ead2c4', a0: '#cf8f9b', a1: '#9a5f6b', b0: '#ecbcc3', b1: '#c58d97', fold: '#7d4a54', edge: '#7a4852', ribbon: '#f7efe4', ribbonShade: '#cdbfae', ribbonLabel: 'ivory silk' },
  noir: { label: 'black paper', back0: '#2e2826', back1: '#141110', backEdge: '#000000', tissue: '#5a4a46', tissue2: '#3e3330', a0: '#2b2523', a1: '#121010', b0: '#3a3330', b1: '#1d1918', fold: '#000000', edge: '#0a0808', ribbon: '#d9b46c', ribbonShade: '#9c7a3c', ribbonLabel: 'gold' },
};

// In code-text the brightest colours turn to white, so paper is toned down
// there and the flowers stay the brightest thing. The ribbon keeps its colour.
const PAPER_KEYS = ['back0', 'back1', 'backEdge', 'a0', 'a1', 'b0', 'b1', 'fold', 'edge'];
const toHex = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
function pickWrap(c, key) {
  const W = { ...WRAPS[c.plan.special?.wrap && WRAPS[c.plan.special.wrap] ? c.plan.special.wrap : key] };
  if (c.plan.style === 'glyph') {
    for (const k of PAPER_KEYS) W[k] = toHex(mulc(hex(W[k]), 0.66));
    W.tissue = toHex(mulc(hex(W.tissue), 0.56));
    W.tissue2 = toHex(mulc(hex(W.tissue2), 0.56));
  }
  // a ribbon chosen in the studio
  const R = c.plan.ribbon;
  if (R?.color) { W.ribbon = R.color; W.ribbonShade = toHex(mulc(hex(R.color), 0.68)); W.ribbonLabel = String(R.label || 'silk').toLowerCase(); }
  return W;
}

export function resolvePal(sp, idx) {
  const n = sp.palettes.length;
  const p = sp.palettes[((idx % n) + n) % n];
  const r = { name: p.name };
  for (const key of ['base', 'mid', 'tip', 'edge', 'spot', 'vein']) if (p[key]) r[key] = hex(p[key]);
  if (sp.disc) {
    const d = { ...sp.disc, ...(p.disc || {}) };
    r.disc = { cIn: hex(d.cIn), cOut: hex(d.cOut), rim: hex(d.rim), seed: hex(d.seed || d.rim) };
  }
  if (sp.stamens) {
    const S = sp.stamens;
    r.stamen = {
      c: hex(p.filament || S.color), a: hex(p.anther || S.anther),
      pc: hex(p.pistil || S.pistil?.color || S.color), pt: hex(p.pistilTip || S.pistil?.tip || S.anther),
    };
  }
  if (sp.column) r.column = { c: hex(p.column || sp.column.color), pollen: hex(p.pollen || sp.column.pollen), stigma: hex(p.stigma || sp.column.stigma) };
  r.florets = p.florets ? p.florets.map(hex) : null;
  r.bud = p.bud ? hex(p.bud) : null;
  return r;
}

export function compose(plan) {
  const rng = makeRng(plan.seed);
  const sp = SPECIES[plan.species];
  const pal = resolvePal(sp, plan.paletteIndex);
  const c = { rng, sp, pal, plan, items: [], heads: [], focus: { x: 0.5, y: 0.45, rx: 0.2, ry: 0.15 }, info: { stems: 1 } };
  const comp = plan.composition;
  if (sp.view === 'spike') spikes(c, comp === 'wrapped');
  else if (comp === 'wrapped') wrapped(c);
  else if (comp === 'single') single(c);
  else if (comp === 'branch') branch(c);
  else loose(c);
  return { items: c.items, sp, pal, plan, heads: c.heads, focus: c.focus, info: c.info };
}

// ---------- shared pieces ----------

function tiltFor(sp, rng, off = 0.5) {
  if (sp.view === 'side') return rng.range(1.2, 1.5);
  if (sp.view === 'bowl') return rng.range(0.95, 1.3);
  return clamp(0.15 + off * 0.8 + rng.range(-0.12, 0.14), 0, 1.3);
}

function stemItem(bottom, top, st, rng, t0, t1, wK = 1) {
  const dx = top[0] - bottom[0], dy = top[1] - bottom[1];
  const b1 = [bottom[0] + dx * 0.1, bottom[1] + dy * 0.45];
  const b2 = [top[0] - dx * 0.12, top[1] - dy * 0.3];
  const pts = [];
  for (let i = 0; i <= 18; i++) {
    const q = bezier(bottom, b1, b2, top, i / 18);
    pts.push(q[0], q[1]);
  }
  return { k: 'stem', pts, w: st.w * wK * rng.range(0.85, 1.12), c0: hex(st.c0), c1: hex(st.c1), t0, t1 };
}

function crossedStem(bottom, X, top, st, rng, t0, t1) {
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    pts.push(lerp(bottom[0], X[0], t), lerp(bottom[1], X[1], t));
  }
  const dx = top[0] - X[0], dy = top[1] - X[1];
  const b1 = [X[0] + dx * 0.12, X[1] + dy * 0.35], b2 = [top[0] - dx * 0.08, top[1] - dy * 0.25];
  for (let i = 1; i <= 14; i++) {
    const q = bezier(X, b1, b2, top, i / 14);
    pts.push(q[0], q[1]);
  }
  return { k: 'stem', pts, w: st.w * rng.range(0.9, 1.1), c0: hex(st.c0), c1: hex(st.c1), t0, t1 };
}

function leafItem(shape, lf, t0, t1) {
  return { k: 'leaf', ...shape, c0: hex(lf.c0), c1: hex(lf.c1), edge: hex(lf.edge || lf.c0), vein: lf.vein ? hex(lf.vein) : null, t0, t1, origin: shape.base };
}

function headItem(h, t0, dur = 0.3) {
  return { k: 'head', head: h, t0, t1: Math.min(0.99, t0 + dur) };
}

function scatter(rng, C, rx, ry, K, minD) {
  const pts = [[C[0] + rng.range(-0.02, 0.02), C[1] - ry * 0.55]];
  let d = minD, tries = 0;
  while (pts.length < K && tries < 6000) {
    tries++;
    if (tries % 700 === 0) d *= 0.92;
    const a = rng.range(0, TAU), r = Math.sqrt(rng());
    const x = C[0] + Math.cos(a) * r * rx, y = C[1] + Math.sin(a) * r * ry;
    if (y > C[1] + ry * 0.5) continue;
    let ok = true;
    for (const p of pts) if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < d * d) { ok = false; break; }
    if (ok) pts.push([x, y]);
  }
  return pts;
}

// A loose bunch reads best as a fan: wide at the top, narrow lower down.
function scatterFan(rng, K, minD) {
  const pts = [];
  let d = minD, tries = 0;
  while (pts.length < K && tries < 6000) {
    tries++;
    if (tries % 600 === 0) d *= 0.9;
    const y = rng.range(0.2, 0.64);
    const half = 0.3 - (y - 0.2) * 0.38;
    const x = 0.5 + rng.range(-half, half);
    let ok = true;
    for (const p of pts) if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < d * d) { ok = false; break; }
    if (ok) pts.push([x, y]);
  }
  return pts;
}

function backPaper(C, rx, ry, T, W, rng) {
  const j = () => rng.range(-0.018, 0.018);
  const pts = [
    T[0] - 0.05, T[1] - 0.05,
    C[0] - rx * 1.15 + j(), C[1] + ry * 0.25 + j(),
    C[0] - rx * 0.95 + j(), C[1] - ry * 1.0 + j(),
    C[0] - rx * 0.4 + j(), C[1] - ry * 0.8 + j(),
    C[0] + rx * 0.05 + j(), C[1] - ry * 1.4 + j(),
    C[0] + rx * 0.55 + j(), C[1] - ry * 0.95 + j(),
    C[0] + rx * 1.12 + j(), C[1] - ry * 0.25 + j(),
    T[0] + 0.05, T[1] - 0.05,
  ];
  return { k: 'poly', pts, grad: [C[0], C[1] - ry * 1.4, T[0], T[1], [[0, hex(W.back0)], [1, hex(W.back1)]]], stroke: [hex(W.backEdge), 1, 0.7], t0: 0, t1: 0.14, anim: 'rise' };
}

function tissue(C, rx, ry, T, W, rng) {
  const out = [];
  for (const s of [-1, 1]) {
    const pts = [
      T[0] + s * 0.02, T[1] - 0.07,
      C[0] + s * rx * 1.08 + rng.range(-0.02, 0.02), C[1] - ry * 0.1 + rng.range(-0.02, 0.02),
      C[0] + s * rx * 0.82 + rng.range(-0.02, 0.02), C[1] - ry * 0.95 + rng.range(-0.03, 0.02),
      C[0] + s * rx * 0.35, C[1] - ry * 0.2,
    ];
    out.push({ k: 'poly', pts, grad: [C[0], C[1] - ry, T[0], T[1], [[0, hex(W.tissue)], [1, hex(W.tissue2)]]], stroke: [hex(W.tissue2), 0.8, 0.6], alpha: 0.92, t0: 0.05, t1: 0.18, anim: 'rise' });
  }
  return out;
}

function frontPaper(T, W, rng, sc = 1) {
  const top = T[1] - 0.11 * sc, bot = T[1] + 0.36 * sc, x = T[0];
  const A = {
    k: 'poly',
    pts: [x - 0.225 * sc, top + 0.015 * sc, x - 0.09 * sc, top + (-0.02 + rng.range(-0.01, 0.01)) * sc, x + 0.06 * sc, top + 0.03 * sc, x + 0.03 * sc, bot, x - 0.012 * sc, bot - 0.004],
    grad: [x, top, x, bot, [[0, hex(W.a0)], [1, hex(W.a1)]]], stroke: [hex(W.edge), 1, 0.8], t0: 0.06, t1: 0.2, anim: 'rise',
  };
  const B = {
    k: 'poly',
    pts: [x - 0.07 * sc, top + 0.04 * sc, x + 0.08 * sc, top + (-0.025 + rng.range(-0.01, 0.01)) * sc, x + 0.235 * sc, top + 0.01 * sc, x + 0.04 * sc, bot + 0.004, x + 0.004, bot - 0.012],
    grad: [x + 0.15 * sc, top, x - 0.02 * sc, bot, [[0, hex(W.b0)], [1, hex(W.b1)]]], stroke: [hex(W.fold), 1.3, 0.9], t0: 0.08, t1: 0.22, anim: 'rise',
  };
  return [A, B];
}

function ribbon(T, W, rng, sc = 1, t0 = 0.74, t1 = 0.9) {
  const B = [T[0] + 0.006, T[1] + 0.006];
  const c = hex(W.ribbon), sh = hex(W.ribbonShade);
  const hi = mixc(c, [255, 255, 255], 0.35);
  const items = [];
  for (const s of [-1, 1]) {
    const shape = leafShape(B, s * (2.75 + rng.range(-0.08, 0.08)), 0.17 * sc, 0.016 * sc, -s * 0.12, 'round', { N: 12, wave: 0.15, phase: rng.range(0, 6) });
    items.push({ k: 'leaf', ...shape, c0: sh, c1: c, edge: mulc(sh, 0.7), vein: null, t0, t1, origin: B });
  }
  for (const s of [-1, 1]) {
    const a = s * (1.25 + rng.range(-0.1, 0.1));
    const shape = leafShape(B, a, 0.1 * sc, 0.038 * sc, -s * 0.15, 'spoon', { N: 14 });
    items.push({ k: 'leaf', ...shape, c0: sh, c1: hi, edge: mulc(sh, 0.75), vein: null, t0, t1, origin: B });
    const inner = leafShape(B, a, 0.058 * sc, 0.016 * sc, 0, 'spoon', { N: 10 });
    items.push({ k: 'leaf', ...inner, c0: mulc(sh, 0.7), c1: sh, edge: null, vein: null, t0, t1, origin: B });
  }
  const knot = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    knot.push(B[0] + Math.cos(a) * 0.014 * sc, B[1] + Math.sin(a) * 0.012 * sc);
  }
  items.push({ k: 'poly', pts: knot, grad: [B[0] - 0.01, B[1] - 0.01, B[0] + 0.01, B[1] + 0.01, [[0, hi], [1, sh]]], stroke: [mulc(sh, 0.7), 0.8, 0.8], t0, t1, anim: 'scale', origin: B });
  return items;
}

function babysBreath(c, T, C, rx, ry) {
  const { rng } = c;
  const n = rng.int(3, 5);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + rng.range(-1.25, 1.25);
    const tip = [C[0] + Math.cos(a) * rx * rng.range(0.85, 1.15), C[1] + Math.sin(a) * ry * rng.range(0.9, 1.3)];
    c.items.push(stemItem([T[0], T[1] - 0.04], tip, { w: 0.0022, c0: '#6f8a5c', c1: '#9db487' }, rng, 0.42, 0.6));
    const list = [];
    const groups = rng.int(3, 5);
    for (let k = 0; k < groups; k++) {
      const cx = tip[0] + rng.range(-0.035, 0.035), cy = tip[1] + rng.range(-0.03, 0.02);
      const m = rng.int(5, 9);
      for (let j = 0; j < m; j++) list.push(cx + rng.gauss() * 0.009, cy + rng.gauss() * 0.007, rng.range(0.0035, 0.0058));
    }
    c.items.push({ k: 'dots', list, color: hex('#f4efe6'), shade: hex('#bdb5a6'), t0: 0.55 + i * 0.03, t1: 0.75 + i * 0.03 });
  }
}

function wrappedLeaves(c, T, C, rx, ry) {
  const { rng, sp } = c;
  const lf = sp.leaf;
  if (!lf) return;
  const n = rng.int(lf.n?.[0] ?? 3, lf.n?.[1] ?? 5);
  for (let i = 0; i < n; i++) {
    if (lf.mode === 'edge') {
      const a = -Math.PI - 0.25 + (i / Math.max(1, n - 1)) * (Math.PI + 0.5) + rng.range(-0.12, 0.12);
      const bx = C[0] + Math.cos(a) * rx * 0.85, by = C[1] + Math.sin(a) * ry * 0.85 + ry * 0.15;
      const outAng = Math.atan2(Math.cos(a), -Math.sin(a));
      const shape = leafShape([bx, by], outAng + rng.range(-0.3, 0.3), rng.range(lf.L[0], lf.L[1]), lf.W * rng.range(0.85, 1.15), rng.range(-0.2, 0.2), lf.prof, { twist: lf.twist });
      c.items.push(leafItem(shape, lf, 0.2 + i * 0.03, 0.45 + i * 0.03));
    } else {
      const side = i % 2 ? 1 : -1;
      const ang = side * rng.range(0.25, 0.85);
      const L = rng.range(lf.L[0], lf.L[1]);
      const base = [T[0] + side * rng.range(0, 0.025), T[1] - 0.06];
      const shape = leafShape(base, ang, L, lf.W * rng.range(0.85, 1.15), side * rng.range(0.05, 0.3), lf.prof, { wave: lf.wave, twist: lf.twist, phase: rng.range(0, 6) });
      c.items.push(leafItem(shape, lf, 0.16 + i * 0.03, 0.42 + i * 0.03));
    }
  }
}

function padItem(cx, cy, rx, ry, rng) {
  const pts = [];
  const notchA = Math.PI / 2 + rng.range(-0.5, 0.5);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    let d = Math.abs(a - notchA);
    d = Math.min(d, TAU - d);
    const rr = d < 0.16 ? lerp(0.15, 1, d / 0.16) : 1 + Math.sin(a * 7) * 0.015;
    pts.push(cx + Math.cos(a) * rx * rr, cy + Math.sin(a) * ry * rr);
  }
  return {
    k: 'poly', pts,
    grad: [cx, cy - ry, cx, cy + ry, [[0, hex('#4f8048')], [1, hex('#1f3f26')]]],
    stroke: [hex('#16301a'), 1, 0.8],
    veins: { cx, cy, rx, ry, n: 14, color: hex('#7aa565'), skip: notchA },
    t0: 0, t1: 0.2, anim: 'rise',
  };
}

// ---------- compositions ----------

function wrapped(c) {
  const { rng, sp, pal, plan } = c;
  const golden = !!plan.golden;
  const [k0, k1] = sp.counts?.wrapped || [6, 9];
  const K = Math.max(1, Math.round(rng.range(k0, k1 + 0.99) * (golden ? 1.3 : 1)));
  const size0 = sp.headSize * (golden ? 1.05 : 1) * (sp.wrapK || 1.22);
  const rx = size0 * Math.sqrt(K) * (sp.domeK || 1.05);
  const ry = rx * 0.64;
  const C = [0.5, 0.46 + ry * 0.1];
  const T = [0.5 + rng.range(-0.008, 0.008), C[1] + ry + 0.24];
  const W = pickWrap(c, golden ? rng.pick(['noir', 'cream']) : rng.weighted([['kraft', 5], ['cream', 2], ['blush', 1.5], ['noir', 1]]));
  if (golden) { W.ribbon = '#e0bd74'; W.ribbonShade = '#9c7a3c'; W.ribbonLabel = 'gold'; }
  c.info = { stems: K, wrap: W.label, ribbon: W.ribbonLabel };

  c.items.push(backPaper(C, rx, ry, T, W, rng));
  c.items.push(...tissue(C, rx, ry, T, W, rng));

  const pos = scatter(rng, C, rx, ry, K, size0 * (sp.spacing || 1.3));
  pos.sort((a, b) => a[1] - b[1]);

  wrappedLeaves(c, T, C, rx, ry);
  if (rng.chance(sp.fillerP ?? 0.55) && sp.view !== 'spike') babysBreath(c, T, C, rx, ry);

  const heads = pos.map(p => {
    const size = size0 * rng.range(0.86, 1.12);
    const lean = Math.atan2(p[0] - T[0], T[1] - p[1]);
    const off = Math.min(1, Math.hypot((p[0] - C[0]) / rx, (p[1] - C[1]) / ry));
    const tilt = tiltFor(sp, rng, off);
    const rot = sp.view === 'side' || sp.view === 'bowl' ? lean * 1.1 + rng.range(-0.1, 0.1) : lean * 1.3 + rng.range(-0.3, 0.3);
    return prepareHead(sp, { x: p[0], y: p[1], size, tilt, rot, pal }, rng);
  });
  heads.forEach((h, i) => {
    const t0 = 0.12 + 0.18 * (i / Math.max(1, K - 1));
    c.items.push(stemItem([T[0] + rng.range(-0.014, 0.014), T[1] - 0.02], attachPoint(h), sp.stem, rng, t0, t0 + 0.2));
  });
  heads.forEach((h, i) => c.items.push(headItem(h, 0.3 + 0.4 * (i / Math.max(1, K - 1)) + rng.range(-0.02, 0.02))));
  c.heads = heads;

  const sc = clamp(rx / 0.25, 0.85, 1.3);
  c.items.push(...frontPaper(T, W, rng, sc));
  c.items.push(...ribbon(T, W, rng, sc));
  c.focus = { x: C[0], y: C[1], rx, ry };
}

function single(c) {
  const { rng, sp, pal } = c;
  const size = sp.headSize * (sp.singleK || 2.3);
  const hx = 0.5 + rng.range(-0.05, 0.05), hy = 0.4 + rng.range(-0.03, 0.03);
  const tilt = sp.view === 'side' ? rng.range(1.25, 1.42) : sp.view === 'bowl' ? rng.range(1.0, 1.22) : rng.range(0.28, 0.62);
  const rot = rng.range(-0.22, 0.22);
  const head = prepareHead(sp, { x: hx, y: hy, size, tilt, rot, pal }, rng);
  const top = attachPoint(head);
  const sw = rng.sign();
  const bottom = sp.pad ? [0.5 + rng.range(-0.03, 0.03), 1.1] : [0.5 + rng.range(-0.06, 0.06), Math.min(1.37, hy + 0.7)];
  const b1 = [bottom[0] + sw * 0.09, bottom[1] - (bottom[1] - top[1]) * 0.45];
  const b2 = [top[0] - sw * 0.07, top[1] + (bottom[1] - top[1]) * 0.4];
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const q = bezier(bottom, b1, b2, top, i / 24);
    pts.push(q[0], q[1]);
  }
  const stem = { k: 'stem', pts, w: sp.stem.w * 1.55, c0: hex(sp.stem.c0), c1: hex(sp.stem.c1), t0: 0.04, t1: 0.36 };

  if (sp.pad) c.items.push(padItem(0.5, 1.13, 0.34, 0.085, rng));

  let budStem = null, bud = null;
  if (rng.chance(0.55)) {
    const j = 12;
    const sx = pts[2 * j], sy = pts[2 * j + 1];
    const bx = sx - sw * rng.range(0.13, 0.18), by = sy - rng.range(0.12, 0.2);
    const bh = prepareHead(sp, { x: bx, y: by, size: size * 0.42, tilt: sp.view === 'face' ? 1.25 : 1.4, rot: -sw * 0.35, pal, openMax: 0.08 }, rng);
    budStem = stemItem([sx, sy], attachPoint(bh), sp.stem, rng, 0.3, 0.48);
    bud = headItem(bh, 0.44, 0.25);
  }

  const leaves = [];
  const lf = sp.leaf;
  if (lf) {
    for (let i = 0; i < 2; i++) {
      const j = [5, 10][i];
      const base = [pts[2 * j], pts[2 * j + 1]];
      const side = i ? sw : -sw;
      const edge = lf.mode === 'edge';
      const L = rng.range(lf.L[0], lf.L[1]) * (edge ? 1.7 : 0.95);
      const shape = leafShape(base, side * rng.range(0.55, 1.0), L, lf.W * (edge ? 1.6 : 1.15), side * 0.2, lf.prof, { wave: lf.wave, twist: lf.twist, phase: rng.range(0, 6) });
      leaves.push(leafItem(shape, lf, 0.22 + i * 0.06, 0.5 + i * 0.06));
    }
  }

  if (budStem) c.items.push(budStem);
  c.items.push(stem);
  if (leaves[0]) c.items.push(leaves[0]);
  if (bud) c.items.push(bud);
  c.items.push(headItem(head, 0.36, 0.6));
  if (leaves[1]) c.items.push(leaves[1]);
  c.heads = [head];
  c.focus = { x: hx, y: hy, rx: size * 1.1, ry: size * 0.9 };
  c.info = { stems: 1 };
}

function loose(c) {
  const { rng, sp, pal } = c;
  const [k0, k1] = sp.counts?.loose || [3, 5];
  const K = rng.int(k0, k1);
  const size0 = sp.headSize * (sp.looseK || 1.45);
  const X = [0.5 + rng.range(-0.02, 0.02), 0.98];
  const pos = scatterFan(rng, K, size0 * 2.05);
  pos.sort((a, b) => a[1] - b[1]);
  const heads = pos.map(p => {
    const lean = Math.atan2(p[0] - X[0], X[1] - p[1]);
    const size = size0 * rng.range(0.85, 1.12);
    const tilt = sp.view === 'face' ? rng.range(0.2, 0.85) : tiltFor(sp, rng);
    const rot = lean * 1.2 + rng.range(-0.25, 0.25);
    return prepareHead(sp, { x: p[0], y: p[1], size, tilt, rot, pal }, rng);
  });

  const buds = [];
  if (sp.layers.length && rng.chance(0.7)) {
    const nb = rng.int(1, 2);
    for (let i = 0; i < nb; i++) {
      const ref = heads[Math.min(heads.length - 1, i)];
      const bx = clamp(ref.x + rng.sign() * rng.range(0.08, 0.14), 0.12, 0.88), by = ref.y - rng.range(0.02, 0.08);
      buds.push(prepareHead(sp, { x: bx, y: by, size: size0 * 0.42, tilt: sp.view === 'face' ? 1.25 : 1.4, rot: Math.atan2(bx - X[0], X[1] - by) * 1.2, pal, openMax: 0.07 }, rng));
    }
  }

  const lf = sp.leaf;
  const stems = [];
  [...buds, ...heads].forEach((h, i) => {
    const top = attachPoint(h);
    const spread = top[0] - X[0];
    const bottom = [X[0] - spread * 0.28 + rng.range(-0.008, 0.008), 1.37];
    const t0 = 0.04 + 0.2 * (i / Math.max(1, K + buds.length - 1));
    stems.push(crossedStem(bottom, X, top, sp.stem, rng, t0, t0 + 0.24));
  });

  if (lf) {
    stems.forEach((s, i) => {
      if (!rng.chance(0.75)) return;
      const j = rng.int(9, 13);
      const base = [s.pts[2 * j], s.pts[2 * j + 1]];
      const side = base[0] < 0.5 ? -1 : 1;
      const edge = lf.mode === 'edge';
      const shape = leafShape(base, side * rng.range(0.5, 1.1), rng.range(lf.L[0], lf.L[1]) * (edge ? 1.3 : 0.8), lf.W * (edge ? 1.3 : 1), side * 0.15, lf.prof, { wave: lf.wave, twist: lf.twist, phase: rng.range(0, 6) });
      c.items.push(leafItem(shape, lf, 0.2 + i * 0.03, 0.45 + i * 0.03));
    });
  }
  c.items.push(...stems);
  buds.forEach((b, i) => c.items.push(headItem(b, 0.34 + i * 0.05, 0.22)));
  heads.forEach((h, i) => c.items.push(headItem(h, 0.36 + 0.36 * (i / Math.max(1, K - 1)) + rng.range(-0.02, 0.02), 0.34)));
  if (c.plan.ribbon?.color || rng.chance(0.5)) {
    const W = c.plan.ribbon?.color ? pickWrap(c, 'kraft') : WRAPS[rng.pick(['kraft', 'blush', 'cream'])];
    c.items.push(...ribbon([X[0], X[1] + 0.01], W, rng, 0.75, 0.8, 0.94));
  }
  c.heads = heads;
  const xs = heads.map(h => h.x), ys = heads.map(h => h.y);
  c.focus = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, rx: 0.28, ry: 0.22 };
  c.info = { stems: K };
}

function branch(c) {
  const { rng, sp, pal } = c;
  const B = sp.branch;
  const jasmine = sp.label === 'mogra';
  const S = [0.06 + rng.range(0, 0.06), 1.37];
  const E = [0.8 + rng.range(-0.06, 0.06), 0.13 + rng.range(0, 0.08)];
  const b1 = [S[0] + rng.range(0.12, 0.25), S[1] - 0.4], b2 = [E[0] - rng.range(0.2, 0.32), E[1] + 0.32];
  const main = [], ws = [];
  const wig = rng.range(0, 6);
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    const q = bezier(S, b1, b2, E, t);
    main.push(q[0] + Math.sin(t * 9 + wig) * 0.008, q[1] + Math.cos(t * 7 + wig) * 0.006);
    ws.push(lerp(B.w, B.w * 0.2, t));
  }
  c.items.push({ k: 'stem', pts: main, ws, c0: hex(B.c0), c1: hex(B.c1), t0: 0, t1: 0.3, bark: true });

  const clusters = [];
  const nSub = rng.int(4, 6);
  for (let s = 0; s < nSub; s++) {
    const f = clamp(lerp(0.28, 0.86, s / (nSub - 1)) + rng.range(-0.04, 0.04), 0.2, 0.95);
    const j = Math.round(f * 30), j2 = Math.min(30, j + 1);
    const p = [main[2 * j], main[2 * j + 1]];
    const dir = Math.atan2(main[2 * j2] - p[0], -(main[2 * j2 + 1] - p[1]));
    const side = s % 2 ? 1 : -1;
    const shape = leafShape(p, dir + side * rng.range(0.55, 1.0), rng.range(0.1, 0.22) * (1.1 - f * 0.4), 0, rng.range(-0.25, 0.25), 'leaf', { N: 10 });
    const pts = [], sws = [];
    shape.spine.forEach((q, i) => { pts.push(q[0], q[1]); sws.push(lerp(ws[j] * 0.55, ws[j] * 0.15, i / 10)); });
    c.items.push({ k: 'stem', pts, ws: sws, c0: hex(B.c0), c1: hex(B.c1), t0: 0.1 + f * 0.2, t1: 0.28 + f * 0.2, bark: true });
    clusters.push({ x: shape.tip[0], y: shape.tip[1], f });
  }
  for (const f of [0.58, 0.76, 0.93]) {
    const j = Math.round(f * 30);
    clusters.push({ x: main[2 * j], y: main[2 * j + 1], f });
  }
  clusters.sort((a, b) => a.f - b.f);

  const stems = [], leaves = [], blooms = [];
  clusters.forEach((cl, ci) => {
    const t0 = 0.34 + 0.5 * (ci / Math.max(1, clusters.length - 1));
    const n = jasmine ? rng.int(3, 5) : rng.int(2, 4);
    const nb = rng.int(1, jasmine ? 4 : 2);
    for (let i = 0; i < n + nb; i++) {
      const isBud = i >= n;
      const a = rng.range(0, TAU), r = rng.range(0.012, jasmine ? 0.05 : 0.045);
      const x = cl.x + Math.cos(a) * r, y = cl.y + Math.sin(a) * r * 0.85 - 0.01;
      const size = sp.headSize * rng.range(0.85, 1.15) * (isBud ? 0.6 : 1);
      const h = prepareHead(sp, {
        x, y, size,
        tilt: isBud ? 1.35 : rng.range(0.05, 1.05),
        rot: isBud ? Math.atan2(x - cl.x, cl.y - y) : rng.range(-Math.PI, Math.PI),
        pal: isBud && pal.bud ? { ...pal, base: mixc(pal.base, pal.bud, 0.5), mid: pal.bud, tip: mixc(pal.bud, pal.tip, 0.4) } : pal,
        openMax: isBud ? rng.range(0.03, 0.2) : 1,
      }, rng);
      stems.push(stemItem([cl.x, cl.y + 0.008], attachPoint(h), sp.stem, rng, t0 - 0.06, t0 + 0.04));
      blooms.push(headItem(h, t0 + rng.range(-0.03, 0.05), 0.22));
      if (!isBud) c.heads.push(h);
    }
    const lf = sp.leaf;
    if (lf && (jasmine || rng.chance(0.4))) {
      for (let i = 0; i < (jasmine ? 2 : 1); i++) {
        const shape = leafShape([cl.x, cl.y + 0.01], rng.range(-2.6, 2.6), rng.range(lf.L[0], lf.L[1]), lf.W, rng.range(-0.2, 0.2), lf.prof, { twist: lf.twist });
        leaves.push(leafItem(shape, lf, t0 - 0.08, t0 + 0.08));
      }
    }
  });
  blooms.sort((a, b) => a.head.size - b.head.size);
  c.items.push(...leaves, ...stems, ...blooms);
  c.focus = { x: 0.5, y: 0.5, rx: 0.32, ry: 0.4 };
  c.info = { stems: clusters.length };
}

function spikes(c, wrappedStyle) {
  const { rng, sp, pal } = c;
  const K = rng.int(16, 24);
  const T = wrappedStyle ? [0.5, 0.88] : [0.5, 0.96];
  const C = [0.5, 0.42], rx = 0.24, ry = 0.16;
  let W = null;
  if (wrappedStyle) {
    W = pickWrap(c, rng.weighted([['kraft', 5], ['cream', 2], ['noir', 1]]));
    c.items.push(backPaper(C, rx, ry, T, W, rng));
    c.items.push(...tissue(C, rx, ry, T, W, rng));
    c.info = { stems: K, wrap: W.label, ribbon: W.ribbonLabel };
  } else {
    c.info = { stems: K };
  }
  const list = [];
  for (let i = 0; i < K; i++) {
    const f = clamp((i + rng.range(-0.3, 0.3)) / (K - 1));
    const ang = lerp(-0.5, 0.5, f) + rng.range(-0.05, 0.05);
    const len = rng.range(0.48, 0.64) * (1 - Math.abs(f - 0.5) * 0.25);
    const shape = leafShape([T[0] + rng.range(-0.01, 0.01), T[1]], ang, len, 0, rng.range(-0.08, 0.08), 'leaf', { N: 14 });
    const pts = [];
    shape.spine.forEach(q => pts.push(q[0], q[1]));
    const florets = [];
    const whorls = Math.floor((0.4 * len) / 0.0165);
    for (let w = 0; w <= whorls; w++) {
      const s = 0.6 + 0.4 * (w / whorls);
      const fi = s * 14, i0 = Math.min(13, Math.floor(fi)), fr = fi - i0;
      const x = lerp(pts[2 * i0], pts[2 * i0 + 2], fr), y = lerp(pts[2 * i0 + 1], pts[2 * i0 + 3], fr);
      const tx = pts[2 * i0 + 2] - pts[2 * i0], ty = pts[2 * i0 + 3] - pts[2 * i0 + 1];
      const m = Math.hypot(tx, ty) || 1;
      const nx = -ty / m, ny = tx / m;
      const taper = 1 - (s - 0.6) / 0.4;
      const half = 0.008 * (0.45 + 0.55 * taper);
      const r = 0.0062 * (0.55 + 0.45 * taper);
      for (const o of [-1, 0, 1]) {
        if (o === 0 && rng.chance(0.35)) continue;
        const ci = clamp(Math.round((1 - taper) * 2.4 + rng.range(-0.6, 0.9)), 0, 3);
        florets.push(x + nx * half * o + rng.range(-0.002, 0.002), y + ny * half * o + rng.range(-0.002, 0.002), r * rng.range(0.85, 1.15), ci);
      }
    }
    list.push({ k: 'spike', pts, w: sp.stem.w, c0: hex(sp.stem.c0), c1: hex(sp.stem.c1), florets, cols: pal.florets, t0: 0.12 + 0.3 * rng(), t1: 0.72 + 0.2 * rng(), ang });
  }
  list.sort((a, b) => Math.abs(b.ang) - Math.abs(a.ang));
  c.items.push(...list);
  if (wrappedStyle) {
    c.items.push(...frontPaper(T, W, rng));
    c.items.push(...ribbon(T, W, rng));
  } else {
    c.items.push(...ribbon([T[0], T[1] - 0.02], WRAPS.blush, rng, 0.8, 0.8, 0.94));
  }
  c.focus = { x: 0.5, y: 0.4, rx: 0.25, ry: 0.15 };
}
