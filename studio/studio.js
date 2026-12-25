// The studio: his side. Opens with his own passphrase; makes bouquets with
// a live 3D preview, keeps the message library and the settings, then saves the
// re-encrypted vault to this laptop or to GitHub.

import { unlock, openVault, reseal, makeLocks, toB64, fromB64, normalizeAnswer } from '../assets/js/vault.js';
import {
  FLOWERS, FLOWER_ORDER, MAX_ROWS, MAX_FLOWERS, LOOKS, LOOK_ORDER, is3d, ARRANGEMENTS, ARRANGEMENT_ORDER, WRAPS, WRAP_ORDER,
  RIBBONS, RIBBON_ORDER, BACKGROUNDS, BACKGROUND_ORDER, GREENS, GREEN_AMOUNTS, TUNES, colourOf, maxOf, newId, localIso, isLocalIso,
  defaultGreens, newBouquet, normalize, describe, mainFlower, PRESETS, surprise, MAX_WORD_ROSES, DEFAULT_WORDS,
  MAX_LETTER_ROSES, DEFAULT_PETAL_WORDS,
} from '../assets/bouquet/catalog.js';
import { upgrade, whenOf, titleOf, meaningOf, fill, signOf, plan2d, whenText, numberOf } from '../assets/js/gifts.js';
import { MOODS, MOOD_ORDER, mergeLibrary, notesToLibrary, isSame } from '../assets/js/library.js';
import { MusicBox } from '../assets/bouquet/music.js';
import { FlatStage, paintPlan } from '../assets/js/flat.js';

const $ = (id) => document.getElementById(id);
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const query = new URLSearchParams(location.search);
// A test vault, only on this computer: ?vault=lab/test-vault.json. Nothing is saved
// and its key is kept apart from the real one.
const testVault = isLocal && /^lab\/[\w.-]+\.json$/.test(query.get('vault') || '') ? query.get('vault') : '';
const sfx = testVault ? '.test' : '';
const VAULT_URL = testVault ? `../${testVault}` : '../data/vault.json';
const GH_KEY = 'garden.gh';
const SESSION_KEY = `garden.studio${sfx}`;
const KEY = `garden.key${sfx}`;
const PREVIEW = 'garden.preview';
const SITE = isLocal ? 'https://cookie.adityapatel.tech' : location.origin;
const narrow = matchMedia('(max-width: 1099px)');
const clone = (o) => JSON.parse(JSON.stringify(o));
const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 200));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const S = { vault: null, raw: null, data: null, original: null, meta: null, dirty: false, sel: null, migrated: 0 };

// ---------- small helpers ----------
function h(tag, attrs = {}, kids = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of [].concat(kids)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const btn = (text, onclick, cls = 's-btn', attrs = {}) => h('button', { type: 'button', class: cls, text, onclick, ...attrs });

function dropdown(options, value, onChange, attrs = {}) {
  const s = h('select', attrs);
  for (const [v, label] of options) s.append(h('option', { value: v, text: label }));
  s.value = value ?? '';
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

let toastTimer = 0;
function toast(text, ms = 2600) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  t.style.animation = 'none';
  void t.offsetWidth;
  t.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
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
  // "live now" was about the last publish; new changes are not live yet
  if (LIVE.state === 'live' || LIVE.state === 'slow') stopLive();
}
function markClean() {
  S.dirty = false;
  $('dirtyDot').hidden = true;
  updatePubStatus();
}
window.addEventListener('beforeunload', (e) => {
  if (S.dirty && !testVault) { e.preventDefault(); e.returnValue = ''; }
});

// Any vault data -> what the studio works on: the first version's fields kept
// as they are, plus bouquets and the message library.
function prepare(d) {
  d.notes ||= [];
  d.special ||= [];
  d.custom ||= {};
  d.pinned ||= {};
  d.favs ||= [];
  if (d.her == null) d.her = 'you';
  if (d.from == null) d.from = '';
  d.rev ||= 0;
  const up = upgrade(d);
  up.library = mergeLibrary(up.library.length ? up.library : notesToLibrary(up.notes));
  return up;
}

// ---------- opening the studio ----------
async function boot() {
  if (testVault) $('testBadge').hidden = false;
  try {
    const res = await fetch(VAULT_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    S.vault = await res.json();
  } catch {
    $('sLockTitle').textContent = 'The bouquets file is missing.';
    $('sLockHint').textContent = `${VAULT_URL.replace('../', '')} could not be loaded.`;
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
  $('sLockForm').addEventListener('submit', async (e) => {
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
  const had = Array.isArray(data.bouquets);
  S.data = prepare(data);
  S.migrated = had ? 0 : S.data.bouquets.length;
  S.original = clone(S.data);
  if (!had) S.original.bouquets = []; // so the moved-over days count as new until saved
  S.meta = { question: S.vault.question || '', hint: S.vault.hint || '', answerType: S.vault.answerType || 'text' };
  try {
    sessionStorage.setItem(SESSION_KEY, toB64(raw));
    localStorage.setItem('garden.author', '1');
    localStorage.setItem(KEY, toB64(raw));
  } catch { /* storage blocked: the studio still works for this visit */ }
  $('sLock').hidden = true;
  $('app').hidden = false;
  start();
}

function start() {
  // the sticky parts sit just under the top bar, however tall it wraps
  const top = document.querySelector('.s-top');
  const setTop = () => document.documentElement.style.setProperty('--top-h', `${Math.ceil(top.getBoundingClientRect().height)}px`);
  setTop();
  if (window.ResizeObserver) new ResizeObserver(setTop).observe(top);
  for (const b of document.querySelectorAll('.s-tabs button')) b.addEventListener('click', () => showTab(b.dataset.tab));
  setupBouquets();
  setupLibrary();
  setupSettings();
  setupPublish();
  setupDialogs();
  renderList();
  const first = sorted()[0];
  if (first) select(first.id, { play: false, view: narrow.matches ? 'list' : 'edit' });
  else renderEditor();
  if (S.migrated) markDirty();
  updateBanner();
  updatePubStatus();
}

function showTab(tab) {
  for (const b of document.querySelectorAll('.s-tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
  for (const p of document.querySelectorAll('.s-panel')) p.hidden = p.dataset.panel !== tab;
  if (tab === 'bouquets') {
    renderList();
    if (cur()) { renderEditor(); showPreview(false); }
  } else {
    P.stage?.stop();
    P.flat?.stop();
  }
  if (tab === 'messages') renderLib();
  if (tab === 'settings') fillSettings();
  if (tab === 'publish') updatePubStatus();
  window.scrollTo(0, 0);
}

function updateBanner() {
  const b = $('sBanner');
  b.textContent = '';
  const items = [];
  if (!S.vault.authorLocks?.length) items.push(['Her answer still opens this studio. Choose your own passphrase in settings.', () => { showTab('settings'); $('setPass').focus(); }]);
  if (S.migrated) {
    items.push([`Your first ${S.migrated === 1 ? 'flower is' : `${S.migrated} flowers are`} now in the bouquet list, with the same flower and note she saw. Keep, change or delete them, then publish once to save it.`, null]);
  }
  for (const [text, fix] of items) {
    b.append(h('p', {}, [text, fix ? btn('fix it →', fix, 's-btn s-quiet') : null]));
  }
  b.hidden = !items.length;
}

// ---------- the bouquet list ----------
const byId = (id) => S.data.bouquets.find((x) => x.id === id);
const cur = () => byId(S.sel);
const sorted = () => [...S.data.bouquets].sort((a, b) => (b.draft ? 1 : 0) - (a.draft ? 1 : 0) || whenOf(b).localeCompare(whenOf(a)) || b.created.localeCompare(a.created));
// she has it already: it was in the last saved version (the first flowers always were)
const published = (b) => !!b.legacy || S.original.bouquets.some((x) => x.id === b.id && !x.draft);

function statusOf(b, now = localIso()) {
  if (b.draft) return { text: 'draft · she can\'t see it', tags: [['draft', 'draft']] };
  if (b.openAt && b.openAt > now) {
    return { text: `opens ${whenText(b.openAt, { time: true })}`, tags: [['later', 'scheduled'], ...(b.tease === false ? [['secret', 'secret']] : [])] };
  }
  if (!published(b)) return { text: 'goes to her when you publish', tags: [['new', 'not published']] };
  return { text: `${b.legacy ? `day ${b.legacy.n} · ` : ''}${whenText(whenOf(b))}`, tags: [] };
}

function itemFor(b) {
  const st = statusOf(b);
  const img = h('img', { alt: '', class: 'thumb-wait', 'data-id': b.id, width: 52, height: 65 });
  queueThumb(img);
  return h('button', { type: 'button', class: `bq-item${b.id === S.sel ? ' sel' : ''}`, 'data-id': b.id, onclick: () => select(b.id, { play: true, view: 'edit' }) }, [
    img,
    h('b', { text: titleOf(b) }),
    h('span', { class: 'when', text: st.text }),
    h('span', { class: 'tags' }, [h('i', { class: 'tag', text: b.arrangement === 'words' ? 'in light' : b.arrangement === 'letters' ? 'in letters' : LOOKS[b.look].label.toLowerCase() }), ...st.tags.map(([c, t]) => h('i', { class: `tag ${c}`, text: t }))]),
  ]);
}

function renderList() {
  const ol = $('bqList');
  ol.textContent = '';
  const list = sorted();
  if (!list.length) {
    ol.append(h('li', { class: 'bq-empty', text: 'No bouquets yet. Make the first one.' }));
    return;
  }
  for (const b of list) ol.append(h('li', {}, itemFor(b)));
}

function refreshItem(id) {
  const b = byId(id), old = document.querySelector(`.bq-item[data-id="${id}"]`);
  if (!b || !old) return renderList();
  old.replaceWith(itemFor(b));
}

function select(id, { play = false, view = 'edit' } = {}) {
  S.sel = id;
  for (const el of document.querySelectorAll('.bq-item')) el.classList.toggle('sel', el.dataset.id === id);
  $('bqPanel').dataset.view = view;
  renderEditor();
  if (narrow.matches && view === 'list') clearPreview();
  else showPreview(play);
  if (narrow.matches && view === 'edit') window.scrollTo(0, 0);
}

// A new one starts as a draft, so trying things out never sends anything.
// "send it to her" takes it out of drafts.
function addBouquet(b) {
  b = normalize({ ...b, draft: true });
  S.data.bouquets.push(b);
  markDirty();
  renderList();
  select(b.id, { play: true, view: 'edit' });
  toast('a new bouquet (a draft until you send it)');
}

// ---------- making one ----------
// what decides the picture (the message and the date don't)
const visualKey = (b) => JSON.stringify([b.look, b.flowers, b.greens, b.arrangement, b.wrap, b.ribbon, b.background, b.petals, b.words, b.tag, b.line]);
// what the first version's exact flower (legacy) stands for
const legacyKey = (b) => JSON.stringify([b.flowers, b.arrangement, b.wrap, b.ribbon]);

// Change the selected bouquet. form: draw the form again (not while typing);
// order: the list order may change.
function edit(fn, { form = true, order = false } = {}) {
  const i = S.data.bouquets.findIndex((x) => x.id === S.sel);
  if (i < 0) return;
  const before = S.data.bouquets[i];
  const b = clone(before);
  fn(b);
  if (b.legacy && legacyKey(b) !== legacyKey(before)) delete b.legacy; // he made it his own
  const after = normalize(b);
  S.data.bouquets[i] = after;
  markDirty();
  if (order) renderList();
  else refreshItem(after.id);
  if (form) renderEditor();
  updateCard();
  if (visualKey(after) !== visualKey(before)) schedulePreview();
}

const sec = (title, kids, note) => h('section', { class: 'sec' }, [h('h4', {}, [title, note ? h('small', { text: note }) : null]), ...[].concat(kids)]);

function tiles(items, value, onPick, { disabled = () => false } = {}) {
  return h('div', { class: 'tiles' }, items.map(([k, label, blurb]) => h('button', {
    type: 'button', class: 'tile', 'aria-pressed': String(k === value), disabled: disabled(k), onclick: () => k !== value && onPick(k),
  }, [h('b', { text: label }), blurb ? h('span', { text: blurb }) : null])));
}

function swatch(colors, label, pressed, onclick, { dot = false, title } = {}) {
  const bg = colors.length === 1 ? colors[0] : `conic-gradient(${colors.map((c, i) => `${c} ${(i / colors.length) * 360}deg ${((i + 1) / colors.length) * 360}deg`).join(', ')})`;
  return h('button', { type: 'button', class: `sw${dot ? ' dot' : ''}`, 'aria-pressed': String(pressed), title: title || label, 'aria-label': label, onclick }, [h('i', { style: `background:${bg}` }), dot ? null : label]);
}

function renderEditor() {
  const form = $('bqForm');
  const b = cur();
  form.textContent = '';
  $('bqEdit').hidden = !b;
  if (!b) return;
  const flat = !is3d(b.look);
  // words written in light have their own few choices: no look, wrap or room
  if (b.arrangement === 'words') form.append(secWords(b), secArrangement(b), secCard(b), secMusic(b), secWhen(b), secActions(b));
  else if (b.arrangement === 'letters') form.append(secLetters(b), secArrangement(b), secCard(b), secMusic(b), secWhen(b), secActions(b));
  else form.append(
    secLook(b, flat),
    secFlowers(b, flat),
    secArrangement(b),
    secWrap(b),
    secScene(b, flat),
    secCard(b),
    secMusic(b),
    secWhen(b),
    secActions(b),
  );
  updateCard();
}

function secLook(b, flat) {
  const main = FLOWERS[mainFlower(b).kind];
  return sec('Look', [
    tiles(LOOK_ORDER.map((k) => [k, LOOKS[k].label, LOOKS[k].blurb]), b.look, (k) => edit((x) => { x.look = k; })),
    flat ? h('p', { class: 's-help', text: `${LOOKS[b.look].label} draws one kind of flower, the main one (${main.plural}), the way the first version did. The other looks show the whole bouquet in 3D.` }) : null,
  ]);
}

function secFlowers(b, flat) {
  const single = b.arrangement === 'single';
  const total = b.flowers.reduce((s, f) => s + f.count, 0);
  const rows = h('div', { class: 'fl-rows' });
  b.flowers.forEach((f, i) => {
    const F = FLOWERS[f.kind];
    const room = MAX_FLOWERS - total;
    const kind = dropdown(FLOWER_ORDER.map((k) => [k, cap(FLOWERS[k].label)]), f.kind, (k) => edit((x) => {
      x.flowers[i] = { kind: k, colour: FLOWERS[k].colours[0].name, count: single ? 1 : Math.max(1, Math.min(FLOWERS[k].count, maxOf(k), room + f.count)) };
    }), { 'aria-label': 'which flower' });
    const sws = h('div', { class: 'swatches' }, F.colours.map((c) => swatch([c.mid], c.name, c.name === f.colour, () => edit((x) => { x.flowers[i].colour = c.name; }))));
    const step = (d) => edit((x) => { x.flowers[i].count = Math.max(1, Math.min(maxOf(f.kind), x.flowers[i].count + d)); });
    const count = h('div', { class: 'fl-count' }, single ? [h('output', { text: '1' })] : [
      h('button', { type: 'button', text: '−', 'aria-label': `fewer ${F.plural}`, disabled: f.count <= 1, onclick: () => step(-1) }),
      h('output', { text: String(f.count) }),
      h('button', { type: 'button', text: '+', 'aria-label': `more ${F.plural}`, disabled: f.count >= maxOf(f.kind) || room <= 0, onclick: () => step(1) }),
    ]);
    const x = b.flowers.length > 1 ? h('button', { type: 'button', class: 'fl-x', text: '×', 'aria-label': `take out the ${F.plural}`, onclick: () => edit((y) => { y.flowers.splice(i, 1); }) }) : h('span');
    rows.append(h('div', { class: 'fl-row' }, [kind, sws, count, x]));
  });
  const used = new Set(b.flowers.map((f) => f.kind));
  const canAdd = !single && b.flowers.length < MAX_ROWS && total < MAX_FLOWERS;
  const add = () => edit((x) => {
    const friends = ['daisy', 'rose', 'carnation', 'lavender', 'cosmos', 'tulip', 'jasmine', 'hydrangea'];
    const k = friends.find((q) => !used.has(q)) || FLOWER_ORDER.find((q) => !used.has(q)) || 'rose';
    const left = MAX_FLOWERS - x.flowers.reduce((s, q) => s + q.count, 0);
    x.flowers.push({ kind: k, colour: FLOWERS[k].colours[0].name, count: Math.max(1, Math.min(Math.round(FLOWERS[k].count * 0.6), left)) });
  });
  const greens = flat ? null : h('div', { class: 'fl-greens' }, [
    h('div', { class: 'opts' }, Object.entries(GREENS).map(([k, label]) => {
      const cb = h('input', { type: 'checkbox' });
      cb.checked = !!b.greens[k];
      cb.addEventListener('change', () => edit((x) => { x.greens[k] = cb.checked; }));
      return h('label', { class: 's-check' }, [cb, label]);
    })),
    h('div', { class: 's-row', style: 'margin-top:10px' }, [
      h('span', { class: 's-help', style: 'margin:0', text: 'greenery' }),
      h('div', { class: 'seg' }, GREEN_AMOUNTS.map(([v, label]) => h('button', {
        type: 'button', text: label, 'aria-pressed': String(b.greens.amount === v), onclick: () => edit((x) => { x.greens.amount = v; }),
      }))),
    ]),
  ]);
  return sec('Flowers', [
    rows,
    h('div', { class: 'fl-foot' }, [
      canAdd ? btn('+ add a flower', add) : null,
      h('p', { class: 's-help', text: single ? 'A single stem is one flower.' : `${total} flower${total === 1 ? '' : 's'} in all (up to ${MAX_FLOWERS}, ${MAX_ROWS} kinds).` }),
    ]),
    greens,
  ], flat ? 'only the main one shows in this look' : '');
}

function secArrangement(b) {
  return sec('Arrangement', tiles(ARRANGEMENT_ORDER.map((k) => [k, ARRANGEMENTS[k].label]), b.arrangement, (k) => edit((x) => {
    const wasSingle = x.arrangement === 'single', wasRoses = x.arrangement === 'words' || x.arrangement === 'letters';
    x.arrangement = k;
    x.greens = defaultGreens(k);
    if (k === 'words' || k === 'letters') {
      // roses only: seven of light (or nine of letters), in the colour of the roses it had
      const rose = x.flowers.find((f) => f.kind === 'rose');
      x.flowers = [{ kind: 'rose', colour: rose ? rose.colour : k === 'words' ? 'deep red' : 'blush', count: k === 'words' ? 7 : 9 }];
    } else if ((wasSingle || wasRoses) && x.flowers.length === 1) x.flowers[0].count = FLOWERS[x.flowers[0].kind].count;
  })));
}

// Written in light: the words, the colour of the light, how many roses
function secWords(b) {
  const f = b.flowers[0];
  const text = h('input', { maxlength: 40, value: b.words || '', placeholder: DEFAULT_WORDS, 'aria-label': 'the words' });
  text.addEventListener('input', () => edit((x) => { x.words = text.value; }, { form: false }));
  const step = (d) => edit((x) => { x.flowers[0].count = Math.max(1, Math.min(MAX_WORD_ROSES, x.flowers[0].count + d)); });
  const petals = h('input', { type: 'checkbox' });
  petals.checked = b.petals;
  petals.addEventListener('change', () => edit((x) => { x.petals = petals.checked; }, { form: false }));
  return sec('Written in light', [
    h('label', { style: 'margin-top:0' }, ['The words', text]),
    h('p', { class: 's-help', text: 'Up to 40 letters. They are written in light while she watches, then a heart beats and the roses open. {her} puts her name in.' }),
    h('p', { class: 's-help', style: 'margin-top:14px', text: 'the colour of the light' }),
    h('div', { class: 'swatches' }, FLOWERS.rose.colours.map((c) => swatch([c.mid], c.name, c.name === f.colour, () => edit((x) => { x.flowers[0].colour = c.name; })))),
    h('div', { class: 's-row', style: 'margin-top:12px' }, [
      h('span', { class: 's-help', style: 'margin:0', text: 'roses round the words' }),
      h('div', { class: 'fl-count' }, [
        h('button', { type: 'button', text: '−', 'aria-label': 'fewer roses', disabled: f.count <= 1, onclick: () => step(-1) }),
        h('output', { text: String(f.count) }),
        h('button', { type: 'button', text: '+', 'aria-label': 'more roses', disabled: f.count >= MAX_WORD_ROSES, onclick: () => step(1) }),
      ]),
    ]),
    h('label', { class: 's-check', style: 'margin-top:12px' }, [petals, 'falling petals']),
  ]);
}

// A bouquet of letters: the words on its petals, the tag, the line under it, the roses
function secLetters(b) {
  const f = b.flowers[0];
  const field = (key, most, placeholder, label) => {
    const el = h('input', { maxlength: most, value: b[key] ?? '', placeholder, 'aria-label': label });
    el.addEventListener('input', () => edit((x) => { x[key] = el.value; }, { form: false }));
    return el;
  };
  const step = (d) => edit((x) => { x.flowers[0].count = Math.max(1, Math.min(MAX_LETTER_ROSES, x.flowers[0].count + d)); });
  const petals = h('input', { type: 'checkbox' });
  petals.checked = b.petals;
  petals.addEventListener('change', () => edit((x) => { x.petals = petals.checked; }, { form: false }));
  return sec('Bouquet of letters', [
    h('label', { style: 'margin-top:0' }, ['Written on the petals', field('words', 40, DEFAULT_PETAL_WORDS, 'the words on the petals')]),
    h('p', { class: 's-help', text: 'Up to 40 letters, written over and over on every petal, leaf and the bow. {her} puts her name in.' }),
    h('label', {}, ['On the tag', field('tag', 24, 'empty: no tag', 'the words on the tag')]),
    h('label', {}, ['Typed underneath', field('line', 48, 'empty: no line', 'the line typed underneath')]),
    h('p', { class: 's-help', style: 'margin-top:14px', text: 'the colour of the roses' }),
    h('div', { class: 'swatches' }, FLOWERS.rose.colours.map((c) => swatch([c.mid], c.name, c.name === f.colour, () => edit((x) => { x.flowers[0].colour = c.name; })))),
    h('div', { class: 's-row', style: 'margin-top:12px' }, [
      h('span', { class: 's-help', style: 'margin:0', text: 'roses' }),
      h('div', { class: 'fl-count' }, [
        h('button', { type: 'button', text: '−', 'aria-label': 'fewer roses', disabled: f.count <= 1, onclick: () => step(-1) }),
        h('output', { text: String(f.count) }),
        h('button', { type: 'button', text: '+', 'aria-label': 'more roses', disabled: f.count >= MAX_LETTER_ROSES, onclick: () => step(1) }),
      ]),
    ]),
    h('label', { class: 's-check', style: 'margin-top:12px' }, [petals, 'falling petals']),
  ]);
}

function secWrap(b) {
  const usesWrap = b.arrangement === 'wrapped' || b.arrangement === 'box';
  return sec('Wrap and ribbon', [
    h('div', { class: 'swatches' }, WRAP_ORDER.map((k) => {
      const W = WRAPS[k];
      const colors = b.arrangement === 'box' ? [W.box] : W.sheets.map(([c]) => c).reverse();
      return swatch(colors, W.label, k === b.wrap, () => edit((x) => { x.wrap = k; }));
    })),
    usesWrap ? null : h('p', { class: 's-help', text: `${ARRANGEMENTS[b.arrangement].label} has no paper; the wrap shows only in the Code and Silk looks.` }),
    h('div', { class: 'swatches', style: 'margin-top:12px' }, RIBBON_ORDER.map((k) => swatch([RIBBONS[k].color], RIBBONS[k].label, k === b.ribbon, () => edit((x) => { x.ribbon = k; })))),
  ], b.arrangement === 'box' ? 'the wrap colours the box' : '');
}

function secScene(b, flat) {
  const petals = h('input', { type: 'checkbox' });
  petals.checked = b.petals;
  petals.addEventListener('change', () => edit((x) => { x.petals = petals.checked; }, { form: false }));
  return sec('Background', [
    flat ? h('p', { class: 's-help', text: 'Code and Silk have their own dark room. These backgrounds are for the 3D looks.' }) : null,
    tiles(BACKGROUND_ORDER.map((k) => [k, BACKGROUNDS[k].label]), b.background, (k) => edit((x) => { x.background = k; }), { disabled: () => flat }),
    h('label', { class: 's-check', style: 'margin-top:12px' }, [petals, 'falling petals']),
  ]);
}

function secCard(b) {
  const title = h('input', { maxlength: 80, value: b.title, placeholder: titleOf({ ...b, title: '' }) });
  title.addEventListener('input', () => edit((x) => { x.title = title.value; }, { form: false }));
  const text = h('textarea', { rows: 4, maxlength: 2000, 'aria-label': 'message' });
  text.value = b.message.text;
  text.addEventListener('input', () => edit((x) => { x.message.text = text.value; }, { form: false }));
  const sign = h('input', { maxlength: 60, value: b.sign, placeholder: S.data.from || 'your sign-off' });
  sign.addEventListener('input', () => edit((x) => { x.sign = sign.value; }, { form: false }));
  const lang = h('div', { class: 'seg' }, [['en', 'English'], ['hi', 'Hinglish']].map(([v, label]) => h('button', {
    type: 'button', text: label, 'aria-pressed': String(b.message.lang === v), onclick: () => edit((x) => { x.message.lang = v; }),
  })));
  return sec('Card', [
    h('div', { class: 'card-grid' }, [
      h('label', {}, ['Title (empty: it names the flowers)', title]),
      h('label', {}, ['Signed', sign]),
    ]),
    h('label', {}, ['Message', text]),
    h('div', { class: 'msg-tools' }, [
      btn('pick from your messages…', () => openPicker()),
      btn('another one', () => {
        const e = randomMessage(b);
        if (e) edit((x) => { x.message = { text: e.t, lang: e.lang }; });
      }),
      h('span', { style: 'flex:1' }),
      lang,
    ]),
    h('p', { class: 's-help', text: 'The card next to the bouquet shows it the way she will read it, with {her} and the flower names filled in.' }),
  ]);
}

function secMusic(b) {
  const tune = dropdown(Object.entries(TUNES), b.music, (v) => { edit((x) => { x.music = v; }, { form: false }); stopTune(); listen.textContent = '▶ listen'; listen.disabled = !v; });
  const listen = btn(P.music?.playing ? '■ stop' : '▶ listen', () => {
    if (P.music?.playing) { stopTune(); listen.textContent = '▶ listen'; return; }
    playTune(cur()?.music);
    listen.textContent = '■ stop';
  }, 's-btn', { disabled: !b.music });
  const song = h('input', { type: 'url', value: b.songUrl, placeholder: 'https://… (Spotify, YouTube, any link)' });
  song.addEventListener('change', () => {
    const v = song.value.trim();
    if (v && !/^https:\/\/\S+$/.test(v)) { toast('the link has to start with https://'); return; }
    edit((x) => { x.songUrl = v; }, { form: false });
  });
  return sec('Music', [
    h('div', { class: 'card-grid' }, [h('label', {}, ['Music box (plays when she opens it)', tune]), h('div', { style: 'align-self:end' }, listen)]),
    h('label', {}, ['"Our song": a link on her card (optional)', song]),
  ]);
}

function secWhen(b) {
  const now = localIso();
  const mode = b.draft ? 'draft' : b.openAt ? 'at' : 'now';
  const name = `when-${b.id}`;
  const radio = (v, label) => {
    const r = h('input', { type: 'radio', name, value: v });
    r.checked = mode === v;
    r.addEventListener('change', () => edit((x) => {
      x.draft = v === 'draft';
      if (v === 'at' && !x.openAt) {
        const t = new Date(Date.now() + 864e5);
        t.setHours(9, 0, 0, 0);
        x.openAt = localIso(t);
      }
      if (v !== 'at') { x.openAt = ''; delete x.tease; }
    }, { order: true }));
    return h('label', { class: 's-check' }, [r, label]);
  };
  const at = h('input', { type: 'datetime-local', value: b.openAt || '', 'aria-label': 'opens at' });
  at.addEventListener('change', () => {
    if (!isLocalIso(at.value)) return;
    edit((x) => { x.openAt = at.value; x.draft = false; }, { order: true });
  });
  const secret = h('input', { type: 'checkbox' });
  secret.checked = b.tease === false;
  secret.addEventListener('change', () => edit((x) => { if (secret.checked) x.tease = false; else delete x.tease; }, { order: true }));
  const past = b.openAt && b.openAt <= now;
  return sec('When she gets it', h('div', { class: 'when-grid' }, [
    radio('now', published(b) && !b.draft && !b.openAt ? 'now (she can see it already)' : 'as soon as you publish'),
    radio('at', 'at a time you choose'),
    mode === 'at' ? h('div', { class: 'when-at' }, [
      at,
      h('label', { class: 's-check' }, [secret, 'keep it a secret until then']),
      h('p', { class: 's-help', text: past ? 'That time has passed, so it opens as soon as it is published.' : b.tease === false ? 'Until it opens, she sees nothing of it.' : 'Until it opens, she sees a sealed envelope and a countdown.' }),
    ]) : null,
    radio('draft', 'keep it as a draft (she can\'t see it)'),
  ]));
}

function secActions(b) {
  return h('section', { class: 'sec acts' }, [
    btn('send it to her…', () => openSend(), 's-btn s-primary'),
    btn('make a copy', () => {
      const { legacy, seen, tease, ...rest } = clone(b);
      addBouquet(normalize({ ...rest, id: newId(), created: localIso(), openAt: '', draft: true }));
    }),
    btn('delete', () => {
      if (!confirm(`Delete "${titleOf(b)}"?${published(b) ? ' She won\'t see it any more after you publish.' : ''}`)) return;
      const list = sorted(), i = list.findIndex((x) => x.id === b.id);
      S.data.bouquets = S.data.bouquets.filter((x) => x.id !== b.id);
      const next = list[i + 1] || list[i - 1];
      markDirty();
      renderList();
      if (next) select(next.id, { view: narrow.matches ? 'list' : 'edit' });
      else { S.sel = null; renderEditor(); clearPreview(); }
      toast('deleted');
    }, 's-btn s-danger'),
  ]);
}

// the card next to the picture, as she will read it
function updateCard() {
  const b = cur();
  if (!b) return;
  const n = numberOf(S.data, b);
  $('bcWhen').textContent = statusOf(b).text;
  $('bcTitle').textContent = titleOf(b);
  $('bcMeaning').textContent = `── ${meaningOf(b)}`;
  $('bcNote').textContent = fill(b.message.text, S.data, b, n);
  const s = signOf(b, S.data);
  $('bcSign').textContent = s ? `— ${s}` : '';
}

// ---------- the live picture ----------
const P = { stage: null, thumb: null, flat: null, mod: null, no3d: false, timer: 0, token: 0, music: null };

async function load3d() {
  if (P.no3d) return null;
  try {
    P.mod ||= await import('../assets/bouquet/stage.js');
    if (!P.mod.canDo3D()) P.no3d = true;
  } catch (e) {
    console.warn('3d', e);
    P.no3d = true;
  }
  return P.no3d ? null : P.mod;
}

async function get3d() {
  if (P.stage) return P.stage;
  const m = await load3d();
  if (!m) return null;
  P.stage = new m.Stage3D($('bqGl'), {
    interactive: true,
    onLost: () => {
      P.no3d = true;
      P.stage = null;
      showPreview(false);
    },
  });
  // the mouse wheel scrolls the page here; drag still turns the bouquet
  if (P.stage.controls) P.stage.controls.enableZoom = false;
  return P.stage;
}

function schedulePreview(play = false) {
  clearTimeout(P.timer);
  P.timer = setTimeout(() => showPreview(play), 220);
}

async function showPreview(play = false) {
  const b = cur();
  if (!b || $('bqPanel').hidden) return;
  const token = ++P.token;
  const st = is3d(b.look) ? await get3d() : null;
  if (token !== P.token) return;
  $('bqBusy').hidden = false;
  if (st) {
    P.flat?.stop();
    $('bqFlat').hidden = true;
    $('bqGl').hidden = false;
    const az = !play && st.touched && st.controls ? st.controls.getAzimuthalAngle() : null;
    st.her = S.data.her || '';
    await st.show(b, { play });
    if (token !== P.token) return;
    if (az != null) {
      st.placeCamera(az, st.elev, st.fit.d);
      st.controls.update();
    }
  } else {
    P.stage?.stop();
    $('bqGl').hidden = true;
    const fig = $('bqFlat');
    fig.hidden = false;
    P.flat ||= new FlatStage(fig, { her: S.data.her || '' });
    P.flat.her = S.data.her || '';
    P.flat.show(plan2d(LOOKS[b.look]?.flat ? b : { ...b, look: 'silk' }, numberOf(S.data, b)), { play });
  }
  $('bqBusy').hidden = true;
}

function clearPreview() {
  P.stage?.stop();
  P.flat?.stop();
}

function openFull() {
  const b = cur();
  if (!b) return;
  try {
    localStorage.setItem(PREVIEW, JSON.stringify({ bouquet: b, her: S.data.her, from: S.data.from, at: Date.now() }));
  } catch {
    toast('this browser would not keep the preview');
    return;
  }
  window.open('../?preview', 'flowers-preview');
}

function playTune(id) {
  if (!id) return;
  P.music ||= new MusicBox();
  P.music.unlock();
  P.music.play(id);
}
function stopTune() {
  P.music?.stop(true);
}

// ---------- little pictures in the list ----------
const thumbs = new Map(), thumbQueue = [];
let thumbBusy = false;
const thumbKey = (b) => JSON.stringify([b.look, b.flowers, b.arrangement, b.wrap, b.ribbon, b.background, b.greens, b.words, b.tag, b.line, b.petals, b.legacy?.seed || '', b.id.startsWith('day-') ? b.id : '']);

function queueThumb(img) {
  const b = byId(img.dataset.id);
  const hit = b && thumbs.get(thumbKey(b));
  if (hit) {
    img.src = hit;
    img.classList.remove('thumb-wait');
    return;
  }
  thumbQueue.push(img);
  if (!thumbBusy) pumpThumbs();
}
function pumpThumbs() {
  const img = thumbQueue.shift();
  if (!img) {
    thumbBusy = false;
    return;
  }
  thumbBusy = true;
  idle(async () => {
    try {
      await renderThumb(img);
    } catch (e) {
      console.warn('thumbnail', e);
    }
    pumpThumbs();
  });
}
async function renderThumb(img) {
  const b = byId(img.dataset.id);
  if (!b || !img.isConnected) return;
  const key = thumbKey(b);
  let url = thumbs.get(key);
  if (!url && is3d(b.look)) {
    const m = await load3d();
    if (m) {
      P.thumb ||= new m.Stage3D(document.createElement('canvas'), { interactive: false, still: true, tier: 1 });
      P.thumb.her = S.data.her || '';
      await P.thumb.prepare(b);
      url = P.thumb.picture(b, 208, 260);
    }
  }
  if (!url) {
    const cv = document.createElement('canvas');
    cv.width = 208;
    cv.height = 260;
    paintPlan(cv, plan2d(LOOKS[b.look]?.flat ? b : { ...b, look: 'silk' }, numberOf(S.data, b)), S.data.her || '');
    url = cv.toDataURL('image/jpeg', 0.85);
  }
  thumbs.set(key, url);
  if (img.isConnected) {
    img.src = url;
    img.classList.remove('thumb-wait');
  }
}

// ---------- the bouquet panel ----------
function setupBouquets() {
  $('newBtn').addEventListener('click', openNew);
  $('surpriseBtn').addEventListener('click', () => addBouquet(withMessage(surprise())));
  $('backBtn').addEventListener('click', () => {
    $('bqPanel').dataset.view = 'list';
    clearPreview();
    window.scrollTo(0, 0);
  });
  $('playBtn').addEventListener('click', () => showPreview(true));
  $('fullBtn').addEventListener('click', openFull);
  let resizing = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizing);
    resizing = setTimeout(() => P.flat?.layout(), 120);
  });
  narrow.addEventListener('change', () => {
    if (narrow.matches || !cur()) return;
    $('bqPanel').dataset.view = 'edit';
    showPreview(false);
  });
}

// a fresh bouquet gets a message to start from
function withMessage(b, moods = ['love', 'everyday', 'playful']) {
  const e = randomMessage(b, moods);
  if (e) b.message = { text: e.t, lang: e.lang };
  b.created = localIso();
  return normalize(b);
}

function randomMessage(b, moods = ['love', 'everyday', 'playful', 'thanks', 'missing']) {
  const lib = S.data.library;
  const used = (e) => S.data.bouquets.some((x) => x.id !== b.id && isSame(x.message.text, e.t));
  const lang = b.message?.text ? b.message.lang : '';
  const pools = [
    lib.filter((e) => moods.includes(e.mood) && (!lang || e.lang === lang) && !used(e) && !isSame(e.t, b.message?.text)),
    lib.filter((e) => moods.includes(e.mood) && !isSame(e.t, b.message?.text)),
    lib,
  ];
  const pool = pools.find((p) => p.length) || [];
  return pool[Math.floor(Math.random() * pool.length)];
}

function openNew() {
  const grid = $('presetGrid');
  grid.textContent = '';
  const make = (label, blurb, fn, colors = [], cls = '') => h('button', { type: 'button', class: `preset ${cls}`, onclick: () => { $('newDlg').close(); addBouquet(fn()); } }, [
    h('b', { text: label }),
    colors.length ? h('span', { class: 'dots' }, colors.map((c) => h('i', { style: `background:${c}` }))) : null,
    h('span', { text: blurb }),
  ]);
  grid.append(
    make('Surprise me', 'flowers, look and wrap picked at random', () => withMessage(surprise()), [], 'special'),
    make('Start plain', 'a dozen red roses, then change anything', () => withMessage(newBouquet()), [], 'special'),
  );
  for (const p of PRESETS) {
    const { name, blurb, ...spec } = p;
    const b = newBouquet(spec);
    grid.append(make(name, blurb || `${LOOKS[b.look].label.toLowerCase()} · ${describe(b, { colours: false })}`, () => withMessage(newBouquet(spec)), b.flowers.map((f) => colourOf(f.kind, f.colour).mid), spec.arrangement === 'words' || spec.arrangement === 'letters' ? 'glow' : ''));
  }
  $('newDlg').showModal();
}

// ---------- sending ----------
function openSend() {
  if (cur()?.draft) {
    edit((x) => { delete x.draft; }, { order: true });
    toast('not a draft any more');
  }
  const b = cur();
  if (!b) return;
  const link = `${SITE}/#b=${b.id}`;
  const hi = b.message.lang === 'hi';
  const later = b.openAt && b.openAt > localIso();
  const when = later ? whenText(b.openAt, { time: true }).replace(' · ', ' at ') : '';
  // for a chat message: "Thursday, 24 December at midnight"
  const said = when.replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b/g, cap);
  const warn = [];
  if (S.dirty) warn.push('You have changes that are not published yet. Publish first, or the link will not show her this bouquet.');
  if (later && b.tease === false) warn.push(`It is a secret until ${when}: until then the link just opens her other bouquets.`);
  const w = $('sendWarn');
  w.textContent = '';
  w.hidden = !warn.length;
  for (const t of warn) w.append(h('span', { text: t }), h('br'));
  if (S.dirty && !testVault) w.append(btn('publish now →', () => { $('sendDlg').close(); showTab('publish'); }));
  $('sendInfo').textContent = later ? `It opens ${when}. Before that she sees a sealed envelope${b.tease === false ? ' (or nothing, while it is a secret)' : ' and a countdown'}.` : 'She opens the link, unlocks the page if it asks, and the envelope is waiting.';
  $('sendLink').value = link;
  $('sendText').value = later
    ? (hi ? `Tumhare liye kuch aa raha hai 🌷 ${said} ko khulega.` : `Something is on its way to you 🌷 It opens ${said}.`)
    : (hi ? 'Tumhare liye kuch bheja hai 🌷' : 'I sent you something 🌷');
  $('sendShare').hidden = !navigator.share;
  showLive();
  $('sendDlg').showModal();
}
const sendBody = () => `${$('sendText').value.trim()}\n${$('sendLink').value}`.trim();

// ---------- the message library ----------
const L = { mood: '', lang: '', q: '', shown: 60 };
const PK = { mood: '', lang: '', q: '', shown: 60 };

function usedCount(e) {
  return S.data.bouquets.filter((b) => isSame(b.message.text, e.t)).length;
}

function filtered(f) {
  const q = f.q.trim().toLowerCase();
  return S.data.library.filter((e) => (!f.mood || e.mood === f.mood) && (!f.lang || e.lang === f.lang) && (!q || e.t.toLowerCase().includes(q)));
}

function libTools(box, f, redraw) {
  box.textContent = '';
  const count = (m) => S.data.library.filter((e) => (!m || e.mood === m) && (!f.lang || e.lang === f.lang)).length;
  const chips = h('div', { class: 'chips' }, [['', 'all'], ...MOOD_ORDER.map((m) => [m, MOODS[m]])].map(([m, label]) => h('button', {
    type: 'button', 'aria-pressed': String(f.mood === m), onclick: () => { f.mood = m; f.shown = 60; libTools(box, f, redraw); redraw(); },
  }, [label, h('small', { text: count(m) })])));
  const langs = h('div', { class: 'chips' }, [['', 'both languages'], ['en', 'English'], ['hi', 'Hinglish']].map(([v, label]) => h('button', {
    type: 'button', 'aria-pressed': String(f.lang === v), text: label, onclick: () => { f.lang = v; f.shown = 60; libTools(box, f, redraw); redraw(); },
  })));
  const search = h('input', { type: 'search', class: 'lib-search', placeholder: 'search the messages', value: f.q });
  search.addEventListener('input', () => { f.q = search.value; f.shown = 60; redraw(); });
  box.append(chips, langs, search);
}

function setupLibrary() {
  $('libAdd').addEventListener('click', () => {
    const e = { mood: L.mood || 'love', lang: L.lang || 'en', t: '' };
    S.data.library.unshift(e);
    markDirty();
    L.q = '';
    renderLib(e);
  });
}

function renderLib(editing = null) {
  libTools($('libTools'), L, () => drawLib());
  drawLib(editing);
}

function drawLib(editing = null) {
  const list = $('libList');
  list.textContent = '';
  const all = filtered(L);
  const en = S.data.library.filter((e) => e.lang === 'en').length;
  $('libInfo').textContent = `${S.data.library.length} messages, ${en} in English and ${S.data.library.length - en} in Hinglish. Use them in any bouquet, change them, or write your own.`;
  for (const e of all.slice(0, L.shown)) list.append(libItem(e, e === editing));
  if (all.length > L.shown) list.append(h('li', { class: 'lib-more' }, btn(`show ${Math.min(60, all.length - L.shown)} more`, () => { L.shown += 60; drawLib(); })));
  if (!all.length) list.append(h('li', { class: 'bq-empty', text: 'No messages here.' }));
}

function libItem(e, editing) {
  const li = h('li', { class: 'lib-item' });
  let editingNow = false;
  // done writing: an empty message goes away
  const finish = () => {
    if (!editingNow) return;
    editingNow = false;
    if (!e.t.trim()) {
      const i = S.data.library.indexOf(e);
      if (i >= 0) S.data.library.splice(i, 1);
      markDirty();
      li.remove();
      return;
    }
    e.t = e.t.trim();
    draw(false);
  };
  const draw = (edit) => {
    li.textContent = '';
    editingNow = edit;
    const n = usedCount(e);
    let body;
    if (edit) {
      body = h('textarea', { rows: 3, maxlength: 2000, placeholder: 'write it here. {her} becomes her name.' });
      body.value = e.t;
      body.addEventListener('input', () => { e.t = body.value; markDirty(); });
      // leaving the box ends the edit, unless the click went to this message's own controls
      body.addEventListener('blur', (ev) => { if (!(ev.relatedTarget && li.contains(ev.relatedTarget))) finish(); });
      setTimeout(() => body.focus(), 0);
    } else body = h('p', { class: 't', text: e.t });
    const bar = h('div', { class: 'li-bar' }, [
      dropdown(MOOD_ORDER.map((m) => [m, MOODS[m]]), e.mood, (v) => { e.mood = v; markDirty(); }, { 'aria-label': 'mood' }),
      dropdown([['en', 'English'], ['hi', 'Hinglish']], e.lang, (v) => { e.lang = v; markDirty(); }, { 'aria-label': 'language' }),
      n ? h('span', { class: 'used', text: `used ${n === 1 ? 'once' : `${n} times`}` }) : null,
      h('span', { class: 'grow' }),
      edit ? btn('done', finish, 's-btn s-quiet') : btn('edit', () => draw(true), 's-btn s-quiet'),
      cur() ? btn('use it →', () => useMessage(e), 's-btn s-quiet', { title: `put it on "${titleOf(cur())}"` }) : null,
      btn('remove', () => {
        if (e.t.trim() && !confirm('Remove this message from your list? Bouquets that use it keep their words.')) return;
        editingNow = false;
        const i = S.data.library.indexOf(e);
        if (i >= 0) S.data.library.splice(i, 1);
        markDirty();
        li.remove();
      }, 's-btn s-quiet s-danger'),
    ]);
    li.append(body, bar);
  };
  draw(editing);
  return li;
}

function useMessage(e) {
  if (!cur()) return;
  edit((x) => { x.message = { text: e.t, lang: e.lang }; });
  showTab('bouquets');
  toast(`on "${titleOf(cur())}" now`);
}

function openPicker() {
  const b = cur();
  if (!b) return;
  PK.shown = 60;
  const draw = () => {
    const list = $('pickList');
    list.textContent = '';
    const all = filtered(PK);
    for (const e of all.slice(0, PK.shown)) {
      const n = usedCount(e);
      list.append(h('li', {
        class: 'lib-item', tabindex: '0', role: 'button',
        onclick: () => { $('pickDlg').close(); edit((x) => { x.message = { text: e.t, lang: e.lang }; }); },
        onkeydown: (ev) => { if (ev.key === 'Enter') ev.currentTarget.click(); },
      }, [
        h('p', { class: 't', text: fill(e.t, S.data, b, numberOf(S.data, b)) }),
        h('div', { class: 'li-bar' }, [h('i', { class: 'tag', text: MOODS[e.mood] }), h('i', { class: 'tag', text: e.lang === 'hi' ? 'Hinglish' : 'English' }), n ? h('span', { class: 'used', text: `used ${n === 1 ? 'once' : `${n} times`}` }) : null]),
      ]));
    }
    if (all.length > PK.shown) list.append(h('li', { class: 'lib-more' }, btn('show more', () => { PK.shown += 60; draw(); })));
    if (!all.length) list.append(h('li', { class: 'bq-empty', text: 'No messages here.' }));
  };
  libTools($('pickTools'), PK, draw);
  draw();
  $('pickDlg').showModal();
}

// ---------- dialogs ----------
function setupDialogs() {
  for (const d of document.querySelectorAll('.s-dialog')) {
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // a click outside
    for (const c of d.querySelectorAll('[data-close]')) c.addEventListener('click', () => d.close());
  }
  $('sendCopy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(sendBody());
      toast('copied: paste it to her');
    } catch {
      $('sendLink').select();
      toast('select and copy the link');
    }
  });
  $('sendWa').addEventListener('click', () => window.open(`https://wa.me/?text=${encodeURIComponent(sendBody())}`, '_blank', 'noopener'));
  $('sendShare').addEventListener('click', async () => {
    try {
      await navigator.share({ text: $('sendText').value.trim(), url: $('sendLink').value });
    } catch { /* closed */ }
  });
}

// ---------- settings ----------
function setupSettings() {
  $('setHer').addEventListener('input', (e) => { S.data.her = e.target.value; markDirty(); });
  $('setFrom').addEventListener('input', (e) => { S.data.from = e.target.value; markDirty(); });
  $('setQ').addEventListener('input', (e) => { S.meta.question = e.target.value; markDirty(); });
  $('setHint').addEventListener('input', (e) => { S.meta.hint = e.target.value; markDirty(); });
  $('setType').addEventListener('change', (e) => { S.meta.answerType = e.target.value; setAnswerInputs(); markDirty(); });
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
  $('setQ').value = S.meta.question;
  $('setHint').value = S.meta.hint;
  $('setType').value = S.meta.answerType;
  setAnswerInputs();
}

// ---------- saving ----------
function updatePubStatus() {
  const el = $('pubStatus');
  if (!el || !S.data) return;
  if (!S.dirty) { el.textContent = 'Nothing waiting to be saved.'; return; }
  const was = new Map(S.original.bouquets.map((b) => [b.id, JSON.stringify(b)]));
  const now = new Set(S.data.bouquets.map((b) => b.id));
  const added = S.data.bouquets.filter((b) => !was.has(b.id)).length;
  const changed = S.data.bouquets.filter((b) => was.has(b.id) && was.get(b.id) !== JSON.stringify(b)).length;
  const gone = [...was.keys()].filter((id) => !now.has(id)).length;
  const parts = [added && `${added} new bouquet${added === 1 ? '' : 's'}`, changed && `${changed} changed`, gone && `${gone} deleted`].filter(Boolean);
  el.textContent = `Waiting to be saved: ${parts.length ? parts.join(', ') : 'changes to messages or settings'}.`;
}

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
  if (testVault) {
    $('saveLocal').disabled = true;
    $('publishGh').disabled = true;
    msg('This is the test vault: saving and publishing are switched off.');
  }
}

async function buildVault() {
  const data = clone(S.data);
  data.rev = (S.original.rev || 0) + 1;
  data.library = mergeLibrary(data.library);
  const it = S.vault.kdf.iterations;
  const over = { question: S.meta.question.trim() || S.vault.question, hint: S.meta.hint.trim(), answerType: S.meta.answerType };
  const answers = ['setA1', 'setA2', 'setA3'].map((id) => $(id).value.trim()).filter((a) => normalizeAnswer(a));
  if (over.answerType !== (S.vault.answerType || 'text') && !answers.length) {
    throw new Error('You changed the kind of answer. Type the new answer in settings as well.');
  }
  const pass = $('setPass').value, pass2 = $('setPass2').value;
  // Never let the page go out with a lock that is weaker than it looks.
  const n = normalizeAnswer;
  const opensHerLock = async (s) => !!n(s) && (answers.length ? answers.some((a) => n(a) === n(s)) : !!(await unlock(S.vault, s)));
  if (!answers.length) {
    for (const t of ['flowers', 'test']) { // the setup answers of tools/seal.mjs and testing
      if (await unlock(S.vault, t)) throw new Error(`Her answer is still the temporary one ("${t}"). Type her real answer in settings, in the answer box under the question.`);
    }
  }
  if (await opensHerLock(over.hint)) throw new Error('The hint is shown to anyone after two wrong tries, so it can\'t be the answer itself. Change the hint in settings.');
  if (await opensHerLock(over.question)) throw new Error('The question can\'t be the answer itself. Change the question in settings.');
  if (over.question !== S.vault.question && !answers.length
    && !confirm('You changed the question but did not type a new answer, so the old answer still opens the page. Save anyway?')) {
    throw new Error('Not saved. Type her answer in settings, under the question.');
  }
  if (!S.vault.authorLocks?.length && !pass
    && !confirm('You have not chosen a studio passphrase, so her answer also opens this studio, where she could see bouquets before their day. Save anyway?')) {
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
  const cur0 = await fetch(`${api}?ref=${encodeURIComponent(branch)}`, { headers, cache: 'no-store' });
  let sha;
  if (cur0.ok) {
    const j = await cur0.json();
    sha = j.sha;
    if (j.content) {
      let remoteRev = 0;
      try {
        const remote = JSON.parse(new TextDecoder().decode(fromB64(j.content.replace(/\s/g, ''))));
        remoteRev = (await openVault(remote, S.raw)).rev || 0;
      } catch { /* unreadable remote copy: just replace it */ }
      if (remoteRev > (S.original.rev || 0)
        && !confirm('The live page was changed from another device after you opened the studio. Publish anyway and replace those changes?')) {
        throw new Error('Not published. Reload the studio to get the newest version first.');
      }
    }
  } else if (cur0.status !== 404) {
    throw new Error(ghError(cur0.status));
  }
  const body = { message: `bouquets: update (rev ${data.rev})`, content: toB64(new TextEncoder().encode(JSON.stringify(vault) + '\n')), branch };
  if (sha) body.sha = sha;
  const put = await fetch(api, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!put.ok) throw new Error(ghError(put.status));
}

async function save(target) {
  if (testVault) return;
  const b = target === 'local' ? $('saveLocal') : $('publishGh');
  b.disabled = true;
  if (target !== 'local') stopLive();
  msg(target === 'local' ? 'saving…' : 'publishing…');
  try {
    const { vault, data } = await buildVault();
    if (target === 'local') await putLocal(vault);
    else await putGitHub(vault, data);
    S.vault = vault;
    S.data = prepare(data);
    S.original = clone(S.data);
    S.migrated = 0;
    S.meta = { question: vault.question || '', hint: vault.hint || '', answerType: vault.answerType || 'text' };
    for (const id of ['setA1', 'setA2', 'setA3', 'setPass', 'setPass2']) $(id).value = '';
    markClean();
    updateBanner();
    renderList();
    if (target === 'local') {
      msg('Saved to data/vault.json on this laptop. Upload it when you are ready.', 'ok');
      toast('saved');
    } else {
      msg('');
      toast('published');
      watchLive(vault);
    }
  } catch (e) {
    msg(e.message || String(e), 'err');
  } finally {
    b.disabled = false;
  }
}

// ---------- after publishing: is it on her page yet? ----------
// GitHub needs about a minute to put a new vault on the site. Ask the site for
// it the way her page does, until it is the one just published.
const LIVE = { state: '', since: 0, token: 0, clock: 0 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

async function watchLive(vault, limit = 6 * 60000) {
  const token = ++LIVE.token;
  LIVE.since = Date.now();
  setLive('wait');
  await sleep(8000); // never live this soon
  while (token === LIVE.token) {
    try {
      const res = await fetch(`${SITE}/data/vault.json`, { cache: 'no-cache' });
      if (res.ok) {
        const live = await res.json();
        if (token !== LIVE.token) return;
        if (live.iv === vault.iv && live.data === vault.data) return setLive('live');
      }
    } catch { /* no signal for a moment: ask again */ }
    if (Date.now() - LIVE.since > limit) return setLive('slow');
    await sleep(5000);
  }
}

function stopLive() {
  LIVE.token++;
  setLive('');
}

function setLive(state) {
  LIVE.state = state;
  clearInterval(LIVE.clock);
  if (state === 'wait') LIVE.clock = setInterval(tickLive, 1000);
  showLive();
  if (state === 'live') toast('live now: she can see it ✿', 5000);
}

const LIVE_TEXT = {
  wait: ['Published ✓ Putting it on her page… ', ' (usually about a minute)'],
  live: ['✓ Live now. She sees it when she opens the page, or as soon as she comes back to it.'],
  slow: ['Published ✓ GitHub is slower than usual: it will be on her page in a few minutes.'],
};

function showLive() {
  const parts = LIVE_TEXT[LIVE.state];
  const box = $('liveMsg');
  box.hidden = !parts;
  box.className = `s-msg live-msg ${LIVE.state === 'slow' ? '' : 'ok'}`;
  box.textContent = '';
  // the send box: only when nothing new is waiting to be published
  const send = $('sendLive');
  send.hidden = !parts || S.dirty;
  send.className = `send-live live-${LIVE.state}`;
  send.textContent = '';
  if (!parts) return;
  const line = (el, extra = '') => {
    if (LIVE.state === 'wait') el.append(h('i', { class: 'live-dot', 'aria-hidden': 'true' }));
    el.append(parts[0]);
    if (LIVE.state === 'wait') el.append(h('span', { class: 'live-clock', 'aria-hidden': 'true', text: mmss(Date.now() - LIVE.since) }), parts[1]);
    if (extra) el.append(h('br'), extra);
  };
  line(box);
  line(send, LIVE.state === 'wait' ? 'Send it once this says live.' : '');
}

function tickLive() {
  const t = mmss(Date.now() - LIVE.since);
  for (const el of document.querySelectorAll('.live-clock')) el.textContent = t;
}

function downloadBackup() {
  const payload = { kind: 'flowers-backup', v: 2, exported: new Date().toISOString(), question: S.meta.question, hint: S.meta.hint, answerType: S.meta.answerType, data: S.data };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `flowers-backup-${localIso().slice(0, 10)}.json` });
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
    if (!Array.isArray(data.bouquets) && !Array.isArray(data.notes)) throw new Error('That file is not a backup of this page.');
    if (!confirm('Replace everything in the studio with this backup? Nothing changes for her until you save or publish.')) return;
    S.data = prepare(data);
    if (typeof j.question === 'string') S.meta = { question: j.question, hint: j.hint || '', answerType: j.answerType || 'text' };
    markDirty();
    renderList();
    const first = sorted()[0];
    if (first) select(first.id, { view: 'list' });
    updateBanner();
    msg('Backup loaded. Save or publish to make it live.', 'ok');
  } catch (err) {
    msg(err.message || String(err), 'err');
  }
}

// for checking things by hand on this computer
if (isLocal) window.__studio = { S, P, select, edit, cur, watchLive, stopLive, LIVE };

boot();
