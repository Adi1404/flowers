// Everything a bouquet can be made of: the flowers and their colours, the
// looks, arrangements, wraps, ribbons, backgrounds, greens and tunes.
// Plain data and small helpers, shared by her page, the studio and the tools.
// (No three.js in here, so node can use it too.)

import { SPECIES } from '../js/species.js';

const two = (key) => SPECIES[key].palettes.map((p) => ({ ...p }));

// Colours of the flowers that only exist in 3D. Same shape as the 2D palettes:
// base (deep in the flower) -> mid (most of the petal) -> tip.
const GERBERA = [
  { name: 'hot pink', base: '#a8264f', mid: '#ec5f8c', tip: '#ffb3cb', edge: '#87203f', disc: { cIn: '#2a160b', cOut: '#5a3414', rim: '#c9a23a' } },
  { name: 'orange', base: '#b8400c', mid: '#f7802a', tip: '#ffc07a', edge: '#8a2e06', disc: { cIn: '#2a160b', cOut: '#5c3010', rim: '#e0a22c' } },
  { name: 'red', base: '#7d0a14', mid: '#d9232f', tip: '#ff6a5e', edge: '#5a0610', disc: { cIn: '#1e0e08', cOut: '#4a240e', rim: '#d6a23a' } },
  { name: 'yellow', base: '#c08a06', mid: '#fbcb2a', tip: '#ffe68a', edge: '#9a6a04', disc: { cIn: '#3a2410', cOut: '#6b4a1a', rim: '#9c7a1e' } },
  { name: 'white', base: '#d9d2c4', mid: '#fbf7ef', tip: '#ffffff', edge: '#bfb6a6', disc: { cIn: '#3b2a12', cOut: '#7a5a1c', rim: '#d9b44a' } },
];
const ORCHID = [
  { name: 'white', base: '#e5dde6', mid: '#fbf8fb', tip: '#ffffff', edge: '#d9cfdb', lip: '#d9467e', spot: '#b23a6e', throat: '#f5c842' },
  { name: 'pink', base: '#c2478a', mid: '#ec8cc0', tip: '#fbd3ea', edge: '#a8327a', lip: '#8e1556', spot: '#7a0f48', throat: '#f2c23a' },
  { name: 'purple', base: '#6c2a86', mid: '#a45bc4', tip: '#dcb6ee', edge: '#55206a', lip: '#4a0f60', spot: '#3a0a4c', throat: '#f0c040' },
  { name: 'blush', base: '#d99aa9', mid: '#f6d7de', tip: '#fff3f5', edge: '#c98494', lip: '#c33a5f', spot: '#a32a4c', throat: '#f2cf55' },
];
const CARNATION = [
  { name: 'red', base: '#6e0812', mid: '#c8192b', tip: '#ef4a52', edge: '#4e0610' },
  { name: 'pink', base: '#c4507a', mid: '#f08cad', tip: '#ffd0de', edge: '#a23a60' },
  { name: 'white', base: '#d8d6c8', mid: '#fbf9f2', tip: '#ffffff', edge: '#c9c4b6' },
  { name: 'peach', base: '#d27a55', mid: '#f5ad8a', tip: '#ffdcc6', edge: '#b25e3c' },
  { name: 'candy stripe', base: '#efe4e6', mid: '#fff8fa', tip: '#e0334f', edge: '#c41f3a', stripe: '#d82a48' },
];
const HYDRANGEA = [
  { name: 'blue', base: '#3d5fa8', mid: '#7d9de0', tip: '#c4d4f6', edge: '#2f4a88' },
  { name: 'pink', base: '#c45a8c', mid: '#ee9cc2', tip: '#fbd6e7', edge: '#a8457a' },
  { name: 'purple', base: '#5f3c9a', mid: '#9a78d0', tip: '#d2c2f0', edge: '#4a2c80' },
  { name: 'white', base: '#cfd9bf', mid: '#f4f6ee', tip: '#ffffff', edge: '#b9c4a8' },
];

// size: s small, m medium, l large (decides the default count and how many fit)
export const FLOWERS = {
  rose: { label: 'rose', plural: 'roses', meaning: SPECIES.rose.meaning, two: 'rose', colours: two('rose'), count: 12, size: 'm' },
  tulip: { label: 'tulip', plural: 'tulips', meaning: SPECIES.tulip.meaning, two: 'tulip', colours: two('tulip'), count: 10, size: 'm' },
  lily: { label: 'lily', plural: 'lilies', meaning: SPECIES.lily.meaning, two: 'lily', colours: two('lily'), count: 5, size: 'l' },
  sunflower: { label: 'sunflower', plural: 'sunflowers', meaning: SPECIES.sunflower.meaning, two: 'sunflower', colours: two('sunflower'), count: 5, size: 'l' },
  daisy: { label: 'daisy', plural: 'daisies', meaning: SPECIES.daisy.meaning, two: 'daisy', colours: two('daisy'), count: 12, size: 's' },
  gerbera: { label: 'gerbera', plural: 'gerberas', meaning: 'cheerful, bright days', two: 'daisy', colours: GERBERA, count: 9, size: 'm' },
  peony: { label: 'peony', plural: 'peonies', meaning: SPECIES.peony.meaning, two: 'peony', colours: two('peony'), count: 6, size: 'l' },
  orchid: { label: 'orchid', plural: 'orchids', meaning: 'rare, and beautiful', two: 'lily', colours: ORCHID, count: 5, size: 'm' },
  carnation: { label: 'carnation', plural: 'carnations', meaning: 'a love that stays', two: 'peony', colours: CARNATION, count: 10, size: 's' },
  hydrangea: { label: 'hydrangea', plural: 'hydrangeas', meaning: 'thank you, from the heart', two: 'peony', colours: HYDRANGEA, count: 3, size: 'l' },
  lavender: { label: 'lavender', plural: 'lavender', meaning: SPECIES.lavender.meaning, two: 'lavender', colours: two('lavender'), count: 12, size: 's', unit: ['sprig of lavender', 'sprigs of lavender'] },
  sakura: { label: 'cherry blossom', plural: 'cherry blossoms', meaning: SPECIES.sakura.meaning, two: 'sakura', colours: two('sakura'), count: 6, size: 'm', unit: ['sprig of cherry blossom', 'sprigs of cherry blossom'] },
  lotus: { label: 'lotus', plural: 'lotuses', meaning: SPECIES.lotus.meaning, two: 'lotus', colours: two('lotus'), count: 3, size: 'l' },
  marigold: { label: 'marigold', plural: 'marigolds', meaning: SPECIES.marigold.meaning, two: 'marigold', colours: two('marigold'), count: 9, size: 's' },
  jasmine: { label: 'mogra', plural: 'mogra', meaning: SPECIES.jasmine.meaning, two: 'jasmine', colours: two('jasmine'), count: 6, size: 's', unit: ['sprig of mogra', 'sprigs of mogra'] },
  hibiscus: { label: 'hibiscus', plural: 'hibiscus', meaning: SPECIES.hibiscus.meaning, two: 'hibiscus', colours: two('hibiscus'), count: 4, size: 'l' },
  cosmos: { label: 'cosmos', plural: 'cosmos', meaning: SPECIES.cosmos.meaning, two: 'cosmos', colours: two('cosmos'), count: 9, size: 's' },
};
export const FLOWER_ORDER = Object.keys(FLOWERS);
export const MAX_ROWS = 6; // kinds of flower in one bouquet
export const MAX_FLOWERS = 36; // all heads together
export const MAX_WORD_ROSES = 12; // roses round written words
export const DEFAULT_WORDS = 'I love you';
export const MAX_LETTER_ROSES = 12; // roses in a bouquet of letters
export const DEFAULT_PETAL_WORDS = 'i love you'; // written all over its petals
export const DEFAULT_TAG = 'for you'; // on its tag
export const DEFAULT_LINE = 'these will never wilt ♥'; // typed underneath
export const MAX_PER_KIND = { s: 24, m: 24, l: 12 };

export const LOOKS = {
  real: { label: 'Real', blurb: 'soft light, like a photo', bg: 'studio' },
  cartoon: { label: 'Cartoon', blurb: 'bright and bouncy', bg: 'sky' },
  comic: { label: 'Comic', blurb: 'ink lines and dots', bg: 'burst' },
  watercolor: { label: 'Watercolour', blurb: 'painted on paper', bg: 'paper' },
  ink: { label: 'Ink sketch', blurb: 'pen lines with a soft wash', bg: 'paper' },
  glass: { label: 'Glass', blurb: 'crystal flowers that glow', bg: 'night' },
  code: { label: 'Code', blurb: 'drawn in letters', flat: 'glyph' },
  silk: { label: 'Silk', blurb: 'glowing silk threads', flat: 'silk' },
};
export const LOOK_ORDER = Object.keys(LOOKS);
export const is3d = (look) => !LOOKS[look]?.flat;

export const ARRANGEMENTS = {
  wrapped: { label: 'Wrapped bouquet', two: 'wrapped' },
  tied: { label: 'Hand-tied', two: 'loose' },
  vase: { label: 'In a vase', two: 'loose' },
  basket: { label: 'Basket', two: 'loose' },
  box: { label: 'Heart box', two: 'wrapped' },
  single: { label: 'Single stem', two: 'single' },
  // not a bouquet: words written in light, with roses of light (words.js)
  words: { label: 'Written in light', two: 'single' },
  // roses written all over in tiny letters, with a bow, a tag and a line (letters.js)
  letters: { label: 'Bouquet of letters', two: 'wrapped' },
};
export const ARRANGEMENT_ORDER = Object.keys(ARRANGEMENTS);

// Each wrap is three sheets (inner tissue, then two outer sheets) and a box colour.
export const WRAPS = {
  kraft: { label: 'Kraft paper', sheets: [['#fbf4ea', 'tissue'], ['#ebbcc2', 'tissue'], ['#c39a6b', 'kraft']], box: '#b8916a', two: 'kraft' },
  pastel: { label: 'Pastel', sheets: [['#ffffff', 'tissue'], ['#f6d3dc', 'tissue'], ['#d9cdf2', 'tissue']], box: '#f2c4d0', two: 'blush' },
  black: { label: 'Black', sheets: [['#efe6dc', 'tissue'], ['#2b2427', 'matte'], ['#141012', 'matte']], box: '#1c1719', two: 'noir' },
  white: { label: 'White', sheets: [['#ffffff', 'tissue'], ['#f4efe8', 'matte'], ['#fbf8f3', 'matte']], box: '#f6f2ec', two: 'cream' },
  newspaper: { label: 'Newspaper', sheets: [['#f3ecdd', 'tissue'], ['#ece5d3', 'news'], ['#e2dac6', 'news']], box: '#e4dccb', two: 'kraft' },
  cellophane: { label: 'Clear cellophane', sheets: [['#fff1f4', 'tissue'], ['#ffffff', 'clear'], ['#ffffff', 'clear']], box: '#b81d3a', two: 'cream' },
};
export const WRAP_ORDER = Object.keys(WRAPS);

export const RIBBONS = {
  ivory: { label: 'Ivory satin', color: '#f4ece0' },
  blush: { label: 'Blush pink', color: '#f2a6b7' },
  red: { label: 'Velvet red', color: '#b81d3a' },
  gold: { label: 'Gold', color: '#d9b45c' },
  lilac: { label: 'Lilac', color: '#b9a3e0' },
  sky: { label: 'Sky blue', color: '#9cc3e8' },
  sage: { label: 'Sage green', color: '#9db59a' },
  black: { label: 'Black', color: '#1d1a1c' },
  twine: { label: 'Twine', color: '#b89a6a' },
};
export const RIBBON_ORDER = Object.keys(RIBBONS);

export const BACKGROUNDS = {
  auto: { label: 'Matches the look' },
  studio: { label: 'Candlelit studio' },
  night: { label: 'Night sky' },
  sunset: { label: 'Sunset' },
  rain: { label: 'Rainy window' },
  garden: { label: 'Garden' },
  sky: { label: 'Pastel sky' },
  burst: { label: 'Comic burst' },
  paper: { label: 'Paper' },
};
export const BACKGROUND_ORDER = Object.keys(BACKGROUNDS);
export const backgroundOf = (b) => (b.background && b.background !== 'auto' && BACKGROUNDS[b.background] ? b.background : LOOKS[b.look]?.bg || 'studio');

export const GREENS = { euc: 'Eucalyptus', salal: 'Leaves', fern: 'Fern', filler: "Baby's breath" };
export const GREEN_AMOUNTS = [[0.5, 'a little'], [1, 'full'], [1.5, 'lush']];

export const TUNES = { '': 'No music', twinkle: 'Twinkle, twinkle', lullaby: 'Lullaby', elise: 'Für Elise', canon: 'Canon in D', dreamy: 'Daydream' };

// ---------- helpers ----------
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
export const words = (n) => (n >= 0 && n < NUM.length ? NUM[n] : String(n));
const clampInt = (v, a, b, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d;
};

export function colourIndex(kind, name) {
  const C = FLOWERS[kind]?.colours || [];
  if (typeof name === 'number') return ((name % C.length) + C.length) % C.length;
  const i = C.findIndex((c) => c.name === name);
  return i >= 0 ? i : 0;
}
export const colourOf = (kind, name) => FLOWERS[kind].colours[colourIndex(kind, name)];
export const maxOf = (kind) => MAX_PER_KIND[FLOWERS[kind]?.size || 'm'];

export function newId() {
  const a = new Uint8Array(6);
  (globalThis.crypto || {}).getRandomValues?.(a);
  let s = '';
  for (const v of a) s += (v % 36).toString(36);
  return s.length === 6 && /[^0]/.test(s) ? s : Math.random().toString(36).slice(2, 8);
}

export function seedOf(id) {
  let h = 2166136261;
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

const pad2 = (n) => String(n).padStart(2, '0');
export const localIso = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
export const isLocalIso = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && !Number.isNaN(new Date(s).getTime());

export function defaultGreens(arrangement = 'wrapped') {
  if (arrangement === 'single') return { euc: false, salal: true, fern: false, filler: false, amount: 1 };
  if (arrangement === 'box') return { euc: false, salal: true, fern: false, filler: true, amount: 0.5 };
  return { euc: true, salal: true, fern: false, filler: true, amount: 1 };
}

export function newBouquet(over = {}) {
  return normalize({
    look: 'real',
    flowers: [{ kind: 'rose', colour: 'deep red', count: 12 }],
    arrangement: 'wrapped', wrap: 'kraft', ribbon: 'ivory', background: 'auto',
    petals: true, music: '', songUrl: '', title: '', message: { text: '', lang: 'en' },
    ...over,
  });
}

// Fill in anything missing and keep every value inside what the engine can draw.
export function normalize(b = {}) {
  const arrangement = ARRANGEMENTS[b.arrangement] ? b.arrangement : 'wrapped';
  const g = { ...defaultGreens(arrangement), ...(b.greens || {}) };
  let flowers = (Array.isArray(b.flowers) ? b.flowers : [])
    .filter((f) => f && FLOWERS[f.kind])
    .slice(0, MAX_ROWS)
    .map((f) => ({ kind: f.kind, colour: colourOf(f.kind, f.colour).name, count: clampInt(f.count, 1, maxOf(f.kind), FLOWERS[f.kind].count) }));
  if (!flowers.length) flowers = [{ kind: 'rose', colour: 'deep red', count: 12 }];
  if (arrangement === 'single') flowers = [{ ...flowers[0], count: 1 }];
  const written = arrangement === 'words', lettered = arrangement === 'letters';
  if (written || lettered) {
    // light and letters draw roses: one colour of rose, up to twelve
    const f = flowers.find((x) => x.kind === 'rose');
    const most = written ? MAX_WORD_ROSES : MAX_LETTER_ROSES;
    flowers = [{ kind: 'rose', colour: f ? f.colour : written ? 'deep red' : 'blush', count: Math.min(most, f ? f.count : written ? 7 : 9) }];
  }
  let total = flowers.reduce((s, f) => s + f.count, 0);
  while (total > MAX_FLOWERS) {
    const big = flowers.reduce((m, f) => (f.count > m.count ? f : m), flowers[0]);
    big.count--;
    total--;
  }
  const msg = b.message && typeof b.message === 'object' ? b.message : { text: typeof b.message === 'string' ? b.message : '' };
  const url = typeof b.songUrl === 'string' && /^https:\/\/\S+$/.test(b.songUrl.trim()) ? b.songUrl.trim() : '';
  const out = {
    id: typeof b.id === 'string' && /^[\w-]{3,40}$/.test(b.id) ? b.id : newId(),
    created: isLocalIso(b.created) ? b.created : localIso(),
    openAt: isLocalIso(b.openAt) ? b.openAt : '',
    look: LOOKS[b.look] && !((written || lettered) && !is3d(b.look)) ? b.look : 'real',
    flowers,
    greens: { euc: !!g.euc, salal: !!g.salal, fern: !!g.fern, filler: !!g.filler, amount: [0.5, 1, 1.5].includes(+g.amount) ? +g.amount : 1 },
    arrangement,
    wrap: WRAPS[b.wrap] ? b.wrap : 'kraft',
    ribbon: RIBBONS[b.ribbon] ? b.ribbon : 'ivory',
    background: BACKGROUNDS[b.background] ? b.background : 'auto',
    petals: b.petals !== false,
    music: TUNES[b.music] != null ? b.music || '' : '',
    songUrl: url,
    title: typeof b.title === 'string' ? b.title.slice(0, 80) : '',
    message: { text: String(msg.text || '').slice(0, 2000), lang: msg.lang === 'hi' ? 'hi' : 'en' },
    sign: typeof b.sign === 'string' ? b.sign.slice(0, 60) : '',
  };
  const oneLine = (s, most, dflt) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').replace(/^ /, '').slice(0, most) : dflt);
  if (written) out.words = oneLine(b.words, 40, DEFAULT_WORDS);
  if (lettered) {
    out.words = oneLine(b.words, 40, DEFAULT_PETAL_WORDS);
    out.tag = oneLine(b.tag, 24, DEFAULT_TAG); // empty: no tag
    out.line = oneLine(b.line, 48, DEFAULT_LINE); // empty: no line
  }
  if (b.tease === false) out.tease = false; // sealed, and kept secret until it opens
  if (b.legacy && typeof b.legacy === 'object' && typeof b.legacy.species === 'string') out.legacy = { ...b.legacy };
  if (b.seen) out.seen = true;
  if (b.draft) out.draft = true; // still being made in the studio: never shown to her
  return out;
}

// "twelve deep red roses", "five sunflowers and seven white daisies"
export function describe(b, { colours = true } = {}) {
  const parts = b.flowers.map((f) => {
    const F = FLOWERS[f.kind], col = colours ? `${f.colour} ` : '';
    if (F.unit) return `${words(f.count)} ${f.count === 1 ? F.unit[0] : F.unit[1]}`;
    return `${words(f.count)} ${col}${f.count === 1 ? F.label : F.plural}`;
  });
  if (b.arrangement === 'single') return `one ${colours ? b.flowers[0].colour + ' ' : ''}${FLOWERS[b.flowers[0].kind].label}`;
  if (b.arrangement === 'words') return `written in light, with ${parts[0]}`;
  if (b.arrangement === 'letters') return `${parts[0]}, written in tiny letters`;
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export const mainFlower = (b) => b.flowers.reduce((m, f) => (f.count * (FLOWERS[f.kind].size === 'l' ? 2 : 1) > m.count * (FLOWERS[m.kind].size === 'l' ? 2 : 1) ? f : m), b.flowers[0]);

// ---------- ready-made bouquets, and "surprise me" ----------
export const PRESETS = [
  { name: 'I love you bouquet', blurb: 'pink roses written all over in tiny "i love you"', look: 'real', arrangement: 'letters', words: DEFAULT_PETAL_WORDS, flowers: [{ kind: 'rose', colour: 'blush', count: 9 }] },
  { name: 'I love you, in light', blurb: 'glowing words, a heart and roses of light', look: 'real', arrangement: 'words', words: DEFAULT_WORDS, flowers: [{ kind: 'rose', colour: 'deep red', count: 7 }] },
  { name: 'A dozen red roses', look: 'real', flowers: [{ kind: 'rose', colour: 'deep red', count: 12 }], wrap: 'black', ribbon: 'red' },
  { name: 'Blush and ivory', look: 'real', flowers: [{ kind: 'peony', colour: 'pink', count: 3 }, { kind: 'rose', colour: 'ivory', count: 6 }, { kind: 'rose', colour: 'blush', count: 4 }], wrap: 'pastel', ribbon: 'ivory' },
  { name: 'Sunshine', look: 'cartoon', flowers: [{ kind: 'sunflower', colour: 'sunshine', count: 4 }, { kind: 'daisy', colour: 'white', count: 8 }], wrap: 'kraft', ribbon: 'twine' },
  { name: 'Stargazer', look: 'real', flowers: [{ kind: 'lily', colour: 'stargazer pink', count: 4 }, { kind: 'rose', colour: 'blush', count: 6 }], wrap: 'white', ribbon: 'blush' },
  { name: 'Tulip spring', look: 'watercolor', arrangement: 'tied', flowers: [{ kind: 'tulip', colour: 'coral', count: 5 }, { kind: 'tulip', colour: 'butter yellow', count: 5 }, { kind: 'tulip', colour: 'ivory blush', count: 5 }], ribbon: 'sage' },
  { name: 'Garden basket', look: 'real', arrangement: 'basket', flowers: [{ kind: 'hydrangea', colour: 'blue', count: 2 }, { kind: 'rose', colour: 'peach', count: 5 }, { kind: 'cosmos', colour: 'pink', count: 6 }], ribbon: 'sky' },
  { name: 'Mogra and marigold', look: 'real', arrangement: 'tied', flowers: [{ kind: 'marigold', colour: 'saffron', count: 8 }, { kind: 'jasmine', colour: 'white', count: 6 }, { kind: 'rose', colour: 'deep red', count: 3 }], ribbon: 'gold' },
  { name: 'Comic love', look: 'comic', arrangement: 'box', flowers: [{ kind: 'rose', colour: 'deep red', count: 9 }, { kind: 'carnation', colour: 'pink', count: 6 }], wrap: 'cellophane', ribbon: 'gold' },
  { name: 'Crystal', look: 'glass', arrangement: 'vase', flowers: [{ kind: 'orchid', colour: 'white', count: 3 }, { kind: 'lotus', colour: 'pink', count: 2 }, { kind: 'lily', colour: 'snow white', count: 2 }] },
  { name: 'Lavender dreams', look: 'ink', flowers: [{ kind: 'lavender', colour: 'english purple', count: 12 }, { kind: 'rose', colour: 'lilac', count: 5 }], wrap: 'newspaper', ribbon: 'lilac' },
  { name: 'Cherry blossom', look: 'watercolor', arrangement: 'vase', flowers: [{ kind: 'sakura', colour: 'soft pink', count: 6 }, { kind: 'tulip', colour: 'ivory blush', count: 4 }] },
  { name: 'Tropical', look: 'cartoon', flowers: [{ kind: 'hibiscus', colour: 'red', count: 3 }, { kind: 'gerbera', colour: 'orange', count: 5 }, { kind: 'orchid', colour: 'pink', count: 3 }], wrap: 'pastel', ribbon: 'gold', background: 'sunset' },
  { name: 'One rose', look: 'real', arrangement: 'single', flowers: [{ kind: 'rose', colour: 'deep red', count: 1 }], ribbon: 'red' },
];

const FRIENDS = [
  ['rose', 'peony', 'carnation', 'daisy'], ['tulip', 'daisy', 'sakura', 'lavender'], ['lily', 'rose', 'orchid', 'hydrangea'],
  ['sunflower', 'daisy', 'gerbera', 'cosmos'], ['hibiscus', 'orchid', 'gerbera', 'lotus'], ['marigold', 'jasmine', 'rose', 'lotus'],
  ['hydrangea', 'peony', 'rose', 'lavender'], ['cosmos', 'cosmos', 'daisy', 'lavender'],
];

export function surprise(random = Math.random) {
  const pick = (a) => a[Math.floor(random() * a.length) % a.length];
  const set = pick(FRIENDS);
  const n = 1 + Math.floor(random() * 3);
  const kinds = [...new Set(Array.from({ length: n }, (_, i) => (i === 0 ? set[0] : pick(set))))];
  const flowers = kinds.map((kind) => {
    const F = FLOWERS[kind];
    const count = Math.max(1, Math.round(F.count * (kinds.length > 1 ? 0.6 : 1) * (0.7 + random() * 0.6)));
    return { kind, colour: pick(F.colours).name, count };
  });
  const look = pick(['real', 'real', 'real', 'cartoon', 'comic', 'watercolor', 'ink', 'glass']);
  const arrangement = pick(['wrapped', 'wrapped', 'wrapped', 'tied', 'vase', 'basket', 'box']);
  return newBouquet({
    look, arrangement, flowers,
    wrap: pick(WRAP_ORDER), ribbon: pick(RIBBON_ORDER),
    background: random() < 0.7 ? 'auto' : pick(BACKGROUND_ORDER.slice(1)),
    greens: { ...defaultGreens(arrangement), fern: random() < 0.3 },
  });
}
