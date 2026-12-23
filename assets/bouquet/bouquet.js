// One bouquet, built from a bouquet spec (see catalog.js): flower heads on a
// dome (or packed in a heart box), stems, greens and baby's breath, and the
// container: paper and a ribbon, a vase, a basket or a box.
// update(T, time) poses everything for the opening animation.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, GOLDEN, clamp, lerp, smooth, easeOutCubic, easeInOutCubic, easeOutBack, win, makeRng, noise2, petalGeometry, ribbonGeometry, tube, basisQuat } from './geo.js';
import { KINDS3D, SHAPES, RES, hipGeometry } from './flora3d.js';
import { FLOWERS, WRAPS, RIBBONS, colourIndex, seedOf, mainFlower } from './catalog.js';

export const BIND = new THREE.Vector3(0, -0.62, 0); // where the ribbon ties
const RB = 0.085; // paper radius at the tie
const UP = new THREE.Vector3(0, 1, 0), XA = new THREE.Vector3(1, 0, 0), ZA = new THREE.Vector3(0, 0, 1);
const PLACEHOLDER = new THREE.MeshBasicMaterial();

// how each arrangement holds its flowers
const ARR = {
  wrapped: { domeC: [0, -0.68, -0.04], domeR: 1.05, tilt: 0.14, paper: true, tie: true, stems: 'bundle', elev: 0.36, greens: { salal: 10, euc: 7, filler: 8, fern: 5 } },
  tied: { domeC: [0, -0.98, -0.04], domeR: 1.05, tilt: 0.2, capMin: 0.45, tie: true, stems: 'bundle', elev: 0.34, greens: { salal: 9, euc: 7, filler: 8, fern: 5 } },
  vase: { domeC: [0, -1.22, -0.02], domeR: 1.0, tilt: 0.3, capMin: 0.58, stems: 'vase', container: 'vase', elev: 0.34, greens: { salal: 8, euc: 6, filler: 7, fern: 4 } },
  basket: { domeC: [0, -1.22, -0.02], domeR: 0.95, tilt: 0.3, capMin: 0.62, stems: 'short', container: 'basket', elev: 0.36, greens: { salal: 12, euc: 5, filler: 7, fern: 6 } },
  box: { plane: true, stems: 'none', container: 'box', elev: 0.62, greens: { salal: 9, euc: 0, filler: 6, fern: 0 } },
  single: { single: true, elev: 0.08, greens: { salal: 2, euc: 1, filler: 1, fern: 1 } },
};
export const arrangementElevation = (a) => (ARR[a] || ARR.wrapped).elev;

// ---------- paper ----------
const SHEETS = [
  { phi0: -Math.PI, phi1: Math.PI, rs: 0.97, front: -0.02, back: 0.5, peaks: 7, peakAmp: 0.08, pleat: 0.035, bottom: -1.0 },
  { phi0: -2.6, phi1: 1.45, rs: 1.03, front: -0.11, back: 0.38, peaks: 2, peakAmp: 0.1, pleat: 0.05, bottom: -1.04 },
  { phi0: -1.45, phi1: 2.6, rs: 1.07, front: -0.17, back: 0.32, peaks: 2, peakAmp: 0.11, pleat: 0.055, bottom: -1.08 },
];
const wrapAngle = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
function sheetTop(o, phi) {
  if (phi < o.phi0 - 1e-6 || phi > o.phi1 + 1e-6) return -Infinity;
  const a = (phi - o.phi0) / (o.phi1 - o.phi0);
  return lerp(o.front, o.back, (1 - Math.cos(phi)) / 2) + o.peakAmp * Math.pow(Math.abs(((a * o.peaks) % 1) * 2 - 1), 1.8);
}
const paperRim = (phi) => Math.max(...SHEETS.map((o) => sheetTop(o, wrapAngle(phi)))) + 0.035;

export function paperR(y) {
  const d = y - BIND.y, S = Math.sqrt(d * d + 0.0009);
  return d >= 0 ? RB + 0.95 * (Math.exp(-0.05) - Math.exp(-S / 0.6)) : RB + 0.11 * (S - 0.03);
}

function paperSheet(o, rng) {
  const nPhi = 96, nY = 44, span = o.phi1 - o.phi0, full = span > TAU - 0.01;
  const pos = new Float32Array((nPhi + 1) * (nY + 1) * 3), uv = new Float32Array((nPhi + 1) * (nY + 1) * 2);
  const ph = rng.range(0, TAU), ph2 = rng.range(0, 50);
  let k = 0, q = 0;
  for (let i = 0; i <= nPhi; i++) {
    const a = i / nPhi, phi = o.phi0 + span * a, cs = Math.cos(phi), sn = Math.sin(phi);
    const top = sheetTop(o, phi) + 0.025 * noise2(cs * 2 + ph2, sn * 2);
    for (let j = 0; j <= nY; j++) {
      const y = lerp(o.bottom, top, j / nY);
      const up = smooth(BIND.y, BIND.y + 0.35, y);
      let r = paperR(y) * o.rs;
      r *= 1 + o.pleat * up * Math.sin(phi * 7 + ph);
      r += up * 0.014 * noise2(cs * 3 + ph2, sn * 3 + y * 7);
      r += 0.07 * smooth(top - 0.3, top, y);
      if (!full) r += 0.025 * up * (1 - smooth(0, 0.07, Math.min(a, 1 - a)));
      pos[k++] = r * sn;
      pos[k++] = y;
      pos[k++] = r * cs;
      uv[q++] = a * span * 0.9;
      uv[q++] = (y - o.bottom) * 0.7;
    }
  }
  return gridGeometry(pos, uv, nPhi, nY);
}

function gridGeometry(pos, uv, nA, nB) {
  const index = [];
  for (let i = 0; i < nA; i++) {
    for (let j = 0; j < nB; j++) {
      const a = i * (nB + 1) + j, b = a + nB + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function bandGeometry(radiusAt, y0 = BIND.y, h = 0.068) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const y = y0 - h / 2 + (h * i) / 8;
    pts.push(new THREE.Vector2(radiusAt(y) + 0.006 * Math.sin((i / 8) * Math.PI), y));
  }
  return new THREE.LatheGeometry(pts, 56);
}

// A bow facing +Z, centred on C. k scales it.
function bowGeometry(C, k = 1, tails = 1) {
  const V = (x, y, z) => new THREE.Vector3(x * k, y * k, z * k).add(C);
  const parts = [];
  for (const s of [-1, 1]) {
    const loop = new THREE.CatmullRomCurve3(
      [V(0, 0, 0.01), V(s * 0.06, 0.05, 0.03), V(s * 0.15, 0.08, 0.035), V(s * 0.205, 0.03, 0.025), V(s * 0.18, -0.035, 0.02), V(s * 0.08, -0.03, 0.025)],
      true, 'centripetal',
    );
    parts.push(ribbonGeometry(loop, { width: 0.066 * k, segs: 72, side: (t, P, T) => new THREE.Vector3(-T.y, T.x, 0.45) }));
    const tail = new THREE.CatmullRomCurve3(
      [V(s * 0.01, -0.01, 0.015), V(s * 0.045, -0.1 * tails, 0.035), V(s * 0.08, -0.21 * tails, 0.04), V(s * 0.075, -0.33 * tails, 0.035), V(s * 0.105, -0.43 * tails, 0.025)],
      false, 'centripetal',
    );
    parts.push(ribbonGeometry(tail, { width: 0.052 * k, segs: 44, side: new THREE.Vector3(1, 0, 0.35 * s), twist: s * 0.5 }));
  }
  const knot = new THREE.SphereGeometry(0.03 * k, 14, 10);
  knot.scale(1.2, 1, 0.8);
  knot.translate(C.x, C.y, C.z + 0.012 * k);
  parts.push(knot);
  const geo = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return geo;
}

// ---------- containers ----------
function lathe(profile, segs = 48) {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segs);
}
const VASE_OUT = [[0.001, -1.56], [0.2, -1.56], [0.24, -1.5], [0.3, -1.3], [0.29, -1.12], [0.2, -0.9], [0.145, -0.76], [0.15, -0.66], [0.172, -0.6]];
function vaseR(y) {
  for (let i = 2; i < VASE_OUT.length; i++) {
    const [x0, y0] = VASE_OUT[i - 1], [x1, y1] = VASE_OUT[i];
    if (y <= y1) return lerp(x0, x1, clamp((y - y0) / (y1 - y0), 0, 1));
  }
  return VASE_OUT[VASE_OUT.length - 1][0];
}
function vaseParts() {
  const inner = [];
  for (let i = 0; i <= 18; i++) {
    const y = lerp(-0.6, -1.52, i / 18);
    inner.push([Math.max(0.001, vaseR(y) - 0.016), y]);
  }
  const glass = lathe([...VASE_OUT, [0.158, -0.598], ...inner, [0.001, -1.52]]);
  const lvl = -0.98, water = [[0.001, -1.515]];
  for (let i = 0; i <= 10; i++) {
    const y = lerp(-1.515, lvl, i / 10);
    water.push([vaseR(y) - 0.022, y]);
  }
  water.push([0.001, lvl]);
  return { glass, water: lathe(water, 40) };
}

const BASKET = { rim: -0.55, rimR: 0.64, bottom: -1.02, botR: 0.46 };
function basketParts() {
  const { rim, rimR, bottom, botR } = BASKET;
  const body = lathe([[0.001, bottom], [botR, bottom], [lerp(botR, rimR, 0.55), lerp(bottom, rim, 0.5)], [rimR, rim], [rimR - 0.03, rim], [lerp(botR, rimR, 0.55) - 0.03, lerp(bottom, rim, 0.5)], [botR - 0.03, bottom + 0.03], [0.001, bottom + 0.03]], 56);
  const ring = new THREE.TorusGeometry(rimR, 0.035, 8, 64);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, rim, 0);
  const handle = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-rimR + 0.02, rim, 0), new THREE.Vector3(-0.55, 0.05, -0.03), new THREE.Vector3(0, 0.55, -0.06), new THREE.Vector3(0.55, 0.05, -0.03), new THREE.Vector3(rimR - 0.02, rim, 0)]), 64, 0.032, 8, false);
  const fill = new THREE.CircleGeometry(rimR - 0.03, 40);
  fill.rotateX(-Math.PI / 2);
  fill.translate(0, rim - 0.07, 0);
  return { body, rimGeo: mergeGeometries([ring, handle]), fill };
}

// heart outline, about 2 wide, point towards +Z (the viewer), lobes behind
function heartPoly(n = 72) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU;
    pts.push([Math.pow(Math.sin(t), 3), (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]);
  }
  let cx = 0, cy = 0;
  for (const [x, y] of pts) { cx += x; cy += y; }
  cx /= n;
  cy /= n;
  return pts.map(([x, y]) => [x - cx, y - cy]);
}
const polyArea = (pts) => Math.abs(pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + x * y2 - x2 * y; }, 0) / 2);
function inPoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function edgeDist(pts, x, y) {
  let m = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    m = Math.min(m, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return inPoly(pts, x, y) ? m : -m;
}
const BOX = { top: -0.46, depth: 0.34 };
function heartShape(pts, s, inset = 0) {
  const sh = new THREE.Shape();
  pts.forEach(([x, y], i) => {
    const l = Math.hypot(x, y) || 1, k = s - (inset * 1) / Math.max(0.4, l);
    const px = x * k, py = y * k;
    if (i === 0) sh.moveTo(px, py);
    else sh.lineTo(px, py);
  });
  sh.closePath();
  return sh;
}
function boxParts(pts, s) {
  const outer = heartShape(pts, s), inner = heartShape(pts, s, 0.045);
  outer.holes.push(new THREE.Path(inner.getPoints().reverse()));
  const walls = new THREE.ExtrudeGeometry(outer, { depth: BOX.depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 4 });
  walls.rotateX(-Math.PI / 2);
  walls.translate(0, BOX.top - BOX.depth, 0);
  const fill = new THREE.ShapeGeometry(heartShape(pts, s, 0.03));
  fill.rotateX(-Math.PI / 2);
  fill.translate(0, BOX.top - 0.07, 0);
  const lid = new THREE.ExtrudeGeometry(heartShape(pts, s * 1.03), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 4 });
  return { walls, fill, lid };
}

// ---------- the bouquet ----------
export function buildBouquet(spec, { detail = 2 } = {}) {
  const A = ARR[spec.arrangement] || ARR.wrapped;
  const seed = seedOf(spec.id || 'x');
  const rng = makeRng(seed);
  const root = new THREE.Group();
  const parts = []; // { obj, mat }: mat describes the material the look should give it
  const pools = new Map(); // key -> { n, kind, part, ci, mesh, morph }
  const take = (key, info) => {
    let p = pools.get(key);
    if (!p) pools.set(key, (p = { n: 0, ...info }));
    return p.n++;
  };
  const add = (obj, mat, parent = root) => {
    obj.matrixAutoUpdate = false;
    parent.add(obj);
    parts.push({ obj, mat });
    return obj;
  };
  const noInk = [], thin = [];

  // heads
  const heads = [];
  for (const f of spec.flowers) {
    const K = KINDS3D[f.kind], ci = colourIndex(f.kind, f.colour), pal = FLOWERS[f.kind].colours[ci];
    for (let i = 0; i < f.count; i++) {
      heads.push({ kind: f.kind, K, ci, pal, size: rng.range(K.size[0], K.size[1]), space: K.space * rng.range(0.95, 1.05), order: K.space + rng.range(0, 0.06) });
    }
  }
  heads.sort((a, b) => b.order - a.order); // big flowers take the middle

  let layout;
  if (A.single) layout = layoutSingle(heads, rng);
  else if (A.plane) layout = layoutBox(heads, rng);
  else layout = layoutDome(A, heads, rng);

  for (const h of heads) {
    h.slots = h.K.head(rng, h.size, h.pal);
    if (h.K.hip) h.slots.push({ part: 'hip', yaw: 0, r: 0, y: 0, s: h.size * h.K.hip, pBud: 0, pOpen: 0, lag: 0, tilt: 0 });
    for (const s of h.slots) {
      s.pos = new THREE.Vector3(s.r * Math.sin(s.yaw), s.y, s.r * Math.cos(s.yaw));
      s.qYaw = new THREE.Quaternion().setFromAxisAngle(UP, s.yaw);
      s.qTilt = new THREE.Quaternion().setFromAxisAngle(ZA, s.tilt || 0);
      const key = s.part === 'hip' ? 'hip' : `${h.kind}|${s.part}|${h.ci}`;
      s.idx = take(key, { kind: h.kind, part: s.part, ci: h.ci, pal: h.pal });
      s.key = key;
    }
  }

  // stems
  const stemFrom = [];
  heads.forEach((h, i) => {
    const r = h.K.stemR * rng.range(0.9, 1.1);
    let pts = null;
    if (A.stems === 'bundle' || A.stems === 'vase') {
      const ang = i * GOLDEN * 1.3, rad = (A.stems === 'vase' ? 0.07 : 0.045) * Math.sqrt((i + 0.5) / heads.length);
      const off = new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
      const top = h.P.clone().addScaledVector(h.face, -0.025);
      const p1 = h.P.clone().addScaledVector(h.face, -0.2);
      const bind = BIND.clone().add(off);
      const bottom = A.stems === 'vase'
        ? BIND.clone().add(new THREE.Vector3(-off.x * 2.2, -0.84, -off.z * 2.2))
        : bind.clone().add(new THREE.Vector3(off.x * 0.6, -0.56, off.z * 0.6));
      pts = [top, p1, p1.clone().lerp(bind, 0.5), bind, bottom];
      h.from = BIND.clone();
    } else if (A.stems === 'short') {
      const top = h.P.clone().addScaledVector(h.face, -0.025);
      const bottom = h.P.clone().addScaledVector(h.face, -0.3);
      pts = [top, top.clone().lerp(bottom, 0.5), bottom];
      h.from = bottom.clone();
    } else if (A.single) {
      const top = h.P.clone().addScaledVector(h.face, -0.025);
      pts = [top, h.P.clone().addScaledVector(h.face, -0.22), new THREE.Vector3(0.035, -0.35, 0.01), new THREE.Vector3(-0.02, -0.85, 0), new THREE.Vector3(0.01, -1.4, 0)];
      h.from = new THREE.Vector3(0.01, -1.4, 0);
    } else {
      h.from = h.P.clone().addScaledVector(h.face, -0.32); // rises out of the box
    }
    if (pts) {
      h.stem = add(new THREE.Mesh(tube(pts, r * (A.single ? 1.25 : 1), A.single ? 60 : 44, 6), PLACEHOLDER), { role: 'stem', color: h.K.stem || '#47723d' });
      thin.push(h.stem);
    }
    stemFrom.push(h.from);
  });

  // greens: how many of each
  const gs = spec.greens || {}, amt = gs.amount ?? 1;
  const grow = Math.sqrt(Math.max(1, heads.length) / 15) * (layout.grow || 1);
  const howMany = (k) => (gs[k] ? Math.max(A.single ? 1 : 2, Math.round(A.greens[k] * amt * clamp(grow, 0.7, 1.5))) : 0);

  // the collar: where leaves come out, for each angle round the bouquet
  const collar = layout.collar;

  // big dark leaves around the edge
  const salal = [];
  const nSalal = A.single ? (gs.salal ? 2 : 0) : howMany('salal');
  for (let i = 0; i < nSalal; i++) {
    if (A.single) {
      const y = i ? -0.6 : -0.32, sgn = i ? -1 : 1;
      const base = new THREE.Vector3(sgn * 0.012, y, 0.01);
      const D = new THREE.Vector3(sgn * 0.8, 0.55, 0.25).normalize();
      salal.push({ pos: base, q: basisQuat(D, new THREE.Vector3(0, 0, 1)), qFold: basisQuat(new THREE.Vector3(sgn * 0.1, 1, 0).normalize(), new THREE.Vector3(0, 0, 1)), len: 0.2, at: 1.6 + i * 0.3, idx: take('salal', {}) });
      continue;
    }
    const phi = (i / nSalal) * TAU + rng.range(-0.18, 0.18);
    const c = collar(phi);
    const back = (1 - Math.cos(phi)) / 2;
    const elev = lerp(c.elev[0], c.elev[1], back) + rng.range(-0.08, 0.12);
    const D = c.out.clone().multiplyScalar(Math.cos(elev)).addScaledVector(UP, Math.sin(elev)).normalize();
    const side = new THREE.Vector3(c.out.z, 0, -c.out.x);
    const zH = new THREE.Vector3(0, -1, 0).addScaledVector(c.out, rng.range(-0.3, 0.3)).addScaledVector(side, rng.range(-0.4, 0.4));
    salal.push({
      pos: c.pos.clone(), q: basisQuat(D, zH), qFold: basisQuat(UP, c.out.clone().negate()),
      len: rng.range(0.22, 0.3) * (c.leaf || 1), at: 1.9 + back * 0.5 + rng.range(0, 0.5), idx: take('salal', {}),
    });
  }

  // eucalyptus sprigs poking out between the flowers
  const sprigs = [];
  const nEuc = howMany('euc');
  for (let i = 0; i < nEuc; i++) {
    const phi = (i / nEuc) * TAU + 0.45 + rng.range(-0.25, 0.25);
    const c = collar(phi);
    const start = c.start.clone();
    const mid = c.pos.clone().addScaledVector(c.out, -0.05);
    const tip = c.pos.clone().addScaledVector(c.out, rng.range(0.16, 0.28)).add(new THREE.Vector3(0, rng.range(0.1, 0.24), 0));
    const curve = new THREE.CatmullRomCurve3([start, mid, tip], false, 'centripetal');
    const stem = add(new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.0045, 5, false), PLACEHOLDER), { role: 'twig' });
    const leaves = [];
    for (let n = 0; n < 6; n++) {
      const f = n / 5, t = lerp(0.55, 0.98, f);
      const P = curve.getPointAt(t), Tn = curve.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(Tn, c.out).normalize();
      const len = lerp(0.115, 0.06, f) * rng.range(0.9, 1.1);
      for (const sg of [-1, 1]) {
        const D = side.clone().multiplyScalar(sg).addScaledVector(Tn, 0.5 + 0.3 * f).normalize();
        leaves.push({ pos: P.clone(), q: basisQuat(D, c.out.clone().addScaledVector(UP, 0.35)), len, f, idx: take('euc', {}) });
      }
    }
    sprigs.push({ stem, leaves, from: c.start.clone(), at: 1.5 + rng.range(0, 0.6) });
  }

  // fern fronds
  const fronds = [];
  const nFern = howMany('fern');
  for (let i = 0; i < nFern; i++) {
    const phi = (i / nFern) * TAU + 1.1 + rng.range(-0.3, 0.3);
    const c = collar(phi);
    const start = c.start.clone();
    const mid = c.pos.clone().add(new THREE.Vector3(0, 0.04, 0));
    const tip = c.pos.clone().addScaledVector(c.out, rng.range(0.28, 0.4)).add(new THREE.Vector3(0, rng.range(-0.02, 0.12), 0));
    const curve = new THREE.CatmullRomCurve3([start, mid, mid.clone().lerp(tip, 0.6).add(new THREE.Vector3(0, 0.05, 0)), tip], false, 'centripetal');
    const stem = add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.004, 4, false), PLACEHOLDER), { role: 'twig' });
    const leaves = [];
    const N = 14;
    for (let n = 0; n < N; n++) {
      const f = n / (N - 1), t = lerp(0.35, 0.99, f);
      const P = curve.getPointAt(t), Tn = curve.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(Tn, UP).normalize();
      const len = 0.1 * (1 - 0.75 * f) * rng.range(0.9, 1.1);
      for (const sg of [-1, 1]) {
        const D = side.clone().multiplyScalar(sg).addScaledVector(Tn, 0.35).normalize();
        leaves.push({ pos: P.clone(), q: basisQuat(D, UP), len, f, idx: take('fern', {}) });
      }
    }
    fronds.push({ stem, leaves, from: c.start.clone(), at: 1.7 + rng.range(0, 0.6) });
  }

  // baby's breath in the gaps
  const clusters = [];
  const nFill = howMany('filler');
  if (nFill) {
    const cands = layout.fillerSpots(rng);
    const taken = heads.map((h) => ({ p: h.P, r: h.space * 0.9 }));
    for (let c = 0; c < nFill; c++) {
      let best = cands[0], score = -Infinity;
      for (const p of cands) {
        let m = Infinity;
        for (const t of taken) m = Math.min(m, p.distanceTo(t.p) - t.r);
        if (m > score) {
          score = m;
          best = p;
        }
      }
      taken.push({ p: best, r: 0.08 });
      const cl = makeCluster(best, layout.outAt(best), layout.clusterStart(best, rng), rng, () => take('floret', {}));
      add(cl.twig, { role: 'twig' });
      noInk.push(cl.twig);
      clusters.push(cl);
    }
  }

  // the container
  const box = {}; // what update() needs to move
  const ribbon = RIBBONS[spec.ribbon] || RIBBONS.ivory;
  const ribbonMat = { role: 'ribbon', color: ribbon.color, twine: spec.ribbon === 'twine' };
  if (A.paper) {
    const W = WRAPS[spec.wrap] || WRAPS.kraft;
    const wrap = new THREE.Group();
    wrap.matrixAutoUpdate = false;
    root.add(wrap);
    SHEETS.forEach((s, i) => add(new THREE.Mesh(paperSheet(s, rng), PLACEHOLDER), { role: 'paper', index: i, color: W.sheets[i][0], kind: W.sheets[i][1] }, wrap));
    add(new THREE.Mesh(bandGeometry((y) => paperR(y) * 1.09 + 0.005), PLACEHOLDER), ribbonMat, wrap);
    box.wrap = wrap;
  }
  if (A.tie && !A.paper) {
    add(new THREE.Mesh(bandGeometry(() => 0.062), PLACEHOLDER), ribbonMat);
  }
  if (A.container === 'vase') {
    const v = vaseParts();
    box.vase = new THREE.Group();
    box.vase.matrixAutoUpdate = false;
    root.add(box.vase);
    const glass = add(new THREE.Mesh(v.glass, PLACEHOLDER), { role: 'glass' }, box.vase);
    glass.renderOrder = 2;
    const water = add(new THREE.Mesh(v.water, PLACEHOLDER), { role: 'water' }, box.vase);
    water.renderOrder = 1;
    add(new THREE.Mesh(bandGeometry(() => 0.158, -0.72, 0.05), PLACEHOLDER), ribbonMat, box.vase);
    box.bowAt = new THREE.Vector3(0, -0.72, 0.175);
    box.bowK = 0.8;
  }
  if (A.container === 'basket') {
    const b = basketParts();
    box.basket = new THREE.Group();
    box.basket.matrixAutoUpdate = false;
    root.add(box.basket);
    add(new THREE.Mesh(b.body, PLACEHOLDER), { role: 'wicker' }, box.basket);
    add(new THREE.Mesh(b.rimGeo, PLACEHOLDER), { role: 'wicker', dark: true }, box.basket);
    add(new THREE.Mesh(b.fill, PLACEHOLDER), { role: 'moss' }, box.basket);
    box.bowAt = new THREE.Vector3(-BASKET.rimR + 0.01, BASKET.rim + 0.02, 0.06);
    box.bowK = 0.85;
    box.bowTurn = -1.2;
  }
  if (A.container === 'box') {
    const W = WRAPS[spec.wrap] || WRAPS.kraft;
    const bp = boxParts(layout.heart, layout.heartS);
    box.box = new THREE.Group();
    box.box.matrixAutoUpdate = false;
    root.add(box.box);
    add(new THREE.Mesh(bp.walls, PLACEHOLDER), { role: 'box', color: W.box }, box.box);
    add(new THREE.Mesh(bp.fill, PLACEHOLDER), { role: 'box', color: W.box, inner: true }, box.box);
    box.lid = new THREE.Group();
    box.lid.matrixAutoUpdate = false;
    root.add(box.lid);
    const lidMesh = add(new THREE.Mesh(bp.lid, PLACEHOLDER), { role: 'box', color: W.box }, box.lid);
    lidMesh.matrix.identity();
    const zBack = Math.min(...layout.heart.map(([, y]) => -y * layout.heartS));
    const hb = -Math.min(...layout.heart.map(([, y]) => y)) * layout.heartS * 1.03;
    // open: standing behind the box, leaning back a little; closed: lying on top
    box.lidOpen = new THREE.Matrix4().compose(new THREE.Vector3(0, BOX.top - BOX.depth + hb * Math.cos(0.32) + 0.01, zBack - 0.1), new THREE.Quaternion().setFromAxisAngle(XA, -0.32), new THREE.Vector3(1, 1, 1));
    box.lidClosed = new THREE.Matrix4().compose(new THREE.Vector3(0, BOX.top + 0.015, 0), new THREE.Quaternion().setFromAxisAngle(XA, -Math.PI / 2), new THREE.Vector3(1, 1, 1));
    const front = Math.max(...layout.heart.map(([, y]) => -y)) * layout.heartS;
    box.bowAt = new THREE.Vector3(0, BOX.top - BOX.depth * 0.45, front * 0.97 + 0.03);
    box.bowK = 0.9;
  }

  // the bow
  let bowMesh = null, bowC = null;
  if (A.tie) {
    bowC = new THREE.Vector3(0, BIND.y + 0.004, (A.paper ? paperR(BIND.y) * 1.09 : 0.062) + 0.02);
    bowMesh = add(new THREE.Mesh(bowGeometry(bowC, A.paper ? 1 : 0.85), PLACEHOLDER), ribbonMat);
  } else if (A.single) {
    add(new THREE.Mesh(bandGeometry(() => 0.022, -0.78, 0.035), PLACEHOLDER), ribbonMat);
    bowC = new THREE.Vector3(0, -0.78, 0.04);
    bowMesh = add(new THREE.Mesh(bowGeometry(bowC, 0.62, 0.8), PLACEHOLDER), ribbonMat);
  } else if (box.bowAt) {
    bowC = box.bowAt;
    const g = bowGeometry(new THREE.Vector3(), box.bowK);
    if (box.bowTurn) g.rotateY(box.bowTurn);
    g.translate(bowC.x, bowC.y, bowC.z);
    bowMesh = add(new THREE.Mesh(g, PLACEHOLDER), ribbonMat, box.vase || box.basket || box.box || root);
  }

  // one instanced mesh per part kind and colour
  const geoCache = new Map();
  for (const [key, p] of pools) {
    let geo;
    let mat;
    if (key === 'hip') {
      geo = hipGeometry();
      mat = { role: 'green', color: '#4b7b3e' };
    } else if (key === 'salal' || key === 'euc' || key === 'fern') {
      geo = petalGeometry(SHAPES[key][0], null, key === 'salal' ? 6 : 4, key === 'salal' ? 12 : 8);
      mat = { role: key };
    } else if (key === 'floret') {
      geo = new THREE.IcosahedronGeometry(1, detail ? 1 : 0);
      mat = { role: 'filler' };
    } else {
      const P = KINDS3D[p.kind].parts[p.part];
      const gk = P.byColour ? key : `${p.kind}|${p.part}`;
      if (!geoCache.has(gk)) geoCache.set(gk, P.geo(detail, p.pal));
      geo = geoCache.get(gk);
      mat = P.mat === 'petal' || P.mat === 'disc' ? { role: P.mat, kind: p.kind, part: p.part, ci: p.ci } : P.mat === 'vertex' ? { role: 'vertex' } : { role: P.mat, color: typeof P.color === 'function' ? P.color(p.pal) : P.color || '#4b7b3e' };
      if (P.ink === false) p.noInk = true;
    }
    p.mesh = new THREE.InstancedMesh(geo, PLACEHOLDER, p.n);
    p.mesh.frustumCulled = false;
    p.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    p.morph = !!geo.morphAttributes.position;
    root.add(p.mesh);
    parts.push({ obj: p.mesh, mat });
    if (p.noInk || key === 'floret') noInk.push(p.mesh);
  }
  for (const h of heads) for (const s of h.slots) s.pool = pools.get(s.key);
  const salalMesh = pools.get('salal')?.mesh, eucMesh = pools.get('euc')?.mesh, fernMesh = pools.get('fern')?.mesh, floretMesh = pools.get('floret')?.mesh;

  // ---------- animation ----------
  const m4 = new THREE.Matrix4(), hm = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qp = new THREE.Quaternion();
  const p3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const morph = { morphTargetInfluences: [0] };
  const scaleAbout = (m, k, c) => m.makeScale(k, k, k).setPosition(c.x * (1 - k), c.y * (1 - k), c.z * (1 - k));
  const tiny = (x) => Math.max(1e-4, x);
  const morphEnd = Math.max(...heads.map((h) => h.bloomAt + h.bloomDur)) + 0.05;
  let morphSettled = false;
  const lidM = new THREE.Matrix4(), lp = new THREE.Vector3(), lq = new THREE.Quaternion(), ls = new THREE.Vector3(), lp2 = new THREE.Vector3(), lq2 = new THREE.Quaternion();

  // The finished bouquet's size: `box` upright, and `seen` as a camera at
  // elevation `el` sees it (its y extent is the height on screen).
  function measure(el = 0) {
    update(60, 0);
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    root.traverse((o) => o.isInstancedMesh && o.computeBoundingBox());
    const box = new THREE.Box3().setFromObject(root);
    root.rotation.set(el, 0, 0);
    root.updateMatrixWorld(true);
    const seen = new THREE.Box3().setFromObject(root);
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    root.traverse((o) => { if (o.isInstancedMesh) o.boundingBox = null; });
    morphSettled = false;
    return { box, seen };
  }

  function update(T, time) {
    const enter = easeOutCubic(win(T, 0, 1.6));
    root.position.y = lerp(-2.3, 0, enter);
    root.rotation.set(0, lerp(-1.1, 0, enter) + 0.05 * Math.sin(time * 0.31), 0.012 * Math.sin(time * 0.6));

    // the container arrives
    if (box.wrap) {
      const w = easeOutBack(win(T, 0.1, 1.4), 1.1);
      const sy = lerp(0.3, 1, w), sxz = lerp(0.45, 1, w);
      box.wrap.matrix.makeScale(sxz, sy, sxz).setPosition(BIND.x * (1 - sxz), BIND.y * (1 - sy), BIND.z * (1 - sxz));
      box.wrap.matrixWorldNeedsUpdate = true;
    }
    for (const g of [box.vase, box.basket, box.box]) {
      if (!g) continue;
      const k = tiny(lerp(0.6, 1, easeOutBack(win(T, 0.05, 1.1), 1.4)));
      scaleAbout(g.matrix, k, new THREE.Vector3(0, g === box.vase ? -1.56 : g === box.basket ? BASKET.bottom : BOX.top - BOX.depth, 0));
      g.matrixWorldNeedsUpdate = true;
    }
    if (box.lid) {
      const o = easeInOutCubic(win(T, 0.35, 1.3));
      box.lidClosed.decompose(lp, lq, ls);
      box.lidOpen.decompose(lp2, lq2, ls);
      lp.lerp(lp2, o).add(new THREE.Vector3(0, 0.35 * Math.sin(o * Math.PI), 0));
      lq.slerp(lq2, o);
      box.lid.matrix.compose(lp, lq, s3.setScalar(lerp(0.6, 1, easeOutBack(win(T, 0.05, 1.1), 1.4))));
      box.lid.matrixWorldNeedsUpdate = true;
    }

    // flowers rise, then open
    const sway = smooth(2, 5, T);
    for (const h of heads) {
      const k = lerp(0.32, 1, easeOutBack(win(T, h.riseAt, 1.15), 1.25));
      p3.copy(h.P).sub(h.from).multiplyScalar(k).add(h.from);
      q.setFromAxisAngle(h.swayAxis, 0.035 * Math.sin(time * 0.9 + h.ph) * sway).multiply(h.Q);
      hm.compose(p3, q, s3.setScalar(A.plane ? lerp(0.6, 1, (k - 0.32) / 0.68) : k));
      if (h.stem) {
        scaleAbout(h.stem.matrix, k, h.from);
        h.stem.matrixWorldNeedsUpdate = true;
      }
      const b = easeInOutCubic(win(T, h.bloomAt, h.bloomDur)) * h.open;
      for (const s of h.slots) {
        const bs = s.lag > 0 ? clamp((b - s.lag) / (1 - s.lag), 0, 1) : b;
        q2.copy(s.qYaw).multiply(qp.setFromAxisAngle(XA, lerp(s.pBud, s.pOpen, bs))).multiply(s.qTilt);
        const sc = s.s * (s.sBud != null ? lerp(s.sBud, 1, bs) : 1);
        m4.compose(s.pos, q2, s3.setScalar(sc)).premultiply(hm);
        s.pool.mesh.setMatrixAt(s.idx, m4);
        if (s.pool.morph) {
          morph.morphTargetInfluences[0] = bs;
          s.pool.mesh.setMorphAt(s.idx, morph);
        }
      }
    }

    for (const lf of salal) {
      const g = easeOutBack(win(T, lf.at, 0.9), 1.3);
      q.copy(lf.qFold).slerp(lf.q, clamp(g, 0, 1));
      m4.compose(lf.pos, q, s3.setScalar(tiny(lf.len * clamp(g * 1.1, 0, 1.1))));
      salalMesh.setMatrixAt(lf.idx, m4);
    }
    for (const [list, mesh] of [[sprigs, eucMesh], [fronds, fernMesh]]) {
      for (const sp of list) {
        const k = lerp(0.25, 1, easeOutCubic(win(T, sp.at, 1.2)));
        scaleAbout(hm, k, sp.from);
        sp.stem.matrix.copy(hm);
        sp.stem.matrixWorldNeedsUpdate = true;
        for (const lf of sp.leaves) {
          const g = easeOutBack(win(T, sp.at + 0.35 + lf.f * 0.7, 0.55), 1.6);
          m4.compose(lf.pos, lf.q, s3.setScalar(tiny(lf.len * g))).premultiply(hm);
          mesh.setMatrixAt(lf.idx, m4);
        }
      }
    }
    for (const c of clusters) {
      const k = lerp(0.3, 1, easeOutCubic(win(T, c.at, 1.0)));
      scaleAbout(hm, k, c.from);
      c.twig.matrix.copy(hm);
      c.twig.matrixWorldNeedsUpdate = true;
      for (const f of c.florets) {
        const r = tiny(f.r * easeOutBack(win(T, c.at + 0.5 + f.d * 0.8, 0.45), 2.0));
        m4.makeScale(r, r, r).setPosition(f.pos).premultiply(hm);
        floretMesh.setMatrixAt(f.idx, m4);
      }
    }

    if (bowMesh) {
      scaleAbout(bowMesh.matrix, tiny(easeOutBack(win(T, 4.3, 0.8), 2.2)), bowC);
      bowMesh.matrixWorldNeedsUpdate = true;
    }

    const morphing = T < morphEnd || !morphSettled;
    morphSettled = T >= morphEnd;
    for (const p of pools.values()) {
      p.mesh.instanceMatrix.needsUpdate = true;
      if (p.mesh.morphTexture && morphing) p.mesh.morphTexture.needsUpdate = true;
    }
  }

  // which materials this bouquet wants, for the look to fill in
  const main = mainFlower(spec);
  return {
    root,
    update,
    measure,
    count: heads.length,
    elevation: A.elev,
    main: { kind: main.kind, ci: colourIndex(main.kind, main.colour) },
    noInk,
    thin,
    setMaterials(get) {
      for (const p of parts) p.obj.material = get(p.mat);
    },
    dispose() {
      root.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.geometry) o.geometry.dispose();
      });
    },
  };
}

// ---------- layouts ----------
function layoutDome(A, heads, rng) {
  const C = new THREE.Vector3(...A.domeC), R = A.domeR;
  const AXIS = new THREE.Vector3(0, 1, A.tilt).normalize();
  const AQ = new THREE.Quaternion().setFromUnitVectors(UP, AXIS);
  const area = heads.reduce((s, h) => s + h.space * h.space, 0) * 1.15;
  let cap = Math.acos(clamp(1 - area / (2 * R * R), -1, 1));
  const capMax = 0.86;
  if (!(cap <= capMax)) {
    const k = Math.sqrt((2 * R * R * (1 - Math.cos(capMax))) / area);
    for (const h of heads) {
      h.size *= k;
      h.space *= k;
    }
    cap = capMax;
  }
  cap = Math.max(cap, A.capMin || 0.3);
  const dir = (theta, phi, out = new THREE.Vector3()) => out.set(Math.sin(theta) * Math.sin(phi), Math.cos(theta), Math.sin(theta) * Math.cos(phi)).applyQuaternion(AQ);
  const point = (theta, phi, r = R) => dir(theta, phi).multiplyScalar(r).add(C);
  const FOCUS = C.clone().add(new THREE.Vector3(0, -0.45, 0));
  const N = heads.length;
  const P = heads.map((h, i) => point(cap * 0.95 * Math.sqrt((i + 0.5) / N), i * GOLDEN + 0.7));
  const d = new THREE.Vector3(), v = new THREE.Vector3(), perp = new THREE.Vector3();
  const maxT = cap + 0.05;
  for (let it = 0; it < 90; it++) {
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        d.subVectors(P[i], P[j]);
        const len = d.length() || 1e-4, min = heads[i].space + heads[j].space;
        if (len < min) {
          d.multiplyScalar(((min - len) / len) * 0.5);
          P[i].add(d);
          P[j].sub(d);
        }
      }
    }
    for (let i = 0; i < N; i++) {
      v.subVectors(P[i], C).normalize();
      const c = clamp(v.dot(AXIS), -1, 1);
      if (Math.acos(c) > maxT) {
        perp.copy(v).addScaledVector(AXIS, -c).normalize();
        v.copy(AXIS).multiplyScalar(Math.cos(maxT)).addScaledVector(perp, Math.sin(maxT));
      }
      P[i].copy(C).addScaledVector(v, R);
    }
  }
  heads.forEach((h, i) => {
    const out = P[i].clone().sub(C).normalize();
    h.theta = Math.acos(clamp(out.dot(AXIS), -1, 1));
    h.P = P[i].addScaledVector(out, h.K.lift + rng.range(-0.025, 0.035));
    const face = h.P.clone().sub(FOCUS).normalize();
    if (h.K.faceUp) face.lerp(AXIS, h.K.faceUp).normalize();
    const tn = h.theta / maxT;
    h.riseAt = 0.6 + 0.8 * tn + rng.range(0, 0.15);
    h.bloomAt = 1.7 + 2.0 * tn + rng.range(0, 0.35);
    finish(h, face, rng);
  });

  const rimPoint = (phi) => point(cap, phi);
  const collar = (phi) => {
    const out = new THREE.Vector3(Math.sin(phi), 0, Math.cos(phi));
    if (A.paper) {
      const rim = paperRim(phi);
      return { pos: out.clone().multiplyScalar(paperR(rim) * 0.8).setY(rim - 0.01), out, elev: [0.22, 0.85], start: BIND.clone().add(new THREE.Vector3(out.x * 0.02, 0.04, out.z * 0.02)) };
    }
    if (A.container === 'basket') {
      return { pos: out.clone().multiplyScalar(BASKET.rimR * 0.92).setY(BASKET.rim + 0.03), out, elev: [-0.55, 0.35], leaf: 1.1, start: out.clone().multiplyScalar(0.3).setY(BASKET.rim - 0.25) };
    }
    const rp = rimPoint(phi);
    const rr = Math.hypot(rp.x, rp.z) * 0.78;
    return { pos: out.clone().multiplyScalar(rr).setY(rp.y - 0.06), out, elev: [-0.05, 0.7], start: BIND.clone().add(new THREE.Vector3(out.x * 0.02, 0.04, out.z * 0.02)) };
  };
  return {
    collar,
    grow: R / 1.05,
    fillerSpots: (r) => {
      const c = [];
      for (let i = 0; i < 600; i++) c.push(point(Math.sqrt(r.next()) * (cap + 0.1), r.next() * TAU, R + r.range(0.03, 0.08)));
      return c;
    },
    outAt: (p) => p.clone().sub(C).normalize(),
    clusterStart: (p, r) => (A.container === 'basket' ? p.clone().addScaledVector(p.clone().sub(C).normalize(), -0.3) : BIND.clone().add(new THREE.Vector3(r.range(-0.025, 0.025), 0.03, r.range(-0.025, 0.025)))),
  };
}

function finish(h, face, rng) {
  h.face = face;
  const zh = h.K.upright ? UP.clone().add(rng.inSphere(0.25)).add(new THREE.Vector3(0.001, 0, 0)) : rng.inSphere(1).add(new THREE.Vector3(0.001, 0, 0));
  h.Q = basisQuat(face, zh);
  h.swayAxis = new THREE.Vector3().crossVectors(face, UP);
  if (h.swayAxis.lengthSq() < 1e-6) h.swayAxis.set(1, 0, 0);
  h.swayAxis.normalize();
  h.open = rng.range(h.K.open[0], h.K.open[1]);
  h.bloomDur = h.K.bloomDur;
  h.ph = rng.range(0, TAU);
}

function layoutSingle(heads, rng) {
  const h = heads[0];
  h.size *= 1.15;
  h.P = new THREE.Vector3(0, 0.22, 0.04);
  h.riseAt = 0.5;
  h.bloomAt = 1.5;
  finish(h, new THREE.Vector3(0, 0.84, 0.54).normalize(), rng);
  const C = h.P.clone();
  return {
    collar: (phi) => {
      const out = new THREE.Vector3(Math.sin(phi), 0, Math.cos(phi));
      return { pos: C.clone().addScaledVector(out, 0.12).add(new THREE.Vector3(0, -0.22, -0.05)), out, elev: [0.3, 0.8], start: new THREE.Vector3(0, -0.5, 0) };
    },
    fillerSpots: () => [C.clone().add(new THREE.Vector3(0.2, -0.08, -0.08)), C.clone().add(new THREE.Vector3(-0.2, -0.06, -0.1))],
    outAt: (p) => p.clone().sub(new THREE.Vector3(0, -0.4, 0)).normalize(),
    clusterStart: () => new THREE.Vector3(0, -0.55, 0),
  };
}

function layoutBox(heads, rng) {
  const heart = heartPoly();
  const want = heads.reduce((s, h) => s + Math.PI * Math.pow(h.space * 0.95, 2), 0) / 0.78;
  const S = clamp(Math.sqrt(want / polyArea(heart)), 0.42, 1.25);
  const N = heads.length;
  // 2D points inside the heart (x right, y back: the lobes are behind)
  const P = [];
  for (let i = 0; i < N; i++) {
    for (let tries = 0; tries < 200; tries++) {
      const x = rng.range(-1, 1), y = rng.range(-1.1, 1);
      if (edgeDist(heart, x, y) > 0.15) {
        P.push([x * S, y * S]);
        break;
      }
    }
    if (P.length < i + 1) P.push([0, 0]);
  }
  const scaled = heart.map(([x, y]) => [x * S, y * S]);
  for (let it = 0; it < 120; it++) {
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], len = Math.hypot(dx, dy) || 1e-4, min = (heads[i].space + heads[j].space) * 0.92;
        if (len < min) {
          const k = ((min - len) / len) * 0.5;
          P[i][0] += dx * k;
          P[i][1] += dy * k;
          P[j][0] -= dx * k;
          P[j][1] -= dy * k;
        }
      }
    }
    for (let i = 0; i < N; i++) {
      const m = heads[i].space * 0.55;
      for (let k = 0; k < 6 && edgeDist(scaled, P[i][0], P[i][1]) < m; k++) {
        P[i][0] *= 0.93;
        P[i][1] = P[i][1] * 0.93 + 0.004;
      }
    }
  }
  heads.forEach((h, i) => {
    const [x, y] = P[i];
    const z = -y;
    h.P = new THREE.Vector3(x, BOX.top + 0.02 + h.K.lift * 0.5 + rng.range(0, 0.03), z);
    const face = new THREE.Vector3(x * 0.3, 1, z * 0.3 + 0.32).normalize();
    const tn = Math.hypot(x, y) / S;
    h.riseAt = 0.9 + 0.6 * tn + rng.range(0, 0.2);
    h.bloomAt = 1.9 + 1.6 * tn + rng.range(0, 0.35);
    finish(h, face, rng);
  });
  const centre = new THREE.Vector3(0, BOX.top, 0);
  return {
    heart, heartS: S, grow: S / 0.8,
    collar: (phi) => {
      // walk out from the middle until the edge of the heart
      const dx = Math.sin(phi), dz = Math.cos(phi);
      let r = 0;
      while (r < 3 && edgeDist(scaled, dx * r, -dz * r) > 0.04) r += 0.02;
      const out = new THREE.Vector3(dx, 0, dz);
      return { pos: new THREE.Vector3(dx * (r - 0.12), BOX.top + 0.03, dz * (r - 0.12)), out, elev: [0.55, 0.95], leaf: 0.75, start: centre.clone() };
    },
    fillerSpots: (r) => {
      const c = [];
      for (let i = 0; i < 400; i++) {
        const x = r.range(-1, 1) * S, y = r.range(-1.1, 1) * S;
        if (edgeDist(scaled, x, y) > 0.06) c.push(new THREE.Vector3(x, BOX.top + r.range(0.05, 0.1), -y));
      }
      return c.length ? c : [centre.clone()];
    },
    outAt: (p) => new THREE.Vector3(p.x * 0.3, 1, p.z * 0.3 + 0.2).normalize(),
    clusterStart: (p) => p.clone().add(new THREE.Vector3(0, -0.2, 0)),
  };
}

function makeCluster(center, out, start, rng, take) {
  const base = center.clone().addScaledVector(out, -0.11);
  const tubes = [tube([start, start.clone().lerp(base, 0.55).addScaledVector(out, 0.02), base], 0.0032, 24, 4)];
  const florets = [];
  for (let b = 0; b < 6; b++) {
    const dir = rng.inSphere(1).addScaledVector(out, 1.25).normalize();
    const tip = center.clone().addScaledVector(dir, rng.range(0.025, 0.085));
    tubes.push(tube([base, base.clone().lerp(tip, 0.5).addScaledVector(out, 0.012), tip], 0.0018, 10, 3));
    for (let f = 0; f < 7; f++) florets.push({ pos: tip.clone().add(rng.inSphere(0.026)), r: rng.range(0.0085, 0.0135), d: rng.next(), idx: take() });
  }
  const twig = new THREE.Mesh(mergeGeometries(tubes), PLACEHOLDER);
  tubes.forEach((t) => t.dispose());
  twig.matrixAutoUpdate = false;
  return { twig, florets, from: start.clone(), at: 2.6 + rng.range(0, 0.9) };
}

// Petals drifting down through the scene (world space, not part of the bouquet).
export function buildFall({ count = 32, seed = 5 } = {}) {
  const rng = makeRng(seed);
  const geo = petalGeometry(SHAPES.fall[0], null, 8, 10);
  const mesh = new THREE.InstancedMesh(geo, PLACEHOLDER, count);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const items = Array.from({ length: count }, (_, i) => ({ born0: 4.6 + i * 0.42 + rng.range(0, 0.4), axis: new THREE.Vector3() }));
  const spawn = (it, born) => {
    it.born = born;
    it.x0 = rng.range(-2.3, 2.3);
    it.z0 = rng.range(-1.4, 1.2);
    it.y0 = rng.range(1.5, 2.2);
    it.v = rng.range(0.13, 0.22);
    it.sw = rng.range(0.15, 0.4);
    it.ph = rng.range(0, TAU);
    it.spin = rng.range(0.5, 1.4);
    rng.inSphere(1, it.axis).normalize();
    it.s = rng.range(0.055, 0.085);
  };
  items.forEach((it) => spawn(it, it.born0));
  const m4 = new THREE.Matrix4(), p3 = new THREE.Vector3(), q = new THREE.Quaternion(), s3 = new THREE.Vector3();
  const hidden = new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4);
  return {
    mesh,
    reset() {
      items.forEach((it) => spawn(it, it.born0));
    },
    update(T, time) {
      for (let i = 0; i < count; i++) {
        const it = items[i];
        const y = it.y0 - (T - it.born) * it.v;
        if (T < it.born) {
          mesh.setMatrixAt(i, hidden);
          continue;
        }
        if (y < -2.6) {
          spawn(it, T);
          mesh.setMatrixAt(i, hidden);
          continue;
        }
        p3.set(it.x0 + Math.sin(time * 0.8 + it.ph) * it.sw, y, it.z0 + Math.cos(time * 0.6 + it.ph) * it.sw * 0.6);
        q.setFromAxisAngle(it.axis, time * it.spin + it.ph);
        mesh.setMatrixAt(i, m4.compose(p3, q, s3.setScalar(it.s)));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mesh.dispose();
    },
  };
}
