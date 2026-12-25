// Her bouquets: the data inside the vault (the first, one-flower-a-day format
// or the new list of bouquets), which ones she can open now, the words on each
// card, and the plan the flat looks (Code, Silk) draw from.
// No DOM in here, so node (tools/upgrade.mjs) and the studio use it too.

import { normalize, describe, mainFlower, FLOWERS, LOOKS, ARRANGEMENTS, WRAPS, RIBBONS, colourIndex, colourOf, localIso } from '../bouquet/catalog.js';
import { SPECIES } from './species.js';
import { planFor } from './plan.js';
import { compose } from './arrange.js';
import { todayYmd, addDays, dayIndex, isValidYmd } from './calendar.js';
import { hex } from './flora.js';

const COMP_TO_ARR = { wrapped: 'wrapped', single: 'single', loose: 'tied', branch: 'tied' };

// The first version showed one flower a day from data.start. Each day up to
// today becomes a bouquet that keeps the exact flower and note it showed.
export function daysToBouquets(data, today = todayYmd()) {
  if (!data?.start || !isValidYmd(data.start)) return [];
  const last = dayIndex(data.start, today);
  const out = [];
  for (let n = 1; n <= last; n++) {
    const date = addDays(data.start, n - 1);
    const plan = planFor(data, date);
    const kind = FLOWERS[plan.species] ? plan.species : 'rose';
    let stems = 1;
    try {
      stems = compose(plan).info.stems || 1;
    } catch (e) {
      /* keep one */
    }
    out.push(normalize({
      id: `day-${date}`,
      created: `${date}T00:00`,
      look: plan.style === 'glyph' ? 'code' : 'silk',
      flowers: [{ kind, colour: plan.paletteIndex, count: stems }],
      arrangement: COMP_TO_ARR[plan.composition] || 'wrapped',
      petals: true,
      title: plan.special?.title || '',
      message: { text: plan.note?.t || '', lang: plan.note?.lang === 'hi' ? 'hi' : 'en' },
      legacy: {
        date, n, species: plan.species, style: plan.style, composition: plan.composition,
        paletteIndex: plan.paletteIndex, golden: !!plan.golden, seed: plan.seed,
        wrap: plan.special?.wrap || '', note: plan.note?.src || '',
      },
    }));
  }
  return out;
}

// Any vault data -> the new shape: { v: 2, her, from, bouquets: [...] }.
// The old fields stay as they are, so an old copy of the page still works.
export function upgrade(data, today = todayYmd()) {
  const d = { ...(data || {}) };
  const list = Array.isArray(d.bouquets) ? d.bouquets : daysToBouquets(d, today);
  const seen = new Set();
  d.bouquets = list.map((b) => normalize(b)).filter((b) => !seen.has(b.id) && seen.add(b.id));
  if (!Array.isArray(d.library)) d.library = [];
  d.v = 2;
  return d;
}

// ---------- which ones she can open ----------
export const whenOf = (b) => b.openAt || b.created;
export const isOpen = (b, now = localIso()) => !b.draft && (!b.openAt || b.openAt <= now);
const newestFirst = (a, b) => whenOf(b).localeCompare(whenOf(a)) || b.created.localeCompare(a.created);

export function openBouquets(data, now = localIso()) {
  return (data.bouquets || []).filter((b) => isOpen(b, now)).sort(newestFirst);
}

// Bouquets still sealed, soonest first. tease: false ones stay secret.
export function sealedBouquets(data, now = localIso(), { all = false } = {}) {
  return (data.bouquets || []).filter((b) => !b.draft && !isOpen(b, now) && (all || b.tease !== false)).sort((a, b) => a.openAt.localeCompare(b.openAt));
}

// Milliseconds until the next sealed bouquet opens (any, teased or not), or -1.
export function msToNextOpening(data, nowMs = Date.now()) {
  const now = localIso(new Date(nowMs));
  const next = sealedBouquets(data, now, { all: true })[0];
  if (!next) return -1;
  return Math.max(1000, new Date(next.openAt).getTime() - nowMs + 1500);
}

// Her bouquets numbered 1, 2, 3 in the order they opened.
export function numberOf(data, b) {
  const list = openBouquets(data).reverse();
  const i = list.findIndex((x) => x.id === b.id);
  return i >= 0 ? i + 1 : list.length + 1;
}

// ---------- words ----------
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function whenText(iso, { day = true, time = false } = {}) {
  const d = new Date(iso.length === 10 ? `${iso}T00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  let s = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (day) s = `${DAYS[d.getDay()]}, ${s}`;
  if (time) {
    const h = d.getHours(), m = d.getMinutes();
    s += ' · ' + (m === 0 && h === 0 ? 'midnight' : m === 0 && h === 12 ? 'noon' : `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`);
  }
  return s;
}

export const shortWhen = (iso) => whenText(iso, { day: false }).replace(/(\d+) (\w{3})\w*/, '$1 $2');

export function titleOf(b) {
  if (b.title) return b.title;
  if (b.arrangement === 'words') return 'Written in light';
  if (b.arrangement === 'letters') return 'Bouquet of letters';
  const s = describe(b);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const meaningOf = (b) => FLOWERS[mainFlower(b).kind].meaning;

// {her} {from} {flower} {flowers} {bouquet} {meaning} {n} inside a message
export function fill(text, data, b, n = 1) {
  const main = mainFlower(b), F = FLOWERS[main.kind];
  const map = {
    her: data?.her || 'you', from: data?.from || '', n: String(b.legacy?.n || n),
    flower: F.label, flowers: F.plural, bouquet: describe(b), meaning: F.meaning,
  };
  return String(text || '').replace(/\{(her|from|flower|flowers|bouquet|meaning|n)\}/g, (_, k) => map[k]);
}

export const signOf = (b, data) => (b.sign || data?.from || '').trim();

// ---------- the flat looks ----------
function nearestPalette(sp, want) {
  const w = hex(want);
  let best = 0, bestD = Infinity;
  sp.palettes.forEach((p, i) => {
    const c = hex(p.mid || p.base);
    const d = (c[0] - w[0]) ** 2 + (c[1] - w[1]) ** 2 + (c[2] - w[2]) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

// The plan the first version's renderers draw: one kind of flower (the main
// one), in the bouquet's colour, wrap and ribbon.
export function plan2d(b, n = 1) {
  const style = LOOKS[b.look]?.flat || 'silk';
  const date = whenOf(b).slice(0, 10);
  const note = { t: b.message.text, lang: b.message.lang, src: 'bouquet' };
  const L = b.legacy;
  if (L && SPECIES[L.species]) {
    const comps = SPECIES[L.species].comps[style];
    const composition = comps.includes(L.composition) ? L.composition : comps[0];
    const same = style === L.style && composition === L.composition;
    return {
      date, n: L.n || n, tag: `day ${L.n || n}`, species: L.species, style, composition, paletteIndex: L.paletteIndex,
      golden: !!L.golden, special: L.wrap ? { wrap: L.wrap } : null, note, seed: same ? L.seed : `${L.seed}|${style}|${composition}`,
    };
  }
  const main = mainFlower(b), F = FLOWERS[main.kind];
  const species = SPECIES[F.two] ? F.two : 'rose';
  const sp = SPECIES[species];
  const comps = sp.comps[style];
  const want = ARRANGEMENTS[b.arrangement]?.two || 'wrapped';
  const composition = comps.includes(want) ? want : want !== 'single' && comps.includes('loose') ? 'loose' : comps[0];
  const paletteIndex = F.two === main.kind ? colourIndex(main.kind, main.colour) % sp.palettes.length : nearestPalette(sp, colourOf(main.kind, main.colour).mid);
  const R = RIBBONS[b.ribbon];
  return {
    date, n, tag: shortWhen(whenOf(b)), species, style, composition, paletteIndex, golden: false,
    special: { wrap: WRAPS[b.wrap]?.two || 'kraft' }, ribbon: R ? { color: R.color, label: R.label } : null,
    note, seed: `b|${b.id}|${species}|${style}|${composition}`,
  };
}
