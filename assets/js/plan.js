// What blooms on a given date. Deterministic: same date → same flower.
// Priority, for the note and the flower alike: what he set for that date in
// the studio → what was frozen (pinned) for a past day when the studio last
// published → a special day → the daily rotation.

import { makeRng } from './rng.js';
import { SPECIES, ORDER } from './species.js';
import { dayIndex, monthDay, addDays } from './calendar.js';

// Every cycle shows each flower once (favourites twice), in a shuffled order
// with no flower twice in a row, not even across cycles.
function cycleList(salt, cycle, favs) {
  const base = [...ORDER, ...favs];
  for (let attempt = 0; attempt < 40; attempt++) {
    const list = makeRng(`${salt}|cycle|${cycle}|${attempt}`).shuffle(base);
    let ok = true;
    for (let i = 1; i < list.length && ok; i++) if (list[i] === list[i - 1]) ok = false;
    if (ok) return list;
  }
  return makeRng(`${salt}|cycle|${cycle}`).shuffle(base);
}

function cycleOrder(salt, cycle, favs) {
  const order = cycleList(salt, cycle, favs);
  if (cycle > 0) {
    const prev = cycleList(salt, cycle - 1, favs);
    if (order[0] === prev[prev.length - 1]) {
      const a = order[0];
      for (let j = 2; j < order.length; j++) {
        const b = order[j];
        if (b === a || b === order[1] || order[j - 1] === a || order[j + 1] === a) continue;
        [order[0], order[j]] = [b, a];
        break;
      }
    }
  }
  return order;
}

export function validFavs(data) {
  return [...new Set((data.favs || []).filter(f => SPECIES[f]))].slice(0, 4);
}

export function rotationSpecies(salt, n, favs = []) {
  const L = ORDER.length + favs.length;
  const k = Math.max(0, n - 1);
  return cycleOrder(salt, Math.floor(k / L), favs)[k % L];
}

// A special day: one fixed date, then day one (whatever the start date is),
// then a day number (day 100), then a yearly date like a birthday (MM-DD).
export function specialFor(data, date, n = dayIndex(data.start, date)) {
  const list = data.special || [];
  return list.find(s => s.date === date)
    || (date === data.start && list.find(s => s.kind === 'first'))
    || list.find(s => s.day && s.day === n)
    || list.find(s => s.md && s.md === monthDay(date))
    || null;
}

// A past day, frozen when the studio published. Older vaults kept only the note text.
export function pinOf(data, date) {
  const p = data.pinned?.[date];
  return p ? (typeof p === 'string' ? { t: p } : p) : null;
}

// A flower chosen by hand for a date (custom, then pinned, then a special day).
function forcedSpecies(data, date, n) {
  const c = data.custom?.[date];
  if (c?.flower && SPECIES[c.flower]) return c.flower;
  const pin = pinOf(data, date);
  if (pin?.flower && SPECIES[pin.flower]) return pin.flower;
  const s = specialFor(data, date, n);
  return s?.flower && SPECIES[s.flower] ? s.flower : null;
}

// The rotation's flower for day n, nudged so it never matches a hand-picked
// flower on the day before or after.
function dailySpecies(data, salt, n, favs) {
  const rot = k => rotationSpecies(salt, k, favs);
  const near = k => forcedSpecies(data, addDays(data.start, k - 1), k);
  const s = rot(n), before = near(n - 1), after = near(n + 1);
  if (s !== before && s !== after) return s;
  const avoid = new Set([before, after, before || rot(n - 1), after || rot(n + 1)]);
  const pool = makeRng(`${salt}|nudge|${n}`).shuffle([...ORDER]);
  return pool.find(c => !avoid.has(c)) || s;
}

export function defaultNote(data, n) {
  const notes = data.notes || [];
  if (!notes.length) return null;
  const i = (((n - 1) % notes.length) + notes.length) % notes.length;
  return notes[i];
}

export function noteFor(data, date, n = dayIndex(data.start, date)) {
  const custom = data.custom?.[date];
  if (custom?.t) return { t: custom.t, src: 'custom', lang: custom.l };
  const pin = pinOf(data, date);
  if (pin?.t) return { t: pin.t, src: 'pinned', lang: pin.l };
  const sp = specialFor(data, date, n);
  if (sp?.note) return { t: sp.note, src: 'special', lang: sp.l };
  const d = defaultNote(data, n);
  return d ? { t: d.t, src: 'default', lang: d.l } : { t: '', src: 'none' };
}

// {her} {from} {n} {flower} {flowers} {meaning} inside notes
export function fillNote(text, data, plan) {
  const sp = SPECIES[plan.species];
  const map = {
    her: data.her || 'you', from: data.from || '', n: String(plan.n),
    flower: sp.label, flowers: sp.plural, meaning: sp.meaning,
  };
  return String(text || '').replace(/\{(her|from|n|flower|flowers|meaning)\}/g, (_, k) => map[k]);
}

export function planFor(data, date) {
  const n = dayIndex(data.start, date);
  const salt = data.salt || 'garden';
  const custom = data.custom?.[date] || null;
  const special = specialFor(data, date, n);
  const pin = pinOf(data, date);
  const rng = makeRng(`${salt}|${date}`);
  const STYLES = ['glyph', 'silk'];

  let species = dailySpecies(data, salt, n, validFavs(data));
  if (special?.flower && SPECIES[special.flower]) species = special.flower;
  if (pin?.flower && SPECIES[pin.flower]) species = pin.flower;
  if (custom?.flower && SPECIES[custom.flower]) species = custom.flower;

  let style = n % 2 === 1 ? 'glyph' : 'silk';
  if (STYLES.includes(special?.style)) style = special.style;
  if (STYLES.includes(pin?.style)) style = pin.style;
  if (STYLES.includes(custom?.style)) style = custom.style;

  const sp = SPECIES[species];
  const golden = pin && 'golden' in pin ? !!pin.golden
    : !!(special && (special.golden || special.kind === 'birthday' || special.kind === 'anniversary'));
  const comps = sp.comps[style];
  let composition = rng.pick(comps);
  if (golden && comps.includes('wrapped')) composition = 'wrapped';
  if (golden && style === 'silk' && comps.includes('loose')) composition = 'loose';
  if (special?.comp && comps.includes(special.comp)) composition = special.comp;
  if (pin?.comp && comps.includes(pin.comp)) composition = pin.comp;
  if (custom?.comp && comps.includes(custom.comp)) composition = custom.comp;

  const paletteIndex = Number.isInteger(custom?.palette) ? custom.palette
    : Number.isInteger(pin?.palette) ? pin.palette
      : Number.isInteger(special?.palette) ? special.palette
        : rng.int(0, sp.palettes.length - 1);
  const note = noteFor(data, date, n);
  return {
    date, n, species, style, composition, paletteIndex, golden, special, note,
    seed: `${salt}|${date}|${species}|${style}|${composition}`,
  };
}
