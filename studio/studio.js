// The studio: Aditya's side of the garden. Opens with his own passphrase,
// edits any day's note and flower, the notes that take turns, special days and
// settings, then saves the re-encrypted vault to this laptop or to GitHub.

import { unlock, openVault, reseal, makeLocks, toB64, fromB64, normalizeAnswer } from '../assets/js/vault.js';
import { planFor, fillNote, pinOf } from '../assets/js/plan.js';
import { SPECIES, ORDER } from '../assets/js/species.js';
import { paintDay } from '../assets/js/still.js';
import { todayYmd, dayIndex, addDays, isValidYmd, longDate, shortDate, weekday, pad2 } from '../assets/js/calendar.js';

const $ = id => document.getElementById(id);
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const clone = o => JSON.parse(JSON.stringify(o));
// Until Day 1 is chosen, her page counts today as day 1. The studio previews the same way.
const eff = (data = S.data) => (isValidYmd(data.start) ? data : { ...data, start: todayYmd() });
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const STYLE_NAME = { glyph: 'code-text', silk: 'silk' };
const COMP_NAME = { wrapped: 'wrapped bouquet', loose: 'loose bunch', single: 'single stem', branch: 'branch' };
const KINDS = [
  ['first', 'day one'], ['day', 'a day number (like day 100)'], ['birthday', 'her birthday'],
  ['anniversary', 'your anniversary'], ['festival', 'every year on a date'], ['date', 'one date only'],
];
const DEFAULT_NOTES = {
  birthday: 'Happy birthday, {her}!\nThe world got a lot better the day you arrived. Today the whole garden is gold, just for you.\nMake a wish. I\'ll work on making it come true.',
  anniversary: 'Happy anniversary.\nAnother year of you and me. I\'d choose every day of it again, the easy ones and the hard ones.\nHere\'s to all the years still coming.',
};
const GH_KEY = 'garden.gh';
const SESSION_KEY = 'garden.studio';

const S = { vault: null, raw: null, data: null, original: null, meta: null, sel: null, dirty: false };

// ---------- small helpers ----------
function h(tag, attrs = {}, kids = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of [].concat(kids)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

function select(options, value, onChange, attrs = {}) {
  const s = h('select', attrs);
  for (const [v, label] of options) s.append(h('option', { value: v, text: label }));
  s.value = value ?? '';
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

const labelled = (text, control) => h('label', {}, [text, control]);
const palettesOf = key => SPECIES[key].palettes.map((p, i) => [String(i), p.name]);
const palAt = (key, i) => { const P = SPECIES[key].palettes; return P[((i % P.length) + P.length) % P.length]; };
const flowerOptions = autoLabel => [['', autoLabel], ...ORDER.map(k => [k, SPECIES[k].plural])];

let toastTimer = 0;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  t.style.animation = 'none';
  void t.offsetWidth;
  t.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

function msg(text, kind = '') {
  const m = $('pubMsg');
  m.textContent = text;
  m.className = `s-msg ${kind}`;
}

function markDirty() {
  S.dirty = true;
  $('dirtyDot').hidden = false;
  updatePubStatus();
}
function markClean() {
  S.dirty = false;
  $('dirtyDot').hidden = true;
  updatePubStatus();
}
window.addEventListener('beforeunload', e => {
  if (S.dirty) { e.preventDefault(); e.returnValue = ''; }
});

function normalize(d) {
  d.notes ||= [];
  d.special ||= [];
  d.custom ||= {};
  d.pinned ||= {};
  d.favs ||= [];
  if (d.her == null) d.her = 'you';
  if (d.from == null) d.from = '';
  d.rev ||= 0;
  return d;
}

// ---------- opening the studio ----------
async function boot() {
  try {
    const res = await fetch('../data/vault.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    S.vault = await res.json();
  } catch {
    $('sLockTitle').textContent = 'The garden file is missing.';
    $('sLockHint').textContent = 'data/vault.json could not be loaded.';
    $('sLockForm').hidden = true;
    return;
  }
  const hasAuthor = !!S.vault.authorLocks?.length;
  if (!hasAuthor) {
    $('sLockTitle').textContent = 'Set up your studio.';
    $('sLockHint').textContent = 'There is no studio passphrase yet, so her answer opens it this once. Choose your own in settings.';
    $('sLockA').placeholder = 'her answer, for now';
  }
  const saved = sessionStorage.getItem(SESSION_KEY);
  if (saved) {
    try { await open(fromB64(saved)); return; } catch { sessionStorage.removeItem(SESSION_KEY); }
  }
  setTimeout(() => $('sLockA').focus(), 300);
  let busy = false;
  $('sLockForm').addEventListener('submit', async e => {
    e.preventDefault();
    const value = $('sLockA').value;
    if (busy || !value.trim()) return;
    busy = true;
    $('sLock').classList.add('busy');
    $('sLockMsg').textContent = '';
    const raw = await unlock(S.vault, value, hasAuthor ? 'authorLocks' : 'locks');
    $('sLock').classList.remove('busy');
    busy = false;
    if (!raw) {
      $('sLockMsg').textContent = 'not that one.';
      const l = $('sLock');
      l.classList.remove('shake');
      void l.offsetWidth;
      l.classList.add('shake');
      return;
    }
    await open(raw);
  });
}

async function open(raw) {
  const data = await openVault(S.vault, raw);
  S.raw = raw;
  S.data = normalize(data);
  S.original = clone(S.data);
  S.meta = { question: S.vault.question || '', hint: S.vault.hint || '', answerType: S.vault.answerType || 'text' };
  try {
    sessionStorage.setItem(SESSION_KEY, toB64(raw));
    localStorage.setItem('garden.author', '1');
    localStorage.setItem('garden.key', toB64(raw));
  } catch { /* storage blocked: the studio still works for this visit */ }
  $('sLock').hidden = true;
  $('app').hidden = false;
  start();
}

function start() {
  for (const b of document.querySelectorAll('.s-tabs button')) b.addEventListener('click', () => showTab(b.dataset.tab));
  setupNotes();
  setupSettings();
  setupPublish();
  $('addSpecial').addEventListener('click', addSpecial);
  renderDayList();
  const { start: st, today } = range();
  selectDay(today >= st ? today : st, false);
  updateBanner();
  updatePubStatus();
}

function showTab(tab) {
  for (const b of document.querySelectorAll('.s-tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
  for (const p of document.querySelectorAll('.s-panel')) p.hidden = p.dataset.panel !== tab;
  if (tab === 'days') {
    const { start } = range();
    if (!S.sel || S.sel < start) S.sel = start;
    renderDayList();
    renderEditor(S.sel);
  }
  if (tab === 'notes') renderNotes();
  if (tab === 'special') renderSpecials();
  if (tab === 'settings') fillSettings();
  if (tab === 'publish') updatePubStatus();
  window.scrollTo(0, 0);
}

function updateBanner() {
  const b = $('sBanner');
  b.textContent = '';
  const items = [];
  if (!S.vault.authorLocks?.length) items.push(['Her answer still opens this studio. Choose your own passphrase in settings.', 'setPass']);
  if (!isValidYmd(S.data.start)) items.push(['Day 1 is not set yet.', 'setStart']);
  for (const [text, focus] of items) {
    b.append(h('span', { text }), h('button', {
      type: 'button', class: 's-btn s-quiet', text: 'fix it →',
      onclick: () => { showTab('settings'); $(focus).focus(); },
    }), h('br'));
  }
  b.hidden = !items.length;
}

function updatePubStatus() {
  const el = $('pubStatus');
  if (el) el.textContent = S.dirty ? 'You have changes that are not saved yet.' : 'Nothing waiting to be saved.';
}

// ---------- days ----------
function range() {
  const today = todayYmd();
  const start = isValidYmd(S.data.start) ? S.data.start : today;
  const last = addDays(start > today ? start : today, 120);
  return { start, today, last };
}

function renderDayList() {
  const list = $('dayList');
  const keep = list.scrollTop;
  list.textContent = '';
  const { start, today, last } = range();
  let month = '';
  for (let d = start; d <= last; d = addDays(d, 1)) {
    const m = d.slice(0, 7);
    if (m !== month) {
      month = m;
      list.append(h('p', { class: 's-month', text: `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}` }));
    }
    list.append(dayRow(d, today));
  }
  list.scrollTop = keep;
}

function dayRow(d, today = todayYmd()) {
  const p = planFor(eff(), d);
  const sp = SPECIES[p.species];
  const pal = palAt(p.species, p.paletteIndex);
  const tags = [];
  if (d === today) tags.push(['today', 'today']);
  if (S.data.custom[d]) tags.push(['custom', 'yours']);
  if (p.special) tags.push(['special', p.special.title || 'special']);
  const b = h('button', {
    type: 'button', 'data-date': d,
    class: `s-day${d === S.sel ? ' sel' : ''}${d === today ? ' today' : ''}${d < today ? ' past' : ''}`,
  }, [
    h('span', { class: 'dn', text: `day ${p.n}` }),
    h('span', { class: 'dd', text: `${weekday(d).slice(0, 3).toLowerCase()} · ${shortDate(d).toLowerCase()}` }),
    h('span', { class: 'tags' }, tags.map(([c, t]) => h('span', { class: `tag ${c}`, text: t }))),
    h('span', { class: 'df' }, [h('i', { style: `background:${pal.mid}` }), sp.plural, ' ', h('em', { text: STYLE_NAME[p.style] })]),
  ]);
  b.addEventListener('click', () => selectDay(d, true));
  return b;
}

function refreshRows(d) {
  for (const k of [-1, 0, 1]) {
    const date = addDays(d, k);
    const old = document.querySelector(`.s-day[data-date="${date}"]`);
    if (old) old.replaceWith(dayRow(date));
  }
}

function selectDay(d, scroll) {
  S.sel = d;
  for (const r of document.querySelectorAll('.s-day')) r.classList.toggle('sel', r.dataset.date === d);
  renderEditor(d);
  if (scroll && matchMedia('(max-width: 979px)').matches) $('dayEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function withoutCustom(d) {
  const custom = { ...S.data.custom };
  delete custom[d];
  return eff({ ...S.data, custom });
}

function setCustom(d, patch) {
  const c = { ...(S.data.custom[d] || {}), ...patch };
  for (const k of Object.keys(c)) if (c[k] === '' || c[k] == null) delete c[k];
  if (c.l && !c.t) delete c.l;
  if (Object.keys(c).length) S.data.custom[d] = c;
  else delete S.data.custom[d];
  markDirty();
}

let previewTimer = 0;
function schedulePreview(cv, d) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    try { paintDay(cv, eff(), d, { cell: 5, density: 0.4 }); } catch (e) { console.warn(e); }
  }, 120);
}

function renderEditor(d) {
  const box = $('dayEditor');
  box.textContent = '';
  if (!d) return;
  const today = todayYmd();
  const p = planFor(eff(), d);
  const auto = planFor(withoutCustom(d), d);
  const c = S.data.custom[d] || {};
  const pal = palAt(p.species, p.paletteIndex);

  const status = d === today ? 'today' : d < today ? 'she has seen this day' : `in ${dayIndex(today, d) - 1} day${dayIndex(today, d) - 1 === 1 ? '' : 's'}`;
  box.append(h('div', { class: 'ed-head' }, [h('h3', { text: longDate(d) }), h('p', { text: `day ${p.n} · ${status}` })]));

  const cv = h('canvas', { width: 360, height: 450, 'aria-label': 'preview of this day' });
  const fig = h('figure', { class: 'ed-preview' }, [
    cv,
    h('figcaption', { text: `${pal.name} ${SPECIES[p.species].plural}, ${STYLE_NAME[p.style]}, ${COMP_NAME[p.composition] || p.composition}` }),
    h('a', { class: 's-btn s-quiet', href: `../?date=${d}`, target: '_blank', rel: 'noopener', text: 'open her page for this day ↗' }),
  ]);

  const ta = h('textarea', { rows: 4, placeholder: 'Leave empty and she gets the note below.', 'aria-label': 'your note for this day' });
  ta.value = c.t || '';
  const out = h('p', { class: 'ed-note-out' });
  const showOut = () => {
    const q = planFor(eff(), d);
    out.textContent = '';
    out.append(h('small', { text: q.note.src === 'custom' ? 'she will read' : `she will read (${{ special: 'special day', pinned: 'what she saw', default: 'from the notes' }[q.note.src] || 'nothing yet'})` }), fillNote(q.note.t, S.data, q) || '(no note)');
  };
  showOut();
  let rowTimer = 0;
  ta.addEventListener('input', () => {
    setCustom(d, { t: ta.value });
    showOut();
    clearTimeout(rowTimer);
    rowTimer = setTimeout(() => refreshRows(d), 400);
  });

  const effFlower = c.flower || auto.species;
  const effStyle = c.style || auto.style;
  const comps = [...new Set(SPECIES[effFlower].comps[effStyle])];
  const reRender = () => { refreshRows(d); renderEditor(d); };
  const grid = h('div', { class: 'ed-grid' }, [
    labelled('Language of your note', select([['en', 'English'], ['hi', 'Hinglish']], c.l || 'en', v => { setCustom(d, { l: v }); })),
    labelled('Flower', select(flowerOptions(`automatic (${SPECIES[auto.species].plural})`), c.flower || '', v => { setCustom(d, { flower: v, palette: '', comp: '' }); reRender(); })),
    labelled('Style', select([['', `automatic (${STYLE_NAME[auto.style]})`], ['glyph', 'code-text'], ['silk', 'silk']], c.style || '', v => { setCustom(d, { style: v, comp: '' }); reRender(); })),
    labelled('Colours', select([['', `automatic (${palAt(effFlower, planFor({ ...withoutCustom(d), custom: { [d]: { flower: effFlower, style: effStyle } } }, d).paletteIndex).name})`], ...palettesOf(effFlower)], Number.isInteger(c.palette) ? String(c.palette) : '', v => { setCustom(d, { palette: v === '' ? '' : Number(v) }); reRender(); })),
    labelled('Arrangement', select([['', 'automatic'], ...comps.map(k => [k, COMP_NAME[k] || k])], c.comp || '', v => { setCustom(d, { comp: v }); reRender(); })),
  ]);

  const info = [];
  if (pinOf(S.data, d) && !S.data.custom[d]) info.push('She has already seen this day. Anything you set here replaces it in her garden.');
  if (p.special) info.push(`Special day: ${p.special.title || p.special.kind}. A note you write here replaces the special note.`);
  const actions = h('div', { class: 's-row' }, [
    S.data.custom[d] ? h('button', { type: 'button', class: 's-btn s-danger', text: 'reset this day', onclick: () => { delete S.data.custom[d]; markDirty(); reRender(); } }) : null,
  ]);

  box.append(h('div', { class: 'ed-body' }, [
    fig,
    h('div', {}, [labelled('Your note for this day', ta), out, grid, ...info.map(t => h('p', { class: 'ed-info', text: t })), actions]),
  ]));
  schedulePreview(cv, d);
}

// ---------- notes that take turns ----------
function setupNotes() {
  for (const b of document.querySelectorAll('[data-add-note]')) {
    b.addEventListener('click', () => {
      const top = b.dataset.addNote === 'top';
      const note = { l: 'en', t: '' };
      if (top) S.data.notes.unshift(note); else S.data.notes.push(note);
      markDirty();
      renderNotes();
      const tas = document.querySelectorAll('#noteList textarea');
      const ta = top ? tas[0] : tas[tas.length - 1];
      ta?.focus();
      ta?.scrollIntoView({ block: 'center' });
    });
  }
}

function nextUse(i, len) {
  if (!isValidYmd(S.data.start)) return '';
  const today = todayYmd();
  const n = Math.max(1, dayIndex(S.data.start, today));
  let k = n + ((((i - (n - 1)) % len) + len) % len);
  if (k === 1) k += len; // day 1 has its own letter
  return `next on ${shortDate(addDays(S.data.start, k - 1)).toLowerCase()}`;
}

function renderNotes() {
  const list = $('noteList');
  list.textContent = '';
  const notes = S.data.notes;
  const len = notes.length;
  const n = isValidYmd(S.data.start) ? dayIndex(S.data.start, todayYmd()) : 0;
  const nowIdx = len && n >= 1 ? (n - 1) % len : -1;
  $('notesInfo').textContent = len
    ? `${len} notes take turns, one a day, then start again from the top. Day 1, special days and days you wrote a note for skip their turn.`
    : 'No notes yet. Add a few.';
  notes.forEach((nt, i) => {
    const ta = h('textarea', { rows: 2, 'aria-label': `note ${i + 1}` });
    ta.value = nt.t || '';
    ta.addEventListener('input', () => { nt.t = ta.value; markDirty(); });
    const move = k => { const j = i + k; [notes[i], notes[j]] = [notes[j], notes[i]]; markDirty(); renderNotes(); };
    const bar = h('div', { class: 'nbar' }, [
      select([['en', 'English'], ['hi', 'Hinglish']], nt.l || 'en', v => { nt.l = v; markDirty(); }, { 'aria-label': 'language' }),
      h('button', { type: 'button', class: 's-btn s-quiet', text: '↑', 'aria-label': 'move up', disabled: i === 0, onclick: () => move(-1) }),
      h('button', { type: 'button', class: 's-btn s-quiet', text: '↓', 'aria-label': 'move down', disabled: i === len - 1, onclick: () => move(1) }),
      h('button', {
        type: 'button', class: 's-btn s-quiet s-danger', text: 'remove',
        onclick: () => { if (!nt.t || confirm('Remove this note?')) { notes.splice(i, 1); markDirty(); renderNotes(); } },
      }),
      h('span', { class: 'when', text: i === nowIdx ? 'today' : nextUse(i, len) }),
    ]);
    list.append(h('li', { class: `s-note${i === nowIdx ? ' now' : ''}` }, [h('span', { class: 'ni', text: i + 1 }), bar, ta]));
  });
}

// ---------- special days ----------
const kindOf = s => (s.kind === 'first' ? 'first' : s.day ? 'day' : s.date ? 'date' : s.kind === 'birthday' || s.kind === 'anniversary' ? s.kind : 'festival');
const goldenOf = s => !!(s.golden || s.kind === 'birthday' || s.kind === 'anniversary');

function nextOccurrence(s) {
  const today = todayYmd();
  const start = isValidYmd(S.data.start) ? S.data.start : null;
  const k = kindOf(s);
  if (k === 'first') return start;
  if (k === 'day') return start && s.day > 0 ? addDays(start, s.day - 1) : null;
  if (k === 'date') return isValidYmd(s.date || '') ? s.date : null;
  if (!/^\d{2}-\d{2}$/.test(s.md || '')) return null;
  for (let y = Number(today.slice(0, 4)); y < Number(today.slice(0, 4)) + 9; y++) {
    const d = `${y}-${s.md}`;
    if (isValidYmd(d) && addDays(d, 0) === d && d >= today) return d;
  }
  return null;
}

function mdControls(md, onChange) {
  const [mm, dd] = /^\d{2}-\d{2}$/.test(md || '') ? md.split('-') : ['', ''];
  const dayOpts = m => [['', 'day'], ...Array.from({ length: m ? MONTH_DAYS[Number(m) - 1] : 31 }, (_, i) => [pad2(i + 1), String(i + 1)])];
  const dSel = select(dayOpts(mm), dd, () => fire(), { 'aria-label': 'day' });
  const mSel = select([['', 'month'], ...MONTHS.map((m, i) => [pad2(i + 1), m])], mm, () => {
    const keep = dSel.value;
    dSel.textContent = '';
    for (const [v, t] of dayOpts(mSel.value)) dSel.append(h('option', { value: v, text: t }));
    dSel.value = [...dSel.options].some(o => o.value === keep) ? keep : '';
    fire();
  }, { 'aria-label': 'month' });
  function fire() { onChange(mSel.value && dSel.value ? `${mSel.value}-${dSel.value}` : ''); }
  return [mSel, dSel];
}

function addSpecial() {
  S.data.special.push({ kind: 'festival', md: '', title: '', note: '' });
  markDirty();
  renderSpecials();
  document.querySelector('#specialList .s-sp:last-child select')?.focus();
}

function renderSpecials() {
  const list = $('specialList');
  list.textContent = '';
  S.data.special.forEach((s, i) => list.append(specialCard(s, i)));
}

function specialCard(s, i) {
  const k = kindOf(s);
  const card = h('div', { class: `s-sp${goldenOf(s) ? ' gold' : ''}` });
  const redraw = () => card.replaceWith(specialCard(s, i));
  const change = () => { markDirty(); redraw(); };

  const kindSel = select(KINDS, k, v => {
    delete s.md; delete s.day; delete s.date;
    if (v === 'first') s.kind = 'first';
    else if (v === 'day') { s.kind = 'day'; s.day = 100; }
    else if (v === 'date') { s.kind = 'date'; s.date = todayYmd(); }
    else { s.kind = v; s.md = ''; }
    change();
  }, { 'aria-label': 'when' });
  const del = h('button', {
    type: 'button', class: 's-btn s-quiet s-danger', text: 'remove',
    onclick: () => { if (confirm('Remove this special day?')) { S.data.special.splice(i, 1); markDirty(); renderSpecials(); } },
  });
  card.append(h('div', { class: 'sp-top' }, [kindSel, del]));

  const when = h('div', { class: 'sp-when' });
  if (k === 'first') when.append(h('p', { class: 's-help', text: 'The day her garden begins (Day 1 in settings).' }));
  else if (k === 'day') {
    const inp = h('input', { type: 'number', min: 1, max: 9999, 'aria-label': 'day number' });
    inp.value = s.day || '';
    inp.addEventListener('change', () => { s.day = Math.max(1, Math.round(Number(inp.value) || 1)); change(); });
    when.append(labelled('Day number', inp));
  } else if (k === 'date') {
    const inp = h('input', { type: 'date', 'aria-label': 'date' });
    inp.value = s.date || '';
    inp.addEventListener('change', () => { s.date = inp.value; change(); });
    when.append(labelled('Date', inp));
  } else {
    const [m, d] = mdControls(s.md, v => { s.md = v; change(); });
    when.append(labelled('Month', m), labelled('Day', d));
  }
  card.append(when);

  const title = h('input', { maxlength: 40, placeholder: 'e.g. happy birthday' });
  title.value = s.title || '';
  title.addEventListener('input', () => { s.title = title.value; markDirty(); });
  const note = h('textarea', { rows: 3, placeholder: 'The note for this day' });
  note.value = s.note || '';
  note.addEventListener('input', () => { s.note = note.value; markDirty(); });
  card.append(labelled('Words on the gold badge', title), labelled('Note', note));

  const fl = s.flower && SPECIES[s.flower] ? s.flower : '';
  const gold = h('input', { type: 'checkbox' });
  gold.checked = goldenOf(s);
  gold.disabled = s.kind === 'birthday' || s.kind === 'anniversary';
  gold.addEventListener('change', () => { s.golden = gold.checked; change(); });
  card.append(h('div', { class: 'ed-grid' }, [
    labelled('Flower', select(flowerOptions('the day\'s usual flower'), fl, v => { if (v) s.flower = v; else delete s.flower; delete s.palette; change(); })),
    labelled('Colours', select([['', 'automatic'], ...(fl ? palettesOf(fl) : [])], Number.isInteger(s.palette) ? String(s.palette) : '', v => { if (v === '') delete s.palette; else s.palette = Number(v); change(); })),
    labelled('Style', select([['', 'automatic'], ['glyph', 'code-text'], ['silk', 'silk']], s.style || '', v => { if (v) s.style = v; else delete s.style; change(); })),
    h('label', { class: 's-check' }, [gold, 'golden day']),
  ]));

  const next = nextOccurrence(s);
  const n = next && isValidYmd(S.data.start) ? dayIndex(S.data.start, next) : null;
  card.append(h('p', { class: 'sp-next', text: next ? `next: ${longDate(next)} ${next.slice(0, 4)}${n >= 1 ? ` · day ${n}` : ' · before day 1'}` : k === 'first' || k === 'day' ? 'set Day 1 in settings first' : 'pick a date' }));
  return card;
}

// ---------- settings ----------
function setupSettings() {
  $('setHer').addEventListener('input', e => { S.data.her = e.target.value; markDirty(); });
  $('setFrom').addEventListener('input', e => { S.data.from = e.target.value; markDirty(); });
  $('setStart').addEventListener('change', e => {
    if (!isValidYmd(e.target.value)) return;
    S.data.start = e.target.value;
    markDirty();
    fillSettings();
    updateBanner();
  });
  $('setQ').addEventListener('input', e => { S.meta.question = e.target.value; markDirty(); });
  $('setHint').addEventListener('input', e => { S.meta.hint = e.target.value; markDirty(); });
  $('setType').addEventListener('change', e => { S.meta.answerType = e.target.value; setAnswerInputs(); markDirty(); });
  for (const id of ['setA1', 'setA2', 'setA3', 'setPass', 'setPass2']) $(id).addEventListener('input', markDirty);
}

function setAnswerInputs() {
  for (const id of ['setA1', 'setA2', 'setA3']) {
    const inp = $(id);
    const want = S.meta.answerType === 'date' ? 'date' : 'text';
    if (inp.type !== want) { inp.value = ''; inp.type = want; }
  }
}

function fillSettings() {
  $('setHer').value = S.data.her || '';
  $('setFrom').value = S.data.from || '';
  $('setStart').value = isValidYmd(S.data.start) ? S.data.start : '';
  const today = todayYmd();
  $('startHelp').textContent = isValidYmd(S.data.start) && S.data.start <= today
    ? `She is on day ${dayIndex(S.data.start, today)}. Moving Day 1 renumbers every day.`
    : 'Before this day she sees a countdown to it.';
  $('setQ').value = S.meta.question;
  $('setHint').value = S.meta.hint;
  $('setType').value = S.meta.answerType;
  setAnswerInputs();
  for (const kind of ['birthday', 'anniversary']) {
    const wrap = document.querySelector(`.s-md[data-md="${kind}"]`);
    while (wrap.children.length > 1) wrap.lastChild.remove();
    const s = S.data.special.find(x => x.kind === kind);
    const [m, d] = mdControls(s?.md, v => {
      let sp = S.data.special.find(x => x.kind === kind);
      if (!sp && v) {
        sp = { kind, md: '', title: kind === 'birthday' ? 'happy birthday' : 'happy anniversary', note: DEFAULT_NOTES[kind] };
        S.data.special.push(sp);
      }
      if (sp) sp.md = v;
      markDirty();
    });
    wrap.append(m, d);
  }
  renderFavs();
}

function renderFavs() {
  const box = $('setFavs');
  box.textContent = '';
  const favs = new Set(S.data.favs);
  for (const k of ORDER) {
    const cb = h('input', { type: 'checkbox' });
    cb.checked = favs.has(k);
    cb.disabled = !cb.checked && favs.size >= 4;
    cb.addEventListener('change', () => {
      if (cb.checked) favs.add(k); else favs.delete(k);
      S.data.favs = ORDER.filter(x => favs.has(x));
      markDirty();
      renderFavs();
    });
    box.append(h('label', { class: 's-fav' }, [cb, SPECIES[k].plural]));
  }
}

// ---------- saving ----------
function setupPublish() {
  $('localCard').hidden = !isLocal;
  let gh = {};
  try { gh = JSON.parse(localStorage.getItem(GH_KEY) || '{}'); } catch { gh = {}; }
  $('ghRepo').value = gh.repo || 'Adi1404/flowers';
  $('ghBranch').value = gh.branch || 'main';
  $('ghToken').value = gh.token || '';
  $('ghRemember').checked = !!gh.token;
  $('saveLocal').addEventListener('click', () => save('local'));
  $('publishGh').addEventListener('click', () => save('github'));
  $('backupDl').addEventListener('click', downloadBackup);
  $('backupUp').addEventListener('change', restoreBackup);
}

// Freeze every day she may already have seen, as she saw it, so later edits to
// the notes or favourites never rewrite her garden.
function pinPast(data) {
  const orig = S.original;
  if (!isValidYmd(orig.start)) return;
  const today = todayYmd();
  const from = isValidYmd(data.start) && data.start > orig.start ? data.start : orig.start;
  for (let d = from; d <= today; d = addDays(d, 1)) {
    if (data.pinned[d]) continue;
    const p = planFor(orig, d);
    data.pinned[d] = { t: p.note.t, l: p.note.lang, flower: p.species, style: p.style, comp: p.composition, palette: p.paletteIndex, golden: p.golden };
  }
}

async function buildVault() {
  const data = clone(S.data);
  pinPast(data);
  data.rev = (S.original.rev || 0) + 1;
  const it = S.vault.kdf.iterations;
  const over = { question: S.meta.question.trim() || S.vault.question, hint: S.meta.hint.trim(), answerType: S.meta.answerType };
  const answers = ['setA1', 'setA2', 'setA3'].map(id => $(id).value.trim()).filter(a => normalizeAnswer(a));
  if (over.answerType !== (S.vault.answerType || 'text') && !answers.length) {
    throw new Error('You changed the kind of answer. Type the new answer in settings as well.');
  }
  const pass = $('setPass').value, pass2 = $('setPass2').value;
  // Never let the garden go out with a lock that is weaker than it looks.
  const n = normalizeAnswer;
  const opensHerLock = async s => !!n(s) && (answers.length ? answers.some(a => n(a) === n(s)) : !!(await unlock(S.vault, s)));
  if (!answers.length) {
    for (const t of ['flowers', 'test']) { // the setup answers of tools/seal.mjs and testing
      if (await unlock(S.vault, t)) throw new Error(`Her answer is still the temporary one ("${t}"). Type her real answer in settings, in the answer box under the question.`);
    }
  }
  if (await opensHerLock(over.hint)) throw new Error('The hint is shown to anyone after two wrong tries, so it can\'t be the answer itself. Change the hint in settings.');
  if (await opensHerLock(over.question)) throw new Error('The question can\'t be the answer itself. Change the question in settings.');
  if (over.question !== S.vault.question && !answers.length
    && !confirm('You changed the question but did not type a new answer, so the old answer still opens the garden. Save anyway?')) {
    throw new Error('Not saved. Type her answer in settings, under the question.');
  }
  if (!S.vault.authorLocks?.length && !pass
    && !confirm('You have not chosen a studio passphrase, so her answer also opens this studio, where she could read the notes before their day. Save anyway?')) {
    throw new Error('Not saved. Choose your studio passphrase at the bottom of settings.');
  }
  if (answers.length) over.locks = await makeLocks(S.raw, answers, it);
  if (pass || pass2) {
    if (pass !== pass2) throw new Error('The two studio passphrases are not the same.');
    if (normalizeAnswer(pass).length < 6) throw new Error('Make the studio passphrase at least 6 letters or numbers long.');
    if (await unlock({ ...S.vault, locks: over.locks || S.vault.locks }, pass)) throw new Error('The studio passphrase has to be different from her answer.');
    over.authorLocks = await makeLocks(S.raw, [pass], it);
  } else if (answers.length && S.vault.authorLocks?.length) {
    for (const a of answers) {
      if (await unlock(S.vault, a, 'authorLocks')) throw new Error('Her answer has to be different from your studio passphrase.');
    }
  }
  return { vault: await reseal(S.vault, data, S.raw, over), data };
}

async function putLocal(vault) {
  const res = await fetch('../data/vault.json', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(vault) });
  if (!res.ok) throw new Error(`Could not save: ${await res.text()}`);
}

function ghError(status) {
  return {
    401: 'GitHub did not accept the token. It may have expired. Make a new one (steps above).',
    403: 'This token is not allowed to change the repository. It needs Contents: Read and write for this repository.',
    404: 'GitHub could not find that repository or branch, or the token cannot see it.',
    409: 'GitHub was busy with another change. Try again in a moment.',
    422: 'GitHub refused the update because the file changed meanwhile. Reload the studio and try again.',
  }[status] || `GitHub answered with an error (${status}). Try again in a moment.`;
}

async function putGitHub(vault, data) {
  const repo = $('ghRepo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
  const branch = $('ghBranch').value.trim() || 'main';
  const token = $('ghToken').value.trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('The repository should look like owner/name.');
  if (!token) throw new Error('Paste your GitHub token first (how to make one is just above).');
  try {
    localStorage.setItem(GH_KEY, JSON.stringify($('ghRemember').checked ? { repo, branch, token } : { repo, branch }));
  } catch { /* not remembered, that's all */ }
  const api = `https://api.github.com/repos/${repo}/contents/data/vault.json`;
  const headers = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' };
  const cur = await fetch(`${api}?ref=${encodeURIComponent(branch)}`, { headers, cache: 'no-store' });
  let sha;
  if (cur.ok) {
    const j = await cur.json();
    sha = j.sha;
    if (j.content) {
      let remoteRev = 0;
      try {
        const remote = JSON.parse(new TextDecoder().decode(fromB64(j.content.replace(/\s/g, ''))));
        remoteRev = (await openVault(remote, S.raw)).rev || 0;
      } catch { /* unreadable remote copy: just replace it */ }
      if (remoteRev > (S.original.rev || 0)
        && !confirm('The live garden was changed from another device after you opened the studio. Publish anyway and replace those changes?')) {
        throw new Error('Not published. Reload the studio to get the newest version first.');
      }
    }
  } else if (cur.status !== 404) {
    throw new Error(ghError(cur.status));
  }
  const body = { message: `garden: update (rev ${data.rev})`, content: toB64(new TextEncoder().encode(JSON.stringify(vault) + '\n')), branch };
  if (sha) body.sha = sha;
  const put = await fetch(api, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!put.ok) throw new Error(ghError(put.status));
}

async function save(target) {
  const btn = target === 'local' ? $('saveLocal') : $('publishGh');
  btn.disabled = true;
  msg(target === 'local' ? 'saving…' : 'publishing…');
  try {
    const { vault, data } = await buildVault();
    if (target === 'local') await putLocal(vault);
    else await putGitHub(vault, data);
    S.vault = vault;
    S.data = normalize(data);
    S.original = clone(S.data);
    S.meta = { question: vault.question || '', hint: vault.hint || '', answerType: vault.answerType || 'text' };
    for (const id of ['setA1', 'setA2', 'setA3', 'setPass', 'setPass2']) $(id).value = '';
    markClean();
    updateBanner();
    msg(target === 'local'
      ? 'Saved to data/vault.json on this laptop. Upload it when you are ready.'
      : 'Published. The live garden updates in about a minute.', 'ok');
    toast(target === 'local' ? 'saved' : 'published');
  } catch (e) {
    msg(e.message || String(e), 'err');
  } finally {
    btn.disabled = false;
  }
}

function downloadBackup() {
  const payload = { kind: 'flower-garden-backup', exported: new Date().toISOString(), question: S.meta.question, hint: S.meta.hint, answerType: S.meta.answerType, data: S.data };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `garden-backup-${todayYmd()}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function restoreBackup(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const j = JSON.parse(await file.text());
    const data = j.data || j;
    if (!Array.isArray(data.notes)) throw new Error('That file is not a garden backup.');
    if (!confirm('Replace everything in the studio with this backup? Nothing changes for her until you save or publish.')) return;
    S.data = normalize(data);
    if (typeof j.question === 'string') S.meta = { question: j.question, hint: j.hint || '', answerType: j.answerType || 'text' };
    markDirty();
    renderDayList();
    renderEditor(S.sel);
    updateBanner();
    msg('Backup loaded. Save or publish to make it live.', 'ok');
  } catch (err) {
    msg(err.message || String(err), 'err');
  }
}

boot();
