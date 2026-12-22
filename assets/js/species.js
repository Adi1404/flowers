// The flower catalogue. Angles are degrees, lengths are in "head units"
// (a head of size s has petals about s long). Each layer is a ring of petals:
//   n petals, L = tip distance, u0 = start distance, W = half-width,
//   prof = petal outline, a = open elevation, curl = bend toward the tip,
//   cup = how much the edges lift, phase = ring rotation.

export const ORDER = [
  'tulip', 'rose', 'lily', 'sunflower', 'daisy', 'lotus', 'sakura',
  'hibiscus', 'cosmos', 'marigold', 'jasmine', 'peony', 'lavender',
];

const LONG_LEAF = { mode: 'long', prof: 'leaf', L: [0.22, 0.34], W: 0.03, n: [3, 5], wave: 0.04, twist: 0.3, c0: '#2f5a2d', c1: '#7ea062', edge: '#22401f', vein: '#a3c08a' };
const EDGE_LEAF = { mode: 'edge', prof: 'leaf', L: [0.06, 0.095], W: 0.027, n: [4, 6], wave: 0.0, twist: 0.15, c0: '#24461f', c1: '#5f8746', edge: '#183316', vein: '#8fb174' };

export const SPECIES = {
  tulip: {
    label: 'tulip', plural: 'tulips', meaning: 'perfect love',
    view: 'side', headSize: 0.066, closedA: 88, backK: 0.95,
    layers: [
      { n: 3, L: 1.0, W: 0.6, prof: 'tulip', a: 62, curl: 16, cup: 0.5, phase: 0 },
      { n: 3, L: 0.95, W: 0.6, prof: 'tulip', a: 70, curl: 12, cup: 0.55, phase: 60 },
    ],
    stem: { w: 0.0085, c0: '#355f30', c1: '#7aa457' },
    leaf: { ...LONG_LEAF, L: [0.24, 0.38], W: 0.045, c0: '#3a6a40', c1: '#8db37a', vein: '#b2cf9c' },
    counts: { wrapped: [7, 11], loose: [4, 6] },
    spacing: 1.2, singleK: 2.5, looseK: 1.45,
    comps: { glyph: ['wrapped', 'wrapped', 'single'], silk: ['loose', 'loose', 'single'] },
    palettes: [
      { name: 'blush pink', base: '#9e2a4a', mid: '#d9637f', tip: '#f5aebd', edge: '#6e1834' },
      { name: 'crimson', base: '#5e0a1c', mid: '#b0203a', tip: '#e65a6e', edge: '#3e0611' },
      { name: 'butter yellow', base: '#b86f0f', mid: '#eab43f', tip: '#fde29a', edge: '#8a520a' },
      { name: 'ivory blush', base: '#c98d9b', mid: '#efd0d3', tip: '#fff4ef', edge: '#a96f7e' },
      { name: 'plum', base: '#3d1239', mid: '#74316b', tip: '#ad74a6', edge: '#260a23' },
      { name: 'coral', base: '#b4402a', mid: '#ec7b5f', tip: '#ffc0a6', edge: '#84281a' },
    ],
  },

  rose: {
    label: 'rose', plural: 'roses', meaning: 'I love you, said quietly',
    view: 'face', headSize: 0.07, closedA: 86, innerDark: 0.05, backK: 0.9,
    layers: [
      { n: 5, L: 1.0, W: 0.68, prof: 'spoon', a: 12, curl: -28, cup: 0.25, phase: 0, ruffle: 0.035 },
      { n: 5, L: 0.86, W: 0.64, prof: 'spoon', a: 30, curl: -8, cup: 0.3, phase: 36, wrap: 0.3 },
      { n: 5, L: 0.72, W: 0.56, prof: 'spoon', a: 46, curl: 6, cup: 0.25, phase: 12, wrap: 0.55, u0: 0.04 },
      { n: 5, L: 0.6, W: 0.48, prof: 'round', a: 60, curl: 16, cup: 0.2, phase: 48, wrap: 0.75, u0: 0.05 },
      { n: 4, L: 0.46, W: 0.4, prof: 'round', a: 70, curl: 26, cup: 0.15, phase: 20, wrap: 0.9, u0: 0.04 },
      { n: 3, L: 0.32, W: 0.34, prof: 'round', a: 78, curl: 40, cup: 0.1, phase: 75, wrap: 1, u0: 0.02 },
    ],
    stem: { w: 0.0065, c0: '#2d562a', c1: '#5d8a45' },
    leaf: EDGE_LEAF,
    counts: { wrapped: [6, 9], loose: [3, 5] },
    spacing: 1.25, singleK: 2.3, looseK: 1.5,
    comps: { glyph: ['wrapped', 'wrapped', 'single'], silk: ['loose', 'single'] },
    palettes: [
      { name: 'deep red', base: '#45040f', mid: '#921226', tip: '#d03244', edge: '#2c030a' },
      { name: 'blush', base: '#b0506a', mid: '#e595a8', tip: '#fbd2db', edge: '#8d3a52' },
      { name: 'ivory', base: '#c4a888', mid: '#ecdecb', tip: '#fffaf2', edge: '#a68b6c' },
      { name: 'peach', base: '#c0623f', mid: '#ef9f78', tip: '#fdd3b7', edge: '#9c4b2c' },
      { name: 'lilac', base: '#7a5a8e', mid: '#b597c9', tip: '#e8d9f2', edge: '#5c416e' },
    ],
  },

  lily: {
    label: 'lily', plural: 'lilies', meaning: 'devotion',
    view: 'face', headSize: 0.09, closedA: 84, backK: 0.88, spots: true,
    layers: [
      { n: 3, L: 1.0, W: 0.25, prof: 'lance', a: 30, curl: -58, cup: 0.28, phase: 0 },
      { n: 3, L: 0.94, W: 0.31, prof: 'lance', a: 26, curl: -52, cup: 0.3, phase: 60 },
    ],
    stamens: { n: 6, len: 0.78, a: 36, w: 0.014, antherR: 0.05, color: '#e4ecc4', anther: '#a9461a', pistil: { len: 0.88, color: '#d6e3a0', tip: '#6f8f2c' } },
    stem: { w: 0.0075, c0: '#2f5a2a', c1: '#6f9a4f' },
    leaf: { ...LONG_LEAF, L: [0.14, 0.22], W: 0.022 },
    counts: { wrapped: [3, 5], loose: [3, 4] },
    spacing: 1.5, singleK: 2.1, looseK: 1.35,
    comps: { glyph: ['wrapped', 'single'], silk: ['loose', 'loose', 'single'] },
    palettes: [
      { name: 'stargazer pink', base: '#730b3c', mid: '#cf3b7b', tip: '#ffd2e3', edge: '#fff0f6', spot: '#4d0526', vein: '#e4ec80' },
      { name: 'snow white', base: '#c9dcaa', mid: '#f6f7ec', tip: '#ffffff', edge: '#ffffff', spot: '#cfa1ad', vein: '#d6e596', anther: '#c9a227' },
      { name: 'tiger orange', base: '#ad390a', mid: '#ed7726', tip: '#ffb169', edge: '#ffd09f', spot: '#3a1004', vein: '#f5c467', anther: '#5a2a12' },
    ],
  },

  sunflower: {
    label: 'sunflower', plural: 'sunflowers', meaning: 'always turning toward you',
    view: 'face', headSize: 0.095, closedA: 80, backK: 0.85,
    layers: [
      { n: 21, L: 1.0, u0: 0.44, W: 0.15, prof: 'pointed', a: 6, curl: -8, cup: 0.25, phase: 0, jit: 0.05 },
      { n: 21, L: 0.92, u0: 0.44, W: 0.15, prof: 'pointed', a: 16, curl: -6, cup: 0.25, phase: 8.6, jit: 0.05 },
    ],
    disc: { r: 0.47, h: 0.1, cIn: '#24140a', cOut: '#4f2e10', rim: '#6e4a16', seed: '#8a6420', seeds: 220, seedR: 0.02 },
    stem: { w: 0.009, c0: '#36602c', c1: '#78a04f' },
    leaf: { ...LONG_LEAF, prof: 'leaf', L: [0.12, 0.18], W: 0.05, c0: '#2f5c27', c1: '#6f9a49' },
    counts: { wrapped: [3, 5], loose: [3, 4] },
    spacing: 1.45, singleK: 2.0, looseK: 1.3,
    comps: { glyph: ['wrapped', 'single'], silk: ['loose', 'single'] },
    palettes: [
      { name: 'sunshine', base: '#b9700a', mid: '#f2aa15', tip: '#ffd458', edge: '#9c5c06' },
      { name: 'sunset', base: '#9e3609', mid: '#e16518', tip: '#f7b244', edge: '#7e2806' },
      { name: 'lemon', base: '#c49a0a', mid: '#f5d327', tip: '#fff08a', edge: '#a07e06' },
    ],
  },

  daisy: {
    label: 'daisy', plural: 'daisies', meaning: 'loyal, simple, true',
    view: 'face', headSize: 0.052, closedA: 82, backK: 0.88,
    layers: [
      { n: 22, L: 1.0, u0: 0.18, W: 0.105, prof: 'strap', a: 6, curl: -6, cup: 0.15, jit: 0.07 },
      { n: 16, L: 0.9, u0: 0.18, W: 0.1, prof: 'strap', a: 14, curl: -4, cup: 0.15, phase: 11, jit: 0.07 },
    ],
    disc: { r: 0.22, h: 0.12, cIn: '#c47f0e', cOut: '#f1bc2c', rim: '#dc9f18', seed: '#9a5e08', seeds: 60, seedR: 0.022 },
    stem: { w: 0.005, c0: '#3a6530', c1: '#7aa45a' },
    leaf: { ...LONG_LEAF, L: [0.16, 0.26], W: 0.022 },
    counts: { wrapped: [10, 14], loose: [4, 6] },
    spacing: 1.45, singleK: 2.8, looseK: 1.6,
    comps: { glyph: ['wrapped'], silk: ['loose'] },
    palettes: [
      { name: 'white', base: '#cfc8b6', mid: '#f6f2e8', tip: '#ffffff', edge: '#b9b09b' },
      { name: 'pink gerbera', base: '#ad2b58', mid: '#ea6f95', tip: '#ffbfd1', edge: '#87203f', disc: { cIn: '#3d2210', cOut: '#7a4a1c', rim: '#c99a3a', seed: '#d9b25a' } },
      { name: 'sunny yellow', base: '#c98a0c', mid: '#f6c53a', tip: '#ffe589', edge: '#a06c08', disc: { cIn: '#3a200c', cOut: '#6b3f14', rim: '#8a5a1e', seed: '#b0802c' } },
    ],
  },

  lotus: {
    label: 'lotus', plural: 'lotuses', meaning: 'rising, beautifully, through everything',
    view: 'bowl', headSize: 0.09, closedA: 84, backK: 0.97,
    layers: [
      { n: 8, L: 1.0, W: 0.4, prof: 'ovate', a: 20, curl: -10, cup: 0.45, phase: 0 },
      { n: 8, L: 0.9, W: 0.4, prof: 'ovate', a: 46, curl: 4, cup: 0.5, phase: 22.5 },
      { n: 6, L: 0.68, W: 0.38, prof: 'ovate', a: 68, curl: 10, cup: 0.55, phase: 10 },
    ],
    disc: { r: 0.16, h: 0.22, cIn: '#a7a12f', cOut: '#d8cf58', rim: '#9a8f22', seed: '#6e6a14', seeds: 14, seedR: 0.05 },
    stem: { w: 0.0085, c0: '#3a6338', c1: '#7aa06a' },
    leaf: null, pad: true,
    counts: { wrapped: [3, 4], loose: [3, 3] },
    spacing: 1.55, singleK: 2.3, looseK: 1.3,
    comps: { glyph: ['single', 'wrapped'], silk: ['single', 'loose'] },
    palettes: [
      { name: 'pink', base: '#f6e6e8', mid: '#f1a8bf', tip: '#d4497a', edge: '#b03363' },
      { name: 'white', base: '#e8efe0', mid: '#fbf8f0', tip: '#fde1e8', edge: '#d9c1c6' },
    ],
  },

  sakura: {
    label: 'cherry blossom', plural: 'cherry blossoms', meaning: 'every moment with you, noticed',
    view: 'face', headSize: 0.038, closedA: 82, backK: 0.9,
    layers: [
      { n: 5, L: 1.0, W: 0.6, prof: 'spoon', a: 12, curl: -6, cup: 0.25, notch: 0.13 },
    ],
    stamens: { n: 14, len: 0.36, a: 55, w: 0.02, antherR: 0.05, color: '#f3c9d4', anther: '#d9a441' },
    stem: { w: 0.0035, c0: '#3b2a22', c1: '#6a4c3b' },
    branch: { c0: '#33241d', c1: '#6e5040', w: 0.02 },
    leaf: { ...EDGE_LEAF, L: [0.05, 0.07], W: 0.02, c0: '#4e7a2e', c1: '#9cc062' },
    comps: { glyph: ['branch'], silk: ['branch'] },
    palettes: [
      { name: 'soft pink', base: '#d95f86', mid: '#f5b5c6', tip: '#fde6ed', edge: '#e9a1b4' },
      { name: 'white blush', base: '#e7a3b7', mid: '#fbe3ea', tip: '#ffffff', edge: '#f0c6d2' },
    ],
  },

  hibiscus: {
    label: 'hibiscus', plural: 'hibiscus', meaning: 'delicate, rare beauty',
    view: 'face', headSize: 0.1, closedA: 82, backK: 0.85,
    layers: [
      { n: 5, L: 1.0, W: 0.64, prof: 'spoon', a: 14, curl: -16, cup: 0.22, ruffle: 0.07, rf: 11 },
    ],
    column: { len: 1.0, a: 48, w: 0.04, color: '#e2354a', pollen: '#f6d14a', stigma: '#c0102a' },
    stem: { w: 0.007, c0: '#2d562a', c1: '#5d8a45' },
    leaf: { ...EDGE_LEAF, L: [0.08, 0.12], W: 0.04 },
    counts: { wrapped: [3, 4], loose: [3, 3] },
    spacing: 1.45, singleK: 2.2, looseK: 1.3,
    comps: { glyph: ['single', 'wrapped'], silk: ['single', 'loose'] },
    palettes: [
      { name: 'red', base: '#4a040e', mid: '#c21a2c', tip: '#ec4a4a', edge: '#8e0d1c' },
      { name: 'pink', base: '#6b0f37', mid: '#dd5288', tip: '#ff9dc0', edge: '#a82a5e', column: '#f07aa6', pollen: '#fde27a' },
      { name: 'sunset yellow', base: '#7c2c05', mid: '#f0a92a', tip: '#ffe07a', edge: '#c07a10', column: '#e8663a', pollen: '#fff0a0' },
    ],
  },

  cosmos: {
    label: 'cosmos', plural: 'cosmos', meaning: 'calm in the middle of chaos',
    view: 'face', headSize: 0.058, closedA: 82, backK: 0.88,
    layers: [
      { n: 8, L: 1.0, u0: 0.1, W: 0.4, prof: 'spoon', a: 8, curl: -6, cup: 0.15, notch: 0.07, ruffle: 0.03, rf: 14 },
    ],
    disc: { r: 0.16, h: 0.1, cIn: '#c98a12', cOut: '#f2c23a', rim: '#d99a1a', seed: '#8a5a08', seeds: 26, seedR: 0.03 },
    stem: { w: 0.0045, c0: '#3d6a30', c1: '#82ab5e' },
    leaf: { ...LONG_LEAF, L: [0.14, 0.2], W: 0.012 },
    counts: { wrapped: [7, 10], loose: [4, 6] },
    spacing: 1.4, singleK: 2.6, looseK: 1.5,
    comps: { glyph: ['wrapped'], silk: ['loose'] },
    palettes: [
      { name: 'pink', base: '#cf4777', mid: '#ee82a6', tip: '#fbc3d5', edge: '#b23862' },
      { name: 'magenta', base: '#96115a', mid: '#cf3383', tip: '#f27ab5', edge: '#760c47' },
      { name: 'white', base: '#e3dade', mid: '#f8f5f6', tip: '#ffffff', edge: '#cfc4c8' },
      { name: 'orange', base: '#c2410c', mid: '#f47a1f', tip: '#ffb35a', edge: '#9a320a' },
    ],
  },

  marigold: {
    label: 'marigold', plural: 'marigolds', meaning: 'warmth, and every festival',
    view: 'face', headSize: 0.058, closedA: 84, innerDark: 0.05, backK: 0.85,
    layers: [
      { n: 14, L: 1.0, W: 0.36, prof: 'spoon', a: 8, curl: -14, cup: 0.3, ruffle: 0.12, rf: 13 },
      { n: 13, L: 0.86, W: 0.36, prof: 'spoon', a: 26, curl: -10, cup: 0.35, ruffle: 0.12, rf: 13, phase: 14 },
      { n: 12, L: 0.72, W: 0.36, prof: 'spoon', a: 44, curl: -4, cup: 0.4, ruffle: 0.12, rf: 13, phase: 5 },
      { n: 10, L: 0.58, W: 0.36, prof: 'spoon', a: 60, curl: 0, cup: 0.45, ruffle: 0.1, rf: 13, phase: 20 },
      { n: 8, L: 0.44, W: 0.34, prof: 'spoon', a: 74, curl: 4, cup: 0.5, ruffle: 0.1, rf: 13, phase: 9 },
      { n: 6, L: 0.3, W: 0.32, prof: 'spoon', a: 84, curl: 6, cup: 0.5, phase: 30 },
    ],
    stem: { w: 0.0055, c0: '#2f5a28', c1: '#6a9446' },
    leaf: { ...EDGE_LEAF, L: [0.06, 0.09], W: 0.018 },
    counts: { wrapped: [7, 10], loose: [5, 6] },
    spacing: 1.2, singleK: 2.6, looseK: 1.5,
    comps: { glyph: ['wrapped'], silk: ['loose'] },
    palettes: [
      { name: 'saffron', base: '#a83c08', mid: '#ec7a12', tip: '#ffb02c', edge: '#8a2e06' },
      { name: 'golden', base: '#c08405', mid: '#f4b60e', tip: '#ffd95a', edge: '#9a6a04' },
      { name: 'flame', base: '#7d1f08', mid: '#d14a12', tip: '#f9a43a', edge: '#5e1606' },
    ],
  },

  jasmine: {
    label: 'mogra', plural: 'mogra', meaning: 'a fragrance that stays',
    view: 'face', headSize: 0.032, closedA: 84, backK: 0.92,
    layers: [
      { n: 6, L: 1.0, W: 0.34, prof: 'ovate', a: 8, curl: -12, cup: 0.25 },
      { n: 6, L: 0.72, W: 0.32, prof: 'ovate', a: 32, curl: -4, cup: 0.3, phase: 30 },
    ],
    stem: { w: 0.003, c0: '#33582a', c1: '#6d9450' },
    branch: { c0: '#2c4d24', c1: '#5d8442', w: 0.008 },
    leaf: { ...EDGE_LEAF, L: [0.06, 0.09], W: 0.026, c0: '#1f4019', c1: '#4f7c38' },
    comps: { glyph: ['branch'], silk: ['branch'] },
    palettes: [
      { name: 'white', base: '#d6e0bf', mid: '#fbfaf2', tip: '#ffffff', edge: '#e6e2d6', bud: '#f3d9df' },
    ],
  },

  peony: {
    label: 'peony', plural: 'peonies', meaning: 'a happy life, together',
    view: 'face', headSize: 0.085, closedA: 86, innerDark: 0.04, backK: 0.9,
    layers: [
      { n: 7, L: 1.0, W: 0.66, prof: 'spoon', a: 16, curl: -18, cup: 0.4, ruffle: 0.08, rf: 10 },
      { n: 8, L: 0.86, W: 0.6, prof: 'spoon', a: 34, curl: -6, cup: 0.4, ruffle: 0.09, rf: 10, phase: 22, wrap: 0.3 },
      { n: 8, L: 0.72, W: 0.52, prof: 'spoon', a: 50, curl: 6, cup: 0.3, ruffle: 0.1, rf: 11, phase: 8, wrap: 0.55, u0: 0.04 },
      { n: 7, L: 0.58, W: 0.44, prof: 'spoon', a: 62, curl: 16, cup: 0.25, ruffle: 0.1, rf: 11, phase: 30, wrap: 0.75, u0: 0.05 },
      { n: 6, L: 0.44, W: 0.38, prof: 'spoon', a: 72, curl: 26, cup: 0.2, ruffle: 0.08, rf: 9, phase: 12, wrap: 0.9, u0: 0.04 },
      { n: 4, L: 0.3, W: 0.32, prof: 'round', a: 80, curl: 36, cup: 0.15, ruffle: 0.06, rf: 9, phase: 50, wrap: 1, u0: 0.02 },
    ],
    stem: { w: 0.0072, c0: '#2f5a2b', c1: '#62904a' },
    leaf: { ...EDGE_LEAF, L: [0.08, 0.12], W: 0.03 },
    counts: { wrapped: [4, 6], loose: [3, 4] },
    spacing: 1.3, singleK: 2.0, looseK: 1.3,
    comps: { glyph: ['wrapped', 'single'], silk: ['loose', 'single'] },
    palettes: [
      { name: 'pink', base: '#b74d6c', mid: '#eb9cb1', tip: '#fcdbe3', edge: '#96394f' },
      { name: 'coral', base: '#c4503f', mid: '#f29682', tip: '#ffd2c6', edge: '#a03b2d' },
      { name: 'cream', base: '#d9c8c0', mid: '#f6ece8', tip: '#fffaf8', edge: '#bfaaa0' },
      { name: 'magenta', base: '#6e0d38', mid: '#b8326b', tip: '#e98ab0', edge: '#520a29' },
    ],
  },

  lavender: {
    label: 'lavender', plural: 'lavender', meaning: 'calm, and quiet devotion',
    view: 'spike', headSize: 0.05, closedA: 80,
    layers: [],
    stem: { w: 0.0032, c0: '#4f6d48', c1: '#8ea67f' },
    leaf: null,
    comps: { glyph: ['wrapped'], silk: ['loose'] },
    palettes: [
      { name: 'english purple', base: '#4a2f7a', mid: '#7a5bb0', tip: '#b9a6e3', edge: '#3a2463', florets: ['#4a3080', '#6a4ca8', '#8d6fc8', '#b49fe0'] },
      { name: 'french violet', base: '#3e2466', mid: '#6b4296', tip: '#a385c9', edge: '#2e1a4e', florets: ['#3b2260', '#5c3a8c', '#7f5bb0', '#a688cf'] },
    ],
  },
};

export const SPECIES_NAMES = Object.keys(SPECIES);
