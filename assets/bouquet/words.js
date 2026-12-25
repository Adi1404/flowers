// "Written in light": a few words ("I love you") written by a spark out of
// glowing dust, a heart drawn after them, roses of light that bloom in the
// spaces round the letters, a heartbeat, then petals. Tap it and the light
// ripples; drag a finger through it and it moves out of the way.
//
// It has the same face as a bouquet (bouquet.js), so the stage shows it the
// same way, plus: times (when the card comes in, when it has all happened),
// intro (the camera move), spin: false (it sways instead of turning right
// round), tap, hover and setTier. Everything moves on the graphics card: this
// file only works out where each speck of light belongs and when it gets there.
import * as THREE from 'three';
import { colourOf, mainFlower, DEFAULT_WORDS, MAX_WORD_ROSES } from './catalog.js';

export const WORDS_FONT = 'Dancing Script';
const fontAt = (px) => `700 ${px}px "${WORDS_FONT}", "Segoe Script", "Brush Script MT", cursive`;

// The words to write: {her} becomes her name.
export function wordsOf(spec, her = '') {
  const s = String(spec?.words ?? '').replace(/\{her\}/gi, her || '').replace(/\s+/g, ' ').trim();
  return s || DEFAULT_WORDS;
}

// The handwriting font has to be there before the letters are measured.
export async function loadWordsFont(text = DEFAULT_WORDS) {
  const f = document.fonts;
  if (!f?.load) return;
  try {
    await Promise.race([f.load(fontAt(100), text), new Promise((r) => setTimeout(r, 3000))]);
  } catch (e) {
    /* a fallback script font writes it instead */
  }
}

// ---------- the timeline (seconds) ----------
const WRITE_AT = 0.9; // the spark starts writing
const LIFT = 0.14; // the pen lifts between two shapes on a line
const NEW_LINE = 0.3;
const TO_HEART = 0.26;

// ---------- the letters ----------
const LINE = 0.98; // line spacing (ems)
const ASC = 0.95, DESC = 0.32; // how far the script reaches above and below its baseline
const HEART = 0.66, HEART_GAP = 0.2; // the heart after the last word
const STAGGER = 0.4; // the lines step from left to right by this much
const PAD = 0.46; // room round the words for the roses

function rngOf(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cutsOf(n, k) {
  const out = [];
  const rec = (from, left, acc) => {
    if (!left) return void out.push(acc);
    for (let i = from; i <= n - left; i++) rec(i + 1, left - 1, [...acc, i]);
  };
  rec(1, k - 1, []);
  return out;
}

// One to three lines, whichever writes the words biggest on this screen
// (aspect: width / height). Lines step from the left edge to the right one.
function layout(text, aspect, g) {
  g.font = fontAt(100);
  const words = text.split(' ').slice(0, 12);
  const wd = words.map((w) => g.measureText(w).width / 100);
  const sp = g.measureText(' ').width / 100;
  const n = words.length;
  const pref = aspect < 0.85 ? [0.9, 0.97, 1] : [1, 0.95, 0.88];
  let best = null;
  for (let k = 1; k <= Math.min(3, n); k++) {
    for (const cut of cutsOf(n, k)) {
      const edges = [0, ...cut, n], lines = [];
      for (let i = 0; i < k; i++) {
        const a = edges[i], b = edges[i + 1], text = words.slice(a, b).join(' ');
        // the ink, which can reach past the letters' own boxes (swashes)
        const mt = g.measureText(text);
        const inkL = Math.max(0, mt.actualBoundingBoxLeft || 0) / 100;
        const w = Math.max(wd.slice(a, b).reduce((s, x) => s + x, 0) + sp * (b - a - 1), inkL + (mt.actualBoundingBoxRight || 0) / 100);
        lines.push({ text, w, inkL, tw: w + (i === k - 1 ? HEART_GAP + HEART : 0) });
      }
      const W = Math.max(...lines.map((l) => l.tw)) + (k > 1 ? STAGGER : 0);
      const H = (k - 1) * LINE + ASC + DESC;
      const em = Math.min((0.9 * aspect) / W, 0.8 / H) * pref[k - 1];
      if (!best || em > best.em) best = { em, lines, W, H };
    }
  }
  const k = best.lines.length;
  best.lines.forEach((l, i) => {
    l.x = k > 1 ? ((best.W - l.tw) * i) / (k - 1) : (best.W - l.tw) / 2;
    l.base = ASC + i * LINE;
  });
  return best;
}

// x = 16 sin³t, y = 13 cos t − 5 cos 2t − 2 cos 3t − cos 4t: about 34 wide, 29 tall
function heartPath(g, cx, cy, size) {
  const s = size / 34;
  g.beginPath();
  for (let i = 0; i <= 240; i++) {
    const t = (i / 240) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const px = cx + x * s, py = cy - (y + 2.5) * s;
    if (i) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.closePath();
}

// Distance (pixels) from each pixel of the shape to the nearest pixel outside
// it; the edge of the picture counts as outside. Chamfer 3-4, two passes.
function chamfer(mask, W, H) {
  const N = W * H, d = new Float32Array(N);
  for (let i = 0; i < N; i++) d[i] = mask[i] ? 1e7 : 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!d[i]) continue;
      let v = d[i];
      const l = x > 0 ? d[i - 1] + 3 : 3;
      if (l < v) v = l;
      if (y > 0) {
        const u = d[i - W] + 3, ul = x > 0 ? d[i - W - 1] + 4 : 4, ur = x < W - 1 ? d[i - W + 1] + 4 : 4;
        if (u < v) v = u;
        if (ul < v) v = ul;
        if (ur < v) v = ur;
      } else if (3 < v) v = 3;
      d[i] = v;
    }
  }
  for (let y = H - 1; y >= 0; y--) {
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      if (!d[i]) continue;
      let v = d[i];
      const r = x < W - 1 ? d[i + 1] + 3 : 3;
      if (r < v) v = r;
      if (y < H - 1) {
        const b = d[i + W] + 3, br = x < W - 1 ? d[i + W + 1] + 4 : 4, bl = x > 0 ? d[i + W - 1] + 4 : 4;
        if (b < v) v = b;
        if (br < v) v = br;
        if (bl < v) v = bl;
      } else if (3 < v) v = 3;
      d[i] = v;
    }
  }
  for (let i = 0; i < N; i++) d[i] /= 3;
  return d;
}

// The separate shapes of a mask (8-connected): area, middle and the leftmost
// pixel (the lowest one if several), where a hand would start writing it.
function shapesOf(mask, W, H) {
  const lab = new Int32Array(W * H).fill(-1), stack = new Int32Array(W * H), shapes = [];
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || lab[s] >= 0) continue;
    const id = shapes.length;
    let top = 0, area = 0, sx = 0, sy = 0, minX = W, start = s;
    stack[top++] = s;
    lab[s] = id;
    while (top) {
      const i = stack[--top], x = i % W, y = (i - x) / W;
      area++;
      sx += x;
      sy += y;
      if (x < minX || (x === minX && i > start)) {
        minX = x;
        start = i;
      }
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if ((!dx && !dy) || nx < 0 || nx >= W) continue;
          const j = ny * W + nx;
          if (mask[j] && lab[j] < 0) {
            lab[j] = id;
            stack[top++] = j;
          }
        }
      }
    }
    shapes.push({ id, area, cx: sx / area, cy: sy / area, minX, start });
  }
  return { lab, shapes };
}

// How far along the shape each of its pixels is from start (thirds of a
// pixel: chamfer 3-4 steps, Dial's buckets). Returns the longest way.
function along(mask, W, H, start, D) {
  const buckets = [[], [], [], [], []];
  let pending = 1, max = 0;
  D[start] = 0;
  buckets[0].push(start);
  for (let d = 0; pending > 0; d++) {
    const b = buckets[d % 5];
    while (b.length) {
      const i = b.pop();
      pending--;
      if (D[i] !== d) continue;
      if (d > max) max = d;
      const x = i % W, y = (i - x) / W;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if ((!dx && !dy) || nx < 0 || nx >= W) continue;
          const j = ny * W + nx;
          if (!mask[j]) continue;
          const nd = d + (dx && dy ? 4 : 3);
          if (D[j] < 0 || nd < D[j]) {
            D[j] = nd;
            buckets[nd % 5].push(j);
            pending++;
          }
        }
      }
    }
  }
  return max;
}

// ---------- colours: glowing versions of the chosen rose colour ----------
function paletteOf(spec) {
  const main = mainFlower(spec);
  const c = new THREE.Color(colourOf(main.kind, main.colour).mid), hsl = {};
  c.getHSL(hsl, THREE.SRGBColorSpace);
  const at = (s, l, dh = 0) => new THREE.Color().setHSL((hsl.h + dh + 1) % 1, Math.min(1, Math.max(0, s)), l, THREE.SRGBColorSpace);
  const S = hsl.s;
  return {
    edge: at(S * 1.05 + 0.2, 0.42),
    mid: at(S + 0.15, 0.62),
    core: at(S * 0.7, 0.87),
    heart: at(S + 0.3, 0.52, -0.012),
    roseIn: at(S + 0.25, 0.28),
    roseMid: at(S + 0.18, 0.5),
    roseRim: at(S * 0.85 + 0.1, 0.74),
    tint: `#${at(S + 0.1, 0.55).getHexString(THREE.SRGBColorSpace)}`,
  };
}

// ---------- shaders ----------
const COMMON = /* glsl */ `
uniform float uT;
uniform float uTime;
uniform float uPx;
uniform float uFade;
uniform float uPulse;
uniform float uDensity;
uniform vec4 uTap[3];
uniform vec4 uHover;
varying vec3 vCol;
varying float vA;
// a tap sends a ripple through the light and blows the specks nearby away for
// a moment; a finger (or the mouse) moving through it pushes them aside
vec3 touch(vec3 p, inout float glow) {
  for (int i = 0; i < 3; i++) {
    float age = uTime - uTap[i].w;
    if (age < 0.0 || age > 2.6) continue;
    vec3 dv = p - uTap[i].xyz;
    float dist = length(dv) + 1e-4;
    float R = age * 1.7;
    float ring = exp(-(dist - R) * (dist - R) * 22.0) * (1.0 - age / 2.6);
    float kick = age * 7.0;
    float push = exp(-dist * dist * 3.5) * kick * exp(1.0 - kick);
    p += dv / dist * (ring * 0.09 + push * 0.42);
    glow += ring * 0.8 + push * 0.5;
  }
  vec3 dh = p - uHover.xyz;
  float dd = length(dh) + 1e-4;
  float fh = exp(-dd * dd * 9.0) * uHover.w;
  p += dh / dd * fh * 0.2;
  glow += fh * 0.35;
  return p;
}
// world size -> pixels; specks too small to draw are drawn dimmer instead
float sizeOf(float world, float z, inout float a) {
  float px = world * uPx / max(0.05, z);
  if (px < 1.4) {
    a *= px / 1.4;
    px = 1.4;
  }
  return min(px, 72.0);
}
`;

const DOT_FRAG = /* glsl */ `
varying vec3 vCol;
varying float vA;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float f = exp(-r2 * 3.2) * (1.0 - r2);
  gl_FragColor = vec4(vCol * (vA * f), 1.0);
}`;

// the letters and the heart: dust that flies in as the spark passes
const TEXT_VERT = /* glsl */ `
${COMMON}
attribute vec3 aFrom;
attribute vec4 aInfo; // when it lands, size, how near the middle of the stroke, 0 letter / 1 heart / 2 inside the heart
attribute vec4 aRnd;
uniform vec3 uEdge;
uniform vec3 uMid;
uniform vec3 uCore;
uniform vec3 uHeart;
uniform vec3 uHeartC;
uniform float uFill;
uniform float uHeartBeat;
void main() {
  float group = aInfo.w;
  vec3 P = position;
  float k = uT - aInfo.x;
  float fly = mix(0.85, 1.7, aRnd.x);
  float u = clamp(1.0 + k / fly, 0.0, 1.0);
  float e = u * u * (3.0 - 2.0 * u);
  vec3 d = P - aFrom;
  float L = length(d) + 1e-4;
  vec3 side = normalize(vec3(-d.y, d.x, 0.0) + vec3(1e-4, 0.0, 0.0));
  vec3 C = aFrom + d * 0.5 + side * L * (aRnd.y - 0.5) * 0.8 + vec3(0.0, 0.0, L * (aRnd.z - 0.5) * 0.4);
  float s = 1.0 - e;
  vec3 p = s * s * aFrom + 2.0 * s * e * C + e * e * P;
  float ph = aRnd.w * 60.0;
  p += vec3(sin(uTime * 0.31 + ph), cos(uTime * 0.27 + ph * 1.3), sin(uTime * 0.23 + ph * 0.7)) * 0.05 * s;
  float landed = step(0.0, k);
  float flash = landed * (exp(-k * 9.0) + 0.18 * exp(-k * 2.2));
  float tw = 0.78 + 0.22 * sin(uTime * (1.4 + aRnd.x * 3.0) + ph);
  float a = mix(uFade * (0.05 + 0.08 * aRnd.z) * tw, 0.5 * tw, e * e * e) + 0.9 * flash;
  float size = aInfo.y * mix(0.65, 1.0, e) * (1.0 + 0.7 * flash);
  // sparks fly off the tip of the pen
  if (group < 0.5 && aRnd.w < 0.05 && k > 0.0) {
    float an = aRnd.y * 6.2832;
    vec3 v = vec3(cos(an), sin(an) * 0.6 + 0.8, (aRnd.z - 0.5) * 1.2) * mix(0.25, 0.75, aRnd.x);
    p = P + v * k + vec3(0.0, -0.1 * k * k, 0.0);
    a = 1.6 * exp(-k * 1.2);
    size = aInfo.y * 0.8;
  }
  // the inside of the heart fills with light when it beats
  if (group > 1.5) {
    float g = smoothstep(0.0, 0.6, uFill);
    p = mix(uHeartC, P, g) + vec3(sin(uTime * 1.9 + ph), cos(uTime * 1.6 + ph), 0.0) * 0.004;
    a = 0.45 * g * tw;
    size = aInfo.y;
  }
  if (group > 0.5) p = uHeartC + (p - uHeartC) * (1.0 + uHeartBeat);
  p *= 1.0 + 0.03 * uPulse;
  p += vec3(sin(uTime * 1.7 + ph), cos(uTime * 1.3 + ph), sin(uTime * 1.1 + ph * 2.0)) * 0.0035 * e;
  float glow = 0.0;
  p = touch(p, glow);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  a = a * (1.0 + 0.7 * uPulse) + glow;
  gl_PointSize = sizeOf(size * (1.0 + 0.35 * uPulse), -mv.z, a);
  vec3 col = group > 0.5 ? uHeart : mix(uEdge, uMid, smoothstep(0.0, 0.55, aInfo.z));
  col = mix(col, uCore, smoothstep(0.6, 1.0, aInfo.z) * 0.75);
  col = mix(col, vec3(1.0, 0.93, 0.96), clamp(flash * 0.75 + glow * 0.45, 0.0, 1.0));
  vCol = col;
  vA = a * uDensity;
}`;

// roses of light: the rose of the famous formula, opening from a bud
const ROSE_VERT = /* glsl */ `
${COMMON}
attribute vec2 aUV; // along the petal (0 middle, 1 rim), the turn it is on
attribute vec4 aRose; // where the rose is, its radius
attribute vec4 aQuat; // which way it faces
attribute vec4 aBloom; // when it starts to open, how long it takes, random, which way it turns
uniform vec3 uRoseIn;
uniform vec3 uRoseMid;
uniform vec3 uRoseRim;
uniform float uSpeck;
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  float b = clamp((uT - aBloom.x) / aBloom.y, 0.0, 1.0);
  float grow = smoothstep(0.0, 0.3, b);
  float open = smoothstep(0.1, 1.0, b);
  open = 1.0 - (1.0 - open) * (1.0 - open);
  float x = aUV.x, t = aUV.y;
  float tilt = 1.5707963 * exp(-t / 25.132741) * mix(0.22, 1.0, open);
  float m = 1.0 - mod(3.6 * t, 6.2831853) / 3.1415927;
  float u = 1.0 - m * m * m * m * 0.5;
  float q = x * x - x;
  float y = 2.0 * q * q * sin(tilt);
  float r = u * (x * sin(tilt) + y * cos(tilt));
  float h = u * (x * cos(tilt) - y * sin(tilt));
  float an = t + aBloom.w * (uTime * 0.07 + (1.0 - open) * 1.3);
  vec3 local = vec3(r * cos(an), r * sin(an), h - 0.32) * (aRose.w / 0.9 * mix(0.3, 1.0, grow));
  vec3 p = aRose.xyz + qrot(aQuat, local);
  p *= 1.0 + 0.03 * uPulse;
  float glow = 0.0;
  p = touch(p, glow);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float since = uT - aBloom.x;
  float flash = since > 0.0 ? exp(-since * 2.2) : 0.0;
  float rim = smoothstep(0.86, 1.0, x);
  float tw = 0.85 + 0.15 * sin(uTime * (1.2 + aBloom.z * 2.0) + t * 3.0);
  float a = grow * ((0.32 + 0.42 * rim) * tw + flash * 0.35) * (1.0 + 0.6 * uPulse) + glow;
  gl_PointSize = sizeOf(aRose.w * mix(0.028, 0.05, aBloom.z) * (0.75 + 0.35 * rim) * uSpeck, -mv.z, a);
  vec3 col = mix(uRoseMid, uRoseIn, smoothstep(2.0, 14.0, t) * 0.8);
  col = mix(col, uRoseRim, rim * 0.7);
  col = mix(col, vec3(1.0, 0.94, 0.96), clamp(flash * 0.6 + glow * 0.4, 0.0, 1.0));
  vCol = col;
  vA = a * uDensity;
}`;

// dust in the air, and a few big soft lights close to the eye
const DUST_VERT = /* glsl */ `
${COMMON}
attribute vec4 aRnd; // random; w > 1: a big soft light
uniform vec3 uMid;
uniform vec3 uCore;
void main() {
  float ph = aRnd.x * 60.0;
  vec3 p = position + vec3(sin(uTime * 0.11 + ph), cos(uTime * 0.09 + ph * 1.7), sin(uTime * 0.07 + ph * 0.3)) * mix(0.08, 0.3, aRnd.y);
  p.y += mod(uTime * 0.02 * (0.5 + aRnd.z), 0.6) - 0.3;
  float glow = 0.0;
  p = touch(p, glow);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float big = step(1.0, aRnd.w);
  float tw = 0.5 + 0.5 * sin(uTime * (0.7 + aRnd.y * 2.4) + ph);
  float a = uFade * mix(0.12 + 0.4 * tw, 0.05 + 0.04 * aRnd.z, big) * (1.0 + 0.5 * uPulse) + glow * 0.5;
  gl_PointSize = sizeOf(mix(0.008 + 0.012 * aRnd.z, 0.12 + 0.26 * aRnd.z, big), -mv.z, a);
  vCol = mix(uMid, uCore, aRnd.y);
  vA = a * uDensity;
}`;

// petals: a burst out of the heart when it beats, then a slow, steady fall
const PETAL_VERT = /* glsl */ `
${COMMON}
attribute vec4 aSeed;
attribute float aKind; // 0 out of the heart, 1 falling from above
uniform float uPetalAt;
uniform vec3 uHeartC;
uniform vec4 uBox; // left, right, bottom, top
uniform vec3 uRoseMid;
uniform vec3 uRoseRim;
varying float vRot;
varying float vFlip;
void main() {
  float k = uT - uPetalAt;
  vec3 p;
  float a;
  if (aKind < 0.5) {
    float kk = max(0.0, k - aSeed.x * 0.12);
    float an = aSeed.y * 6.2832;
    vec3 v0 = vec3(cos(an), sin(an) * 0.8 + 0.35, (aSeed.z - 0.5) * 1.6) * mix(0.9, 2.6, aSeed.w);
    p = uHeartC + v0 * (1.0 - exp(-1.8 * kk)) / 1.8;
    p.y -= 0.17 * kk;
    p.x += sin(kk * 1.6 + aSeed.z * 6.0) * 0.12 * smoothstep(0.0, 2.0, kk);
    a = smoothstep(0.0, 0.08, kk) * (1.0 - smoothstep(7.0, 9.5, kk));
  } else {
    float span = uBox.w - uBox.z + 3.0;
    float kk = max(0.0, k) * mix(0.16, 0.3, aSeed.y) + aSeed.x * span;
    float m = mod(kk, span);
    p = vec3(mix(uBox.x - 0.6, uBox.y + 0.6, aSeed.z) + sin(k * 0.7 + aSeed.w * 6.0) * 0.25, uBox.w + 1.5 - m, mix(-1.4, 1.0, fract(aSeed.w * 7.13)));
    a = smoothstep(0.0, 1.5, k) * smoothstep(0.0, 0.6, m) * (1.0 - smoothstep(span - 0.6, span, m));
  }
  if (k < 0.0) a = 0.0;
  float glow = 0.0;
  p = touch(p, glow);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  a = a * 0.7 + glow * 0.3;
  gl_PointSize = sizeOf(mix(0.1, 0.17, aSeed.z), -mv.z, a);
  vCol = mix(uRoseMid, uRoseRim, aSeed.y * 0.6);
  vA = a;
  vRot = aSeed.w * 6.2832 + uTime * (aSeed.x - 0.5) * 2.4;
  vFlip = cos(uTime * mix(0.8, 2.0, aSeed.y) + aSeed.z * 9.0);
}`;

const PETAL_FRAG = /* glsl */ `
varying vec3 vCol;
varying float vA;
varying float vRot;
varying float vFlip;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float c = cos(vRot), s = sin(vRot);
  q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  q.x /= max(0.22, abs(vFlip));
  float yy = q.y * 1.05;
  float w = 0.78 * sqrt(max(0.0, 1.0 - yy * yy)) * (1.0 - 0.45 * smoothstep(-0.3, 1.0, yy));
  float inside = smoothstep(w, w - 0.14, abs(q.x)) * smoothstep(1.0, 0.86, abs(yy));
  if (inside <= 0.0) discard;
  float shade = 0.6 + 0.4 * (1.0 - smoothstep(-1.0, 1.0, yy)) - 0.15 * abs(vFlip) * q.x;
  gl_FragColor = vec4(vCol * (vA * inside * shade), 1.0);
}`;

// ---------- building it ----------
const v3 = () => new THREE.Vector3();

export function buildWords(spec, { aspect = 1, coarse = false, small = false, her = '' } = {}) {
  const text = wordsOf(spec, her);
  const rnd = rngOf(`${spec.id || 'w'}|${text}`);
  const q = small ? 0.35 : coarse ? 0.5 : 1; // how many specks, of the full amount
  const grow = 1 / Math.sqrt(q); // fewer specks: bigger ones
  const pal = paletteOf(spec);
  const roseWant = Math.max(0, Math.min(MAX_WORD_ROSES, mainFlower(spec).count | 0));

  // 1. the words and the heart, drawn in white on a canvas
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d', { willReadFrequently: true });
  const L = layout(text, aspect, g);
  // room for the roses: on a tall phone above and below the words (the
  // width is all for the letters), on a wide screen all round and beside
  const portrait = aspect < 0.8;
  const mH = portrait ? 0.22 : Math.min(1.25, Math.max(PAD + 0.25, ((L.H + 2 * PAD + 0.5) * aspect - L.W) / 2));
  const mV = portrait ? Math.min(1.55, Math.max(PAD + 0.25, ((L.W + 2 * mH) / aspect - L.H) / 2)) : PAD + 0.25;
  const ppe = Math.round(Math.min(small ? 150 : coarse ? 190 : 250, (small ? 560 : coarse ? 820 : 1150) / Math.max(L.W + 2 * mH, L.H + 2 * mV)));
  const mx = Math.ceil(mH * ppe), my = Math.ceil(mV * ppe);
  const W = Math.ceil(L.W * ppe) + 2 * mx, H = Math.ceil(L.H * ppe) + 2 * my, N = W * H;
  cv.width = W;
  cv.height = H;
  const read = () => {
    const d = g.getImageData(0, 0, W, H).data, out = new Uint8Array(N);
    for (let i = 0; i < N; i++) out[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    g.clearRect(0, 0, W, H);
    return out;
  };
  g.fillStyle = g.strokeStyle = '#fff';
  g.textBaseline = 'alphabetic';
  g.font = fontAt(ppe);
  for (const l of L.lines) g.fillText(l.text, mx + (l.x + l.inkL) * ppe, my + l.base * ppe);
  const textMask = read();
  const inText = chamfer(textMask, W, H);
  // the strokes' usual half width, for the heart's line and for depth
  const ds = [];
  for (let i = 0; i < N; i += 7) if (textMask[i]) ds.push(inText[i]);
  ds.sort((a, b) => a - b);
  const half = Math.max(2, ds.length ? ds[Math.floor(ds.length * 0.9)] : ppe * 0.05);
  const last = L.lines[L.lines.length - 1];
  const hc = { x: mx + (last.x + last.w + HEART_GAP + HEART / 2) * ppe, y: my + (last.base - 0.36) * ppe };
  const hs = HEART * ppe;
  g.lineWidth = Math.min(0.12 * ppe, Math.max(0.06 * ppe, half * 2.05));
  g.lineJoin = g.lineCap = 'round';
  heartPath(g, hc.x, hc.y, hs);
  g.stroke();
  const heartMask = read();
  heartPath(g, hc.x, hc.y, hs * 0.94);
  g.fill();
  const fillMask = read();
  const inHeart = chamfer(heartMask, W, H);

  // 2. when the spark reaches each pixel: shape by shape, in reading order,
  //    flowing along the strokes from where a hand would start
  const D = new Int32Array(N).fill(-1);
  const { lab, shapes } = shapesOf(textMask, W, H);
  const baseY = L.lines.map((l) => my + (l.base - 0.3) * ppe);
  for (const s of shapes) {
    let best = 0;
    baseY.forEach((y, i) => { if (Math.abs(s.cy - y) < Math.abs(s.cy - baseY[best])) best = i; });
    s.line = best;
  }
  shapes.sort((a, b) => a.line - b.line || a.minX - b.minX);
  let hStart = -1, hBest = Infinity;
  const cusp = { x: hc.x, y: hc.y - 7.5 * (hs / 34) };
  for (let i = 0; i < N; i++) {
    if (!heartMask[i] || textMask[i]) continue;
    const x = i % W, y = (i - x) / W, dd = (x - cusp.x) ** 2 + (y - cusp.y) ** 2;
    if (dd < hBest) {
      hBest = dd;
      hStart = i;
    }
  }
  const heartOnly = new Uint8Array(N);
  for (let i = 0; i < N; i++) heartOnly[i] = heartMask[i] && !textMask[i] ? 1 : 0;
  const big = shapes.reduce((mx, s) => Math.max(mx, s.area), 1);
  const lens = shapes.map((s) => along(textMask, W, H, s.start, D) / 3);
  const hLen = hStart >= 0 ? along(heartOnly, W, H, hStart, D) / 3 : 0;
  const ink = (lens.reduce((a, b) => a + b, 0) + hLen) / ppe; // ems of pen travel
  const speed = Math.min(3.6, Math.max(1.3, ink / 4.6)) * ppe; // pixels a second
  const t0 = new Float32Array(shapes.length);
  let t = WRITE_AT;
  shapes.forEach((s, i) => {
    if (i) t += s.area < big * 0.02 ? 0.05 : s.line !== shapes[i - 1].line ? NEW_LINE : LIFT;
    t0[i] = t;
    t += lens[i] / speed;
  });
  t += TO_HEART;
  const heartAt = t;
  t += hLen / speed;
  const writeEnd = t;
  const beat = writeEnd + 0.75; // the heart beats: lub-dub, twice
  // which shape each pixel is in, counted in writing order
  const order = new Int32Array(shapes.length);
  shapes.forEach((s, i) => { order[s.id] = i; });
  const shapeOf = (i) => order[lab[i]];
  const timeAt = (i) => {
    if (textMask[i]) return t0[shapeOf(i)] + D[i] / 3 / speed;
    if (heartOnly[i]) return heartAt + Math.max(0, D[i]) / 3 / speed;
    return writeEnd;
  };

  // 3. roses in the empty spaces round the letters (greedy circle packing on
  //    a coarse grid); they open when the heart beats, nearest first
  const F = 4, gw = Math.ceil(W / F), gh = Math.ceil(H / F);
  const busy = new Uint8Array(gw * gh);
  for (let i = 0; i < N; i++) {
    if (!textMask[i] && !heartMask[i] && !fillMask[i]) continue;
    const x = i % W, y = (i - x) / W;
    busy[((y / F) | 0) * gw + ((x / F) | 0)] = 1;
  }
  const free = new Uint8Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) free[i] = busy[i] ? 0 : 1;
  const room = chamfer(free, gw, gh);
  const rMax = (0.62 * ppe) / F, rMin = (0.17 * ppe) / F, gap = (0.05 * ppe) / F;
  const roses = [];
  for (let k = 0; k < roseWant; k++) {
    let bi = -1, bv = 0;
    for (let i = 0; i < room.length; i++) if (room[i] > bv) { bv = room[i]; bi = i; }
    if (bv < rMin) break;
    const r = Math.min(bv * 0.94, rMax), gx = bi % gw, gy = (bi - gx) / gw;
    roses.push({ x: (gx + 0.5) * F, y: (gy + 0.5) * F, r: r * F });
    const reach = Math.ceil(r + rMax * 2 + gap);
    for (let y = Math.max(0, gy - reach); y < Math.min(gh, gy + reach + 1); y++) {
      for (let x = Math.max(0, gx - reach); x < Math.min(gw, gx + reach + 1); x++) {
        const j = y * gw + x, v = Math.hypot(x - gx, y - gy) - r - gap;
        if (v < room[j]) room[j] = Math.max(0, v);
      }
    }
  }
  for (const r of roses) {
    r.start = beat + 0.1 + (Math.hypot(r.x - hc.x, r.y - hc.y) / ppe) * 0.22 + rnd() * 0.15;
    r.dur = 2.2 + rnd() * 0.5;
  }

  // 4. everything in ems round the middle of what is drawn
  let bx0 = W, bx1 = 0, by0 = H, by1 = 0;
  for (let i = 0; i < N; i++) {
    if (!textMask[i] && !heartMask[i]) continue;
    const x = i % W, y = (i - x) / W;
    if (x < bx0) bx0 = x;
    if (x > bx1) bx1 = x;
    if (y < by0) by0 = y;
    if (y > by1) by1 = y;
  }
  for (const r of roses) {
    const rr = r.r * 1.12; // the open petals reach a little past the spot
    bx0 = Math.min(bx0, r.x - rr);
    bx1 = Math.max(bx1, r.x + rr);
    by0 = Math.min(by0, r.y - rr);
    by1 = Math.max(by1, r.y + rr);
  }
  const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
  const hw = (bx1 - bx0) / 2 / ppe, hh = (by1 - by0) / 2 / ppe;
  const wx = (x) => (x - cx) / ppe, wy = (y) => -(y - cy) / ppe;
  const curve = (X) => -0.16 * (X / Math.max(0.5, hw)) ** 2; // the ends lean away a little

  const U = {
    uT: { value: 0 }, uTime: { value: 0 }, uPx: { value: 500 }, uFade: { value: 0 }, uPulse: { value: 0 }, uDensity: { value: 1 },
    uTap: { value: [new THREE.Vector4(0, 0, 0, -99), new THREE.Vector4(0, 0, 0, -99), new THREE.Vector4(0, 0, 0, -99)] },
    uHover: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  const C = (c) => ({ value: c.clone() });
  const root = new THREE.Group();
  root.name = 'words';
  const size2 = new THREE.Vector2();
  const pixels = (renderer, scene, camera) => {
    const rt = renderer.getRenderTarget(), hp = rt ? rt.height : renderer.getDrawingBufferSize(size2).y;
    U.uPx.value = (hp * (camera.zoom || 1)) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov || 32) / 2));
  };
  const parts = [];
  const add = (geo, uniforms, vertexShader, fragmentShader, order) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, ...uniforms }, vertexShader, fragmentShader,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = order;
    pts.onBeforeRender = pixels;
    root.add(pts);
    parts.push({ pts, n: geo.getAttribute('position').count });
    return pts;
  };
  const unit = (out) => {
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    return out.set(Math.cos(a) * s, Math.sin(a) * s, z);
  };

  // 5. the specks of the letters, the heart's line and the inside of the heart
  const textPx = [], heartPx = [], fillPx = [];
  for (let i = 0; i < N; i++) {
    if (textMask[i]) textPx.push(i);
    else if (heartOnly[i]) heartPx.push(i);
    if (fillMask[i] && !heartMask[i] && !textMask[i]) fillPx.push(i);
  }
  const lineN = Math.round(46000 * q), fillN = fillPx.length ? Math.round(3600 * q) : 0, nT = lineN + fillN;
  const hShare = heartPx.length / Math.max(1, textPx.length + heartPx.length);
  const pos = new Float32Array(nT * 3), from = new Float32Array(nT * 3), info = new Float32Array(nT * 4), rr = new Float32Array(nT * 4);
  const P = v3(), dir = v3();
  for (let k = 0; k < nT; k++) {
    const fill = rnd() < fillN / nT;
    const heart = !fill && rnd() < hShare;
    const list = fill ? fillPx : heart ? heartPx : textPx;
    const i = list[(rnd() * list.length) | 0], x = i % W, y = (i - x) / W;
    let px = x + rnd(), py = y + rnd();
    const dIn = fill ? 0 : heart ? inHeart[i] : inText[i];
    let tone = Math.min(1, dIn / half), z;
    if (fill) z = (rnd() - 0.5) * 0.08 * ppe;
    else {
      // a round stroke: most specks near its surface, the rest inside
      const zmax = 1.15 * Math.min(dIn, half * 1.2) + 0.4;
      z = (rnd() < 0.55 ? 0.82 + 0.18 * rnd() : rnd()) * zmax * (rnd() < 0.5 ? -1 : 1);
      if (rnd() < 0.06) {
        // a few just outside the stroke: a soft edge
        const a = rnd() * Math.PI * 2, o = (0.6 + 2.2 * rnd()) * (ppe / 200);
        px += Math.cos(a) * o;
        py += Math.sin(a) * o;
        tone = 0;
      }
    }
    const X = wx(px);
    P.set(X, wy(py), z / ppe + curve(X));
    P.toArray(pos, k * 3);
    // where it waits as dust: most of it round the words, the rest anywhere
    if (rnd() < 0.6) dir.copy(unit(dir)).multiply({ x: 1, y: 0.8, z: 1.4 }).multiplyScalar(0.3 + 1.6 * rnd() ** 2).add(P);
    else dir.set((rnd() - 0.5) * 2 * hw * 1.7, (rnd() - 0.5) * 2 * hh * 1.9, -2.6 + rnd() * 3.6);
    dir.toArray(from, k * 3);
    info[k * 4] = fill ? 0 : timeAt(i) + (rnd() - 0.5) * 0.05;
    info[k * 4 + 1] = (fill ? 0.016 + 0.014 * rnd() : 0.013 + 0.02 * rnd() ** 2) * grow;
    info[k * 4 + 2] = tone;
    info[k * 4 + 3] = fill ? 2 : heart ? 1 : 0;
    for (let j = 0; j < 4; j++) rr[k * 4 + j] = rnd();
  }
  const heartC = new THREE.Vector3(wx(hc.x), wy(hc.y), curve(wx(hc.x)));
  {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aFrom', new THREE.BufferAttribute(from, 3));
    geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
    geo.setAttribute('aRnd', new THREE.BufferAttribute(rr, 4));
    add(geo, {
      uEdge: C(pal.edge), uMid: C(pal.mid), uCore: C(pal.core), uHeart: C(pal.heart),
      uHeartC: { value: heartC }, uFill: { value: 0 }, uHeartBeat: { value: 0 },
    }, TEXT_VERT, DOT_FRAG, 5);
  }

  // 6. the roses
  let roseDone = writeEnd;
  if (roses.length) {
    const per = roses.map((r) => Math.max(600, Math.round(44000 * q * (r.r / ppe) ** 2)));
    const scale = Math.min(1, (34000 * q) / per.reduce((a, b) => a + b, 0));
    const counts = per.map((n) => Math.max(400, Math.round(n * scale)));
    const nR = counts.reduce((a, b) => a + b, 0);
    const uv = new Float32Array(nR * 2), ro = new Float32Array(nR * 4), qu = new Float32Array(nR * 4), bl = new Float32Array(nR * 4), rp = new Float32Array(nR * 3);
    const Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
    let k = 0;
    roses.forEach((r, ri) => {
      const X = wx(r.x), Y = wy(r.y), R = r.r / ppe;
      const side = Math.max(-1, Math.min(1, X / Math.max(0.5, hw)));
      dir.set(side * 0.35 + (rnd() - 0.5) * 0.2, 0.42 + rnd() * 0.22, 0.85).normalize();
      Q.setFromUnitVectors(Z, dir);
      const z = curve(X) + 0.04 + rnd() * 0.1, turn = rnd() < 0.5 ? -1 : 1;
      roseDone = Math.max(roseDone, r.start + r.dur);
      for (let j = 0; j < counts[ri]; j++, k++) {
        uv[k * 2] = rnd() < 0.34 ? 0.955 + 0.045 * rnd() : rnd() ** 0.85;
        uv[k * 2 + 1] = -2 * Math.PI + 17 * Math.PI * rnd() ** 1.15;
        ro[k * 4] = X;
        ro[k * 4 + 1] = Y;
        ro[k * 4 + 2] = z;
        ro[k * 4 + 3] = R;
        rp[k * 3] = X;
        rp[k * 3 + 1] = Y;
        rp[k * 3 + 2] = z;
        qu[k * 4] = Q.x;
        qu[k * 4 + 1] = Q.y;
        qu[k * 4 + 2] = Q.z;
        qu[k * 4 + 3] = Q.w;
        bl[k * 4] = r.start;
        bl[k * 4 + 1] = r.dur;
        bl[k * 4 + 2] = rnd();
        bl[k * 4 + 3] = turn;
      }
    });
    // mix the roses' specks, so drawing fewer of them (a slow phone) thins
    // every rose a little instead of dropping the last ones
    for (let i = nR - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      for (const [a, n] of [[uv, 2], [ro, 4], [qu, 4], [bl, 4], [rp, 3]]) {
        for (let c = 0; c < n; c++) {
          const tmp = a[i * n + c];
          a[i * n + c] = a[j * n + c];
          a[j * n + c] = tmp;
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    geo.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aRose', new THREE.BufferAttribute(ro, 4));
    geo.setAttribute('aQuat', new THREE.BufferAttribute(qu, 4));
    geo.setAttribute('aBloom', new THREE.BufferAttribute(bl, 4));
    add(geo, { uRoseIn: C(pal.roseIn), uRoseMid: C(pal.roseMid), uRoseRim: C(pal.roseRim), uSpeck: { value: grow } }, ROSE_VERT, DOT_FRAG, 4);
  }

  // 7. dust and soft lights
  {
    const nD = Math.round(2600 * q), nB = small ? 0 : coarse ? 16 : 26, n = nD + nB;
    const p = new Float32Array(n * 3), r = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) {
      const b = k >= nD;
      p[k * 3] = (rnd() - 0.5) * 2 * hw * (b ? 1.25 : 1.7);
      p[k * 3 + 1] = (rnd() - 0.5) * 2 * hh * (b ? 1.3 : 1.9);
      p[k * 3 + 2] = b ? 1.2 + rnd() * 1.6 : -2.6 + rnd() * 4;
      r[k * 4] = rnd();
      r[k * 4 + 1] = rnd();
      r[k * 4 + 2] = rnd();
      r[k * 4 + 3] = b ? 1 : 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('aRnd', new THREE.BufferAttribute(r, 4));
    add(geo, { uMid: C(pal.mid), uCore: C(pal.core) }, DUST_VERT, DOT_FRAG, 1);
  }

  // 8. petals
  if (spec.petals !== false) {
    const nb = Math.max(24, Math.round(56 * q)), nf = Math.max(16, Math.round(38 * q)), n = nb + nf;
    const s = new Float32Array(n * 4), kind = new Float32Array(n), p = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < 4; j++) s[k * 4 + j] = rnd();
      kind[k] = k < nb ? 0 : 1;
      heartC.toArray(p, k * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(s, 4));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    add(geo, {
      uPetalAt: { value: beat }, uHeartC: { value: heartC }, uBox: { value: new THREE.Vector4(-hw, hw, -hh, hh) },
      uRoseMid: C(pal.roseMid), uRoseRim: C(pal.roseRim),
    }, PETAL_VERT, PETAL_FRAG, 3);
  }

  // ---------- the timeline ----------
  const card = Math.max(beat + 1.9, roseDone - 0.5);
  const done = Math.max(roseDone, beat + 2.3) + 0.3;
  const textMat = parts[0].pts.material;
  const pulseAt = (k) => (k > 0 ? (1 - Math.exp(-k * 40)) * Math.exp(-k * 6.5) : 0);
  let lastTime = 0, hoverOn = false, hoverAt = -1, tapSlot = 0;

  function update(T, time) {
    const dt = Math.min(0.1, Math.max(0, time - lastTime));
    lastTime = time;
    U.uT.value = T;
    U.uTime.value = time;
    U.uFade.value = Math.min(1, T / 0.9);
    // the heartbeat: lub-dub, twice, then a slow breath
    const b = pulseAt(T - beat) + 0.7 * pulseAt(T - beat - 0.34) + 0.8 * pulseAt(T - beat - 1.15) + 0.55 * pulseAt(T - beat - 1.49);
    const breath = T > beat ? 0.25 * (0.5 + 0.5 * Math.sin(time * 1.4)) * Math.min(1, (T - beat) / 3) : 0;
    U.uPulse.value = b + breath * 0.3;
    textMat.uniforms.uFill.value = T - beat + 0.12;
    textMat.uniforms.uHeartBeat.value = 0.16 * b + 0.02 * breath;
    const want = hoverOn && time - hoverAt < 0.3 ? 1 : 0;
    U.uHover.value.w += (want - U.uHover.value.w) * Math.min(1, dt * 6);
  }

  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = v3();
  const onPlane = (ndc, camera) => {
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit);
  };

  const box = new THREE.Box3(new THREE.Vector3(-hw, -hh, -0.45), new THREE.Vector3(hw, hh, 0.55));
  return {
    root,
    update,
    measure: () => ({ box: box.clone(), seen: box.clone() }),
    count: roses.length,
    elevation: 0.05,
    main: { kind: 'rose', ci: 0 },
    noInk: [],
    thin: [],
    spin: false,
    tint: pal.tint,
    lines: L.lines.length,
    times: { card, done, rotate: done + 0.5 },
    intro: { az: -0.34, el: -0.05, d: 1.2, len: Math.min(card, 9.5) },
    setMaterials() {},
    tap(ndc, camera, time) {
      const p = onPlane(ndc, camera);
      if (p) U.uTap.value[tapSlot++ % 3].set(p.x, p.y, p.z, time);
    },
    hover(ndc, camera, time) {
      if (!ndc) {
        hoverOn = false;
        return;
      }
      const p = onPlane(ndc, camera);
      if (!p) return;
      U.uHover.value.x = p.x;
      U.uHover.value.y = p.y;
      U.uHover.value.z = p.z;
      hoverOn = true;
      hoverAt = time;
    },
    // a slow phone: draw fewer specks, each a little brighter
    setTier(tier) {
      const f = [1, 1, 0.72, 0.5][Math.min(3, tier)] || 1;
      for (const { pts, n } of parts) pts.geometry.setDrawRange(0, Math.max(1, Math.round(n * f)));
      U.uDensity.value = 1 / Math.sqrt(f);
    },
    dispose() {
      for (const { pts } of parts) {
        pts.geometry.dispose();
        pts.material.dispose();
      }
    },
  };
}
