// The message library he picks from in the studio: the moods, and turning the
// first version's notes into library entries. The messages themselves live
// inside the encrypted vault, not here. No DOM, so node can use it too.

export const MOODS = {
  love: 'i love you',
  everyday: 'just because',
  morning: 'good morning',
  night: 'good night',
  missing: 'missing you',
  sorry: 'sorry',
  thanks: 'thank you',
  cheer: 'cheer up',
  proud: 'proud of you',
  care: 'take care',
  birthday: 'birthday',
  anniversary: 'anniversary',
  festival: 'festivals',
  playful: 'playful',
};
export const MOOD_ORDER = Object.keys(MOODS);

// a first guess for notes that came without a mood
const RULES = [
  ['birthday', /birthday|janamdin|janmdin/i],
  ['anniversary', /anniversary/i],
  ['sorry', /\bsorry\b|maaf/i],
  ['morning', /good morning|\bmorning\b|subah/i],
  ['night', /good night|\bso ja|\bsleep|neend|\braat\b|\bnight\b/i],
  ['missing', /\bmiss|yaad/i],
  ['thanks', /thank|shukriya/i],
  ['proud', /\bproud\b|garv/i],
  ['care', /khana|kha lena|paani|\bpani\b|\bwater\b|dawai|medicine|\brest\b|take care|dhyan/i],
  ['cheer', /bad day|mood off|tension|it's okay|koi baat nahi/i],
  ['love', /\blove\b|pyaar|\bpyar\b|\bdil\b/i],
];
export const guessMood = (t) => (RULES.find(([, re]) => re.test(t)) || ['everyday'])[0];

export function cleanEntry(e) {
  const t = String(e?.t || '').trim().slice(0, 2000);
  if (!t) return null;
  return { mood: MOODS[e.mood] ? e.mood : guessMood(t), lang: e.lang === 'hi' || e.l === 'hi' ? 'hi' : 'en', t };
}

const sameWords = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9{}]+/g, ' ').trim();

// all the lists together, without repeats (same words, any capitals or commas)
export function mergeLibrary(...lists) {
  const seen = new Set(), out = [];
  for (const list of lists) {
    for (const e of list || []) {
      const c = cleanEntry(e);
      if (!c || seen.has(sameWords(c.t))) continue;
      seen.add(sameWords(c.t));
      out.push(c);
    }
  }
  return out;
}

// the first version's notes ({ t, l }) as library entries
export const notesToLibrary = (notes) => (notes || []).map((n) => cleanEntry({ t: n?.t, lang: n?.l }));

export const isSame = (a, b) => sameWords(a) === sameWords(b);
