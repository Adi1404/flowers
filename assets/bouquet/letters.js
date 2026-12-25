// "Bouquet of letters": a bouquet of roses with every petal, leaf and the
// satin bow written all over in tiny letters (her words: "i love you" unless
// he writes others), with baby's breath, paper made of letters, a tag on the
// ribbon and a line typed underneath. It starts close on the middle rose and
// draws back while the others open round it; then the bow writes itself, the
// tag swings in and the line types. A tap sends a ripple through it.
//
// It has the same face as written words (words.js), so the stage shows it the
// same way: times, intro, spin: false, tap, hover and setTier. The roses are
// the rose of the famous formula, opened on the graphics card with the letters
// printed on their petals; the leaves, stems and bow are worked out here once
// and written on in the same way.
import * as THREE from 'three';
import { colourOf, mainFlower, DEFAULT_PETAL_WORDS, DEFAULT_TAG, DEFAULT_LINE, MAX_LETTER_ROSES } from './catalog.js';

export const LETTERS_FONT = 'JetBrains Mono';
const monoAt = (px, w = 700) => `${w} ${px}px "${LETTERS_FONT}", ui-monospace, "Cascadia Mono", Consolas, monospace`;
const tidy = (s, her) => String(s ?? '').replace(/\{her\}/gi, her || '').replace(/\s+/g, ' ').trim();

// What is written: on the petals, on the tag, and the line underneath.
// {her} becomes her name; an empty tag or line is left out.
export function lettersOf(spec, her = '') {
  return {
    petals: tidy(spec?.words, her) || DEFAULT_PETAL_WORDS,
    tag: spec?.tag == null ? DEFAULT_TAG : tidy(spec.tag, her),
    line: spec?.line == null ? DEFAULT_LINE : tidy(spec.line, her),
  };
}

// The letters are drawn in a typewriter font: it has to be there first.
export async function loadLettersFont(spec, her = '') {
  const f = document.fonts;
  if (!f?.load) return;
  const t = lettersOf(spec, her), text = `${t.petals}${t.tag}${t.line}·*`;
  try {
    await Promise.race([Promise.all([f.load(monoAt(48, 700), text), f.load(monoAt(48, 400), text)]), new Promise((r) => setTimeout(r, 3000))]);
  } catch (e) {
    /* a system typewriter font writes it instead */
  }
}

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
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};
const ease = (x) => {
  const k = clamp01(x);
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
};
const v3 = () => new THREE.Vector3();

// ---------- the timeline (seconds) ----------
const ZOOM0 = 3.0; // how close it starts, on the middle rose
const ZOOM_HOLD = 1.0; // stays that close this long
const ZOOM_END = 4.6; // and has drawn back by now
const FIRST_ROSE = { start: -1.5, dur: 2.9 }; // the middle rose is half open at the start
const RING1_AT = 2.4, RING2_AT = 4.2; // when the roses round it start to open
const RIBBON_AT = 3.4; // the bow writes itself
const TAG_AT = 4.8; // the tag swings in
const PER_CHAR = 0.075; // the line types this fast

// ---------- the shape (world units; y up; she looks from +z) ----------
const DOME_C = new THREE.Vector3(0, 0.42, -0.06);
const DOME_R = 0.6;
const AXIS = new THREE.Vector3(0, 0.5, 0.866).normalize(); // the middle rose faces up and towards her
const E1 = new THREE.Vector3(1, 0, 0);
const E2 = new THREE.Vector3().crossVectors(AXIS, E1); // up and back
const BIND_Y = -0.42; // where the stems are tied
const KNOT = new THREE.Vector3(0, -0.42, 0.115); // the bow's knot, in front of the paper
const TAIL_Y = -1.12; // the bottom of the paper
const LINE_Y = -1.38; // the typed line
const KEY = new THREE.Vector3(-0.45, 0.62, 0.64).normalize(); // light from the top left
const TAU = Math.PI * 2, T0 = -TAU, T1 = 15 * Math.PI; // the turns of a rose, outside in

const domeDir = (th, ph, out = v3()) =>
  out.copy(AXIS).multiplyScalar(Math.cos(th)).addScaledVector(E1, Math.cos(ph) * Math.sin(th)).addScaledVector(E2, Math.sin(ph) * Math.sin(th));

// The roses on the dome: one in the middle, a ring of six round it, then the
// rest at the sides and the top. th: how far from the middle, ph: which way.
function roseSpots(n, rnd) {
  const spots = [{ th: 0, ph: 0, R: 0.23, ring: 0 }];
  const r1 = Math.min(6, n - 1), r2 = Math.max(0, n - 7);
  const th1 = r1 <= 2 ? 0.66 : 0.75;
  const o1 = Math.PI / 6 + (rnd() - 0.5) * 0.3;
  for (let i = 0; i < r1; i++) {
    const ph = r1 <= 2 ? [0.1, 0.9][i] * Math.PI : o1 + (i / r1) * TAU;
    spots.push({ th: th1 + (rnd() - 0.5) * 0.06, ph: ph + (rnd() - 0.5) * 0.12, R: 0.195 + (rnd() - 0.5) * 0.016, ring: 1 });
  }
  const PH2 = [0.06, 0.94, 0.5, 1.33, 1.67];
  for (let j = 0; j < r2; j++) spots.push({ th: 1.36 + (rnd() - 0.5) * 0.06, ph: PH2[j] * Math.PI + (rnd() - 0.5) * 0.1, R: 0.172 + (rnd() - 0.5) * 0.014, ring: 2 });
  return spots;
}

// The rose of the formula, fully open, in units of R / 0.9 (the same as on
// the graphics card: x from the middle of a petal to its rim, t the turn)
function rosePoint(x, t, out) {
  const tilt = (Math.PI / 2) * Math.exp(-t / (8 * Math.PI));
  const m = 1 - ((((3.6 * t) % TAU) + TAU) % TAU) / Math.PI;
  const u = 1 - m ** 4 * 0.5;
  const q = x * x - x, y = 2 * q * q * Math.sin(tilt);
  const r = u * (x * Math.sin(tilt) + y * Math.cos(tilt));
  const h = u * (x * Math.cos(tilt) - y * Math.sin(tilt));
  return out.set(r * Math.cos(t), r * Math.sin(t), h);
}

// the triangles of a grid of (na + 1) × (nb + 1) points: a along the lines
// of letters, b across them
function gridIndex(na, nb, offset = 0, total = (na + 1) * (nb + 1)) {
  const idx = new (offset + total > 65535 ? Uint32Array : Uint16Array)(na * nb * 6);
  let k = 0;
  for (let j = 0; j < nb; j++) {
    for (let i = 0; i < na; i++) {
      const v00 = offset + j * (na + 1) + i, v10 = v00 + 1, v01 = v00 + na + 1, v11 = v01 + 1;
      idx[k++] = v00;
      idx[k++] = v10;
      idx[k++] = v11;
      idx[k++] = v00;
      idx[k++] = v11;
      idx[k++] = v01;
    }
  }
  return idx;
}

// One rose, drawn as many times as there are roses: its points carry x, the
// turn t, and how far round the rim the turn t is (fully open); a line of
// letters nearer the middle takes its share of that, so its letters stay
// upright on the petal instead of leaning over into the next line
function roseGeometry(nx, nt) {
  const X0 = 0.03, pos = new Float32Array((nx + 1) * (nt + 1) * 3), rim = new Float32Array(nt + 1);
  const P = v3(), Q = v3();
  rosePoint(1, T0, Q);
  for (let i = 0, arc = 0; i <= nt; i++) {
    rosePoint(1, T0 + ((T1 - T0) * i) / nt, P);
    arc += P.distanceTo(Q);
    Q.copy(P);
    rim[i] = arc;
  }
  for (let j = 0; j <= nx; j++) {
    const x = X0 + (1 - X0) * (j / nx);
    for (let i = 0; i <= nt; i++) {
      const k = (j * (nt + 1) + i) * 3;
      pos[k] = x;
      pos[k + 1] = T0 + ((T1 - T0) * i) / nt;
      pos[k + 2] = rim[i];
    }
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(gridIndex(nt, nx), 1));
  return geo;
}

// ---------- the letters: a sheet of them, drawn once ----------
const CELLS = 8, CELL = 64; // 8 × 8 letters, 64 pixels each
const GW = 0.44, GH = 0.72; // a letter's own box in its square (its width, its line)
const SEQ_MAX = 48; // the words, round and round: this many letters at most
function atlasOf(chars) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = CELLS * CELL;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = monoAt(46, 700);
  chars.forEach((ch, i) => g.fillText(ch, (i % CELLS) * CELL + CELL / 2, Math.floor(i / CELLS) * CELL + CELL / 2 + 12));
  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ---------- colours ----------
function paletteOf(spec) {
  const main = mainFlower(spec);
  if (main.colour === 'ivory') {
    const c = (h) => new THREE.Color(h);
    return { deep: c('#8a6c52'), petal: c('#dcc6a8'), light: c('#efe2cf'), rim: c('#fffaf1'), aura: c('#d9b98f'), fall: c('#f2e4cf'), tint: '#cdb594' };
  }
  const c = new THREE.Color(colourOf(main.kind, main.colour).mid), hsl = {};
  c.getHSL(hsl, THREE.SRGBColorSpace);
  const S = Math.min(1, hsl.s * 1.2 + 0.12), L = Math.min(0.64, Math.max(0.42, hsl.l * 0.85));
  const at = (s, l, dh = 0) => new THREE.Color().setHSL((hsl.h + dh + 1) % 1, clamp01(s), l, THREE.SRGBColorSpace);
  return {
    deep: at(S, L * 0.6, -0.012),
    petal: at(S, L),
    light: at(S * 0.9, Math.min(0.8, L + 0.14)),
    rim: at(S * 0.6, 0.9),
    aura: at(S, 0.5),
    fall: at(S, Math.min(0.78, L + 0.08)),
    tint: `#${at(S, 0.5).getHexString(THREE.SRGBColorSpace)}`,
  };
}
const RIBBON = { letter: new THREE.Color('#ffffff'), bg: new THREE.Color('#9a9094') };
const LEAF = { letter: new THREE.Color('#6cc08d'), bg: new THREE.Color('#183d2d') };
const STEM = { letter: new THREE.Color('#58a87a'), bg: new THREE.Color('#14331f') };
const FOLIAGE = { letter: new THREE.Color('#4c9a6b'), bg: new THREE.Color('#0b2016') };
const SHEER = { letter: new THREE.Color('#fbf4f8'), bg: new THREE.Color('#000000') };
const SPARK = new THREE.Color('#fff4f6');

// ---------- shaders ----------
const f1 = (x) => x.toFixed(4);
const COMMON = /* glsl */ `
uniform float uT;
uniform float uTime;
uniform float uPx;
uniform float uZoom;
uniform vec4 uTap[3];
uniform vec4 uHover;
// a tap sends a ripple through the bouquet and blows the nearest letters
// back for a moment; a finger (or the mouse) moving over it pushes them aside
vec3 touch(vec3 p, inout float glow) {
  for (int i = 0; i < 3; i++) {
    float age = uTime - uTap[i].w;
    if (age < 0.0 || age > 2.6) continue;
    vec3 dv = p - uTap[i].xyz;
    float dist = length(dv) + 1e-4;
    float R = age * 1.5;
    float ring = exp(-(dist - R) * (dist - R) * 30.0) * (1.0 - age / 2.6);
    float kick = age * 7.0;
    float push = exp(-dist * dist * 6.0) * kick * exp(1.0 - kick);
    p += dv / dist * (ring * 0.04 + push * 0.12);
    glow += ring * 0.7 + push * 0.5;
  }
  vec3 dh = p - uHover.xyz;
  float dd = length(dh) + 1e-4;
  float fh = exp(-dd * dd * 14.0) * uHover.w;
  p += dh / dd * fh * 0.05;
  glow += fh * 0.25;
  return p;
}
// which way a letter's line runs on the screen, kept the right way up
float angleOf(vec3 tangent, vec4 mv) {
  vec3 tv = mat3(modelViewMatrix) * tangent;
  vec2 sd = tv.xy * (-mv.z) + mv.xy * tv.z;
  if (sd.x < 0.0) sd = -sd;
  return atan(sd.y, sd.x + 1e-6);
}
// a letter's width (world) -> the size of its point in pixels
float pxOf(float adv, float z) {
  return adv / ${f1(GW)} * uPx * uZoom / max(0.05, z);
}
`;

// what the surfaces share: the letters, and the light
const TEXT = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uSeq[${SEQ_MAX}];
uniform float uSeqLen;
const vec3 KEY = vec3(${f1(KEY.x)}, ${f1(KEY.y)}, ${f1(KEY.z)});
float hash1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
// how much ink there is at ab: ab.x counts letters along a line, ab.y lines
// (each line starts somewhere else in the words)
float inkAt(vec2 ab, vec2 gx, vec2 gy) {
  vec2 cell = floor(ab), f = fract(ab);
  float k = mod(cell.x + floor(hash1(cell.y) * 61.0), uSeqLen);
  float gi = uSeq[int(k)];
  vec2 g = vec2(0.5 + (f.x - 0.5) * ${f1(GW)}, 0.5 - (f.y - 0.5) * ${f1(GH)});
  vec2 at = (vec2(mod(gi, ${CELLS.toFixed(1)}), floor(gi / ${CELLS.toFixed(1)})) + g) / ${CELLS.toFixed(1)};
  vec2 sc = vec2(${f1(GW)}, -${f1(GH)}) / ${CELLS.toFixed(1)};
  return textureGrad(uAtlas, at, gx * sc, gy * sc).a;
}
`;

const HIDE_MESH = 'gl_Position = vec4(0.0, 0.0, 2.0, 1.0);';
const HIDE_POINT = 'gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0;';

// the roses: opening from a bud, the letters printed along their petals
const ROSE_VERT = /* glsl */ `
${COMMON}
attribute vec4 aRose; // where the rose is, its radius
attribute vec4 aQuat; // which way it faces
attribute vec4 aBloom; // when it starts to open, how long it takes, random, which way it turns
uniform float uAR; // a letter's width, in rose radii
uniform vec3 uDeep;
uniform vec3 uPetal;
uniform vec3 uLight;
varying vec2 vAB;
varying vec3 vN;
varying vec3 vW;
varying vec3 vBase;
varying float vRim;
varying float vFlash;
varying float vGlow;
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 roseAt(float x, float t, float open, float s, float spin) {
  float tilt = 1.5707963 * exp(-t / 25.132741) * mix(0.22, 1.0, open);
  float m = 1.0 - mod(3.6 * t, 6.2831853) / 3.1415927;
  float u = 1.0 - m * m * m * m * 0.5;
  float q = x * x - x;
  float y = 2.0 * q * q * sin(tilt);
  float r = u * (x * sin(tilt) + y * cos(tilt));
  float h = u * (x * cos(tilt) - y * sin(tilt));
  float an = t + spin;
  return vec3(r * cos(an), r * sin(an), h - 0.32) * s;
}
void main() {
  float b = clamp((uT - aBloom.x) / aBloom.y, 0.0, 1.0);
  float grow = smoothstep(0.0, 0.3, b);
  if (grow < 0.01) { ${HIDE_MESH} return; }
  float open = smoothstep(0.1, 1.0, b);
  open = 1.0 - (1.0 - open) * (1.0 - open);
  float spin = aBloom.w * (uTime * 0.03 + (1.0 - open) * 1.2);
  float s = aRose.w / 0.9 * mix(0.3, 1.0, grow);
  float x = position.x, t = position.y;
  vec3 L0 = roseAt(x, t, open, s, spin);
  vec3 dt = roseAt(x, t + 0.012, open, s, spin) - L0;
  vec3 dx = roseAt(x - 0.012, t, open, s, spin) - L0;
  vec3 p = aRose.xyz + qrot(aQuat, L0);
  float glow = 0.0;
  p = touch(p, glow);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
  vW = wp.xyz;
  vN = mat3(modelMatrix) * qrot(aQuat, cross(dt, dx) + vec3(0.0, 0.0, 1e-9));
  vAB = vec2(position.z / (0.9 * uAR), x / (1.5 * uAR));
  float inner = smoothstep(3.0, 14.0, t);
  vRim = smoothstep(0.78, 1.0, x);
  vBase = mix(mix(uPetal, uDeep, inner * 0.75), uLight, vRim * 0.45);
  float since = uT - aBloom.x;
  vFlash = since > 0.0 ? exp(-since * 1.6) * 0.45 : 0.0;
  vGlow = glow;
}`;
const ROSE_FRAG = /* glsl */ `
${TEXT}
uniform vec3 uRim;
uniform float uAR;
varying vec2 vAB;
varying vec3 vN;
varying vec3 vW;
varying vec3 vBase;
varying float vRim;
varying float vFlash;
varying float vGlow;
void main() {
  // this line of letters runs at the x of its middle: its share of the rim
  float xc = (floor(vAB.y) + 0.5) * 1.5 * uAR;
  vec2 ab = vec2(vAB.x * xc, vAB.y);
  vec2 gx = vec2(dFdx(vAB.x) * xc, dFdx(vAB.y)), gy = vec2(dFdy(vAB.x) * xc, dFdy(vAB.y));
  if (!gl_FrontFacing) ab.x = -ab.x; // seen from behind, still not backwards
  float ink = inkAt(ab, gx, gy);
  vec3 n = normalize(vN), vd = normalize(cameraPosition - vW);
  float facing = dot(n, vd);
  if (facing < 0.0) { n = -n; facing = -facing; }
  float lam = max(dot(n, KEY), 0.0);
  float spec = pow(max(dot(reflect(-KEY, n), vd), 0.0), 18.0) * 0.22;
  float edge = pow(1.0 - facing, 3.0);
  vec3 bg = vBase * ((0.3 + 0.85 * lam) * 0.68 + edge * 0.25);
  vec3 letter = mix(vBase, uRim, 0.48 + 0.3 * vRim) * (0.42 + 0.95 * lam) + spec;
  vec3 col = mix(bg, letter, ink) + (vFlash + vGlow * 0.5) * mix(vBase, vec3(1.0), 0.5) * (0.4 + ink);
  gl_FragColor = vec4(col, 1.0);
}`;

// the leaves, the stems and the bow: worked out once, written in over time
const STRIP_VERT = /* glsl */ `
${COMMON}
attribute vec2 aAB; // where it is in the letters
attribute vec2 aInfo; // when it is written, how bright
varying vec2 vAB;
varying vec3 vN;
varying vec3 vW;
varying float vWrite;
varying float vTone;
varying float vGlow;
void main() {
  vec3 p = position + normal * sin(uTime * 1.3 + position.x * 9.0 + position.y * 7.0) * 0.0012;
  float glow = 0.0;
  p = touch(p, glow);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
  vW = wp.xyz;
  vN = mat3(modelMatrix) * normal;
  vAB = aAB;
  vWrite = aInfo.x;
  vTone = aInfo.y;
  vGlow = glow;
}`;
const STRIP_FRAG = /* glsl */ `
${TEXT}
uniform float uT;
uniform vec3 uLetter;
uniform vec3 uBgCol;
uniform float uSheen;
uniform float uPen;
varying vec2 vAB;
varying vec3 vN;
varying vec3 vW;
varying float vWrite;
varying float vTone;
varying float vGlow;
void main() {
  float k = uT - vWrite;
  if (k < 0.0) discard;
  vec2 ab = vAB;
  if (!gl_FrontFacing) ab.x = -ab.x;
  float ink = inkAt(ab, dFdx(vAB), dFdy(vAB));
  vec3 n = normalize(vN), vd = normalize(cameraPosition - vW);
  if (dot(n, vd) < 0.0) n = -n;
  float lam = max(dot(n, KEY), 0.0);
  float spec = pow(max(dot(reflect(-KEY, n), vd), 0.0), 12.0) * uSheen;
  float pen = exp(-k * 4.0) * uPen;
  vec3 col = mix(uBgCol * (0.3 + 0.8 * lam), uLetter * (0.3 + 0.85 * lam) + spec, ink) * vTone;
  col += (pen + vGlow * 0.4) * uLetter * (0.3 + ink);
  gl_FragColor = vec4(col, 1.0);
}`;

// letters of light, each on its own (the paper, the baby's breath)
const GLYPH_VERT = /* glsl */ `
${COMMON}
attribute vec3 aTan; // which way its line runs
attribute vec4 aInfo; // when it is written, which letter, its width, how bright
attribute vec4 aRnd;
uniform vec3 uLetter;
uniform float uTwinkle;
uniform float uFlash;
varying vec3 vCol;
varying float vGlyph;
varying float vAng;
void main() {
  float k = uT - aInfo.x;
  if (k < 0.0) { ${HIDE_POINT} return; }
  float ph = aRnd.w * 6.2832;
  float glow = 0.0;
  vec3 p = touch(position, glow);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  vAng = angleOf(aTan, mv);
  float flash = exp(-k * 6.0) * uFlash;
  float tw = 1.0 + uTwinkle * (0.5 * sin(uTime * (1.3 + aRnd.x * 3.2) + ph) - 0.15);
  float px = pxOf(aInfo.z * (1.0 + 0.5 * flash), -mv.z), dim = 1.0;
  if (px < 1.6) { dim = px / 1.6; px = 1.6; }
  gl_PointSize = min(px, 150.0);
  vCol = (uLetter * aInfo.w * tw + flash * vec3(1.0, 0.95, 0.92) + glow * 0.5) * dim;
  vGlyph = aInfo.y;
}`;
const GLYPH_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
varying vec3 vCol;
varying float vGlyph;
varying float vAng;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float cs = cos(vAng), sn = sin(vAng);
  vec2 g = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs);
  if (abs(g.x) > ${f1(GW / 2)} || abs(g.y) > ${f1(GH / 2)}) discard;
  float gi = floor(vGlyph + 0.5);
  vec2 uv = (vec2(mod(gi, ${CELLS.toFixed(1)}), floor(gi / ${CELLS.toFixed(1)})) + g + 0.5) / ${CELLS.toFixed(1)};
  float m = texture2D(uAtlas, uv).a;
  if (m < 0.02) discard;
  gl_FragColor = vec4(vCol * m, 1.0);
}`;

// dust in the air
const DUST_VERT = /* glsl */ `
${COMMON}
attribute vec4 aRnd;
uniform vec3 uCol;
uniform float uFade;
varying vec3 vCol;
void main() {
  float ph = aRnd.x * 60.0;
  vec3 p = position + vec3(sin(uTime * 0.11 + ph), cos(uTime * 0.09 + ph * 1.7), sin(uTime * 0.07 + ph * 0.3)) * mix(0.05, 0.2, aRnd.y);
  p.y += mod(uTime * 0.02 * (0.5 + aRnd.z), 0.6) - 0.3;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.5 + 0.5 * sin(uTime * (0.7 + aRnd.y * 2.4) + ph);
  float a = uFade * (0.1 + 0.4 * tw);
  float px = (0.006 + 0.01 * aRnd.z) * uPx * uZoom / max(0.05, -mv.z);
  if (px < 1.4) { a *= px / 1.4; px = 1.4; }
  gl_PointSize = min(px, 40.0);
  vCol = uCol * a;
}`;
const DOT_FRAG = /* glsl */ `
varying vec3 vCol;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  gl_FragColor = vec4(vCol * exp(-r2 * 3.2) * (1.0 - r2), 1.0);
}`;

// petals falling slowly through the picture, turning as they go
const PETAL_VERT = /* glsl */ `
${COMMON}
attribute vec4 aSeed;
uniform vec4 uBox; // left, right, bottom, top
uniform vec3 uCol;
uniform vec3 uCol2;
varying vec3 vCol;
varying float vRot;
varying float vFlip;
void main() {
  float span = uBox.w - uBox.z + 1.6;
  float kk = uTime * mix(0.12, 0.22, aSeed.y) + aSeed.x * span;
  float m = mod(kk, span);
  vec3 p = vec3(mix(uBox.x - 0.4, uBox.y + 0.4, aSeed.z) + sin(uTime * 0.7 + aSeed.w * 6.0) * 0.18, uBox.w + 0.8 - m, mix(-0.9, 0.9, fract(aSeed.w * 7.13)));
  float a = smoothstep(2.0, 4.0, uT) * smoothstep(0.0, 0.5, m) * (1.0 - smoothstep(span - 0.5, span, m));
  float glow = 0.0;
  p = touch(p, glow);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float px = mix(0.06, 0.1, aSeed.z) * uPx * uZoom / max(0.05, -mv.z);
  if (px < 1.4) { a *= px / 1.4; px = 1.4; }
  gl_PointSize = min(px, 90.0);
  vCol = mix(uCol, uCol2, aSeed.y * 0.6) * (a * 0.75 + glow * 0.3);
  vRot = aSeed.w * 6.2832 + uTime * (aSeed.x - 0.5) * 2.4;
  vFlip = cos(uTime * mix(0.8, 2.0, aSeed.y) + aSeed.z * 9.0);
}`;
const PETAL_FRAG = /* glsl */ `
varying vec3 vCol;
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
  gl_FragColor = vec4(vCol * inside * shade, 1.0);
}`;

const bezier = (a, c, b, s, out) => {
  const u = 1 - s;
  return out.set(u * u * a.x + 2 * u * s * c.x + s * s * b.x, u * u * a.y + 2 * u * s * c.y + s * s * b.y, u * u * a.z + 2 * u * s * c.z + s * s * b.z);
};

// ---------- building it ----------
export function buildLetters(spec, { view = { w: 1080, h: 1920 }, coarse = false, small = false, her = '' } = {}) {
  const T = lettersOf(spec, her);
  const rnd = rngOf(`${spec.id || 'l'}|${T.petals}`);
  const q = small ? 0.35 : coarse ? 0.6 : 1;
  const pal = paletteOf(spec);
  const n = Math.max(1, Math.min(MAX_LETTER_ROSES, mainFlower(spec).count | 0));

  // the words, a dot between them, round and round
  const seq = [...`${T.petals.replace(/\s+/g, '·')}·`].slice(0, SEQ_MAX);
  const chars = [...new Set([...seq, '·', '*'])].slice(0, CELLS * CELLS);
  const index = new Map(chars.map((c, i) => [c, i]));
  const glyph = (c) => index.get(c) ?? 0;
  const atlas = atlasOf(chars);
  const seqIdx = new Float32Array(SEQ_MAX);
  seq.forEach((c, i) => {
    seqIdx[i] = glyph(c);
  });

  // How big a letter is: about seven pixels wide when the whole bouquet is
  // in view on this screen (and three times that at the start, close up)
  const tallPx = Math.max(200, Math.min(view.h * 0.84, view.w * 0.88 * 1.68));
  const aR = Math.min(0.2, Math.max(0.07, 94 / tallPx)); // a letter's width, in rose radii
  const ADV = aR * 0.2; // the same letters on the leaves, the stems and the bow (world)
  const ROW = ADV * (GH / GW); // and the lines they are written in

  const U = {
    uT: { value: 0 }, uTime: { value: 0 }, uPx: { value: 500 }, uZoom: { value: 1 },
    uTap: { value: [new THREE.Vector4(0, 0, 0, -99), new THREE.Vector4(0, 0, 0, -99), new THREE.Vector4(0, 0, 0, -99)] },
    uHover: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  const TX = { uAtlas: { value: atlas }, uSeq: { value: seqIdx }, uSeqLen: { value: seq.length } };
  const C = (c) => ({ value: c.clone() });
  const root = new THREE.Group();
  root.name = 'letters';
  const size2 = new THREE.Vector2();
  const pixels = (renderer, scene, camera) => {
    const rt = renderer.getRenderTarget(), hp = rt ? rt.height : renderer.getDrawingBufferSize(size2).y;
    U.uPx.value = (hp * (camera.zoom || 1)) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov || 32) / 2));
  };
  const parts = [], textures = [atlas];
  const glowy = { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const addMesh = (geo, uniforms, vertexShader, fragmentShader, glow = false) => {
    const mat = new THREE.ShaderMaterial({ uniforms: { ...U, ...TX, ...uniforms }, vertexShader, fragmentShader, side: THREE.DoubleSide, ...(glow ? glowy : {}) });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = glow ? 4 : 2;
    root.add(mesh);
    parts.push({ obj: mesh, n: 0, thin: false });
    return mesh;
  };
  const addPoints = (geo, uniforms, vertexShader, fragmentShader, { order = 5, thin = false } = {}) => {
    const mat = new THREE.ShaderMaterial({ uniforms: { ...U, uAtlas: TX.uAtlas, ...uniforms }, vertexShader, fragmentShader, ...glowy });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = order;
    pts.onBeforeRender = pixels;
    root.add(pts);
    parts.push({ obj: pts, n: geo.getAttribute('position').count, thin });
    return pts;
  };
  const geoOf = (attrs, idx) => {
    const geo = new THREE.BufferGeometry();
    for (const [k, [a, s]] of Object.entries(attrs)) geo.setAttribute(k, new THREE.BufferAttribute(a, s));
    if (idx) geo.setIndex(new THREE.BufferAttribute(idx, 1));
    return geo;
  };
  const box = new THREE.Box3();

  // 1. the roses
  const spots = roseSpots(n, rnd);
  const roses = spots.map((sp, i) => {
    const dir = domeDir(sp.th, sp.ph);
    const p = DOME_C.clone().addScaledVector(dir, DOME_R);
    const face = i ? dir.clone().addScaledVector(AXIS, 0.55).normalize() : AXIS.clone();
    const qf = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), face);
    const qs = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rnd() * TAU);
    return { ...sp, dir, p, face, quat: qf.multiply(qs), turn: rnd() < 0.5 ? -1 : 1 };
  });
  const order1 = roses.filter((r) => r.ring === 1).sort(() => rnd() - 0.5);
  const order2 = roses.filter((r) => r.ring === 2).sort(() => rnd() - 0.5);
  roses[0].start = FIRST_ROSE.start;
  roses[0].dur = FIRST_ROSE.dur;
  order1.forEach((r, i) => {
    r.start = RING1_AT + i * 0.32 + rnd() * 0.1;
    r.dur = 2.3 + rnd() * 0.3;
  });
  order2.forEach((r, i) => {
    r.start = RING2_AT + i * 0.3 + rnd() * 0.1;
    r.dur = 2.2 + rnd() * 0.3;
  });
  const roseDone = Math.max(...roses.map((r) => r.start + r.dur));
  {
    const geo = small ? roseGeometry(10, 250) : coarse ? roseGeometry(13, 340) : roseGeometry(16, 440);
    const ro = new Float32Array(n * 4), qu = new Float32Array(n * 4), bl = new Float32Array(n * 4);
    roses.forEach((r, k) => {
      r.p.toArray(ro, k * 4);
      ro[k * 4 + 3] = r.R;
      qu[k * 4] = r.quat.x;
      qu[k * 4 + 1] = r.quat.y;
      qu[k * 4 + 2] = r.quat.z;
      qu[k * 4 + 3] = r.quat.w;
      bl[k * 4] = r.start;
      bl[k * 4 + 1] = r.dur;
      bl[k * 4 + 2] = rnd();
      bl[k * 4 + 3] = r.turn;
      box.expandByPoint(r.p.clone().addScaledVector(r.face, r.R * 0.4)).expandByPoint(r.p.clone().addScalar(r.R * 0.75)).expandByPoint(r.p.clone().addScalar(-r.R * 0.75));
    });
    geo.setAttribute('aRose', new THREE.InstancedBufferAttribute(ro, 4));
    geo.setAttribute('aQuat', new THREE.InstancedBufferAttribute(qu, 4));
    geo.setAttribute('aBloom', new THREE.InstancedBufferAttribute(bl, 4));
    geo.instanceCount = n;
    addMesh(geo, { uAR: { value: aR }, uDeep: C(pal.deep), uPetal: C(pal.petal), uLight: C(pal.light), uRim: C(pal.rim) }, ROSE_VERT, ROSE_FRAG);
  }

  // 2. surfaces written in lines of letters: P(s, v, out) is the point a part
  // s along the lines and v across them (both 0..1), row(s, v) the line of
  // letters there (whole numbers part the lines); along a line, the letters
  // come from how far along it is. at: when it is written, tone: how bright.
  const A = v3(), B = v3(), Cc = v3(), D = v3();
  const surface = (list, P, row, ns, nv, at, tone = () => 1) => {
    const m = (ns + 1) * (nv + 1), e = 1e-3;
    const pos = new Float32Array(m * 3), nrm = new Float32Array(m * 3), ab = new Float32Array(m * 2), info = new Float32Array(m * 2);
    const Pt = v3(), Prev = v3(), N = v3();
    const normalAt = (s, v) => {
      for (const s2 of [s, Math.min(1 - e, Math.max(e, s)), Math.min(0.96, Math.max(0.04, s))]) {
        P(Math.min(1, s2 + e), v, A).sub(P(Math.max(0, s2 - e), v, B));
        P(s2, Math.min(1, v + e), Cc).sub(P(s2, Math.max(0, v - e), D));
        N.crossVectors(A, Cc);
        if (N.lengthSq() > 1e-18) return N.normalize();
      }
      return N.set(0, 0, 1);
    };
    // how far along: measured on the middle line, the same for every line (so
    // the letters of one line stand beside those of the next, not askew)
    const mid = new Float32Array(ns + 1);
    for (let i = 0, arc = 0; i <= ns; i++) {
      P(i / ns, 0.5, Pt);
      if (i) arc += Pt.distanceTo(Prev);
      Prev.copy(Pt);
      mid[i] = arc;
    }
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      for (let i = 0; i <= ns; i++) {
        const s = i / ns;
        P(s, v, Pt);
        const k = j * (ns + 1) + i;
        Pt.toArray(pos, k * 3);
        normalAt(s, v).toArray(nrm, k * 3);
        ab[k * 2] = mid[i] / ADV;
        ab[k * 2 + 1] = row(s, v);
        info[k * 2] = at(s, v);
        info[k * 2 + 1] = tone(s, v);
        if ((i & 3) === 0) box.expandByPoint(Pt);
      }
    }
    list.push({ pos, nrm, ab, info, ns, nv, m });
  };
  const merged = (list) => {
    let nvx = 0, ni = 0;
    for (const p of list) {
      nvx += p.m;
      ni += p.ns * p.nv * 6;
    }
    const pos = new Float32Array(nvx * 3), nrm = new Float32Array(nvx * 3), ab = new Float32Array(nvx * 2), info = new Float32Array(nvx * 2);
    const idx = new (nvx > 65535 ? Uint32Array : Uint16Array)(ni);
    let ov = 0, oi = 0;
    for (const p of list) {
      pos.set(p.pos, ov * 3);
      nrm.set(p.nrm, ov * 3);
      ab.set(p.ab, ov * 2);
      info.set(p.info, ov * 2);
      const g = gridIndex(p.ns, p.nv, ov, nvx);
      idx.set(g, oi);
      ov += p.m;
      oi += g.length;
    }
    return geoOf({ position: [pos, 3], normal: [nrm, 3], aAB: [ab, 2], aInfo: [info, 2] }, idx);
  };
  const leaves = [], stems = [], bow = [];

  // leaves round the edge of the dome, tucked under the roses
  {
    const thL = n === 1 ? 0.5 : n <= 7 ? 1.12 : 1.6, nL = n === 1 ? 7 : n <= 7 ? 10 : 13;
    for (let i = 0; i < nL; i++) {
      const ph = (i / nL) * TAU + 0.2 + rnd() * 0.3, th = thL + (rnd() - 0.5) * 0.14;
      const N0 = domeDir(th, ph), base = DOME_C.clone().addScaledVector(domeDir(th - 0.22, ph), DOME_R * 0.9);
      const Dl = domeDir(th + 0.7, ph).sub(domeDir(th - 0.22, ph));
      Dl.addScaledVector(N0, -Dl.dot(N0)).normalize();
      const Sd = v3().crossVectors(N0, Dl).normalize();
      const L = 0.24 + rnd() * 0.07, Wd = 0.072 + rnd() * 0.018, at0 = 1.6 + rnd() * 0.9;
      const half = (s) => Wd * Math.max(0, Math.sin(Math.PI * s ** 0.8)) ** 0.85 * (1 - 0.2 * s);
      const P = (s, v, out) => {
        const w = (2 * v - 1) * half(s);
        return out.copy(base).addScaledVector(Dl, s * L).addScaledVector(Sd, w).addScaledVector(N0, -0.24 * L * s * s + 0.4 * Math.abs(w));
      };
      surface(leaves, P, (s, v) => ((2 * v - 1) * half(s)) / ROW, 18, 6, (s) => at0 + s * 0.5, (s, v) => 0.85 + 0.25 * (1 - Math.abs(2 * v - 1)));
    }
  }

  // stems: from under each rose to where they are tied, then on down
  {
    const bind = new THREE.Vector3(0, BIND_Y, 0.02), Z = new THREE.Vector3(0, 0, 1);
    const froms = roses.map((r) => r.p.clone().addScaledVector(r.face, -r.R * 0.5));
    for (let i = 0; i < 8; i++) froms.push(DOME_C.clone().addScaledVector(domeDir(1.0 + rnd() * 0.6, Math.PI * (1.1 + 0.8 * rnd())), DOME_R * 0.8));
    froms.forEach((a, i) => {
      const end = bind.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.05, 0, (rnd() - 0.5) * 0.04));
      const c = a.clone().lerp(end, 0.55).add(new THREE.Vector3(0, -0.06, 0.02));
      const low = new THREE.Vector3((rnd() - 0.5) * 0.14, TAIL_Y + 0.05 + rnd() * 0.06, (rnd() - 0.5) * 0.08);
      const lc = end.clone().lerp(low, 0.5);
      const curve = (s, out) => (s < 0.6 ? bezier(a, c, end, s / 0.6, out) : bezier(end, lc, low, (s - 0.6) / 0.4, out));
      const Tg = v3(), Sd = v3(), Q1 = v3(), Q2 = v3(), tn = 0.8 + 0.3 * rnd();
      const P = (s, v, out) => {
        Tg.subVectors(curve(Math.min(1, s + 0.002), Q1), curve(Math.max(0, s - 0.002), Q2));
        Sd.crossVectors(Tg, Z);
        if (Sd.lengthSq() < 1e-14) Sd.set(1, 0, 0);
        Sd.normalize();
        return curve(s, out).addScaledVector(Sd, (v - 0.5) * ROW * 0.85);
      };
      surface(stems, P, (s, v) => 0.08 + v * 0.84, 28, 1, (s) => 1.3 + (1 - s) * 1.1 + i * 0.01, () => tn);
    });
  }

  // the satin bow: two loops, the knot and two tails, written from the knot out
  {
    const Lw = 0.36, Lh = 0.2, bw = 0.05, Z = new THREE.Vector3(0, 0, 1);
    const path = (side, a, out) => {
      const lx = (Lw * (1 - Math.cos(a))) / 2;
      const ly = ((Lh * Math.sin(a)) / 2) * (1 + 0.175 * (1 - Math.cos(a)));
      return out.set(KNOT.x + side * lx, KNOT.y + ly + lx * 0.28, KNOT.z + 0.06 * Math.sin(a / 2));
    };
    const tA = v3(), tB = v3(), nx = v3(), across = v3();
    const loop = (side) => (s, v, out) => {
      const a = 0.2 + s * (TAU - 0.4);
      path(side, a + 0.01, tA).sub(path(side, a - 0.01, tB)).normalize();
      nx.set(-tA.y, tA.x, 0).normalize();
      const tw = 0.55 * Math.sin(a);
      across.copy(nx).multiplyScalar(Math.cos(tw)).addScaledVector(Z, Math.sin(tw) * side);
      return path(side, a, out).addScaledVector(across, (2 * v - 1) * bw);
    };
    const tw2 = bw * 0.85;
    for (const side of [-1, 1]) {
      surface(bow, loop(side), (s, v) => ((2 * v - 1) * bw) / ROW, 64, 4, (s) => RIBBON_AT + 0.15 + Math.min(s, 1 - s) * 1.6, (s, v) => 0.9 + 0.2 * Math.cos((2 * v - 1) * 1.4));
      // the tails hang down, each end cut in a V
      const tail = (s, v, out) => {
        const s2 = s * (1 - 0.08 * (1 - Math.abs(2 * v - 1)));
        out.set(KNOT.x + side * (0.02 + 0.135 * s2 + 0.018 * Math.sin(s2 * 4.5 + side)), KNOT.y - 0.03 - s2 * 0.52, KNOT.z + 0.012 - 0.03 * s2);
        const t = 0.5 * Math.sin(s2 * 3 + side);
        across.set(Math.cos(t), 0.22 * side, Math.sin(t)).normalize();
        return out.addScaledVector(across, (2 * v - 1) * tw2);
      };
      surface(bow, tail, (s, v) => ((2 * v - 1) * tw2) / ROW, 26, 4, (s) => RIBBON_AT + 0.25 + s * 0.9, () => 0.95);
    }
    const knot = (s, v, out) => out.set(KNOT.x - 0.045 + 0.09 * s, KNOT.y + (2 * v - 1) * 0.044, KNOT.z + 0.035 + 0.022 * (1 - (2 * s - 1) ** 2));
    surface(bow, knot, (s, v) => ((2 * v - 1) * 0.044) / ROW, 8, 4, () => RIBBON_AT, () => 1.05);
  }
  const stripU = (u) => ({ uLetter: C(u.letter), uBgCol: C(u.bg), uSheen: { value: u.sheen || 0 }, uPen: { value: u.pen ?? 0.8 } });
  // under the roses: a cone of dark green leaves, written in columns from the
  // top down, its rim in points like leaf tips; over it a sheer wrap of white
  // letters, brightest along its folds; below the knot the wrap is gathered,
  // then flares out again round the stems
  const greens = [], sheer = [];
  {
    const R0 = 0.52, R1 = 0.075, Y1 = BIND_Y + 0.02, W0 = 2.25;
    const cone = (grow, lift) => (s, v, out) => {
      const w = (2 * v - 1) * W0, tips = Math.abs(Math.sin(w * 3.2 + 0.4)) ** 4;
      const y0 = 0.17 - 0.09 * Math.cos(w) + lift * tips;
      const r = (R0 + (R1 - R0) * s ** 0.85) * grow * (1 + 0.05 * Math.sin(w * 15) * (1 - 0.75 * s));
      return out.set(Math.sin(w) * r, y0 + (Y1 - y0) * s, -0.03 + Math.cos(w) * r * 0.85);
    };
    const across = (s, v) => ((2 * v - 1) * W0 * R0) / ROW;
    const fold = (v, k) => Math.max(0, Math.sin((2 * v - 1) * W0 * k)) ** 6;
    surface(greens, cone(1, 0.07), across, 22, 96, (s) => 1.9 + (1 - s) * 0.9, (s) => 0.85 + 0.3 * Math.exp(-s * 18));
    surface(sheer, cone(1.05, 0.02), across, 22, 96, (s) => 2.3 + s * 1.1, (s, v) => (0.05 + 0.75 * fold(v, 15)) * (0.55 + 0.45 * s));
    const skirt = (s, v, out) => {
      const w = (2 * v - 1) * Math.PI;
      const r = (0.064 + 0.09 * s ** 0.9) * (1 + 0.13 * Math.sin(w * 9 + s * 2));
      return out.set(Math.sin(w) * r, BIND_Y - 0.015 - s * (BIND_Y - 0.015 - TAIL_Y), Math.cos(w) * r * 0.9);
    };
    surface(sheer, skirt, (s, v) => ((2 * v - 1) * Math.PI * 0.11) / ROW, 16, 64, (s) => 3.0 + s * 0.9, (s, v) => 0.22 + 0.6 * Math.max(0, Math.sin((2 * v - 1) * Math.PI * 9 + s * 2)) ** 4);
  }
  addMesh(merged(greens), stripU({ ...FOLIAGE, sheen: 0.1, pen: 0.6 }), STRIP_VERT, STRIP_FRAG);
  addMesh(merged(leaves), stripU({ ...LEAF, sheen: 0.12 }), STRIP_VERT, STRIP_FRAG);
  addMesh(merged(stems), stripU({ ...STEM, sheen: 0.05 }), STRIP_VERT, STRIP_FRAG);
  addMesh(merged(bow), stripU({ ...RIBBON, sheen: 0.45, pen: 0.7 }), STRIP_VERT, STRIP_FRAG);
  addMesh(merged(sheer), stripU({ ...SHEER, sheen: 0.3, pen: 0.35 }), STRIP_VERT, STRIP_FRAG, true);

  // 3. letters of light, one by one: the baby's breath
  const sparks = [];
  // baby's breath: little stars among the roses
  {
    const thMax = n === 1 ? 0.55 : n <= 7 ? 1.1 : 1.55, nc = Math.round(44 * q + 6);
    const P = v3();
    for (let c = 0; c < nc; c++) {
      const centre = DOME_C.clone().addScaledVector(domeDir(0.2 + rnd() * thMax, rnd() * TAU), DOME_R * (0.98 + rnd() * 0.12));
      const at0 = 0.9 + rnd() * 2.2, m = 5 + ((rnd() * 8) | 0);
      for (let k = 0; k < m; k++) {
        P.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.07).add(centre);
        sparks.push({ p: P.clone(), tan: E1, at: at0 + rnd() * 0.4, glyph: glyph(rnd() < 0.3 ? '*' : '·'), adv: ADV * (0.5 + rnd() * 0.35), tone: 0.4 + 0.3 * rnd(), rnd: rnd() });
      }
    }
  }
  const pack = (list) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      [list[i], list[j]] = [list[j], list[i]];
    }
    const m = list.length, pos = new Float32Array(m * 3), tan = new Float32Array(m * 3), info = new Float32Array(m * 4), rr = new Float32Array(m * 4);
    list.forEach((g, k) => {
      g.p.toArray(pos, k * 3);
      g.tan.toArray(tan, k * 3);
      info[k * 4] = g.at;
      info[k * 4 + 1] = g.glyph;
      info[k * 4 + 2] = g.adv;
      info[k * 4 + 3] = g.tone;
      rr[k * 4] = rnd();
      rr[k * 4 + 1] = rnd();
      rr[k * 4 + 2] = rnd();
      rr[k * 4 + 3] = g.rnd;
    });
    return geoOf({ position: [pos, 3], aTan: [tan, 3], aInfo: [info, 4], aRnd: [rr, 4] });
  };
  const glyphU = (letter, twinkle, flash) => ({ uLetter: C(letter), uTwinkle: { value: twinkle }, uFlash: { value: flash } });
  addPoints(pack(sparks), glyphU(SPARK, 0.7, 1.2), GLYPH_VERT, GLYPH_FRAG, { order: 6, thin: true });
  box.expandByPoint(new THREE.Vector3(0, TAIL_Y, 0));

  // 4. dust, and petals falling
  const top = box.max.y;
  let dust = null;
  if (!small) {
    const nD = Math.round(1300 * q), p = new Float32Array(nD * 3), r = new Float32Array(nD * 4);
    for (let k = 0; k < nD; k++) {
      p[k * 3] = (rnd() - 0.5) * 2.6;
      p[k * 3 + 1] = LINE_Y - 0.2 + rnd() * (top - LINE_Y + 0.6);
      p[k * 3 + 2] = -1.4 + rnd() * 2.6;
      for (let j = 0; j < 4; j++) r[k * 4 + j] = rnd();
    }
    dust = addPoints(geoOf({ position: [p, 3], aRnd: [r, 4] }), { uCol: C(pal.light), uFade: { value: 0 } }, DUST_VERT, DOT_FRAG, { order: 7, thin: true });
  }
  if (spec.petals !== false) {
    const nP = Math.max(14, Math.round(30 * q)), s = new Float32Array(nP * 4), p = new Float32Array(nP * 3);
    for (let k = 0; k < nP * 4; k++) s[k] = rnd();
    addPoints(geoOf({ position: [p, 3], aSeed: [s, 4] }), { uBox: { value: new THREE.Vector4(box.min.x - 0.2, box.max.x + 0.2, LINE_Y - 0.2, top + 0.2) }, uCol: C(pal.fall), uCol2: C(pal.rim) }, PETAL_VERT, PETAL_FRAG, { order: 8 });
  }

  // 5. the tag on the ribbon, on a thread
  const tagPivot = new THREE.Group();
  let tagMat = null, threadMat = null;
  if (T.tag) {
    const cv = document.createElement('canvas'), tw = 512, th = 208;
    cv.width = tw;
    cv.height = th;
    const g = cv.getContext('2d');
    const rr = (x, y, w, h, r) => {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    };
    rr(6, 6, tw - 12, th - 12, 28);
    g.fillStyle = 'rgba(20, 8, 14, 0.94)';
    g.fill();
    g.strokeStyle = '#f6e9e2';
    g.lineWidth = 5;
    g.stroke();
    rr(17, 17, tw - 34, th - 34, 19);
    g.globalAlpha = 0.45;
    g.lineWidth = 2;
    g.stroke();
    g.globalAlpha = 1;
    g.beginPath();
    g.arc(54, th / 2, 12, 0, TAU);
    g.lineWidth = 4;
    g.stroke();
    let fs = 84;
    g.font = monoAt(fs, 400);
    while (fs > 26 && g.measureText(T.tag).width > tw - 132) g.font = monoAt((fs -= 2), 400);
    g.fillStyle = '#f8ede7';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(T.tag, (88 + tw - 30) / 2, th / 2 + 3);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    textures.push(tex);
    const TW = 0.36, TH = (TW * th) / tw;
    tagMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(TW, TH), tagMat);
    const hole = new THREE.Vector3(0.085, -0.13, 0.012);
    const holder = new THREE.Group();
    holder.position.copy(hole);
    holder.rotation.set(0, -0.28, -0.4);
    mesh.position.set(TW / 2 - (TW * 54) / tw, 0, 0);
    holder.add(mesh);
    threadMat = new THREE.LineBasicMaterial({ color: 0xf1e4dc, transparent: true, opacity: 0 });
    const thread = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), hole]), threadMat);
    tagPivot.add(thread, holder);
    tagPivot.position.copy(KNOT).add(new THREE.Vector3(0.03, -0.012, 0.03));
    tagPivot.visible = false;
    mesh.renderOrder = 9;
    thread.renderOrder = 9;
    root.add(tagPivot);
    box.expandByPoint(tagPivot.position.clone().add(hole).add(new THREE.Vector3(TW * 0.95, -0.14, 0)));
  }

  // 6. the line typed underneath
  let lineMat = null, lineAt = roseDone - 0.4, lineEnds = [0];
  if (T.line) {
    const chars2 = [...T.line], cv = document.createElement('canvas'), g = cv.getContext('2d');
    const fs = 56, padX = 18;
    g.font = monoAt(fs, 400);
    const ws = chars2.map((c) => g.measureText(c).width);
    const wsum = ws.reduce((a, b) => a + b, 0);
    cv.width = Math.ceil(wsum + padX * 2 + 24);
    cv.height = 96;
    g.font = monoAt(fs, 400);
    g.textBaseline = 'middle';
    let x = padX;
    lineEnds = [padX / cv.width];
    chars2.forEach((c, i) => {
      g.fillStyle = c === '♥' ? '#ff5f8a' : '#d9cbc5';
      g.fillText(c, x, cv.height / 2 + 2);
      x += ws[i];
      lineEnds.push(x / cv.width);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    textures.push(tex);
    const LH = 0.1, LW = Math.min(1.5, (LH * cv.width) / cv.height);
    lineMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex }, uReveal: { value: 0 }, uCursor: { value: 0 }, uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uMap; uniform float uReveal; uniform float uCursor; uniform float uA; varying vec2 vUv;
        void main() {
          vec4 c = texture2D(uMap, vUv);
          float a = c.a * step(vUv.x, uReveal);
          float bar = uCursor * step(abs(vUv.x - uReveal - 0.006), 0.004) * step(abs(vUv.y - 0.5), 0.26);
          vec3 rgb = mix(c.rgb, vec3(0.86, 0.62, 0.58), bar);
          float al = max(a, bar * 0.9) * uA;
          gl_FragColor = vec4(rgb * al, al);
        }`,
      transparent: true, depthWrite: false, premultipliedAlpha: true,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(LW, (LW * cv.height) / cv.width), lineMat);
    mesh.position.set(0, LINE_Y, 0.16);
    mesh.renderOrder = 9;
    root.add(mesh);
    box.expandByPoint(new THREE.Vector3(-LW / 2, LINE_Y - 0.05, 0.16)).expandByPoint(new THREE.Vector3(LW / 2, LINE_Y - 0.05, 0.16));
    lineAt = Math.max(6.6, roseDone - 0.5);
  }
  const lineDone = lineAt + (lineEnds.length - 1) * PER_CHAR;

  // 7. a soft glow behind it, stronger once it has all opened
  const auraMat = new THREE.ShaderMaterial({
    uniforms: { uCol: C(pal.aura), uA: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; uniform float uA; varying vec2 vUv; void main() { vec2 c = vUv * 2.0 - 1.0; float r2 = dot(c, c); gl_FragColor = vec4(uCol * exp(-r2 * 3.4) * (1.0 - smoothstep(0.6, 1.0, r2)) * uA, 1.0); }',
    ...glowy,
  });
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.6), auraMat);
  aura.position.set(0, 0.3, -0.9);
  aura.renderOrder = 1;
  aura.frustumCulled = false;
  root.add(aura);

  // ---------- the timeline ----------
  const card = Math.max(roseDone + 0.3, (T.line ? lineDone : roseDone) + 0.9);
  const done = card + 0.5;
  const focus = roses[0].p.clone().addScaledVector(roses[0].face, roses[0].R * 0.12);
  const tmp = v3();
  let lastTime = 0, hoverOn = false, hoverAt = -1, tapSlot = 0;

  function update(Tt, time, stage) {
    const dt = Math.min(0.1, Math.max(0, time - lastTime));
    lastTime = time;
    U.uT.value = Tt;
    U.uTime.value = time;
    if (dust) dust.material.uniforms.uFade.value = Math.min(1, Tt / 1.2);
    // close on the middle rose, then draw back to show the bouquet
    const z = small ? 1 : ZOOM0 + (1 - ZOOM0) * ease((Tt - ZOOM_HOLD) / (ZOOM_END - ZOOM_HOLD));
    U.uZoom.value = z;
    const target = stage?.fit?.target;
    if (z > 1.0001 && target) {
      const s = (ZOOM0 - z) / (ZOOM0 - 1);
      root.position.copy(tmp.copy(target).lerp(focus, s).addScaledVector(focus, -z));
      root.scale.setScalar(z);
    } else {
      root.position.set(0, 0, 0);
      root.scale.setScalar(1);
    }
    // the tag drops in and swings on its thread
    if (tagMat) {
      const k = Tt - TAG_AT;
      tagPivot.visible = k > 0;
      tagMat.opacity = clamp01(k / 0.3);
      threadMat.opacity = 0.85 * clamp01(k / 0.3);
      tagPivot.rotation.z = (k > 0 ? 0.6 * Math.exp(-k * 1.5) * Math.cos(k * 4.4) : 0.6) + 0.035 * Math.sin(time * 0.9);
    }
    // the line types itself, then the cursor goes
    if (lineMat) {
      const k = Tt - lineAt, i = Math.max(0, Math.min(lineEnds.length - 1, Math.floor(k / PER_CHAR)));
      const typed = (lineEnds.length - 1) * PER_CHAR;
      lineMat.uniforms.uReveal.value = k < 0 ? 0 : lineEnds[i];
      lineMat.uniforms.uA.value = k > -0.6 ? 1 : 0;
      lineMat.uniforms.uCursor.value = k > -0.6 && k < typed + 1.4 && (k < typed || Math.sin(time * 9) > 0) ? 1 : 0;
    }
    auraMat.uniforms.uA.value = (0.03 + 0.07 * smooth((Tt - 5.5) / 4)) * (1 + 0.08 * Math.sin(time * 1.3)) * smooth(Tt / 1.5 + 0.3);
    if (stage?.camera) aura.quaternion.copy(stage.camera.quaternion);
    const want = hoverOn && time - hoverAt < 0.3 ? 1 : 0;
    U.uHover.value.w += (want - U.uHover.value.w) * Math.min(1, dt * 6);
  }

  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.25), hit = v3();
  const onPlane = (ndc, camera) => {
    ray.setFromCamera(ndc, camera);
    const p = ray.ray.intersectPlane(plane, hit);
    return p ? root.worldToLocal(p) : null;
  };

  return {
    root,
    update,
    measure: () => ({ box: box.clone(), seen: box.clone() }),
    count: roses.length,
    elevation: 0.07,
    main: { kind: 'rose', ci: 0 },
    noInk: [],
    thin: [],
    spin: false,
    tint: pal.tint,
    times: { card, done, rotate: done + 0.5 },
    intro: { az: -0.32, el: -0.04, d: 1.03, len: 6 },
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
      U.uHover.value.set(p.x, p.y, p.z, U.uHover.value.w);
      hoverOn = true;
      hoverAt = time;
    },
    // a slow phone: fewer letters of paper and specks of dust (the flowers keep every letter)
    setTier(tier) {
      const f = [1, 1, 0.75, 0.55][Math.min(3, tier)] || 1;
      for (const { obj, n: m, thin } of parts) if (thin) obj.geometry.setDrawRange(0, Math.max(1, Math.round(m * f)));
    },
    dispose() {
      root.traverse((o) => {
        if (o.isMesh || o.isLine || o.isPoints) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      for (const t of textures) t.dispose();
    },
  };
}
