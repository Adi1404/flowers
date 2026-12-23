// The flowers in 3D: petal shapes, how each kind of head is put together, and
// the pictures painted on petals, leaves and paper. Each kind takes its colours
// from the catalogue, so a colour reads the same in every look.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, GOLDEN, lerp, makeRng, paint, petalGeometry, ringGeometry, discGeometry } from './geo.js';
import { SPECIES } from '../js/species.js';

// ---------- colours ----------
const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const mix = (a, b, t) => {
  const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const lum = (hex) => {
  const [r, g, b] = rgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};
// brighter, a little more saturated: the flat looks have no light bouncing around
export function pop(hex, s = 1.15, l = 1.06) {
  const c = new THREE.Color(hex), o = {};
  c.getHSL(o, THREE.SRGBColorSpace);
  c.setHSL(o.h, Math.min(1, o.s * s), Math.min(0.95, o.l * l), THREE.SRGBColorSpace);
  return '#' + c.getHexString(THREE.SRGBColorSpace);
}

// ---------- painting on a canvas (top of the canvas = petal tip) ----------
const mkCanvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const TEX = new Map();
export function canvasTex(key, w, h, draw, repeat = null) {
  if (TEX.has(key)) return TEX.get(key);
  const c = mkCanvas(w, h);
  draw(c.getContext('2d'), w, h, makeRng(hashKey(key)));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  TEX.set(key, t);
  return t;
}
function hashKey(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function grad(g, w, h, stops) {
  const gr = g.createLinearGradient(0, h, 0, 0);
  for (const [t, c] of stops) gr.addColorStop(t, c);
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
}
function veins(g, w, h, rng, color, n, alpha, spread = 1.05, from = 0.12) {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * rng.range(0.6, 1.2);
    const f = (i + 0.5) / n - 0.5;
    const x0 = w * 0.5 + f * w * from, x1 = w * 0.5 + f * w * spread;
    g.beginPath();
    g.moveTo(x0, h);
    g.bezierCurveTo(x0, h * 0.62, x1, h * 0.38, x1, -2);
    g.stroke();
  }
  g.restore();
}
function speckle(g, w, h, rng, n, alpha) {
  g.save();
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * rng.next();
    g.fillStyle = rng.next() < 0.5 ? '#000' : '#fff';
    g.fillRect(rng.next() * w, rng.next() * h, 1.5, 1.5);
  }
  g.restore();
}
function across(g, w, h, a) {
  const sg = g.createLinearGradient(0, 0, w, 0);
  sg.addColorStop(0, `rgba(255,255,255,${a * 0.7})`);
  sg.addColorStop(0.5, `rgba(0,0,0,${a})`);
  sg.addColorStop(1, `rgba(255,255,255,${a * 0.7})`);
  g.fillStyle = sg;
  g.fillRect(0, 0, w, h);
}
function edges(g, w, h, color, a, width = 0.1) {
  g.save();
  g.globalAlpha = a;
  for (const [x0, x1] of [[0, w * width], [w, w * (1 - width)]]) {
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }
  const gt = g.createLinearGradient(0, 0, 0, h * width * 1.5);
  gt.addColorStop(0, color);
  gt.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gt;
  g.fillRect(0, 0, w, h);
  g.restore();
}

// A petal picture: a colour run from base to tip, then details for the real look.
function petalTex(key, flat, stops, detail) {
  return canvasTex(key + (flat ? ':f' : ':r'), 128, 256, (g, w, h, rng) => {
    grad(g, w, h, stops.map(([t, c]) => [t, flat ? pop(c) : c]));
    detail?.(g, w, h, rng, flat);
  });
}

function discTex(key, flat, d, n, dot) {
  return canvasTex(key + (flat ? ':f' : ':r'), 256, 256, (g, w, h, rng) => {
    const C = (c) => (flat ? pop(c) : c);
    const R = w / 2;
    const rg = g.createRadialGradient(R, R, 0, R, R, R);
    rg.addColorStop(0, C(d.cIn));
    rg.addColorStop(0.6, C(d.cOut));
    rg.addColorStop(0.86, C(d.cOut));
    rg.addColorStop(0.97, C(d.rim));
    rg.addColorStop(1, C(d.rim));
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
    const seed = d.seed || d.rim;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, r = Math.sqrt(t) * R * 0.95, a = i * GOLDEN;
      const s = dot * (0.7 + 0.6 * t) * (flat ? 1.3 : 1);
      g.globalAlpha = flat ? 0.85 : 0.5 + rng.next() * 0.5;
      g.fillStyle = rng.next() < 0.5 ? C(seed) : C(mix(seed, t > 0.8 ? d.rim : d.cIn, 0.5));
      g.beginPath();
      g.arc(R + Math.cos(a) * r, R + Math.sin(a) * r, s, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    if (!flat) speckle(g, w, h, rng, 600, 0.05);
  });
}

// ---------- leaves, paper, wicker ----------
export function leafTexture(hex, kind, flat) {
  return canvasTex(`leaf:${hex}:${kind}:${flat}`, 64, 128, (g, w, h, rng) => {
    const base = new THREE.Color(hex);
    const dark = base.clone().multiplyScalar(0.62).getStyle();
    const light = base.clone().lerp(new THREE.Color('#ffffff'), kind === 'euc' ? 0.35 : 0.2).getStyle();
    grad(g, w, h, [[0, flat ? base.getStyle() : dark], [0.45, base.getStyle()], [1, flat ? base.getStyle() : light]]);
    if (kind === 'euc') {
      if (!flat) {
        g.save();
        for (let i = 0; i < 260; i++) {
          g.globalAlpha = 0.06 + rng.next() * 0.08;
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.arc(rng.next() * w, rng.next() * h, 1 + rng.next() * 3, 0, TAU);
          g.fill();
        }
        g.restore();
      }
      return;
    }
    g.strokeStyle = light;
    g.globalAlpha = flat ? 0.7 : 0.5;
    g.lineWidth = flat ? 2.5 : 1.6;
    g.beginPath();
    g.moveTo(w / 2, h);
    g.lineTo(w / 2, 4);
    g.stroke();
    if (!flat) {
      g.lineWidth = 0.8;
      g.globalAlpha = 0.25;
      for (let i = 1; i < 9; i++) {
        const y = h - (i / 9) * h * 0.95;
        g.beginPath();
        g.moveTo(w / 2, y);
        g.quadraticCurveTo(w * 0.3, y - 6, 2, y - 14);
        g.moveTo(w / 2, y);
        g.quadraticCurveTo(w * 0.7, y - 6, w - 2, y - 14);
        g.stroke();
      }
      speckle(g, w, h, rng, 120, 0.04);
    }
  });
}

export function paperTexture(hex, kind) {
  if (kind === 'news') return newsTexture(hex);
  return canvasTex(`paper:${hex}:${kind}`, 256, 256, (g, w, h, rng) => {
    g.fillStyle = hex;
    g.fillRect(0, 0, w, h);
    const dark = lum(hex) > 0.5;
    g.save();
    const n = kind === 'kraft' ? 1400 : kind === 'matte' ? 300 : 700;
    for (let i = 0; i < n; i++) {
      g.globalAlpha = (kind === 'kraft' ? 0.07 : 0.04) * rng.next() + 0.01;
      g.strokeStyle = rng.next() < 0.5 ? (dark ? '#6b4a2b' : '#000000') : '#ffffff';
      g.lineWidth = 0.6 + rng.next();
      const x = rng.next() * w, y = rng.next() * h, a = rng.next() * TAU, l = 3 + rng.next() * 9;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    g.restore();
    speckle(g, w, h, rng, 900, kind === 'kraft' ? 0.06 : 0.03);
  }, [2, 2]);
}

// columns of grey "print", a few headlines and pictures
function newsTexture(hex) {
  return canvasTex(`news:${hex}`, 512, 512, (g, w, h, rng) => {
    g.fillStyle = hex;
    g.fillRect(0, 0, w, h);
    const cols = 4, gap = 14, cw = (w - gap * (cols + 1)) / cols;
    for (let c = 0; c < cols; c++) {
      const x = gap + c * (cw + gap);
      let y = 14;
      while (y < h - 10) {
        const r = rng.next();
        if (r < 0.06) {
          g.fillStyle = 'rgba(40,36,32,0.75)';
          for (let k = 0; k < 2; k++) g.fillRect(x, y + k * 16, cw * rng.range(0.6, 1), 11);
          y += 42;
        } else if (r < 0.1) {
          g.fillStyle = 'rgba(60,56,52,0.3)';
          g.fillRect(x, y, cw, 60);
          y += 72;
        } else {
          g.fillStyle = 'rgba(50,46,42,0.42)';
          g.fillRect(x, y, cw * (rng.next() < 0.12 ? rng.range(0.3, 0.8) : 1), 3);
          y += 7;
        }
      }
    }
    speckle(g, w, h, rng, 1400, 0.05);
  }, [1.5, 1.5]);
}

export function wickerTexture(hex) {
  return canvasTex(`wicker:${hex}`, 256, 256, (g, w, h, rng) => {
    const base = new THREE.Color(hex);
    g.fillStyle = base.clone().multiplyScalar(0.45).getStyle();
    g.fillRect(0, 0, w, h);
    const rows = 10, cols = 8, rh = h / rows, cw = w / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw + ((r % 2) * cw) / 2, y = r * rh;
        const tone = base.clone().multiplyScalar(0.85 + rng.next() * 0.3);
        const gr = g.createLinearGradient(0, y, 0, y + rh);
        gr.addColorStop(0, tone.clone().multiplyScalar(0.7).getStyle());
        gr.addColorStop(0.45, tone.clone().lerp(new THREE.Color('#fff3d6'), 0.25).getStyle());
        gr.addColorStop(1, tone.clone().multiplyScalar(0.6).getStyle());
        g.fillStyle = gr;
        g.beginPath();
        if (g.roundRect) g.roundRect(x - cw * 0.04, y + rh * 0.12, cw * 0.98, rh * 0.76, rh * 0.38);
        else g.rect(x - cw * 0.04, y + rh * 0.12, cw * 0.98, rh * 0.76);
        g.fill();
      }
    }
    speckle(g, w, h, rng, 500, 0.08);
  }, [6, 2]);
}

// ---------- petal shapes ----------
const P = (o) => ({ len: 1, width: 1, a: 0.5, b: 0.35, base: 0.15, cup: 0, curl: 0, curlPow: 1.6, roll: 0, rollStart: 0.55, ruffle: 0, ruffleFreq: 3, ridge: 0, ...o });
const R = (o) => P({ a: 0.5, b: 0.32, base: 0.22, cup: 1, ...o });
const TU = (o) => P({ width: 0.64, a: 0.55, b: 0.5, base: 0.3, cup: 1.4, curl: -0.15, curlPow: 1.3, ...o });
const LI = (o) => P({ width: 0.36, a: 0.62, b: 1.0, base: 0.1, cup: 0.5, curlPow: 2.2, ruffleFreq: 4, ...o });
const SE = (o) => P({ width: 0.22, a: 0.35, b: 1.3, base: 0.3, cup: 0.7, curl: -0.15, curlPow: 1.5, ...o });

export const SHAPES = {
  roseCore: [R({ width: 0.95, cup: 2.3, curl: -0.25 }), R({ width: 0.95, cup: 1.9, curl: -0.1, roll: 0.15 })],
  roseInner: [R({ width: 1.05, cup: 2.0, curl: -0.18 }), R({ width: 1.05, cup: 1.35, curl: 0.12, roll: 0.35 })],
  roseMid: [R({ width: 1.12, cup: 1.6, curl: -0.08 }), R({ width: 1.15, cup: 1.0, curl: 0.38, roll: 0.6, rollStart: 0.5 })],
  roseOuter: [R({ width: 1.18, cup: 1.25 }), R({ width: 1.2, cup: 0.6, curl: 0.75, curlPow: 1.4, roll: 0.85, rollStart: 0.45, ruffle: 0.05 })],
  tulip: [TU({ cup: 1.7, curl: -0.28 }), TU({ cup: 1.35, curl: -0.04, roll: 0.06 })],
  lily: [LI({ width: 0.34, cup: 1.25, curl: -0.05 }), LI({ width: 0.42, cup: 0.42, curl: 1.6, ridge: 0.22, ruffle: 0.06 })],
  sepal: [SE({}), SE({ cup: 0.5, curl: 0.9 })],
  peonyInner: [P({ width: 1.1, a: 0.4, b: 0.22, base: 0.2, cup: 2.3, curl: -0.3, ruffle: 0.1, ruffleFreq: 4 }), P({ width: 1.15, a: 0.4, b: 0.22, base: 0.2, cup: 1.8, curl: -0.12, ruffle: 0.15, ruffleFreq: 4 })],
  peonyMid: [P({ width: 1.25, a: 0.42, b: 0.24, base: 0.2, cup: 1.9, curl: -0.15, ruffle: 0.06 }), P({ width: 1.3, a: 0.42, b: 0.24, base: 0.2, cup: 1.25, curl: 0.15, ruffle: 0.09, roll: 0.12 })],
  peonyOuter: [P({ width: 1.35, a: 0.45, b: 0.26, base: 0.2, cup: 1.4 }), P({ width: 1.42, a: 0.45, b: 0.26, base: 0.2, cup: 0.85, curl: 0.45, roll: 0.28, ruffle: 0.05 })],
  orchSepal: [P({ width: 0.42, a: 0.45, b: 0.55, base: 0.08, cup: 1.2, curl: -0.2 }), P({ width: 0.45, a: 0.45, b: 0.55, base: 0.08, cup: 0.25, curl: 0.12 })],
  orchPetal: [P({ width: 1.0, a: 0.35, b: 0.18, base: 0.06, cup: 1.4, curl: -0.25 }), P({ width: 1.15, a: 0.35, b: 0.18, base: 0.06, cup: 0.2, curl: 0.05, ruffle: 0.03 })],
  orchLip: [P({ width: 0.95, a: 0.5, b: 0.3, base: 0.25, cup: 1.5, curl: -0.3 }), P({ width: 1.1, a: 0.5, b: 0.3, base: 0.25, cup: 0.9, curl: 0.7, curlPow: 1.2, roll: 0.25, ruffle: 0.06 })],
  euc: [P({ width: 1.0, a: 0.5, b: 0.55, base: 0.12, cup: 0.4, curl: 0.12 })],
  salal: [P({ width: 0.5, a: 0.55, b: 0.85, base: 0.08, cup: 0.7, curl: 0.35, curlPow: 1.3 })],
  fern: [P({ width: 0.34, a: 0.4, b: 0.7, base: 0.12, cup: 0.35, curl: 0.2 })],
  fall: [R({ width: 1.1, cup: 1.0, curl: 0.3, roll: 0.4 })],
};

// ring shapes (bud, open)
const RINGS = {
  sun: [P({ width: 0.34, a: 0.4, b: 0.9, base: 0.05, cup: 0.9, curl: -0.15 }), P({ width: 0.36, a: 0.4, b: 0.9, base: 0.05, cup: 0.45, curl: 0.32, ridge: 0.1 })],
  bract: [SE({ width: 0.5, cup: 0.9, curl: -0.1 }), SE({ width: 0.5, cup: 0.5, curl: 0.4 })],
  daisy: [P({ width: 0.2, a: 0.3, b: 0.35, base: 0.1, cup: 0.9, curl: -0.2 }), P({ width: 0.21, a: 0.3, b: 0.35, base: 0.1, cup: 0.3, curl: 0.08 })],
  gerbera: [P({ width: 0.28, a: 0.35, b: 0.28, base: 0.06, cup: 1.0, curl: -0.2 }), P({ width: 0.3, a: 0.35, b: 0.28, base: 0.06, cup: 0.3, curl: 0.04 })],
  crown: [P({ width: 0.25, a: 0.4, b: 0.4, base: 0.1, cup: 0.8 }), P({ width: 0.25, a: 0.4, b: 0.4, base: 0.1, cup: 0.4, curl: -0.2 })],
  cosmos: [P({ width: 0.66, a: 0.28, b: 0.12, base: 0.02, cup: 1.2, curl: -0.15, ruffle: 0.04, ruffleFreq: 6 }), P({ width: 0.7, a: 0.28, b: 0.12, base: 0.02, cup: 0.25, curl: 0.1, ruffle: 0.06, ruffleFreq: 6 })],
  carn: [P({ width: 1.0, a: 0.35, b: 0.1, base: 0.1, cup: 1.6, curl: -0.1, ruffle: 0.22, ruffleFreq: 7 }), P({ width: 1.05, a: 0.35, b: 0.1, base: 0.1, cup: 0.9, curl: 0.25, ruffle: 0.32, ruffleFreq: 7, roll: 0.1 })],
  mari: [P({ width: 0.9, a: 0.3, b: 0.15, base: 0.1, cup: 1.4, curl: -0.15, ruffle: 0.15, ruffleFreq: 5 }), P({ width: 0.95, a: 0.3, b: 0.15, base: 0.1, cup: 0.8, curl: 0.3, ruffle: 0.22, ruffleFreq: 5, roll: 0.15 })],
  floret4: [P({ width: 0.95, a: 0.35, b: 0.2, base: 0.05, cup: 1.4, curl: -0.3 }), P({ width: 0.95, a: 0.35, b: 0.2, base: 0.05, cup: 0.35, curl: 0.1 })],
  sakura: [P({ width: 0.85, a: 0.35, b: 0.15, base: 0.05, cup: 1.6, curl: -0.25, ruffle: 0.06 }), P({ width: 0.85, a: 0.35, b: 0.15, base: 0.05, cup: 0.5, curl: 0.15, ruffle: 0.08 })],
  lotus: [P({ width: 0.55, a: 0.55, b: 0.7, base: 0.1, cup: 1.6, curl: -0.15, ridge: 0.1 }), P({ width: 0.6, a: 0.55, b: 0.7, base: 0.1, cup: 1.0, curl: 0.15, ridge: 0.15 })],
  mogra: [P({ width: 0.62, a: 0.45, b: 0.35, base: 0.1, cup: 2.0, curl: -0.3 }), P({ width: 0.62, a: 0.45, b: 0.35, base: 0.1, cup: 0.9, curl: 0.12 })],
  hibiscus: [P({ width: 1.1, a: 0.35, b: 0.25, base: 0.05, cup: 1.8, curl: -0.25 }), P({ width: 1.3, a: 0.35, b: 0.25, base: 0.05, cup: 0.35, curl: 0.4, roll: 0.15, ruffle: 0.1, ruffleFreq: 3.5 })],
};

// n petals evenly round the axis, a little uneven like real ones
function ring(n, o) {
  const rng = makeRng(o.seed || n * 7 + 3);
  const { len, r = 0, y = 0, pBud, pOpen, phase = 0, jit = 0.07, lenJit = 0.06, pitchJit = 0.05, tilt = 0, alt = false, tiltJit = 0.05 } = o;
  return Array.from({ length: n }, (_, k) => ({
    yaw: phase + (k * TAU) / n + rng.range(-jit, jit),
    r, y: y + rng.range(-0.004, 0.004),
    s: len * rng.range(1 - lenJit, 1 + lenJit),
    pBud: pBud + rng.range(-pitchJit, pitchJit) * 0.5,
    pOpen: pOpen + rng.range(-pitchJit, pitchJit),
    tilt: (alt && k % 2 ? -tilt : tilt) + rng.range(-tiltJit, tiltJit),
  }));
}
const rings = (shape, list, d) => ringGeometry(shape[0], shape[1], list.flat(), ...RES[d].ring);

const RES = [
  { petal: [6, 8], ring: [4, 6] },
  { petal: [8, 10], ring: [5, 7] },
  { petal: [10, 14], ring: [6, 8] },
];

// ---------- small solid parts ----------
function hipGeometry() {
  const g = new THREE.SphereGeometry(1, 12, 8);
  g.scale(1, 1.3, 1);
  g.translate(0, -1.45, 0);
  return g;
}
function calyxGeometry() {
  const pts = [[0.001, -0.45], [0.055, -0.44], [0.07, -0.3], [0.1, -0.1], [0.12, 0.02], [0.1, 0.04]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 10);
}
function budGeometry() {
  const g = new THREE.SphereGeometry(1, 10, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = y > 0 ? 1 - 0.55 * y * y : 1;
    p.setXYZ(i, p.getX(i) * 0.55 * k, y + 1, p.getZ(i) * 0.55 * k);
  }
  g.computeVertexNormals();
  return g;
}
function lilyStamens(anther) {
  const fil = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.35, 0.03), new THREE.Vector3(0, 0.7, 0.12), new THREE.Vector3(0, 0.95, 0.26)]), 16, 0.012, 5, false);
  const anth = new THREE.CapsuleGeometry(0.03, 0.13, 3, 6);
  anth.rotateZ(Math.PI / 2);
  anth.translate(0, 0.97, 0.27);
  return mergeGeometries([paint(fil, '#d9e6b8'), paint(anth, anther)]);
}
function pistil(color = '#cfe0a2', tip = '#9bb35a') {
  const sty = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.5, 0.02), new THREE.Vector3(0, 1.0, 0.1)]), 14, 0.02, 6, false);
  const stig = new THREE.SphereGeometry(0.05, 8, 6);
  stig.scale(1, 0.7, 1);
  stig.translate(0, 1.02, 0.11);
  return mergeGeometries([paint(sty, color), paint(stig, tip)]);
}
// a tuft of thin stamens with round tips (cherry blossom, lotus)
function tuft(n, { len = 1, spread = 0.6, r0 = 0, fil, anth, w = 0.012, ar = 0.03, seed = 9 }) {
  const rng = makeRng(seed), parts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng.range(-0.2, 0.2), lean = spread * rng.range(0.6, 1.1), L = len * rng.range(0.8, 1.1);
    const dir = new THREE.Vector3(Math.sin(a) * Math.sin(lean), Math.cos(lean), Math.cos(a) * Math.sin(lean));
    const start = new THREE.Vector3(Math.sin(a) * r0, 0, Math.cos(a) * r0);
    const tip = start.clone().addScaledVector(dir, L);
    const mid = start.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, L * 0.12, 0));
    parts.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, mid, tip]), 4, w, 3, false), fil));
    const s = new THREE.SphereGeometry(ar, 5, 4);
    s.translate(tip.x, tip.y, tip.z);
    parts.push(paint(s, anth));
  }
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}
function hibColumn(col, pollen, stigma) {
  const parts = [paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.5, 0.03), new THREE.Vector3(0, 1.0, 0.1)]), 12, 0.022, 6, false), col)];
  const rng = makeRng(4);
  for (let i = 0; i < 20; i++) {
    const t = rng.range(0.55, 0.95), a = rng.range(0, TAU);
    const s = new THREE.SphereGeometry(0.018, 5, 4);
    s.translate(Math.cos(a) * 0.04, t, 0.03 + t * 0.07 + Math.sin(a) * 0.04);
    parts.push(paint(s, pollen));
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU, s = new THREE.SphereGeometry(0.026, 6, 5);
    s.translate(Math.cos(a) * 0.04, 1.03, 0.11 + Math.sin(a) * 0.04);
    parts.push(paint(s, stigma));
  }
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}
function lotusPod() {
  const pts = [[0.11, 0.0], [0.17, 0.06], [0.21, 0.14], [0.2, 0.16], [0.001, 0.16]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 24);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / 0.44, 0.5 + pos.getZ(i) / 0.44);
  return g;
}
function lavCore() {
  const g = new THREE.CylinderGeometry(0.012, 0.022, 1, 5, 1, true);
  g.translate(0, 0.5, 0);
  return g;
}
function orchColumn() {
  const a = new THREE.CapsuleGeometry(0.05, 0.14, 3, 6);
  a.translate(0, 0.1, 0.02);
  const b = new THREE.SphereGeometry(0.045, 6, 5);
  b.translate(0, 0.2, 0.05);
  return mergeGeometries([paint(a, '#f7f1e6'), paint(b, '#f2c23a')]);
}

// ---------- the kinds ----------
// Each kind: size range (world units), space (how much room it takes on the
// dome), stem radius, how far it opens, how far it sits out, bloom time, its
// parts (geometry + material) and a head builder that places the parts.
// A part's material: 'petal' or 'disc' (painted), 'green', 'tint' (one colour)
// or 'vertex' (colours baked into the geometry).
const headSlot = (part, o) => ({ part, yaw: 0, r: 0, y: 0, pBud: 0, pOpen: 0, lag: 0, tilt: 0, ...o });
const two = (k) => SPECIES[k];

function roseCols(p) {
  const light = lum(p.mid) > 0.45;
  return { base: mix(p.mid, p.tip, 0.5), body: p.mid, tip: light ? mix(p.mid, p.tip, 0.35) : mix(p.mid, p.base, 0.45), vein: mix(p.base, '#000000', 0.4), sheen: mix(p.tip, '#ffffff', 0.4) };
}

export const KINDS3D = {
  rose: {
    size: [0.18, 0.21], space: 0.17, stemR: 0.011, open: [0.75, 1.0], lift: 0, bloomDur: 2.3, hip: 0.1,
    sheen: (p) => roseCols(p).sheen,
    parts: {
      roseCore: { geo: (d) => petalGeometry(...SHAPES.roseCore, ...RES[d].petal), mat: 'petal' },
      roseInner: { geo: (d) => petalGeometry(...SHAPES.roseInner, ...RES[d].petal), mat: 'petal' },
      roseMid: { geo: (d) => petalGeometry(...SHAPES.roseMid, ...RES[d].petal), mat: 'petal' },
      roseOuter: { geo: (d) => petalGeometry(...SHAPES.roseOuter, ...RES[d].petal), mat: 'petal' },
      sepal: { geo: (d) => petalGeometry(...SHAPES.sepal, 4, 8), mat: 'green' },
    },
    tex: {
      petal: (k, p, flat) => {
        const c = roseCols(p);
        return petalTex(k, flat, [[0, c.base], [flat ? 0.2 : 0.3, c.body], [flat ? 0.88 : 0.78, c.body], [1, c.tip]], (g, w, h, rng, f) => {
          if (f) return;
          across(g, w, h, 0.09);
          veins(g, w, h, rng, c.vein, 26, 0.1);
          speckle(g, w, h, rng, 500, 0.04);
        });
      },
    },
    head(rng, size) {
      const out = [];
      const N = 26;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        out.push(headSlot(i < 6 ? 'roseCore' : i < 13 ? 'roseInner' : i < 20 ? 'roseMid' : 'roseOuter', {
          yaw: i * GOLDEN + rng.range(-0.15, 0.15), r: size * lerp(0.02, 0.14, Math.pow(t, 1.2)), y: size * lerp(0.12, -0.02, t),
          s: size * lerp(0.4, 1.0, Math.pow(t, 0.75)) * rng.range(0.94, 1.06),
          pBud: lerp(0.02, 0.34, Math.pow(t, 1.3)), pOpen: lerp(0.1, 1.35, Math.pow(t, 1.6)) + rng.range(-0.05, 0.05),
          lag: (1 - t) * 0.25, tilt: rng.range(-0.08, 0.08),
        }));
      }
      for (let k = 0; k < 5; k++) out.push(headSlot('sepal', { yaw: (k * TAU) / 5 + rng.range(-0.1, 0.1), r: size * 0.07, y: -size * 0.06, s: size * 0.8, pBud: 0.3, pOpen: 1.95 }));
      return out;
    },
  },

  tulip: {
    size: [0.165, 0.19], space: 0.12, stemR: 0.013, open: [0.6, 1.0], lift: -0.03, bloomDur: 2.3, hip: 0.06, faceUp: 0.35,
    parts: { tulip: { geo: (d) => petalGeometry(...SHAPES.tulip, ...RES[d].petal), mat: 'petal' } },
    tex: {
      petal: (k, p, flat) => {
        const base = mix(p.mid, '#efd977', 0.45), body = p.mid, tip = mix(p.mid, p.tip, 0.6);
        return petalTex(k, flat, [[0, base], [flat ? 0.15 : 0.24, body], [0.74, body], [1, tip]], (g, w, h, rng, f) => {
          if (f) return;
          g.save();
          for (let i = 0; i < 46; i++) {
            const x = rng.next() * w;
            g.globalAlpha = 0.05 + rng.next() * 0.06;
            g.strokeStyle = rng.next() < 0.5 ? tip : base;
            g.lineWidth = 1 + rng.next() * 2;
            g.beginPath();
            g.moveTo(x, h * (0.7 + rng.next() * 0.3));
            g.lineTo(x + (rng.next() - 0.5) * 6, h * rng.next() * 0.4);
            g.stroke();
          }
          g.restore();
          speckle(g, w, h, rng, 300, 0.03);
        });
      },
    },
    head(rng, size) {
      return Array.from({ length: 6 }, (_, k) => {
        const outer = k % 2 === 0;
        return headSlot('tulip', {
          yaw: (k * TAU) / 6 + rng.range(-0.05, 0.05), r: size * (outer ? 0.07 : 0.045),
          s: size * (outer ? 1 : 0.94) * rng.range(0.97, 1.03), pBud: 0.03, pOpen: (outer ? 0.32 : 0.2) + rng.range(-0.04, 0.04),
          lag: outer ? 0 : 0.1, tilt: rng.range(-0.04, 0.04),
        });
      });
    },
  },

  lily: {
    size: [0.3, 0.33], space: 0.24, stemR: 0.013, open: [0.95, 1.0], lift: 0.05, bloomDur: 2.8, hip: 0.05,
    parts: {
      lily: { geo: (d) => petalGeometry(...SHAPES.lily, 8, d ? 20 : 12), mat: 'petal' },
      stamen: { geo: (d, p) => lilyStamens(p.anther || two('lily').stamens.anther), mat: 'vertex', byColour: true, ink: false },
      pistil: { geo: () => pistil(), mat: 'vertex', ink: false },
    },
    tex: {
      petal: (k, p, flat) => canvasTex(k + (flat ? ':f' : ':r'), 128, 256, (g, w, h, rng) => {
        const C = (c) => (flat ? pop(c) : c);
        const edge = C(p.edge || '#fff8f9'), center = C(p.mid), spot = C(p.spot || mix(p.mid, '#000000', 0.5)), nectar = C(p.vein || '#c6d667');
        g.fillStyle = edge;
        g.fillRect(0, 0, w, h);
        const layers = flat ? 1 : 10;
        g.fillStyle = center;
        for (let i = 0; i < layers; i++) {
          const f = flat ? 0.5 : 0.36 + (i / layers) * 0.42;
          g.globalAlpha = flat ? 1 : 0.14;
          g.beginPath();
          g.moveTo(w * 0.5, h * 0.99);
          g.bezierCurveTo(w * (0.5 - f), h * 0.76, w * (0.5 - f * 0.8), h * 0.3, w * 0.5, h * 0.07);
          g.bezierCurveTo(w * (0.5 + f * 0.8), h * 0.3, w * (0.5 + f), h * 0.76, w * 0.5, h * 0.99);
          g.fill();
        }
        g.globalAlpha = 0.9;
        g.strokeStyle = nectar;
        g.lineWidth = flat ? 6 : 4;
        g.beginPath();
        g.moveTo(w * 0.5, h);
        g.lineTo(w * 0.5, h * 0.7);
        g.stroke();
        g.fillStyle = spot;
        const n = flat ? 20 : 74;
        for (let i = 0; i < n; i++) {
          const vy = 0.34 + rng.next() * 0.5, spread = 0.25 + (vy - 0.3) * 0.9;
          const r = flat ? 2.6 + rng.next() * 2.2 : 0.9 + rng.next() * 1.9;
          g.globalAlpha = flat ? 1 : 0.55 + rng.next() * 0.45;
          g.beginPath();
          g.ellipse(w * (0.5 + (rng.next() - 0.5) * spread), h * vy, r, r * 1.6, 0, 0, TAU);
          g.fill();
        }
        g.globalAlpha = 1;
        if (!flat) speckle(g, w, h, rng, 300, 0.03);
      }),
    },
    head(rng, size) {
      const out = [];
      for (let k = 0; k < 6; k++) {
        const outer = k % 2 === 0;
        out.push(headSlot('lily', { yaw: (k * TAU) / 6 + rng.range(-0.06, 0.06), r: size * 0.03, s: size * (outer ? 1 : 0.96), pBud: 0.06, pOpen: (outer ? 1.0 : 0.88) + rng.range(-0.06, 0.06), lag: outer ? 0 : 0.08, tilt: rng.range(-0.05, 0.05) }));
      }
      for (let k = 0; k < 6; k++) out.push(headSlot('stamen', { yaw: (k * TAU) / 6 + TAU / 12, r: size * 0.01, y: size * 0.02, s: size * 0.82, pBud: 0.05, pOpen: 0.42 + rng.range(-0.05, 0.05), lag: 0.15, sBud: 0.25 }));
      out.push(headSlot('pistil', { yaw: rng.range(0, TAU), y: size * 0.02, s: size * 0.9, pOpen: 0.16, lag: 0.15, sBud: 0.25 }));
      return out;
    },
  },

  sunflower: {
    size: [0.25, 0.29], space: 0.2, stemR: 0.015, open: [0.92, 1.0], lift: 0.03, bloomDur: 2.6,
    parts: {
      outer: { geo: (d) => rings(RINGS.sun, [ring(21, { len: 0.62, r: 0.36, pBud: 0.12, pOpen: 1.42, seed: 11 })], d), mat: 'petal' },
      inner: { geo: (d) => rings(RINGS.sun, [ring(13, { len: 0.52, r: 0.33, y: 0.006, pBud: 0.08, pOpen: 1.22, phase: 0.12, seed: 12 })], d), mat: 'petal', tex: 'inner' },
      bract: { geo: (d) => rings(RINGS.bract, [ring(13, { len: 0.3, r: 0.26, y: -0.07, pBud: 0.5, pOpen: 2.1, seed: 13 })], d), mat: 'green', color: '#4f7a33' },
      disc: { geo: () => discGeometry(0.42, 0.09), mat: 'disc' },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.25, p.mid], [0.75, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        if (f) return;
        veins(g, w, h, rng, p.base, 10, 0.12, 0.8);
        speckle(g, w, h, rng, 300, 0.04);
      }),
      inner: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.3, mix(p.mid, p.base, 0.25)], [1, p.mid]]),
      disc: (k, p, flat) => discTex(k, flat, { ...two('sunflower').disc, ...(p.disc || {}) }, 520, 2.4),
    },
    head: (rng, size) => [headSlot('bract', { s: size }), headSlot('outer', { s: size, yaw: rng.range(0, TAU) }), headSlot('inner', { s: size, yaw: rng.range(0, TAU), lag: 0.1 }), headSlot('disc', { s: size, sBud: 0.55 })],
  },

  daisy: {
    size: [0.15, 0.17], space: 0.12, stemR: 0.009, open: [0.9, 1.0], lift: 0.04, bloomDur: 2.2,
    parts: {
      ring: { geo: (d) => rings(RINGS.daisy, [ring(21, { len: 0.62, r: 0.18, pBud: 0.3, pOpen: 1.48, seed: 21 }), ring(13, { len: 0.56, r: 0.17, y: 0.008, pBud: 0.22, pOpen: 1.36, phase: 0.15, seed: 22 })], d), mat: 'petal' },
      disc: { geo: () => discGeometry(0.22, 0.12), mat: 'disc' },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, mix(p.base, p.mid, 0.4)], [0.2, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        if (f) return;
        veins(g, w, h, rng, p.base, 3, 0.12, 0.5);
        speckle(g, w, h, rng, 200, 0.03);
      }),
      disc: (k, p, flat) => discTex(k, flat, { ...two('daisy').disc, ...(p.disc || {}) }, 180, 3.4),
    },
    head: (rng, size) => [headSlot('ring', { s: size, yaw: rng.range(0, TAU) }), headSlot('disc', { s: size, sBud: 0.7 })],
  },

  gerbera: {
    size: [0.19, 0.21], space: 0.15, stemR: 0.01, open: [0.92, 1.0], lift: 0.03, bloomDur: 2.3,
    parts: {
      ring: { geo: (d) => rings(RINGS.gerbera, [ring(22, { len: 0.68, r: 0.19, pBud: 0.25, pOpen: 1.5, seed: 31 }), ring(22, { len: 0.48, r: 0.18, y: 0.006, pBud: 0.18, pOpen: 1.28, phase: 0.14, seed: 32 })], d), mat: 'petal' },
      crown: { geo: (d) => rings(RINGS.crown, [ring(26, { len: 0.22, r: 0.15, y: 0.01, pBud: 0.2, pOpen: 0.9, seed: 33 })], d), mat: 'petal', tex: 'crown' },
      disc: { geo: () => discGeometry(0.2, 0.05), mat: 'disc' },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.3, p.mid], [0.85, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        if (f) return;
        veins(g, w, h, rng, p.edge || p.base, 6, 0.1, 0.6);
        speckle(g, w, h, rng, 200, 0.03);
      }),
      crown: (k, p, flat) => petalTex(k, flat, [[0, mix(p.base, '#3a2410', 0.3)], [1, p.mid]]),
      disc: (k, p, flat) => discTex(k, flat, p.disc || { cIn: '#2a160b', cOut: '#5a3414', rim: '#c9a23a' }, 140, 3),
    },
    head: (rng, size) => [headSlot('ring', { s: size, yaw: rng.range(0, TAU) }), headSlot('crown', { s: size, lag: 0.15 }), headSlot('disc', { s: size, sBud: 0.7 })],
  },

  cosmos: {
    size: [0.16, 0.18], space: 0.13, stemR: 0.007, open: [0.9, 1.0], lift: 0.06, bloomDur: 2.2,
    parts: {
      ring: { geo: (d) => rings(RINGS.cosmos, [ring(8, { len: 0.72, r: 0.1, pBud: 0.15, pOpen: 1.38, seed: 41, tiltJit: 0.1 })], d), mat: 'petal' },
      disc: { geo: () => discGeometry(0.15, 0.09), mat: 'disc' },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.16, p.mid], [0.9, mix(p.mid, p.tip, 0.6)], [1, p.tip]], (g, w, h, rng, f) => {
        if (f) return;
        veins(g, w, h, rng, p.base, 12, 0.13, 1.1, 0.3);
        speckle(g, w, h, rng, 200, 0.03);
      }),
      disc: (k, p, flat) => discTex(k, flat, { ...two('cosmos').disc, ...(p.disc || {}) }, 90, 4),
    },
    head: (rng, size) => [headSlot('ring', { s: size, yaw: rng.range(0, TAU) }), headSlot('disc', { s: size, sBud: 0.7 })],
  },

  peony: {
    size: [0.23, 0.27], space: 0.2, stemR: 0.013, open: [0.8, 1.0], lift: 0.01, bloomDur: 2.9,
    parts: {
      peonyInner: { geo: (d) => petalGeometry(...SHAPES.peonyInner, ...RES[Math.max(0, d - 1)].petal), mat: 'petal', tex: 'inner' },
      peonyMid: { geo: (d) => petalGeometry(...SHAPES.peonyMid, ...RES[d].petal), mat: 'petal' },
      peonyOuter: { geo: (d) => petalGeometry(...SHAPES.peonyOuter, ...RES[d].petal), mat: 'petal' },
      sepal: { geo: () => petalGeometry(...SHAPES.sepal, 4, 8), mat: 'green' },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, mix(p.base, p.mid, 0.4)], [0.35, p.mid], [0.88, mix(p.mid, p.tip, 0.6)], [1, p.tip]], (g, w, h, rng, f) => {
        if (f) return;
        across(g, w, h, 0.07);
        veins(g, w, h, rng, p.base, 18, 0.08);
        speckle(g, w, h, rng, 400, 0.03);
      }),
      inner: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.4, mix(p.base, p.mid, 0.6)], [1, p.mid]], (g, w, h, rng, f) => {
        if (!f) veins(g, w, h, rng, p.base, 14, 0.1);
      }),
    },
    head(rng, size) {
      const out = [];
      const N = 34;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        out.push(headSlot(i < 14 ? 'peonyInner' : i < 26 ? 'peonyMid' : 'peonyOuter', {
          yaw: i * GOLDEN + rng.range(-0.2, 0.2), r: size * lerp(0.03, 0.16, Math.pow(t, 1.1)), y: size * lerp(0.1, -0.03, t),
          s: size * lerp(0.42, 0.95, Math.pow(t, 0.7)) * rng.range(0.92, 1.08),
          pBud: lerp(0.04, 0.45, Math.pow(t, 1.2)), pOpen: lerp(0.18, 1.2, Math.pow(t, 1.5)) + rng.range(-0.06, 0.06),
          lag: (1 - t) * 0.3, tilt: rng.range(-0.12, 0.12),
        }));
      }
      for (let k = 0; k < 4; k++) out.push(headSlot('sepal', { yaw: (k * TAU) / 4 + 0.4, r: size * 0.09, y: -size * 0.06, s: size * 0.7, pBud: 0.4, pOpen: 1.9 }));
      return out;
    },
  },

  carnation: {
    size: [0.13, 0.15], space: 0.11, stemR: 0.008, open: [0.85, 1.0], lift: 0.03, bloomDur: 2.4,
    parts: {
      head: {
        geo: (d) => rings(RINGS.carn, [
          ring(9, { len: 0.62, r: 0.06, pBud: 0.25, pOpen: 1.3, seed: 51 }), ring(9, { len: 0.58, r: 0.05, y: 0.01, pBud: 0.18, pOpen: 1.0, phase: 0.35, seed: 52 }),
          ring(8, { len: 0.52, r: 0.04, y: 0.02, pBud: 0.1, pOpen: 0.7, phase: 0.1, seed: 53 }), ring(7, { len: 0.45, r: 0.02, y: 0.03, pBud: 0.05, pOpen: 0.38, phase: 0.5, seed: 54 }),
        ], d),
        mat: 'petal',
      },
      calyx: { geo: () => calyxGeometry(), mat: 'green', color: '#7f9e6a' },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.3, p.mid], [0.88, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        const stripe = p.stripe;
        g.save();
        for (let i = 0; i < (f ? 10 : 36); i++) {
          const x = rng.next() * w;
          g.globalAlpha = stripe ? 0.5 : f ? 0 : 0.07;
          g.strokeStyle = stripe || mix(p.mid, p.base, 0.5);
          g.lineWidth = stripe ? 1.5 + rng.next() * 2 : 1;
          g.beginPath();
          g.moveTo(w / 2 + (x - w / 2) * 0.2, h);
          g.lineTo(x, 0);
          g.stroke();
        }
        g.restore();
        if (!f) edges(g, w, h, p.edge, 0.35, 0.06);
      }),
    },
    head: (rng, size) => [headSlot('head', { s: size, yaw: rng.range(0, TAU) }), headSlot('calyx', { s: size })],
  },

  marigold: {
    size: [0.13, 0.16], space: 0.11, stemR: 0.008, open: [0.85, 1.0], lift: 0.03, bloomDur: 2.4,
    parts: {
      head: {
        geo: (d) => rings(RINGS.mari, [
          ring(11, { len: 0.55, r: 0.05, pBud: 0.3, pOpen: 1.42, seed: 61 }), ring(11, { len: 0.52, r: 0.045, y: 0.01, pBud: 0.22, pOpen: 1.15, phase: 0.28, seed: 62 }),
          ring(10, { len: 0.48, r: 0.04, y: 0.02, pBud: 0.15, pOpen: 0.9, phase: 0.1, seed: 63 }), ring(9, { len: 0.43, r: 0.03, y: 0.03, pBud: 0.08, pOpen: 0.65, phase: 0.4, seed: 64 }),
          ring(8, { len: 0.36, r: 0.02, y: 0.04, pBud: 0.03, pOpen: 0.4, phase: 0.2, seed: 65 }),
        ], d),
        mat: 'petal',
      },
      calyx: { geo: () => calyxGeometry(), mat: 'green', color: '#5f7f3a' },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.35, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        if (f) return;
        veins(g, w, h, rng, p.base, 8, 0.12, 1.0);
        edges(g, w, h, p.edge || p.base, 0.3, 0.07);
      }),
    },
    head: (rng, size) => [headSlot('head', { s: size, yaw: rng.range(0, TAU) }), headSlot('calyx', { s: size })],
  },

  hydrangea: {
    size: [0.26, 0.3], space: 0.21, stemR: 0.014, open: [0.95, 1.0], lift: 0, bloomDur: 2.8,
    parts: {
      a: { geo: (d) => rings(RINGS.floret4, [ring(4, { len: 0.5, r: 0.03, pBud: 0.35, pOpen: 1.42, seed: 71, jit: 0.15 })], d), mat: 'petal' },
      b: { geo: (d) => rings(RINGS.floret4, [ring(4, { len: 0.48, r: 0.03, pBud: 0.35, pOpen: 1.38, seed: 72, jit: 0.15, phase: 0.4 })], d), mat: 'petal', tex: 'b' },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, mix(p.mid, '#f1f4dc', 0.45)], [0.3, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        if (!f) veins(g, w, h, rng, p.base, 6, 0.1, 0.9);
      }),
      b: (k, p, flat) => petalTex(k, flat, [[0, mix(p.base, '#f1f4dc', 0.3)], [0.3, mix(p.mid, p.base, 0.3)], [1, p.mid]]),
    },
    head(rng, size) {
      const out = [], N = 56, Rb = 0.4 * size, c = 0.08 * size;
      for (let i = 0; i < N; i++) {
        const t = (i + 0.5) / N, polar = Math.acos(1 - t * 1.42), yaw = i * GOLDEN;
        out.push(headSlot(rng.next() < 0.55 ? 'a' : 'b', {
          yaw, r: Rb * Math.sin(polar), y: c + Rb * Math.cos(polar), s: size * rng.range(0.22, 0.27),
          pBud: polar, pOpen: polar, lag: rng.range(0, 0.35), sBud: 0.45, tilt: rng.range(-0.5, 0.5),
        }));
      }
      return out;
    },
  },

  lavender: {
    size: [0.24, 0.28], space: 0.05, stemR: 0.006, open: [1, 1], lift: 0.14, bloomDur: 2.2, stem: '#6d7f5a', thinHead: true,
    parts: {
      core: { geo: () => lavCore(), mat: 'green', color: '#6d7f5a', ink: false },
      a: { geo: () => budGeometry(), mat: 'tint', color: (p) => (p.florets ? p.florets[1] : p.mid), ink: false },
      b: { geo: () => budGeometry(), mat: 'tint', color: (p) => (p.florets ? p.florets[2] : p.tip), ink: false },
    },
    tex: {},
    head(rng, size) {
      const out = [headSlot('core', { s: size })];
      const W = 12;
      for (let j = 0; j < W; j++) {
        const f = j / (W - 1);
        for (let k = 0; k < 4; k++) {
          out.push(headSlot(rng.next() < 0.5 ? 'a' : 'b', {
            yaw: j * 0.8 + (k * TAU) / 4 + rng.range(-0.3, 0.3), r: size * 0.045 * (1 - 0.5 * f), y: size * (0.08 + 0.9 * f),
            s: size * 0.055 * (1 - 0.35 * f) * rng.range(0.85, 1.15), pBud: 0.15, pOpen: 0.55 + rng.range(-0.15, 0.15), lag: f * 0.55, sBud: 0.5,
          }));
        }
      }
      return out;
    },
  },

  sakura: {
    size: [0.2, 0.24], space: 0.16, stemR: 0.009, open: [0.9, 1.0], lift: 0.04, bloomDur: 2.4, stem: '#5b4032', upright: true,
    parts: {
      bloom: { geo: (d) => rings(RINGS.sakura, [ring(5, { len: 0.45, r: 0.03, pBud: 0.3, pOpen: 1.28, seed: 81 })], d), mat: 'petal' },
      stamens: { geo: () => tuft(14, { len: 0.2, spread: 0.55, fil: two('sakura').stamens.color, anth: two('sakura').stamens.anther, w: 0.006, ar: 0.016 }), mat: 'vertex', ink: false },
      bud: { geo: () => budGeometry(), mat: 'tint', color: (p) => mix(p.base, p.mid, 0.4) },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.35, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        if (!f) veins(g, w, h, rng, p.base, 5, 0.1, 0.8);
      }),
    },
    head(rng, size) {
      const out = [];
      for (let i = 0; i < 5; i++) {
        const yaw = i * 1.37 + rng.range(-0.3, 0.3), polar = rng.range(0.35, 1.25), d = size * 0.28;
        const o = { yaw, r: d * Math.sin(polar), y: d * Math.cos(polar) - size * 0.05, pBud: polar, pOpen: polar };
        out.push(headSlot('bloom', { ...o, s: size * rng.range(0.42, 0.5), lag: rng.range(0, 0.3), sBud: 0.5, tilt: rng.range(-1, 1) }));
        out.push(headSlot('stamens', { ...o, s: size * 0.45, lag: 0.35, sBud: 0.1 }));
      }
      for (let i = 0; i < 3; i++) {
        const yaw = rng.range(0, TAU), polar = rng.range(0.6, 1.4), d = size * 0.3;
        out.push(headSlot('bud', { yaw, r: d * Math.sin(polar), y: d * Math.cos(polar) - size * 0.08, s: size * 0.07, pBud: polar, pOpen: polar }));
      }
      return out;
    },
  },

  lotus: {
    size: [0.28, 0.32], space: 0.23, stemR: 0.014, open: [0.85, 1.0], lift: 0.02, bloomDur: 3.0,
    parts: {
      petals: {
        geo: (d) => rings(RINGS.lotus, [
          ring(8, { len: 1.0, r: 0.12, pBud: 0.2, pOpen: 1.12, seed: 91, tiltJit: 0.08 }),
          ring(8, { len: 0.92, r: 0.1, y: 0.01, pBud: 0.12, pOpen: 0.75, phase: TAU / 16, seed: 92 }),
          ring(6, { len: 0.78, r: 0.08, y: 0.02, pBud: 0.06, pOpen: 0.42, phase: 0.2, seed: 93 }),
        ], d),
        mat: 'petal',
      },
      pod: { geo: () => lotusPod(), mat: 'disc', tex: 'pod' },
      stamens: { geo: () => tuft(36, { len: 0.16, spread: 0.9, r0: 0.17, fil: '#f2d36b', anth: '#e0a020', w: 0.008, ar: 0.014, seed: 5 }), mat: 'vertex', ink: false },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.45, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        if (f) return;
        veins(g, w, h, rng, p.tip, 14, 0.08, 0.9, 0.4);
        speckle(g, w, h, rng, 300, 0.03);
      }),
      pod: (k, p, flat) => canvasTex(k + (flat ? ':f' : ':r'), 128, 128, (g, w, h) => {
        const d = two('lotus').disc;
        g.fillStyle = flat ? pop(d.cOut) : d.cOut;
        g.fillRect(0, 0, w, h);
        g.fillStyle = flat ? pop(d.seed) : d.seed;
        for (let i = 0; i < 13; i++) {
          const r = i === 0 ? 0 : i < 6 ? 22 : 42, a = (i * TAU) / (i < 6 ? 5 : 7);
          g.beginPath();
          g.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 7, 0, TAU);
          g.fill();
        }
      }),
    },
    head: (rng, size) => [headSlot('petals', { s: size, yaw: rng.range(0, TAU) }), headSlot('pod', { s: size, y: size * 0.02, sBud: 0.6, lag: 0.2 }), headSlot('stamens', { s: size, y: size * 0.02, sBud: 0.4, lag: 0.3 })],
  },

  jasmine: {
    size: [0.14, 0.16], space: 0.1, stemR: 0.006, open: [0.9, 1.0], lift: 0.04, bloomDur: 2.2,
    parts: {
      floret: { geo: (d) => rings(RINGS.mogra, [ring(6, { len: 0.5, r: 0.02, pBud: 0.15, pOpen: 1.2, seed: 101 }), ring(6, { len: 0.42, r: 0.015, y: 0.01, pBud: 0.08, pOpen: 0.7, phase: TAU / 12, seed: 102 })], d), mat: 'petal' },
      bud: { geo: () => budGeometry(), mat: 'tint', color: (p) => p.bud || '#f3d9df' },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.25, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        if (!f) veins(g, w, h, rng, p.base, 4, 0.08, 0.6);
      }),
    },
    head(rng, size) {
      const out = [];
      for (let i = 0; i < 5; i++) {
        const yaw = i * 1.26 + rng.range(-0.2, 0.2), polar = i === 0 ? 0.1 : rng.range(0.6, 1.1), d = size * 0.3;
        out.push(headSlot('floret', { yaw, r: d * Math.sin(polar), y: d * Math.cos(polar), s: size * 0.55, pBud: polar, pOpen: polar, lag: rng.range(0, 0.3), sBud: 0.6 }));
      }
      for (let i = 0; i < 3; i++) {
        const yaw = rng.range(0, TAU), polar = rng.range(0.8, 1.5), d = size * 0.32;
        out.push(headSlot('bud', { yaw, r: d * Math.sin(polar), y: d * Math.cos(polar), s: size * 0.09, pBud: polar, pOpen: polar }));
      }
      return out;
    },
  },

  hibiscus: {
    size: [0.3, 0.34], space: 0.24, stemR: 0.013, open: [0.9, 1.0], lift: 0.01, bloomDur: 2.8,
    parts: {
      petals: { geo: (d) => rings(RINGS.hibiscus, [ring(5, { len: 1.0, r: 0.04, pBud: 0.12, pOpen: 1.18, tilt: 0.28, tiltJit: 0.04, seed: 111 })], d), mat: 'petal' },
      column: { geo: (d, p) => hibColumn(p.column || two('hibiscus').column.color, p.pollen || two('hibiscus').column.pollen, two('hibiscus').column.stigma), mat: 'vertex', byColour: true, ink: false },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.18, p.base], [0.3, p.mid], [0.85, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        if (f) return;
        veins(g, w, h, rng, p.base, 18, 0.16, 1.1, 0.2);
        speckle(g, w, h, rng, 300, 0.04);
      }),
    },
    head: (rng, size) => [headSlot('petals', { s: size, yaw: rng.range(0, TAU) }), headSlot('column', { s: size * 0.85, pBud: 0.05, pOpen: 0.28, sBud: 0.3, lag: 0.3 })],
  },

  orchid: {
    size: [0.2, 0.24], space: 0.17, stemR: 0.008, open: [0.95, 1.0], lift: 0.03, bloomDur: 2.6, upright: true,
    parts: {
      sepal: { geo: (d) => petalGeometry(...SHAPES.orchSepal, ...RES[Math.max(0, d - 1)].petal), mat: 'petal' },
      petal: { geo: (d) => petalGeometry(...SHAPES.orchPetal, ...RES[d].petal), mat: 'petal' },
      lip: { geo: (d) => petalGeometry(...SHAPES.orchLip, ...RES[Math.max(0, d - 1)].petal), mat: 'petal', tex: 'lip' },
      column: { geo: () => orchColumn(), mat: 'vertex', ink: false },
    },
    tex: {
      petal: (k, p, flat) => petalTex(k, flat, [[0, p.base], [0.3, p.mid], [1, p.tip]], (g, w, h, rng, f) => {
        if (f) return;
        veins(g, w, h, rng, p.base, 9, 0.1, 0.9);
        speckle(g, w, h, rng, 200, 0.03);
      }),
      lip: (k, p, flat) => canvasTex(k + (flat ? ':f' : ':r'), 128, 256, (g, w, h, rng) => {
        const C = (c) => (flat ? pop(c) : c);
        grad(g, w, h, [[0, C(p.throat || '#f2c23a')], [0.3, C(p.lip || p.base)], [1, C(mix(p.lip || p.base, p.mid, 0.3))]]);
        g.fillStyle = C(p.spot || p.base);
        for (let i = 0; i < (flat ? 10 : 40); i++) {
          g.globalAlpha = flat ? 1 : 0.6 + rng.next() * 0.4;
          g.beginPath();
          g.arc(w * (0.5 + (rng.next() - 0.5) * 0.6), h * (0.55 + rng.next() * 0.35), 1.5 + rng.next() * 2.5, 0, TAU);
          g.fill();
        }
        g.globalAlpha = 1;
      }),
    },
    head(rng, size) {
      const S = (part, yaw, s, pOpen, o = {}) => headSlot(part, { yaw, r: size * 0.03, s: size * s, pBud: 0.2, pOpen: pOpen + rng.range(-0.04, 0.04), tilt: rng.range(-0.05, 0.05), ...o });
      return [
        S('sepal', 0, 0.78, 1.45), S('sepal', 2.3, 0.72, 1.5), S('sepal', -2.3, 0.72, 1.5),
        S('petal', 1.15, 0.7, 1.52, { lag: 0.05 }), S('petal', -1.15, 0.7, 1.52, { lag: 0.05 }),
        S('lip', Math.PI, 0.27, 1.42, { lag: 0.12, r: size * 0.04 }),
        headSlot('column', { s: size * 0.5, pBud: 0, pOpen: 0.25, sBud: 0.3, lag: 0.2 }),
      ];
    },
  },
};

// The picture painted on falling petals: the main flower's own petal.
export function fallTexture(kind, ci, pal, flat) {
  const K = KINDS3D[kind];
  const painter = K.tex.petal;
  if (painter) return painter(`${kind}|${ci}|petal`, pal, flat);
  return petalTex(`${kind}|${ci}|fall`, flat, [[0, pal.base], [0.4, pal.mid], [1, pal.tip]]);
}

export function partTexture(kind, part, ci, pal, flat) {
  const K = KINDS3D[kind], P = K.parts[part];
  const key = P.tex || (P.mat === 'disc' ? 'disc' : 'petal');
  return K.tex[key](`${kind}|${ci}|${key}`, pal, flat);
}

export const partColor = (kind, part, pal) => {
  const c = KINDS3D[kind].parts[part].color;
  return typeof c === 'function' ? c(pal) : c || '#4b7b3e';
};

export { hipGeometry, RES };
