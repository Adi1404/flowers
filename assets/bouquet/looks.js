// The looks: materials for every part, the backgrounds, the lights, and the
// finishing pass (ink lines, halftone, watercolour edges, pen hatching, grain).
import * as THREE from 'three';
import { FLOWERS } from './catalog.js';
import { KINDS3D, partTexture, fallTexture, leafTexture, paperTexture, wickerTexture, pop, mix } from './flora3d.js';

// ink: outlines from a normal + depth picture; mode: 0 plain, 1 watercolour, 2 ink sketch
export const LOOK3D = {
  real: {
    ink: false, mode: 0, bloom: 0.16, bloomThreshold: 1.0, env: 0.35, tone: THREE.NeutralToneMapping, exposure: 1.0, vignette: 0.85, grain: 0.03, sat: 1.04,
    lights: { hemi: ['#fff1e6', '#2a1420', 0.35], key: ['#fff0dc', 1.9], rim: ['#ffc2d4', 2.2], fill: ['#d6e2ff', 0.45] },
  },
  cartoon: {
    ink: true, inkW: 1.1, inkColor: '#4a2a40', mode: 0, bloom: 0, env: 0, tone: THREE.NoToneMapping, exposure: 1, vignette: 0.12, grain: 0, sat: 1.06,
    lights: { hemi: ['#ffffff', '#d9c6ff', 1.4], key: ['#ffffff', 1.9], rim: ['#ffe6f0', 0.9], fill: ['#ffffff', 0] }, bands: 3, toon: [1.12, 1.06],
  },
  comic: {
    ink: true, inkW: 1.7, inkColor: '#151015', mode: 0, half: true, dot: 6, bloom: 0, env: 0, tone: THREE.NoToneMapping, exposure: 1, vignette: 0, grain: 0, sat: 1.12,
    lights: { hemi: ['#ffffff', '#ffd9c2', 1.15], key: ['#ffffff', 2.4], rim: ['#ffffff', 1.5], fill: ['#ffffff', 0] }, bands: 2, toon: [1.35, 1.0],
  },
  watercolor: {
    ink: true, inkW: 1.3, inkColor: '#6a4652', mode: 1, bloom: 0, env: 0, tone: THREE.NoToneMapping, exposure: 1, vignette: 0.3, grain: 0, sat: 0.95,
    lights: { hemi: ['#ffffff', '#efe2d0', 1.3], key: ['#fffaf2', 1.5], rim: ['#fff4ea', 0.7], fill: ['#ffffff', 0.25] }, bands: 4, toon: [0.95, 1.1],
  },
  ink: {
    ink: true, inkW: 1.25, inkColor: '#2b2230', mode: 2, bloom: 0, env: 0, tone: THREE.NoToneMapping, exposure: 1, vignette: 0.25, grain: 0, sat: 0.85,
    lights: { hemi: ['#ffffff', '#d8d2c8', 1.25], key: ['#ffffff', 1.9], rim: ['#ffffff', 0.5], fill: ['#ffffff', 0] }, bands: 3, toon: [0.8, 1.12],
  },
  glass: {
    ink: false, mode: 0, bloom: 0.26, bloomRadius: 0.5, bloomThreshold: 0.85, env: 0.7, tone: THREE.NeutralToneMapping, exposure: 1.0, vignette: 0.75, grain: 0.02, sat: 1.1,
    lights: { hemi: ['#cfd8ff', '#140a20', 0.4], key: ['#ffffff', 1.5], rim: ['#b4c8ff', 2.3], fill: ['#ffd6f0', 0.5] },
  },
  // "written in light" (words.js): specks of light on black, no lamps at all
  glow: {
    ink: false, mode: 0, bloom: 0.62, bloomRadius: 0.38, bloomThreshold: 0.22, env: 0, tone: THREE.NeutralToneMapping, exposure: 1.0, vignette: 0.7, grain: 0.03, sat: 1.08,
    lights: { hemi: ['#ffffff', '#000000', 0], key: ['#ffffff', 0], rim: ['#ffffff', 0], fill: ['#ffffff', 0] },
  },
  // a bouquet of letters (letters.js): it lights itself; only its brightest letters glow
  letters: {
    ink: false, mode: 0, bloom: 0.4, bloomRadius: 0.35, bloomThreshold: 0.5, env: 0, tone: THREE.NeutralToneMapping, exposure: 1.05, vignette: 0.75, grain: 0.03, sat: 1.14,
    lights: { hemi: ['#ffffff', '#000000', 0], key: ['#ffffff', 0], rim: ['#ffffff', 0], fill: ['#ffffff', 0] },
  },
};

export function srgbVec(hex) {
  const o = {};
  new THREE.Color(hex).getRGB(o, THREE.SRGBColorSpace);
  return new THREE.Vector3(o.r, o.g, o.b);
}

const GRAD = {};
function gradientMap(n) {
  if (!GRAD[n]) {
    const data = n === 2 ? [105, 255] : n === 4 ? [120, 175, 220, 255] : [85, 170, 255];
    const t = new THREE.DataTexture(new Uint8Array(data), data.length, 1, THREE.RedFormat);
    t.minFilter = t.magFilter = n === 4 ? THREE.LinearFilter : THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    GRAD[n] = t;
  }
  return GRAD[n];
}

function toonColor(hex, [sat, light]) {
  const c = new THREE.Color(hex), hsl = {};
  c.getHSL(hsl, THREE.SRGBColorSpace);
  return c.setHSL(hsl.h, Math.min(1, hsl.s * sat), Math.min(0.94, hsl.l * light), THREE.SRGBColorSpace);
}

const LEAF = { euc: '#8aa898', salal: '#2f5b3d', fern: '#4f8a3c' };
const DS = THREE.DoubleSide;

function textureOf(d, flat) {
  if (d.role === 'petal' || d.role === 'disc') return partTexture(d.kind, d.part, d.ci, FLOWERS[d.kind].colours[d.ci], flat);
  if (d.role === 'fall') return fallTexture(d.kind, d.ci, FLOWERS[d.kind].colours[d.ci], flat);
  if (LEAF[d.role]) return leafTexture(LEAF[d.role], d.role === 'fern' ? 'salal' : d.role, flat);
  return null;
}

function realMaterial(d, lite) {
  const map = textureOf(d, false);
  switch (d.role) {
    case 'petal':
    case 'fall': {
      const K = KINDS3D[d.kind], pal = FLOWERS[d.kind].colours[d.ci];
      return new THREE.MeshPhysicalMaterial({
        map, side: DS, roughness: 0.6, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color(K.sheen ? K.sheen(pal) : mix(pal.tip, '#ffffff', 0.45)),
        emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.06 * (1 - 0.8 * new THREE.Color(pal.mid).getHSL({}).l), // light through thin petals (less on white ones)
      });
    }
    case 'disc': return new THREE.MeshStandardMaterial({ map, roughness: 0.85 });
    case 'green': case 'tint': case 'stem': return new THREE.MeshStandardMaterial({ color: d.color, roughness: d.role === 'stem' ? 0.55 : 0.6, side: DS });
    case 'vertex': return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    case 'twig': return new THREE.MeshStandardMaterial({ color: '#7d9a6c', roughness: 0.7 });
    case 'euc': return new THREE.MeshPhysicalMaterial({ map, side: DS, roughness: 0.72, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color('#d9ece4') });
    case 'salal': return new THREE.MeshPhysicalMaterial({ map, side: DS, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 });
    case 'fern': return new THREE.MeshStandardMaterial({ map, side: DS, roughness: 0.6 });
    case 'filler': return new THREE.MeshStandardMaterial({ color: '#fbfaf4', roughness: 0.8, emissive: '#fbfaf4', emissiveIntensity: 0.04 });
    case 'paper':
      if (d.kind === 'clear') return cellophane(lite);
      return new THREE.MeshStandardMaterial({ map: paperTexture(d.color, d.kind), color: d.index === 0 ? '#ded8d2' : '#e8e8e8', side: DS, roughness: d.kind === 'matte' ? 0.8 : 0.95 });
    case 'ribbon':
      if (d.twine) return new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.95, side: DS });
      return new THREE.MeshPhysicalMaterial({ color: d.color, side: DS, roughness: 0.4, sheen: 0.5, sheenRoughness: 0.3, sheenColor: new THREE.Color('#ffffff') });
    case 'glass': return glassMat(lite);
    case 'water': return lite
      ? new THREE.MeshPhysicalMaterial({ color: '#cfe9f2', transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false })
      : new THREE.MeshPhysicalMaterial({ color: '#dff1f6', transmission: 0.95, roughness: 0.04, ior: 1.33, thickness: 0.3 });
    case 'wicker': return new THREE.MeshStandardMaterial({ map: wickerTexture('#b0844e'), color: d.dark ? '#8a6a48' : '#ffffff', roughness: 0.88, side: DS });
    case 'moss': return new THREE.MeshStandardMaterial({ color: '#3d5a2e', roughness: 1 });
    case 'box': return new THREE.MeshPhysicalMaterial({ color: d.inner ? mix(d.color, '#000000', 0.45) : d.color, roughness: 0.7, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(mix(d.color, '#ffffff', 0.4)), side: DS });
    default: return new THREE.MeshStandardMaterial({ color: '#ff00ff' });
  }
}

function glassMat(lite) {
  return lite
    ? new THREE.MeshPhysicalMaterial({ color: '#eef8ff', transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.04, side: DS, depthWrite: false })
    : new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, thickness: 0.03, roughness: 0.03, ior: 1.5, side: DS, specularIntensity: 1 });
}
function cellophane(lite) {
  return new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: lite ? 0.18 : 0.22, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.7, iridescenceIOR: 1.35, side: DS, depthWrite: false });
}

function toonMaterial(look, d) {
  const L = LOOK3D[look];
  const gm = gradientMap(L.bands);
  const toon = (o) => new THREE.MeshToonMaterial({ gradientMap: gm, side: DS, ...o });
  const tc = (hex) => toonColor(hex, L.toon);
  const map = textureOf(d, true);
  switch (d.role) {
    case 'petal': case 'fall': case 'disc': case 'euc': case 'salal': case 'fern': return toon({ map });
    case 'green': case 'tint': case 'stem': return toon({ color: tc(d.color) });
    case 'vertex': return toon({ vertexColors: true });
    case 'twig': return toon({ color: tc('#7d9a6c') });
    case 'filler': return toon({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.25 });
    case 'paper':
      if (d.kind === 'clear') return toon({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false });
      if (d.kind === 'news') return toon({ map: paperTexture(d.color, d.kind) });
      return toon({ color: tc(d.color) });
    case 'ribbon': return toon({ color: tc(d.color) });
    case 'glass': return toon({ color: '#e8f7ff', transparent: true, opacity: 0.32, depthWrite: false });
    case 'water': return toon({ color: '#bfe6f5', transparent: true, opacity: 0.35, depthWrite: false });
    case 'wicker': return toon({ color: tc(d.dark ? '#a07a4e' : '#c49a62') });
    case 'moss': return toon({ color: tc('#4f6e3a') });
    case 'box': return toon({ color: tc(d.inner ? mix(d.color, '#000000', 0.4) : d.color) });
    default: return toon({ color: '#ff00ff' });
  }
}

function glassLook(d, lite) {
  const pal = d.kind ? FLOWERS[d.kind].colours[d.ci] : null;
  const glassy = (color, map, glow = 0.16) => (glow *= 1 - 0.75 * new THREE.Color(color).getHSL({}).l, lite
    ? new THREE.MeshPhysicalMaterial({ map, color, transparent: true, opacity: 0.6, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0.6, side: DS, depthWrite: false, emissive: color, emissiveMap: map, emissiveIntensity: glow + 0.1 })
    : new THREE.MeshPhysicalMaterial({ map, color: '#ffffff', transmission: 1, thickness: 0.05, roughness: 0.08, ior: 1.45, iridescence: 0.5, iridescenceIOR: 1.3, attenuationColor: new THREE.Color(color), attenuationDistance: 0.3, side: DS, emissive: color, emissiveMap: map, emissiveIntensity: glow, specularIntensity: 1 }));
  switch (d.role) {
    case 'petal': case 'fall': return glassy(pal.mid, textureOf(d, true));
    case 'disc': return new THREE.MeshPhysicalMaterial({ map: textureOf(d, true), roughness: 0.25, clearcoat: 1, emissive: '#ffffff', emissiveMap: textureOf(d, true), emissiveIntensity: 0.2 });
    case 'green': case 'tint': case 'stem': case 'twig': return glassy(d.color || '#7fb88a', null, 0.08);
    case 'euc': case 'salal': case 'fern': return glassy(LEAF[d.role], null, 0.08);
    case 'vertex': return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: '#fff2cc', emissiveIntensity: 0.15 });
    case 'filler': return new THREE.MeshStandardMaterial({ color: '#e9dce4', roughness: 0.5, emissive: '#ffe6f2', emissiveIntensity: 0.12 });
    case 'ribbon': return glassy(d.color, null, 0.05);
    case 'paper': return d.kind === 'clear' ? cellophane(lite) : new THREE.MeshPhysicalMaterial({ color: d.color, roughness: 0.45, transparent: true, opacity: 0.72, side: DS, clearcoat: 0.6, depthWrite: false });
    default: return realMaterial(d, lite);
  }
}

const descKey = (d) => Object.keys(d).sort().map((k) => `${k}:${d[k]}`).join(',');

export class MaterialBank {
  constructor() {
    this.cache = new Map();
  }
  get(look, d, lite = false) {
    const key = `${look}${lite ? '~' : ''}|${descKey(d)}`;
    let m = this.cache.get(key);
    if (!m) {
      m = look === 'real' ? realMaterial(d, lite) : look === 'glass' ? glassLook(d, lite) : toonMaterial(look, d);
      this.cache.set(key, m);
    }
    return m;
  }
  dispose() {
    for (const m of this.cache.values()) m.dispose();
    this.cache.clear();
  }
}

// ---------- backgrounds: one full-screen triangle drawn behind everything ----------
// uA, uB, uC: the background's own colours; uT: the bouquet's main colour
export const BG_COLOURS = {
  studio: ['#3a0f1d', '#060205', '#ff5f7e'],
  sky: ['#a8ccff', '#ffd9e8', '#ff8fb8'],
  burst: ['#ffd84d', '#ffbe1a', '#e8475f'],
  night: ['#04060f', '#1a1440', '#c9d6ff'],
  sunset: ['#2d2a66', '#ff8a6b', '#ffe2a8'],
  rain: ['#0f161f', '#2a3848', '#ffc98a'],
  garden: ['#eef6dc', '#5f8a4e', '#fff6d6'],
  paper: ['#f7f0e3', '#e6dbc6', '#e7a3b4'],
  void: ['#040106', '#0b0309', '#ff5f8a'],
};

const BG_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BG_COMMON = /* glsl */ `
uniform float uTime;
uniform vec2 uRes;
uniform float uYaw;
uniform float uDpr;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;
uniform vec3 uT;
varying vec2 vUv;
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
`;

const BG_FRAG = {
  // almost black, for "written in light": a faint glow of the words' colour in
  // the middle and a slow haze, so the dark has depth
  void: /* glsl */ `
void main() {
  float asp = uRes.x / uRes.y;
  vec2 p = vec2((vUv.x - 0.5) * asp, vUv.y - 0.5);
  vec3 col = mix(uB, uA, smoothstep(0.0, 1.0, vUv.y));
  float r = length(p * vec2(0.75, 1.15));
  col += uT * 0.026 * exp(-r * r * 3.2);
  float n = fbm(p * 1.7 + vec2(uTime * 0.012 + uYaw * 0.08, uTime * 0.006));
  col += uT * 0.01 * smoothstep(0.42, 0.95, n);
  gl_FragColor = vec4(col, 1.0);
}`,
  // deep warm studio dark with slow out-of-focus lights
  studio: /* glsl */ `
void main() {
  float asp = uRes.x / uRes.y;
  vec2 p = (vUv - vec2(0.5, 0.56)) * vec2(asp, 1.0);
  float r = length(p);
  vec3 col = mix(uA, uB, smoothstep(0.05, 1.05, r));
  col += mix(uC, uT, 0.5) * 0.2 * exp(-r * r * 4.0);
  for (int L = 0; L < 3; L++) {
    float fl = float(L);
    vec2 q = vec2(vUv.x * asp, vUv.y) * (3.2 + fl * 2.6) + vec2(uYaw * (0.35 + 0.3 * fl), uTime * (0.012 + 0.008 * fl));
    vec2 id = floor(q), f = fract(q) - 0.5;
    float n = h21(id + fl * 19.7);
    if (n > 0.6) {
      vec2 off = (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.55;
      float rad = 0.1 + 0.2 * h21(id + 1.3);
      float d = length(f - off);
      float disc = 1.0 - smoothstep(rad * 0.7, rad, d);
      float ring = smoothstep(rad * 0.55, rad * 0.95, d) * disc;
      float tw = 0.65 + 0.35 * sin(uTime * (0.5 + n) + n * 40.0);
      vec3 bc = mix(vec3(1.0, 0.72, 0.45), mix(uC, uT, 0.4), h21(id + 9.0));
      col += bc * (disc * 0.035 + ring * 0.03) * tw * (1.0 - 0.28 * fl);
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`,
  // pastel sky, two-tone clouds, drifting hearts and twinkles
  sky: /* glsl */ `
float sdHeart(vec2 p) {
  p.x = abs(p.x);
  if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - 0.35355;
  vec2 a = p - vec2(0.0, 1.0);
  vec2 b = p - 0.5 * max(p.x + p.y, 0.0);
  return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}
void main() {
  float asp = uRes.x / uRes.y;
  vec2 uv = vUv;
  vec3 col = mix(uB, uA, smoothstep(0.0, 1.0, uv.y));
  vec2 c = (uv - vec2(0.5, 0.58)) * vec2(asp, 1.0);
  col = mix(col, vec3(1.0), 0.35 * exp(-dot(c, c) * 5.0));
  for (int L = 0; L < 2; L++) {
    float fl = float(L);
    vec2 q = vec2(uv.x * asp * (1.6 + fl) + uTime * (0.012 + 0.01 * fl) + uYaw * (0.25 + 0.2 * fl), uv.y * (2.6 + fl));
    float band = 1.0 - smoothstep(0.0, 0.2, abs(uv.y - (L == 0 ? 0.18 : 0.84)));
    float n = fbm(q + fl * 7.3) + (band - 1.0) * 0.6;
    float m = smoothstep(0.5, 0.53, n);
    float lit = smoothstep(0.5, 0.53, fbm(q + vec2(0.0, -0.09) + fl * 7.3) + (band - 1.0) * 0.6);
    vec3 cloud = mix(mix(uA, vec3(1.0), 0.45), vec3(1.0), lit);
    col = mix(col, cloud, m);
  }
  vec2 hq = vec2(uv.x * asp, uv.y) * 6.0 + vec2(uYaw * 0.6, -uTime * 0.06);
  vec2 id = floor(hq), f = fract(hq) - 0.5;
  float hn = h21(id);
  if (hn > 0.72) {
    vec2 off = (vec2(h21(id + 2.0), h21(id + 5.0)) - 0.5) * 0.4;
    float s = 0.16 + 0.12 * h21(id + 8.0);
    float d = sdHeart((f - off) / s + vec2(0.0, 0.5));
    float a = 1.0 - smoothstep(0.0, 0.05, d);
    col = mix(col, mix(uC, uT, 0.3), a * (0.5 + 0.25 * sin(uTime * 1.3 + hn * 30.0)));
  }
  vec2 sq = vec2(uv.x * asp, uv.y) * 11.0 + vec2(uYaw, uTime * 0.02);
  vec2 sid = floor(sq), sf = abs(fract(sq) - 0.5);
  float sn = h21(sid + 4.4);
  if (sn > 0.86) {
    float tw = pow(0.5 + 0.5 * sin(uTime * 2.0 + sn * 50.0), 3.0);
    float star = max(0.0, 1.0 - (sf.x * 9.0 + sf.y * 2.2)) + max(0.0, 1.0 - (sf.y * 9.0 + sf.x * 2.2));
    col += vec3(clamp(star, 0.0, 1.0) * tw * 0.9);
  }
  gl_FragColor = vec4(col, 1.0);
}`,
  // sunburst rays with Ben-Day dots and a white burst behind the flowers
  burst: /* glsl */ `
void main() {
  float asp = uRes.x / uRes.y;
  vec2 p = (vUv - vec2(0.5, 0.56)) * vec2(asp, 1.0);
  float r = length(p);
  float ang = atan(p.y, p.x) + uTime * 0.04 + uYaw * 0.15;
  vec3 col = mix(uA, uB, step(0.5, fract(ang / 6.2831853 * 20.0)));
  vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (gl_FragCoord.xy / (9.0 * uDpr));
  float d = length(fract(g) - 0.5);
  float rad = mix(0.06, 0.42, smoothstep(0.25, 1.1, r));
  col = mix(col, uC, (1.0 - smoothstep(rad - 0.05, rad + 0.05, d)) * 0.5);
  col = mix(col, vec3(1.0, 0.98, 0.92), (1.0 - smoothstep(0.18, 0.42, r)) * 0.8);
  gl_FragColor = vec4(col, 1.0);
}`,
  // deep blue night: haze, a moon, twinkling stars and now and then a shooting star
  night: /* glsl */ `
void main() {
  float asp = uRes.x / uRes.y;
  vec2 uv = vUv;
  vec2 p = vec2(uv.x * asp, uv.y);
  vec3 col = mix(uB, uA, smoothstep(0.0, 1.0, uv.y));
  float n = fbm(p * 2.2 + vec2(uYaw * 0.1, 0.0));
  col += mix(uC, uT, 0.35) * 0.07 * smoothstep(0.45, 0.9, n) * (0.4 + uv.y);
  vec2 mp = vec2(0.8 * asp - uYaw * 0.05, 0.83);
  float md = length(p - mp);
  col += uC * (0.35 * exp(-md * md * 70.0) + 0.1 * exp(-md * 5.0));
  col = mix(col, vec3(1.0, 0.98, 0.9), smoothstep(0.05, 0.043, md));
  for (int L = 0; L < 2; L++) {
    float fl = float(L);
    vec2 q = p * (38.0 + fl * 34.0) + vec2(uYaw * (2.0 + fl * 2.0), 0.0);
    vec2 id = floor(q), f = fract(q) - 0.5;
    float h = h21(id + fl * 13.1);
    if (h > 0.9) {
      vec2 off = (vec2(h21(id + 1.7), h21(id + 4.3)) - 0.5) * 0.6;
      float d = length(f - off);
      float tw = 0.55 + 0.45 * sin(uTime * (1.0 + h * 3.0) + h * 60.0);
      col += vec3(1.0, 0.95, 0.9) * (1.0 - smoothstep(0.0, 0.1 + 0.05 * fl, d)) * tw * (0.9 - 0.3 * fl);
    }
  }
  float ts = mod(uTime, 9.0);
  if (ts < 1.1) {
    vec2 dir = normalize(vec2(1.0, -0.42));
    vec2 head = vec2(0.15 * asp, 0.97) + dir * ts * 0.55 * asp;
    vec2 rel = p - head;
    float along = dot(rel, dir), across = abs(dot(rel, vec2(-dir.y, dir.x)));
    float tail = smoothstep(-0.22, 0.0, along) * step(along, 0.0);
    col += vec3(1.0) * tail * (1.0 - smoothstep(0.0, 0.0035, across)) * (1.1 - ts) * 0.8;
  }
  gl_FragColor = vec4(col, 1.0);
}`,
  // warm sunset: sun on the horizon, soft clouds, two hills
  sunset: /* glsl */ `
void main() {
  float asp = uRes.x / uRes.y;
  float y = vUv.y;
  vec3 col = mix(uB, uA, smoothstep(0.25, 1.0, y));
  col = mix(mix(uB, vec3(1.0, 0.75, 0.48), 0.55), col, smoothstep(0.1, 0.45, y));
  vec2 p = vec2((vUv.x - 0.5) * asp, y);
  vec2 sp = vec2(-uYaw * 0.08, 0.27);
  float d = length(p - sp);
  col += uC * (0.5 * exp(-d * d * 14.0) + 0.22 * exp(-d * 3.0));
  col = mix(col, uC * 1.08, smoothstep(0.125, 0.115, d));
  float c = fbm(vec2(p.x * 1.6 + uTime * 0.01 + uYaw * 0.2, y * 6.0));
  float band = smoothstep(0.55, 0.75, c) * smoothstep(0.35, 0.6, y) * (1.0 - smoothstep(0.85, 1.0, y));
  col = mix(col, mix(vec3(1.0, 0.62, 0.58), uA, 0.3), band * 0.45);
  float hill = 0.13 + 0.035 * sin(p.x * 3.0 + uYaw * 0.5) + 0.02 * sin(p.x * 7.0 + 1.0);
  col = mix(col, uA * 0.5, smoothstep(hill + 0.004, hill - 0.004, y));
  float hill2 = 0.07 + 0.03 * sin(p.x * 4.5 + 2.0 + uYaw * 0.8);
  col = mix(col, uA * 0.28, smoothstep(hill2 + 0.004, hill2 - 0.004, y));
  gl_FragColor = vec4(col, 1.0);
}`,
  // a rainy window at night: city lights out of focus, rain, drops on the glass
  rain: /* glsl */ `
void main() {
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(vUv.x * asp, vUv.y);
  vec3 col = mix(uA, uB, smoothstep(0.0, 1.0, vUv.y));
  for (int L = 0; L < 2; L++) {
    float fl = float(L);
    vec2 q = p * (5.0 + fl * 3.0) + vec2(uYaw * (0.4 + 0.3 * fl), 0.0);
    vec2 id = floor(q), f = fract(q) - 0.5;
    float h = h21(id + fl * 7.7);
    if (h > 0.5) {
      vec2 off = (vec2(h21(id + 2.2), h21(id + 5.1)) - 0.5) * 0.5;
      float r = 0.22 + 0.15 * h21(id + 8.8);
      float disc = 1.0 - smoothstep(r * 0.7, r, length(f - off));
      vec3 bc = mix(uC, vec3(0.6, 0.75, 1.0), step(0.75, h21(id + 3.3)));
      col += bc * disc * 0.09 * (0.75 + 0.25 * sin(uTime * 0.7 + h * 30.0));
    }
  }
  vec2 rq = vec2(p.x * 70.0 + p.y * 7.0, p.y * 2.2 + uTime * 2.4);
  float rid = floor(rq.x), rf = fract(rq.x), rh = h21(vec2(rid, 3.1));
  float seg = fract(rq.y + rh * 10.0);
  float streak = (1.0 - smoothstep(0.0, 0.1, abs(rf - 0.5))) * smoothstep(0.0, 0.12, seg) * (1.0 - smoothstep(0.12, 0.3, seg)) * step(0.62, rh);
  col += vec3(0.72, 0.82, 0.95) * streak * 0.13;
  vec2 dq = p * 13.0 + vec2(0.0, uTime * 0.03);
  vec2 did = floor(dq), df = fract(dq) - 0.5;
  float dh = h21(did + 9.9);
  if (dh > 0.78) {
    vec2 off = (vec2(h21(did + 1.1), h21(did + 6.6)) - 0.5) * 0.6;
    float dd = length((df - off) * vec2(1.0, 0.8));
    float drop = 1.0 - smoothstep(0.07, 0.11, dd);
    col = mix(col, col * 1.45 + 0.03, drop * 0.6);
    col += vec3(1.0) * (1.0 - smoothstep(0.0, 0.03, length(df - off - vec2(-0.03, 0.03)))) * 0.22;
  }
  gl_FragColor = vec4(col, 1.0);
}`,
  // a sunny garden out of focus
  garden: /* glsl */ `
void main() {
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(vUv.x * asp, vUv.y);
  vec3 col = mix(uB, uA, smoothstep(0.0, 1.0, vUv.y));
  float n = fbm(p * 3.0 + vec2(uYaw * 0.3, uTime * 0.01));
  col = mix(col, uB * 0.72, smoothstep(0.45, 0.8, n) * (1.0 - vUv.y) * 0.8);
  vec2 s = vec2(0.15 * asp, 1.05);
  col += vec3(1.0, 0.95, 0.8) * 0.35 * exp(-length(p - s) * 2.2);
  for (int L = 0; L < 3; L++) {
    float fl = float(L);
    vec2 q = p * (3.0 + fl * 2.2) + vec2(uYaw * (0.35 + 0.25 * fl), uTime * 0.01);
    vec2 id = floor(q), f = fract(q) - 0.5;
    float h = h21(id + fl * 5.3);
    if (h > 0.62) {
      vec2 off = (vec2(h21(id + 3.0), h21(id + 9.0)) - 0.5) * 0.5;
      float r = 0.14 + 0.18 * h21(id + 2.0);
      float disc = 1.0 - smoothstep(r * 0.8, r, length(f - off));
      col += mix(uC, uT, step(0.85, h21(id + 4.0)) * 0.6) * disc * 0.1 * (1.0 - 0.25 * fl);
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`,
  // cream paper with a soft wash of the flowers' colour behind them
  paper: /* glsl */ `
void main() {
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(vUv.x * asp, vUv.y);
  vec2 c = vUv - vec2(0.5, 0.55);
  vec3 col = mix(uA, uB, smoothstep(0.25, 0.95, length(c) * 1.3));
  float g = vnoise(gl_FragCoord.xy / (2.0 * uDpr)) * 0.5 + vnoise(gl_FragCoord.xy / (7.0 * uDpr)) * 0.5;
  col *= 0.965 + 0.05 * g;
  float w = fbm(p * 1.7 + 3.0 + vec2(uYaw * 0.05, 0.0));
  float m = smoothstep(0.42, 0.72, w) * exp(-dot(c, c) * 4.0);
  col = mix(col, mix(col, uT, 0.55), m * 0.4);
  gl_FragColor = vec4(col, 1.0);
}`,
};

export function makeBackground() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const uniforms = {
    uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uYaw: { value: 0 }, uDpr: { value: 1 },
    uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() }, uT: { value: new THREE.Color() },
  };
  const mats = {};
  const mesh = new THREE.Mesh(geo);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return {
    mesh,
    set(id, tint) {
      if (!BG_FRAG[id]) id = 'studio';
      mats[id] ||= new THREE.ShaderMaterial({ uniforms, vertexShader: BG_VERT, fragmentShader: BG_COMMON + BG_FRAG[id], depthTest: false, depthWrite: false });
      mesh.material = mats[id];
      const c = BG_COLOURS[id];
      uniforms.uA.value.set(c[0]);
      uniforms.uB.value.set(c[1]);
      uniforms.uC.value.set(c[2]);
      uniforms.uT.value.set(tint || c[2]);
    },
    update(time, yaw, w, h, dpr) {
      uniforms.uTime.value = time;
      uniforms.uYaw.value = yaw;
      uniforms.uRes.value.set(w, h);
      uniforms.uDpr.value = dpr;
    },
    dispose() {
      geo.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
  };
}

// ---------- finishing pass, run after tone mapping ----------
export const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, tNormal: { value: null }, tDepth: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) }, uInk: { value: 0 }, uInkW: { value: 1 }, uInkColor: { value: new THREE.Vector3() },
    uHalf: { value: 0 }, uDot: { value: 6 }, uVig: { value: 0 }, uGrain: { value: 0 }, uTime: { value: 0 },
    uNear: { value: 0.1 }, uFar: { value: 60 }, uSat: { value: 1 }, uMode: { value: 0 }, uDpr: { value: 1 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform sampler2D tNormal;
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform float uInk;
uniform float uInkW;
uniform vec3 uInkColor;
uniform float uHalf;
uniform float uDot;
uniform float uVig;
uniform float uGrain;
uniform float uTime;
uniform float uNear;
uniform float uFar;
uniform float uSat;
uniform float uMode;
uniform float uDpr;
varying vec2 vUv;
float linDepth(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return (uNear * uFar) / (uFar - d * (uFar - uNear));
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  vec2 uv = vUv;
  vec2 fc = gl_FragCoord.xy / uDpr;
  if (uMode > 0.5) {
    // a hand-made wobble, so lines and edges are not machine-straight
    vec2 w = vec2(vnoise(fc / 22.0), vnoise(fc / 22.0 + 19.1)) - 0.5;
    uv += w * (uMode < 1.5 ? 5.0 : 2.2) * uDpr / uRes;
  }
  vec3 col = texture2D(tDiffuse, uv).rgb;
  float L = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(L), col, uSat);
  float edge = 0.0;
  vec4 c0 = vec4(0.0);
  if (uInk > 0.5) {
    c0 = texture2D(tNormal, uv);
    if (uHalf > 0.5) {
      vec2 g = mat2(0.7071, 0.7071, -0.7071, 0.7071) * (gl_FragCoord.xy / uDot);
      float d = length(fract(g) - 0.5);
      float r = sqrt(clamp(1.0 - L * 1.1, 0.0, 1.0)) * 0.6;
      float dotm = 1.0 - smoothstep(r - 0.1, r + 0.1, d);
      col = mix(col, col * 0.42, dotm * smoothstep(0.9, 0.45, L) * c0.a);
    }
    vec2 px = uInkW / uRes;
    float z0 = linDepth(uv);
    vec3 gxN = vec3(0.0), gyN = vec3(0.0);
    float gxZ = 0.0, gyZ = 0.0, gxA = 0.0, gyA = 0.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        if (i == 0 && j == 0) continue;
        vec2 o = vec2(float(i), float(j));
        vec2 suv = uv + o * px;
        vec4 n = texture2D(tNormal, suv);
        float z = linDepth(suv);
        float wx = o.x * (j == 0 ? 2.0 : 1.0);
        float wy = o.y * (i == 0 ? 2.0 : 1.0);
        gxN += n.rgb * wx; gyN += n.rgb * wy;
        gxZ += z * wx; gyZ += z * wy;
        gxA += n.a * wx; gyA += n.a * wy;
      }
    }
    float eN = length(gxN) + length(gyN);
    float eZ = (abs(gxZ) + abs(gyZ)) / max(z0, 1e-3);
    float eA = abs(gxA) + abs(gyA);
    edge = clamp(max(max(smoothstep(0.9, 1.6, eN), smoothstep(0.09, 0.2, eZ)), smoothstep(0.5, 1.5, eA)), 0.0, 1.0);
  }
  if (uMode < 0.5) {
    col = mix(col, uInkColor, edge);
  } else if (uMode < 1.5) {
    // watercolour: lighter washes, pigment gathering at the edges, paper showing through
    float paper = vnoise(fc / 2.5) * 0.6 + vnoise(fc / 9.0) * 0.4;
    float obj = c0.a;
    vec3 wash = mix(col, vec3(1.0, 0.99, 0.96), 0.14 * obj);
    wash *= 1.0 - (0.1 - 0.12 * paper) * obj;
    wash = mix(wash, wash * wash * 1.08, 0.22 * obj);
    col = mix(wash, wash * (0.6 + 0.12 * paper), edge * 0.8);
    col = mix(col, uInkColor, edge * edge * 0.25);
  } else {
    // ink sketch: a pale wash, hatching in the shade, pen outlines
    float obj = c0.a;
    vec3 wash = mix(col, vec3(0.98, 0.96, 0.91), 0.42 * obj);
    float s = 5.0;
    float h1 = abs(fract((fc.x + fc.y) / s) - 0.5);
    float h2 = abs(fract((fc.x - fc.y) / s) - 0.5);
    float hatch = (1.0 - smoothstep(0.09, 0.2, h1)) * smoothstep(0.6, 0.4, L) + (1.0 - smoothstep(0.09, 0.2, h2)) * smoothstep(0.36, 0.18, L);
    col = mix(wash, uInkColor, clamp(hatch, 0.0, 1.0) * 0.5 * obj);
    col = mix(col, uInkColor, edge);
  }
  vec2 q = vUv - 0.5;
  col *= 1.0 - uVig * dot(q, q) * 1.6;
  col += (hash(gl_FragCoord.xy + fract(uTime * 7.13) * 91.7) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}`,
};
