// Her page. Unlock once per device, then the bouquets he sends: a sealed
// envelope, the bouquet opening in 3D (or in code-text or silk threads), his
// card, and every bouquet so far.

import { unlock, openVault, toB64, fromB64 } from './vault.js';
import { makeRng } from './rng.js';
import { SPECIES } from './species.js';
import { resolvePal } from './arrange.js';
import { paintScene, fitView } from './paint.js';
import { Atmos } from './atmos.js';
import { prepareHead, hex, mixc } from './flora.js';
import { FlatStage, paintPlan } from './flat.js';
import { upgrade, openBouquets, sealedBouquets, msToNextOpening, numberOf, whenOf, whenText, shortWhen, titleOf, meaningOf, fill, signOf, plan2d, isOpen } from './gifts.js';
import { is3d, LOOKS, ARRANGEMENTS, describe, localIso, words } from '../bouquet/catalog.js';
import { MusicBox } from '../bouquet/music.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const wideQuery = matchMedia('(min-aspect-ratio: 1/1) and (min-width: 720px)');
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const query = new URLSearchParams(location.search);

// A test vault, only on this computer: ?vault=lab/test-vault.json (its key and
// what was seen are kept apart from the real ones).
const testVault = isLocal && /^lab\/[\w.-]+\.json$/.test(query.get('vault') || '') ? query.get('vault') : '';
const sfx = testVault ? '.test' : '';
const KEY = `garden.key${sfx}`;
const SEEN = `garden.seen${sfx}`;
const AUTHOR = 'garden.author';
const MUTE = 'garden.mute';
const HINTED = 'garden.hinted';
const HINTED_WORDS = 'garden.hinted.words';
const PREVIEW = 'garden.preview';

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};
const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 300));
const canPreview = () => isLocal || store.get(AUTHOR) === '1';

const state = { vault: null, raw: null, data: null, gift: null, mode: '', preview: false, screen: '', openCount: 0 };
const music = new MusicBox();
let atmos;

// ---------- one loop for the quiet screens ----------
const tasks = new Set();
let lastT = performance.now();
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (!reduced && !document.body.classList.contains('in3d')) atmos.frame(dt, now / 1000);
  for (const fn of tasks) fn(now, dt);
}

// ---------- screens ----------
const SCREENS = ['lock', 'wait', 'gift', 'gallery', 'oops'];
function showScreen(id) {
  for (const s of SCREENS) {
    const el = $(s);
    if (s === id) {
      el.hidden = false;
      el.classList.remove('enter');
      void el.offsetWidth;
      el.classList.add('enter');
    } else el.hidden = true;
  }
  if (id !== 'gift') {
    leaveGift();
    document.body.classList.remove('in3d');
    delete document.body.dataset.look;
  } else document.body.classList.toggle('in3d', state.mode === '3d');
  if (id !== 'gallery') leaveGallery();
  if (id !== 'lock' && id !== 'wait') bud.stop();
  if (id !== 'wait') clearInterval(waitTimer);
  document.body.classList.remove('booting');
  state.screen = id;
  window.scrollTo(0, 0);
}

function quietRoom() {
  atmos.setMode({ style: 'glyph', golden: false });
  if (reduced) atmos.frame(0, 0);
}

// ---------- boot ----------
async function boot() {
  atmos = new Atmos($('atmos'));
  quietRoom();
  requestAnimationFrame(tick);
  if ('serviceWorker' in navigator && !isLocal) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (query.has('preview') && canPreview()) return bootPreview();

  try {
    // no-cache: always asks the site, but an unchanged vault costs nothing
    const res = await fetch(testVault || 'data/vault.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`vault ${res.status}`);
    state.vault = await res.json();
    freshAt = Date.now();
  } catch {
    showOops();
    return;
  }
  idle(() => load3d()); // fetch the 3D engine while she reads or types
  const saved = store.get(KEY);
  if (saved) {
    try {
      const raw = fromB64(saved);
      state.data = await openVault(state.vault, raw);
      state.raw = raw;
    } catch {
      store.del(KEY);
    }
  }
  if (state.data) enter();
  else showLock();
}

// ---------- the secret question ----------
const NOPE = ['not quite. try again?', 'hmm, not that one.', 'close. think of us.', 'almost. slowly this time.'];
function showLock() {
  const v = state.vault;
  const input = $('lockA');
  $('lockQ').textContent = v.question || 'What is our word?';
  if (v.answerType === 'date') { input.type = 'date'; input.placeholder = ''; }
  showScreen('lock');
  bud.start($('bud'));
  setTimeout(() => input.focus({ preventScroll: true }), 400);
  let fails = 0, busy = false;
  const lock = $('lock');
  $('lockForm').onsubmit = async (e) => {
    e.preventDefault();
    if (busy || !input.value.trim()) return;
    busy = true;
    lock.classList.add('busy');
    $('lockMsg').textContent = '';
    const v = state.vault; // the newest one, if it changed while the lock was open
    const raw = await unlock(v, input.value);
    lock.classList.remove('busy');
    if (raw) {
      store.set(KEY, toB64(raw));
      state.data = await openVault(v, raw);
      state.raw = raw;
      state.vault = v;
      $('lockMsg').textContent = 'there you are.';
      input.blur();
      setTimeout(enter, 900);
      return;
    }
    fails++;
    $('lockMsg').textContent = NOPE[(fails - 1) % NOPE.length];
    lock.classList.remove('shake');
    void lock.offsetWidth;
    lock.classList.add('shake');
    if (fails >= 2 && v.hint) { $('lockHint').textContent = v.hint; $('lockHint').hidden = false; }
    busy = false;
  };
}

// ---------- where to go ----------
// The vault's data, ready for her screen: upgraded, and his drafts left out.
function forHer(d) {
  d = upgrade(d);
  d.bouquets = d.bouquets.filter((b) => !b.draft);
  return d;
}

function enter() {
  state.data = forHer(state.data);
  // The first version kept no list of what she opened. On her first visit to
  // this one, the days she already had count as opened, except the newest,
  // which comes again in its envelope.
  if (store.get(SEEN) == null) {
    // the moved-over days keep their day-… names, even when he changes them
    const days = openBouquets(state.data).filter((b) => b.id.startsWith('day-'));
    if (days.length) store.set(SEEN, JSON.stringify(days.slice(1).map((b) => b.id)));
  }
  state.openCount = openBouquets(state.data).length;
  scheduleOpenings();
  route();
}

function parseHash() {
  const h = location.hash.slice(1);
  if (h === 'all') return { all: true };
  const m = /^b=([\w-]{3,40})$/.exec(h);
  return m ? { b: m[1] } : {};
}
function go(hash) {
  if (location.hash === hash || (!hash && !location.hash)) route();
  else location.hash = hash;
}
function replaceHash(hash) {
  history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
}
window.addEventListener('hashchange', () => {
  if (state.data && !state.preview) route();
});

function seenSet() {
  try {
    return new Set(JSON.parse(store.get(SEEN) || '[]'));
  } catch {
    return new Set();
  }
}
const isSeen = (id) => seenSet().has(id);
function markSeen(id) {
  if (state.preview) return;
  const s = seenSet();
  s.add(id);
  store.set(SEEN, JSON.stringify([...s].slice(-400)));
}
const unseenOpen = () => openBouquets(state.data).filter((b) => !isSeen(b.id));

// The newest unopened bouquet first comes in its envelope (the oldest of the
// unopened ones, so they open in order); otherwise the newest one.
function route() {
  const data = state.data, now = localIso(), h = parseHash();
  if (h.all) return showGallery();
  if (h.b) {
    const b = data.bouquets.find((x) => x.id === h.b);
    if (b && isOpen(b, now)) return openGift(b, { envelope: !isSeen(b.id) });
    if (b && b.tease !== false) return showWait(b);
  }
  const unseen = unseenOpen();
  const open = openBouquets(data, now);
  if (unseen.length) {
    const b = unseen[unseen.length - 1];
    replaceHash(`#b=${b.id}`);
    return openGift(b, { envelope: true });
  }
  if (open[0]) {
    replaceHash(`#b=${open[0].id}`);
    return openGift(open[0], { envelope: false });
  }
  const next = sealedBouquets(data, now)[0];
  if (next) return showWait(next);
  showEmpty();
}

// a sealed bouquet opens while the page is open
let openingTimer = 0;
function scheduleOpenings() {
  clearTimeout(openingTimer);
  if (!state.data || state.preview) return;
  const ms = msToNextOpening(state.data);
  if (ms >= 0) openingTimer = setTimeout(checkOpenings, Math.min(ms, 2147000000));
}
function checkOpenings() {
  scheduleOpenings();
  if (!state.data || state.preview) return;
  const count = openBouquets(state.data).length;
  if (count <= state.openCount) return;
  state.openCount = count;
  updateAllDot();
  if (state.screen === 'wait' || state.screen === 'oops') return route();
  if (state.screen === 'gallery') return showGallery();
  const fresh = unseenOpen().filter((b) => b.id !== state.gift?.id);
  if (state.screen === 'gift' && fresh.length) toast('a new bouquet just bloomed ✿', () => go(`#b=${fresh[fresh.length - 1].id}`));
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  checkOpenings();
  refresh({ back: true });
});

// ---------- what he published while this page was open ----------
// The page can sit open on her phone for days. Whenever she comes back to it,
// and every minute while she looks at it, it asks the site for the vault
// again (the browser downloads it only when it changed), so a new bouquet or
// a changed note shows up without a reload.
const AGAIN = 60000;
let freshAt = 0, freshBusy = false;
// the fields that change only the card, not the bouquet itself
const CARD_ONLY = ['title', 'message', 'sign', 'songUrl', 'music', 'openAt', 'tease', 'created', 'seen'];
const looksOf = (b) => JSON.stringify(Object.keys(b).filter((k) => !CARD_ONLY.includes(k)).sort().map((k) => [k, b[k]]));

async function refresh({ back = false } = {}) {
  if (!state.vault || state.preview || freshBusy || opening || Date.now() - freshAt < 5000) return;
  freshBusy = true;
  freshAt = Date.now();
  try {
    const res = await fetch(testVault || 'data/vault.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const vault = await res.json();
    if (vault.iv === state.vault.iv && vault.data === state.vault.data) return;
    if (!state.data || !state.raw) {
      // still at the lock: the newest question, and the newest locks for her answer
      state.vault = vault;
      if (state.screen === 'lock') $('lockQ').textContent = vault.question || 'What is our word?';
      return;
    }
    const data = forHer(await openVault(vault, state.raw));
    state.vault = vault;
    applyFresh(data, back);
  } catch (e) {
    console.warn('checking for new bouquets', e); // no signal, or a new key: the next visit sorts it out
  } finally {
    freshBusy = false;
  }
}

function applyFresh(data, back) {
  const now = localIso();
  const before = new Set(openBouquets(state.data, now).map((b) => b.id));
  state.data = data;
  state.openCount = openBouquets(data, now).length;
  scheduleOpenings();
  // a bouquet that just arrived (the oldest first, like route(), so they open in order)
  const fresh = unseenOpen().filter((b) => !before.has(b.id)).pop();
  // she was away and came back to something new: it waits in its envelope
  if (fresh && back) return go(`#b=${fresh.id}`);
  if (state.screen === 'gift' && state.gift) {
    const was = state.gift, b = data.bouquets.find((x) => x.id === was.id);
    if (!b || !isOpen(b, now)) return route(); // taken back, or moved to another day
    if (looksOf(b) !== looksOf(was)) openGift(b, { envelope: $('gift').classList.contains('env-on') });
    else if (JSON.stringify(b) !== JSON.stringify(was)) renewCard(b);
    else setNext(b);
  } else if (state.screen === 'gallery') {
    showGallery();
  } else if (state.screen === 'wait' || state.screen === 'oops') {
    route();
  }
  updateAllDot();
  if (fresh && state.gift?.id !== fresh.id) toast('a new bouquet just bloomed ✿', () => go(`#b=${fresh.id}`));
}

// The same bouquet with new words: the card writes itself again.
function renewCard(b) {
  state.gift = b;
  fillCard(b, numberOf(state.data, b));
  $('when').textContent = whenText(whenOf(b));
  $('sound').hidden = !b.music;
  if (!b.music && music.playing) {
    music.stop();
    setSoundUi(false);
  }
  document.title = `${titleOf(b).toLowerCase()} · flowers`;
  if (cardShown) {
    noteShown = false;
    revealNote();
  }
  // a longer or shorter note moves the card: frame the bouquet again
  cardDirty = true;
  if (state.mode === '3d') stage3d?.reframe();
  else layoutFlat();
}

const comeBack = () => { if (!document.hidden) refresh({ back: true }); };
window.addEventListener('focus', comeBack);
window.addEventListener('online', comeBack);
window.addEventListener('pageshow', (e) => { if (e.persisted) comeBack(); });
setInterval(() => { if (!document.hidden) refresh(); }, AGAIN);

// ---------- one bouquet ----------
let openToken = 0;
let flat = null, stage3d = null, threeMod = null, no3d = false;
let cardOpen = true, cardShown = false, cardBox = null, cardDirty = true;
let noteText = '', noteShown = false;

function load3d() {
  if (!threeMod) {
    threeMod = import('../bouquet/stage.js').catch((e) => {
      console.warn('3D engine', e);
      no3d = true;
      return null;
    });
  }
  return threeMod;
}
async function get3d() {
  if (no3d) return null;
  const m = await load3d();
  if (!m || !m.canDo3D()) {
    no3d = true;
    return null;
  }
  if (!stage3d) {
    try {
      $('gl').hidden = false;
      stage3d = new m.Stage3D($('gl'), {
        frame: frame3d,
        onCard: showCard,
        onTouch: () => { $('hint').hidden = true; },
        onLost: () => {
          // the phone took the graphics away: carry on in the flat looks
          no3d = true;
          stage3d = null;
          if (state.gift && state.screen === 'gift') openGift(state.gift, { envelope: false });
        },
      });
    } catch (e) {
      console.warn('3D stage', e);
      no3d = true;
      return null;
    }
  }
  return stage3d;
}

async function openGift(b, { envelope = false } = {}) {
  const token = ++openToken;
  const data = state.data;
  stage3d?.stop();
  flat?.stop();
  music.stop();
  state.gift = b;
  const n = numberOf(data, b);
  let mode = is3d(b.look) && !no3d ? '3d' : 'flat';
  let S = null;
  if (mode === '3d') {
    S = await get3d();
    if (token !== openToken) return;
    if (!S) mode = 'flat';
  }
  state.mode = mode;
  // a 3D look that can't run on this phone is drawn in silk instead (letters in letters)
  const flatB = LOOKS[b.look]?.flat ? b : { ...b, look: b.arrangement === 'letters' ? 'code' : 'silk' };
  const light = b.arrangement === 'words' || b.arrangement === 'letters';
  document.body.dataset.look = mode === '3d' ? (light ? 'glow' : b.look) : flatB.look;

  fillCard(b, n);
  cardShown = false;
  cardOpen = true;
  noteShown = false;
  $('card').classList.remove('on', 'folded');
  $('card').querySelector('.card-scroll').scrollTop = 0;
  $('unfold').hidden = true;
  $('hint').hidden = true;
  $('bar').classList.toggle('on', !envelope);
  $('toAll').hidden = state.preview;
  $('sound').hidden = !b.music;
  setSoundUi(false);
  $('when').textContent = whenText(whenOf(b));
  $('gl').hidden = mode !== '3d';
  $('flat').hidden = mode !== 'flat';
  $('sealed').hidden = true;
  $('sealed').classList.remove('open');
  $('gift').classList.toggle('env-on', envelope);
  opening = false;
  updateAllDot();
  showScreen('gift');
  document.title = `${titleOf(b).toLowerCase()} · flowers`;
  cardDirty = true;
  if (envelope) showEnvelope(b);
  else markSeen(b.id);

  if (mode === '3d') {
    S.her = data.her || '';
    await S.show(b, { play: true, hold: envelope });
  } else {
    const plan = plan2d(flatB, n);
    if (!flat) flat = new FlatStage($('flat'), { onProgress: (p) => { if (p >= 0.58) showCard(); } });
    flat.her = data.her || '';
    const pal = resolvePal(SPECIES[plan.species], plan.paletteIndex);
    atmos.setMode({ style: plan.style, golden: plan.golden, tint: plan.style === 'silk' ? mixc(pal.tip || hex('#ffcf94'), hex('#ffcf94'), 0.55) : null });
    if (reduced) atmos.frame(0, 0);
    layoutFlat();
    flat.show(plan, { play: true, hold: envelope });
  }
}

function leaveGift() {
  stage3d?.stop();
  flat?.stop();
  music.stop();
  $('sealed').hidden = true;
}

function fillCard(b, n) {
  const data = state.data;
  $('cardTitle').textContent = titleOf(b);
  const sub = $('cardSub');
  sub.hidden = !b.title;
  sub.textContent = b.title ? describe(b) : '';
  $('meaning').textContent = meaningOf(b);
  noteText = fill(b.message.text, data, b, n);
  $('note').textContent = '';
  $('note').lang = b.message.lang === 'hi' ? 'hi-Latn' : 'en';
  const s = signOf(b, data);
  $('sign').textContent = s ? `— ${s}` : '';
  $('sign').classList.remove('on');
  const song = $('song');
  song.hidden = !b.songUrl;
  song.href = b.songUrl || '#';
  setNext(b);
}
function setNext(b) {
  const next = state.preview ? null : unseenOpen().filter((x) => x.id !== b.id).pop();
  $('nextOne').hidden = !next;
  $('nextOne').dataset.id = next?.id || '';
}

function showCard() {
  if (cardShown || !state.gift) return;
  cardShown = true;
  $('card').classList.add('on');
  $('bar').classList.add('on');
  revealNote();
  // how to play with it, once (written words and letters have their own: touch them)
  const arr = state.gift.arrangement, light = arr === 'words' || arr === 'letters', key = light ? HINTED_WORDS : HINTED;
  if (state.mode === '3d' && !store.get(key)) {
    store.set(key, '1');
    const h = $('hint');
    h.textContent = arr === 'words' ? 'touch the light · drag to look around' : light ? 'touch the flowers · drag to look around' : 'drag to turn it · pinch to come closer';
    h.hidden = false;
    setTimeout(() => { h.hidden = true; }, 5200);
  }
}

function revealNote() {
  if (noteShown) return;
  noteShown = true;
  const el = $('note');
  el.textContent = '';
  const parts = noteText.split(/(\s+)/).filter(Boolean);
  const count = parts.filter((p) => !/^\s+$/.test(p)).length;
  const step = reduced ? 0 : Math.min(75, 5200 / Math.max(1, count));
  let i = 0;
  for (const part of parts) {
    if (/^\s+$/.test(part)) {
      el.append(document.createTextNode(part));
      continue;
    }
    const w = document.createElement('span');
    w.className = 'w';
    w.textContent = part;
    w.style.animationDelay = `${i * step}ms`;
    el.append(w);
    i++;
  }
  setTimeout(() => $('sign').classList.add('on'), reduced ? 0 : i * step + 700);
}

// The bouquet's part of the screen: below the bar, beside or above the card.
function measureCard() {
  const el = $('card');
  cardBox = { wide: wideQuery.matches, left: el.offsetLeft, top: el.offsetTop };
  cardDirty = false;
}
const barSpace = () => ($('bar').offsetHeight || 46) + 6;

function frame3d(shown, w, h) {
  const base = { top: Math.min(0.16, Math.max(0.05, barSpace() / h)), bottom: 0.05, left: 0.04, right: 0.04 };
  if (!shown || !cardOpen || state.screen !== 'gift') return base;
  if (cardDirty || !cardBox) measureCard();
  if (cardBox.wide) return { ...base, right: Math.min(0.62, Math.max(0.04, (w - cardBox.left + 14) / w)) };
  return { ...base, bottom: Math.min(0.64, Math.max(0.05, (h - cardBox.top + 10) / h)) };
}

function layoutFlat() {
  if (cardDirty || !cardBox) measureCard();
  const W = innerWidth, H = innerHeight, top = barSpace();
  let w = W, h = H - top;
  if (cardOpen) {
    if (cardBox.wide) w = Math.max(240, cardBox.left - 12);
    else h = Math.max(240, cardBox.top - top - 6);
  }
  Object.assign($('flat').style, { left: '0px', top: `${top}px`, width: `${w}px`, height: `${h}px` });
  flat?.layout();
}

function setCardOpen(open) {
  cardOpen = open;
  $('card').classList.toggle('folded', !open);
  $('unfold').hidden = open;
  if (state.mode === '3d') stage3d?.reframe();
  else layoutFlat();
}

let resizeTimer = 0;
window.addEventListener('resize', () => {
  cardDirty = true;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    atmos.resize();
    if (reduced) atmos.frame(0, 0);
    if (state.screen === 'gift' && state.mode === 'flat') layoutFlat();
  }, 160);
});

// ---------- the envelope ----------
let opening = false;
function showEnvelope(b) {
  const s = $('sealed');
  $('envWhen').textContent = whenText(whenOf(b));
  $('envFor').textContent = `for ${state.data.her || 'you'}`;
  s.classList.remove('open');
  s.hidden = false;
  setTimeout(() => $('envelope').focus({ preventScroll: true }), 350);
}

function openEnvelope() {
  const b = state.gift;
  if (!b || opening) return;
  opening = true;
  const sound = b.music && store.get(MUTE) !== '1';
  if (sound) music.unlock(); // inside the tap, so phones allow the sound
  markSeen(b.id);
  updateAllDot();
  const s = $('sealed');
  if (reduced) {
    s.hidden = true;
    opening = false;
    startGift(sound);
    return;
  }
  s.classList.add('open');
  setTimeout(() => startGift(sound), 760);
  setTimeout(() => {
    if (state.gift !== b) return;
    s.hidden = true;
    s.classList.remove('open');
    opening = false;
  }, 1950);
}

function startGift(sound) {
  const b = state.gift;
  if (!b) return;
  $('gift').classList.remove('env-on');
  if (state.mode === '3d') stage3d?.start();
  else flat?.start();
  if (sound) {
    music.play(b.music);
    setSoundUi(true);
  }
}

function setSoundUi(on) {
  $('sound').setAttribute('aria-pressed', on ? 'true' : 'false');
}

// ---------- the card's buttons ----------
$('envelope').addEventListener('click', openEnvelope);
$('fold').addEventListener('click', () => setCardOpen(false));
$('unfold').addEventListener('click', () => setCardOpen(true));
$('toAll').addEventListener('click', () => go('#all'));
$('nextOne').addEventListener('click', (e) => { if (e.currentTarget.dataset.id) go(`#b=${e.currentTarget.dataset.id}`); });
$('waitAll').addEventListener('click', () => go('#all'));
$('galBack').addEventListener('click', () => go(state.gift && isOpen(state.gift) ? `#b=${state.gift.id}` : ''));
$('again').addEventListener('click', () => {
  if (!state.gift) return;
  cardShown = false;
  noteShown = false;
  $('card').classList.remove('on', 'folded');
  cardOpen = true;
  $('unfold').hidden = true;
  $('note').textContent = '';
  $('sign').classList.remove('on');
  if (state.mode === '3d') stage3d?.replay();
  else {
    layoutFlat();
    flat?.replay();
  }
});
$('sound').addEventListener('click', () => {
  const b = state.gift;
  if (!b?.music) return;
  if (music.playing) {
    music.stop();
    store.set(MUTE, '1');
    setSoundUi(false);
  } else {
    store.del(MUTE);
    music.unlock();
    music.play(b.music);
    setSoundUi(true);
  }
});
$('wall').addEventListener('click', () => saveWallpaper());
$('keep').addEventListener('click', () => keepCard());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.screen === 'gallery') $('galBack').click();
});

function updateAllDot() {
  if (!state.data) return;
  $('allDot').hidden = state.preview || !unseenOpen().some((b) => b.id !== state.gift?.id);
}

let toastTimer = 0;
function toast(text, onClick) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  t.onclick = () => { t.hidden = true; onClick?.(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 9000);
}

// ---------- saving pictures ----------
const fileDate = (b) => whenOf(b).slice(0, 10);

async function shareImage(url, name) {
  const blob = await (await fetch(url)).blob();
  const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
  if (coarse && navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file] });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// the flat looks' canvases, fitted into a w x h picture on velvet
function flatPicture(W, H, pad = 0.08) {
  flat.complete();
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0b0807';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.3, -60, 0, W * 0.3, -60, H);
  glow.addColorStop(0, 'rgba(255,207,148,0.12)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const layers = flat.layers(), ref = layers[0];
  if (!ref?.width) return cv;
  const aw = W * (1 - 2 * pad), ah = H * (1 - 2 * pad);
  const k = Math.min(aw / ref.width, ah / ref.height);
  const dw = ref.width * k, dh = ref.height * k;
  for (const l of layers) ctx.drawImage(l, (W - dw) / 2, (H - dh) / 2, dw, dh);
  return cv;
}

async function saveWallpaper() {
  const b = state.gift;
  if (!b) return;
  const btn = $('wall');
  btn.disabled = true;
  try {
    let url = null;
    if (state.mode === '3d' && stage3d) url = stage3d.capture(1080, 1920, { margins: { top: 0.15, bottom: 0.12, left: 0.07, right: 0.07 }, quality: 0.93 });
    else if (flat) url = flatPicture(1080, 1920, 0.1).toDataURL('image/jpeg', 0.93);
    if (url) await shareImage(url, `bouquet-${fileDate(b)}.jpg`);
  } catch (e) {
    if (e?.name !== 'AbortError') console.warn('wallpaper', e);
  } finally {
    btn.disabled = false;
  }
}

function wrapLines(ctx, text, maxW) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test;
    }
    out.push(line);
  }
  return out;
}

// A postcard: the bouquet on top, his words below, in the look's colours.
async function keepCard() {
  const b = state.gift;
  if (!b) return;
  const btn = $('keep');
  btn.disabled = true;
  try {
    const look = document.body.dataset.look || 'real';
    const comic = look === 'comic' || look === 'cartoon';
    const hand = comic ? 'Kalam' : 'Caveat';
    await Promise.all([
      document.fonts.load(`46px ${hand}`), document.fonts.load(`600 42px ${hand}`), document.fonts.load('700 42px Kalam'),
      document.fonts.load('italic 500 54px "Cormorant Garamond"'), document.fonts.load('22px "JetBrains Mono"'),
    ]).catch(() => {});
    const W = 1080, H = 1350, PH = 800;
    const cs = getComputedStyle(document.body);
    const v = (k, d) => cs.getPropertyValue(k).trim() || d;
    const light = ['cartoon', 'comic', 'watercolor', 'ink'].includes(look) && state.mode === '3d';
    const paper = light ? v('--card-bg', '#fbf6ec') : look === 'glass' && state.mode === '3d' ? '#0d1026' : '#0b0807';
    const ink = light ? v('--card-ink', '#2b2420') : '#f3e9dc';
    const dim = light ? v('--card-dim', '#7d7068') : '#8f8279';
    const accent = state.mode === '3d' ? v('--card-accent', '#f0a8b6') : '#f0a8b6';

    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, W, H);
    if (state.mode === '3d' && stage3d) {
      const url = stage3d.capture(W, PH, { margins: { top: 0.07, bottom: 0.04, left: 0.08, right: 0.08 }, quality: 0.95 });
      const img = new Image();
      img.src = url;
      await img.decode();
      ctx.drawImage(img, 0, 0, W, PH);
    } else if (flat) ctx.drawImage(flatPicture(W, PH, 0.05), 0, 0);
    const fade = ctx.createLinearGradient(0, PH - 140, 0, PH);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, paper);
    ctx.fillStyle = fade;
    ctx.fillRect(0, PH - 140, W, 141);

    let y = PH + 34;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = dim;
    ctx.font = '400 22px "JetBrains Mono", monospace';
    ctx.fillText(whenText(whenOf(b)), 90, y);
    y += 62;
    ctx.fillStyle = ink;
    let ts = 52;
    let titleLines;
    do {
      ctx.font = comic ? `700 ${ts - 6}px Kalam, cursive` : `italic 500 ${ts}px "Cormorant Garamond", Georgia, serif`;
      titleLines = wrapLines(ctx, titleOf(b), W - 180);
      if (titleLines.length <= 2) break;
      ts -= 4;
    } while (ts > 34);
    for (const line of titleLines.slice(0, 2)) { ctx.fillText(line, 90, y); y += ts * 1.08; }
    y += 2;
    ctx.fillStyle = accent;
    ctx.font = '400 20px "JetBrains Mono", monospace';
    ctx.fillText(meaningOf(b), 90, y);

    let size = 46, lines;
    const room = H - 130 - (y + 34);
    do {
      ctx.font = `400 ${size}px ${hand}, cursive`;
      lines = wrapLines(ctx, noteText, W - 180);
      if (lines.length * size * 1.22 <= room) break;
      size -= 2;
    } while (size > 24);
    ctx.fillStyle = ink;
    y += 30 + size;
    for (const line of lines) {
      if (y > H - 120) break;
      ctx.fillText(line, 90, y);
      y += size * 1.22;
    }
    const s = signOf(b, state.data);
    if (s) {
      ctx.textAlign = 'right';
      ctx.fillStyle = accent;
      ctx.font = `600 42px ${hand}, cursive`;
      ctx.fillText(`— ${s}`, W - 90, H - 70);
    }
    await shareImage(cv.toDataURL('image/jpeg', 0.93), `card-${fileDate(b)}.jpg`);
  } catch (e) {
    if (e?.name !== 'AbortError') console.warn('postcard', e);
  } finally {
    btn.disabled = false;
  }
}

// ---------- every bouquet so far ----------
let thumbStage = null, thumbObserver = null, thumbBusy = false;
const thumbQueue = [];
const thumbCache = new Map();

function showGallery() {
  const data = state.data, now = localIso();
  const open = openBouquets(data, now);
  const sealed = sealedBouquets(data, now);
  const n = open.length;
  $('galSub').textContent = n === 0 ? 'nothing here yet. soon.' : n === 1 ? 'one bouquet so far. many more coming.' : `${words(n)} bouquets so far, and counting.`;
  const next = $('galNext');
  next.textContent = '';
  if (sealed[0]) {
    next.append('next one ');
    const t = document.createElement('b');
    t.textContent = whenText(sealed[0].openAt, { day: false, time: true });
    next.append(t);
  }
  const tiles = $('tiles');
  tiles.textContent = '';
  thumbObserver?.disconnect();
  thumbQueue.length = 0;
  thumbObserver = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      thumbObserver.unobserve(e.target);
      queueThumb(e.target);
    }
  }, { rootMargin: '300px 0px' });

  for (const b of sealed) {
    const li = document.createElement('li');
    li.className = 'bed';
    li.innerHTML = '<div class="shut"><span class="pic"><span class="mini"></span></span><span class="cap"><span class="d"></span><span class="f">something is coming</span></span></div>';
    li.querySelector('.d').textContent = `opens ${whenText(b.openAt, { day: false, time: true })}`;
    tiles.append(li);
  }
  const seen = seenSet();
  open.forEach((b, i) => {
    const li = document.createElement('li');
    li.className = `bed${i === 0 ? ' latest' : ''}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-label', `${titleOf(b)}, ${whenText(whenOf(b))}`);
    const img = document.createElement('img');
    img.className = 'pic wait';
    img.alt = '';
    img.dataset.id = b.id;
    const cap = document.createElement('span');
    cap.className = 'cap';
    cap.innerHTML = '<span class="d"></span><span class="f"></span><span class="l"></span>';
    cap.querySelector('.d').textContent = shortWhen(whenOf(b));
    cap.querySelector('.f').textContent = titleOf(b);
    cap.querySelector('.l').textContent = (b.arrangement === 'words' || b.arrangement === 'letters' ? ARRANGEMENTS[b.arrangement].label : `${LOOKS[b.look].label} · ${ARRANGEMENTS[b.arrangement].label}`).toLowerCase();
    btn.append(img, cap);
    if (!seen.has(b.id)) {
      const tag = document.createElement('span');
      tag.className = 'new';
      tag.textContent = 'new';
      btn.append(tag);
    }
    btn.addEventListener('click', () => go(`#b=${b.id}`));
    li.append(btn);
    tiles.append(li);
    const hit = thumbCache.get(thumbKey(b));
    if (hit) {
      img.src = hit;
      img.classList.remove('wait');
    } else thumbObserver.observe(img);
  });
  quietRoom();
  showScreen('gallery');
  document.title = 'all your bouquets · flowers';
}

function leaveGallery() {
  thumbObserver?.disconnect();
  thumbQueue.length = 0;
}

const thumbKey = (b) => JSON.stringify([b.id, b.look, b.flowers, b.arrangement, b.wrap, b.ribbon, b.background, b.greens, b.words, b.tag, b.line, b.petals]);

function queueThumb(img) {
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

async function getThumbStage() {
  if (no3d) return null;
  const m = await load3d();
  if (!m || !m.canDo3D()) return null;
  // one for the whole visit: making more would use up the phone's graphics
  if (!thumbStage) thumbStage = new m.Stage3D(document.createElement('canvas'), { interactive: false, still: true, tier: 1 });
  return thumbStage;
}

async function renderThumb(img) {
  const b = state.data.bouquets.find((x) => x.id === img.dataset.id);
  if (!b || !img.isConnected) return;
  const key = thumbKey(b);
  let url = thumbCache.get(key);
  if (!url && is3d(b.look)) {
    const S = await getThumbStage();
    if (S) {
      S.her = state.data.her || '';
      await S.prepare(b);
      if (!img.isConnected) return;
      url = S.picture(b, 360, 450);
    }
  }
  if (!url) {
    const cv = document.createElement('canvas');
    cv.width = 240;
    cv.height = 300;
    paintPlan(cv, plan2d(LOOKS[b.look]?.flat ? b : { ...b, look: 'silk' }, numberOf(state.data, b)), state.data.her || '');
    url = cv.toDataURL('image/jpeg', 0.85);
  }
  thumbCache.set(key, url);
  img.src = url;
  img.classList.remove('wait');
}

// ---------- sealed, empty, oops ----------
let waitTimer = 0;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function showWait(b) {
  $('waitDate').textContent = whenText(b.openAt, { time: true });
  const target = new Date(b.openAt).getTime();
  const paint = () => {
    const ms = target - Date.now();
    if (ms <= 0) {
      clearInterval(waitTimer);
      state.openCount = openBouquets(state.data).length;
      route();
      return;
    }
    const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
    $('waitCount').textContent = d > 0 ? `in ${plural(d, 'day')}, ${plural(h, 'hour')}`
      : h > 0 ? `in ${plural(h, 'hour')}, ${plural(m, 'minute')}`
        : `in ${m}:${String(s).padStart(2, '0')}`;
  };
  paint();
  clearInterval(waitTimer);
  waitTimer = setInterval(paint, 1000);
  $('waitAll').hidden = !openBouquets(state.data).length;
  quietRoom();
  showScreen('wait');
  bud.start($('budWait'));
  document.title = 'almost · flowers';
}

function showEmpty(title = 'Your garden is waiting.') {
  $('oopsEyebrow').textContent = 'soon';
  $('oopsTitle').textContent = title;
  $('oopsMsg').textContent = 'Something will bloom here soon.';
  quietRoom();
  showScreen('oops');
}
function showOops() {
  quietRoom();
  showScreen('oops');
}

// ---------- his preview from the studio (this computer, or his phone) ----------
function bootPreview() {
  state.preview = true;
  document.body.classList.add('preview');
  const read = () => {
    try {
      return JSON.parse(store.get(PREVIEW) || 'null');
    } catch {
      return null;
    }
  };
  const load = (envelope) => {
    const p = read();
    if (!p?.bouquet) return showEmpty('Nothing to preview yet.');
    state.data = upgrade({ her: p.her || '', from: p.from || '', bouquets: [p.bouquet] });
    openGift(state.data.bouquets[0], { envelope });
  };
  load(true);
  window.addEventListener('storage', (e) => { if (e.key === PREVIEW) load(false); });
}

// ---------- a breathing pixel bud for the quiet screens ----------
const bud = {
  cv: null, fn: null, scene: null, small: null, last: 0,
  start(cv) {
    this.stop();
    this.cv = cv;
    const sp = SPECIES.tulip;
    const rng = makeRng('bud');
    const head = prepareHead(sp, { x: 0.5, y: 0.36, size: 0.3, tilt: 1.42, rot: 0.06, pal: resolvePal(sp, 0), openMax: 0.06 }, rng);
    this.head = head;
    this.scene = {
      items: [
        { k: 'stem', pts: [0.5, 1.35, 0.51, 1.0, 0.5, 0.66, 0.5, 0.42], w: 0.03, c0: hex('#355f30'), c1: hex('#7aa457'), t0: 0, t1: 0.01 },
        { k: 'head', head, t0: 0, t1: 0.01 },
      ],
      plan: { seed: 'bud' },
    };
    this.small = document.createElement('canvas');
    this.small.width = 30;
    this.small.height = 40;
    this.view = fitView(30, 40, this.scene, 0.08);
    this.fn = (now) => this.draw(now);
    this.draw(performance.now(), true);
    if (!reduced) tasks.add(this.fn);
  },
  stop() {
    if (this.fn) tasks.delete(this.fn);
    this.fn = null;
  },
  draw(now, force) {
    if (!force && now - this.last < 90) return;
    this.last = now;
    const t = now / 1000;
    this.head.openMax = 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(t * 1.3));
    const s = this.small.getContext('2d');
    s.clearRect(0, 0, 30, 40);
    paintScene(s, this.scene, 1, this.view, { detail: 8 });
    const c = this.cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    c.drawImage(this.small, 0, 0, this.cv.width, this.cv.height);
  },
};

// for checking things by hand on this computer
if (isLocal) window.__app = { state, music, refresh, get stage3d() { return stage3d; }, get flat() { return flat; }, get thumbStage() { return thumbStage; } };

boot();
