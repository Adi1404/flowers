// Small maths helpers and the geometry builders the bouquet is made from.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t, s = 1.5) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2));
export const win = (t, start, dur) => clamp((t - start) / dur, 0, 1);

export function makeRng(seed = 1) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    sign: () => (next() < 0.5 ? -1 : 1),
    inSphere(r, out = new THREE.Vector3()) {
      for (;;) {
        out.set(next() * 2 - 1, next() * 2 - 1, next() * 2 - 1);
        if (out.lengthSq() <= 1) return out.multiplyScalar(r);
      }
    },
  };
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

// ---------- petals ----------
// A petal is a bent sheet. Local frame: X across the petal, Y along it (base at 0),
// +Z is the outer (back) face. "cup" bends the sides towards -Z, "curl" bends the
// length (positive = tips fall outward), "roll" turns the edges back near the tip.

const profiles = new Map();
function profile(a, b) {
  const key = a + ':' + b;
  let f = profiles.get(key);
  if (!f) {
    let max = 1e-6;
    for (let i = 1; i < 400; i++) {
      const v = i / 400;
      max = Math.max(max, Math.pow(v, a) * Math.pow(1 - v, b));
    }
    f = (v) => (v <= 0 || v >= 1 ? 0 : (Math.pow(v, a) * Math.pow(1 - v, b)) / max);
    profiles.set(key, f);
  }
  return f;
}

const vAt = (j, nv) => 1 - Math.pow(1 - j / nv, 1.3); // rows a little denser near the tip

export function petalPositions(p, nu, nv, out) {
  const prof = profile(p.a ?? 0.5, p.b ?? 0.4);
  const len = p.len ?? 1, width = p.width ?? 1, base = p.base ?? 0.2;
  const cup = p.cup ?? 0, curl = p.curl ?? 0, curlPow = p.curlPow ?? 1.6;
  const roll = p.roll ?? 0, rollStart = p.rollStart ?? 0.55;
  const ruffle = p.ruffle ?? 0, ruffleFreq = p.ruffleFreq ?? 3, ridge = p.ridge ?? 0;
  const sy = new Float32Array(nv + 1), sz = new Float32Array(nv + 1), th = new Float32Array(nv + 1);
  let y = 0, z = 0, vPrev = 0;
  for (let j = 0; j <= nv; j++) {
    const v = vAt(j, nv);
    th[j] = curl * Math.pow(v, curlPow);
    if (j > 0) {
      const ds = (v - vPrev) * len, tm = 0.5 * (th[j] + th[j - 1]);
      y += Math.cos(tm) * ds;
      z += Math.sin(tm) * ds;
    }
    sy[j] = y;
    sz[j] = z;
    vPrev = v;
  }
  let k = 0;
  for (let j = 0; j <= nv; j++) {
    const v = vAt(j, nv);
    const w = prof(v) + base * Math.pow(1 - v, 3);
    const hw = 0.5 * width * len * w;
    const ct = Math.cos(th[j]), st = Math.sin(th[j]);
    const cv = cup * (0.65 + 0.35 * smooth(0, 0.4, v));
    const rl = roll * smooth(rollStart, 1, v);
    const rf = ruffle * smooth(0.35, 1, v);
    const rg = ridge * smooth(0, 0.25, v) * (1 - smooth(0.7, 1, v));
    for (let i = 0; i <= nu; i++) {
      const u = -1 + (2 * i) / nu;
      let x, zc;
      if (Math.abs(cv) < 1e-3) {
        x = u * hw;
        zc = 0;
      } else {
        const R = hw / cv, ph = u * cv;
        x = R * Math.sin(ph);
        zc = -R * (1 - Math.cos(ph));
      }
      zc += rl * hw * u * u;
      if (rf) zc += rf * hw * Math.sin((u * ruffleFreq + 0.5) * Math.PI) * Math.abs(u);
      if (rg) zc += rg * hw * (1 - smooth(0, 0.35, Math.abs(u)));
      out[k++] = x;
      out[k++] = sy[j] - st * zc;
      out[k++] = sz[j] + ct * zc;
    }
  }
  return out;
}

// Petal geometry. With `open` given it carries one morph target: 0 = bud shape, 1 = open shape.
export function petalGeometry(bud, open, nu = 10, nv = 14) {
  const n = (nu + 1) * (nv + 1);
  const index = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      index.push(a, b, d, a, d, c);
    }
  }
  const uv = new Float32Array(n * 2);
  let q = 0;
  for (let j = 0; j <= nv; j++) {
    const v = vAt(j, nv);
    for (let i = 0; i <= nu; i++) {
      uv[q++] = i / nu;
      uv[q++] = v;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new THREE.BufferAttribute(petalPositions(bud, nu, nv, new Float32Array(n * 3)), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  if (open) {
    const o = new THREE.BufferGeometry();
    o.setIndex(index);
    o.setAttribute('position', new THREE.BufferAttribute(petalPositions(open, nu, nv, new Float32Array(n * 3)), 3));
    o.computeVertexNormals();
    g.morphAttributes.position = [o.getAttribute('position')];
    g.morphAttributes.normal = [o.getAttribute('normal')];
    g.morphTargetsRelative = false;
  }
  g.computeBoundingSphere();
  return g;
}

// ---------- ribbons and tubes ----------

// A flat band swept along a curve. `side` (vector or function) says which way the width points.
export function ribbonGeometry(curve, { width = 0.05, segs = 48, side = new THREE.Vector3(0, 1, 0), twist = 0, taper = null } = {}) {
  const pos = new Float32Array((segs + 1) * 6), nor = new Float32Array((segs + 1) * 6), uv = new Float32Array((segs + 1) * 4);
  const index = [];
  const P = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), H = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T);
    H.copy(typeof side === 'function' ? side(t, P, T) : side);
    S.copy(H).addScaledVector(T, -H.dot(T));
    if (S.lengthSq() < 1e-8) S.set(1, 0, 0);
    S.normalize();
    if (twist) {
      q.setFromAxisAngle(T, twist * t);
      S.applyQuaternion(q);
    }
    N.crossVectors(S, T).normalize();
    const w = 0.5 * width * (taper ? taper(t) : 1);
    pos.set([P.x - S.x * w, P.y - S.y * w, P.z - S.z * w, P.x + S.x * w, P.y + S.y * w, P.z + S.z * w], i * 6);
    nor.set([N.x, N.y, N.z, N.x, N.y, N.z], i * 6);
    uv.set([0, t, 1, t], i * 4);
    if (i < segs) {
      const a = i * 2;
      index.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export function tube(points, radius, tubular = 32, radial = 6) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'centripetal'), tubular, radius, radial, false);
}

// Give a geometry one flat vertex colour (so parts can be merged into one mesh).
export function paint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// Rotation whose +Y points along `yDir` and whose +Z leans towards `zHint`.
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
export function basisQuat(yDir, zHint, out = new THREE.Quaternion()) {
  _y.copy(yDir).normalize();
  _z.copy(zHint).addScaledVector(_y, -zHint.dot(_y));
  if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
  _z.normalize();
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m);
}

// ---------- many petals in one geometry ----------
// A whole ring of a flower as one mesh, with one morph target (0 = bud, 1 = open).
// Each petal: { yaw, r, y, s, pBud, pOpen, tilt, bud?, open? } in the head frame
// (+Y is the flower's axis; pitch leans the petal out from the axis).
const _q = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _m4 = new THREE.Matrix4(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0), _X = new THREE.Vector3(1, 0, 0), _Z = new THREE.Vector3(0, 0, 1);

export function ringGeometry(bud, open, petals, nu = 6, nv = 8) {
  const per = (nu + 1) * (nv + 1), n = petals.length;
  const posB = new Float32Array(n * per * 3), posO = new Float32Array(n * per * 3), uv = new Float32Array(n * per * 2);
  const tmp = new Float32Array(per * 3);
  const index = [];
  petals.forEach((p, i) => {
    const base = i * per;
    for (const [shape, pitch, out] of [[p.bud || bud, p.pBud, posB], [p.open || open || p.bud || bud, p.pOpen, posO]]) {
      petalPositions(shape, nu, nv, tmp);
      _q.setFromAxisAngle(_Y, p.yaw).multiply(_qa.setFromAxisAngle(_X, pitch)).multiply(_qa.setFromAxisAngle(_Z, p.tilt || 0));
      _m4.compose(_p.set(p.r * Math.sin(p.yaw), p.y, p.r * Math.cos(p.yaw)), _q, _s.setScalar(p.s));
      for (let k = 0; k < per; k++) {
        _v.fromArray(tmp, k * 3).applyMatrix4(_m4).toArray(out, (base + k) * 3);
      }
    }
    let q = base * 2;
    for (let j = 0; j <= nv; j++) {
      const v = vAt(j, nv);
      for (let k = 0; k <= nu; k++) {
        uv[q++] = k / nu;
        uv[q++] = v;
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let k = 0; k < nu; k++) {
        const a = base + j * (nu + 1) + k, b = a + 1, c = a + nu + 1, d = c + 1;
        index.push(a, b, d, a, d, c);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new THREE.BufferAttribute(posB, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const o = new THREE.BufferGeometry();
  o.setIndex(index);
  o.setAttribute('position', new THREE.BufferAttribute(posO, 3));
  o.computeVertexNormals();
  g.morphAttributes.position = [o.getAttribute('position')];
  g.morphAttributes.normal = [o.getAttribute('normal')];
  g.morphTargetsRelative = false;
  g.computeBoundingSphere();
  return g;
}

// A flower's centre: a low dome, textured straight from above (u, v = x, z).
export function discGeometry(r = 0.4, h = 0.1, segs = 40) {
  // lathe points go from the bottom up, so the faces look outward
  const pts = [new THREE.Vector2(r * 0.8, -h * 0.6), new THREE.Vector2(r * 0.97, -h * 0.35)];
  const N = 12;
  for (let i = N; i >= 0; i--) {
    const t = i / N;
    pts.push(new THREE.Vector2(Math.max(1e-4, r * t), h * Math.pow(1 - t * t, 0.6)));
  }
  const g = new THREE.LatheGeometry(pts, segs);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2.06 * r), 0.5 + pos.getZ(i) / (2.06 * r));
  return g;
}
