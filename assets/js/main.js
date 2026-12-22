// Her garden: unlock once per device, then a new flower every day.

import { makeRng } from './rng.js';
import { todayYmd, dayIndex, addDays, isValidYmd, longDate, shortDate, msToMidnight, countdown } from './calendar.js';
import { unlock, openVault, toB64, fromB64 } from './vault.js';
import { SPECIES } from './species.js';
import { compose, resolvePal } from './arrange.js';
import { planFor, fillNote } from './plan.js';
import { paintScene, fitView } from './paint.js';
import { makeGlyphRenderer, glyphCharset } from './glyph.js';
import { SilkRenderer } from './silk.js';
import { Petals, petalCount } from './petals.js';
import { Atmos } from './atmos.js';
import { codeFor, CodeTyper } from './codegen.js';
import { paintDay } from './still.js';
import { prepareHead, clamp, smooth, mixc, hex } from './flora.js';

const KEY = 'garden.key';
const AUTHOR = 'garden.author';
const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const words = n => (n >= 0 && n < NUM.length ? NUM[n] : String(n));

const state = { vault: null, data: null, today: null, view: null };
const tasks = new Set();
let atmos;

// ---------- one animation loop for everything ----------
let lastT = performance.now();
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (!reduced) atmos.frame(dt, now / 1000);
  for (const fn of tasks) fn(now, dt);
}

// ---------- screens ----------
const SCREENS = ['lock', 'wait', 'today', 'garden', 'oops'];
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
  if (id !== 'today') stage.stop();
  if (id !== 'garden') clearInterval(gardenTimer);
  if (id !== 'lock' && id !== 'wait') bud.stop();
  document.body.classList.remove('booting');
  window.scrollTo(0, 0);
}

// ---------- boot ----------
async function boot() {
  atmos = new Atmos($('atmos'));
  atmos.setMode({ style: 'glyph', golden: false });
  if (reduced) atmos.frame(0, 0);
  requestAnimationFrame(tick);
  if ('serviceWorker' in navigator && !isLocal) navigator.serviceWorker.register('sw.js').catch(() => {});

  try {
    const res = await fetch('data/vault.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`vault ${res.status}`);
    state.vault = await res.json();
  } catch {
    showScreen('oops');
    return;
  }
  const saved = localStorage.getItem(KEY);
  if (saved) {
    try {
      state.data = await openVault(state.vault, fromB64(saved));
    } catch {
      localStorage.removeItem(KEY);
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
  $('lockForm').onsubmit = async e => {
    e.preventDefault();
    if (busy || !input.value.trim()) return;
    busy = true;
    lock.classList.add('busy');
    $('lockMsg').textContent = '';
    const raw = await unlock(v, input.value);
    lock.classList.remove('busy');
    if (raw) {
      try { localStorage.setItem(KEY, toB64(raw)); } catch { /* private mode: ask again next time */ }
      state.data = await openVault(v, raw);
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

// ---------- which day to show ----------
function canPreview() {
  return isLocal || localStorage.getItem(AUTHOR) === '1';
}

function enter() {
  const data = state.data;
  state.today = todayYmd();
  if (!data.start || !isValidYmd(data.start)) data.start = state.today;
  const q = new URLSearchParams(location.search);
  let date = state.today;
  const asked = q.get('date');
  if (asked && isValidYmd(asked) && canPreview()) date = asked;
  if (date < data.start) { showWait(date !== state.today); return; }
  if (q.has('garden')) { showGarden(); return; }
  showDay(date, { isToday: date === state.today });
  scheduleMidnight();
}

let midnightTimer = 0;
function scheduleMidnight() {
  clearTimeout(midnightTimer);
  midnightTimer = setTimeout(() => {
    if (todayYmd() !== state.today) enter();
    else scheduleMidnight();
  }, msToMidnight() + 1500);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stage.pause(); return; }
  stage.resume();
  if (state.data && state.today && todayYmd() !== state.today && !$('today').hidden) enter();
});

// ---------- before day one ----------
let waitTimer = 0;
function showWait(preview = false) {
  const start = state.data.start;
  $('waitDate').textContent = longDate(start);
  const [y, m, d] = start.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const paint = () => {
    const ms = target - new Date();
    if (ms <= 0 && !preview) { clearInterval(waitTimer); enter(); return; }
    if (ms <= 0) { $('waitCount').textContent = '(preview)'; return; }
    const days = Math.floor(ms / 86400000), hrs = Math.floor((ms % 86400000) / 3600000), min = Math.floor((ms % 3600000) / 60000);
    $('waitCount').textContent = days > 0
      ? `in ${days} day${days > 1 ? 's' : ''}, ${hrs} hour${hrs === 1 ? '' : 's'}`
      : `in ${hrs} hour${hrs === 1 ? '' : 's'}, ${min} minute${min === 1 ? '' : 's'}`;
  };
  paint();
  clearInterval(waitTimer);
  waitTimer = setInterval(paint, 30000);
  showScreen('wait');
  bud.start($('budWait'));
}

// ---------- a day ----------
function flowerTitle(plan, scene) {
  const sp = scene.sp, pal = scene.pal.name, k = scene.info.stems || 1;
  if (sp.view === 'spike') return `a bunch of ${pal} ${sp.plural}`;
  if (plan.composition === 'branch') return sp.label === 'mogra' ? 'a sprig of mogra' : `a branch of ${sp.plural}`;
  if (plan.composition === 'single') return `one ${pal} ${sp.label}`;
  return `${words(k)} ${pal} ${sp.plural}`;
}

const typer = new CodeTyper($('codeIn'));
let noteText = '', noteShown = false, codeRestTimer = 0;

function showDay(date, { isToday = true } = {}) {
  const data = state.data;
  const plan = planFor(data, date);
  const scene = compose(plan);
  state.view = { date, plan, scene, isToday };

  $('dayNo').textContent = plan.n;
  $('dateLine').textContent = longDate(date);
  $('flowerName').textContent = flowerTitle(plan, scene);
  $('meaning').textContent = scene.sp.meaning;
  $('pastChip').hidden = isToday;
  const badge = $('badge');
  badge.hidden = !plan.special?.title;
  badge.textContent = plan.special?.title || '';

  noteText = fillNote(plan.note.t, data, plan);
  noteShown = false;
  $('note').textContent = '';
  $('note').lang = plan.note.lang === 'hi' ? 'hi-Latn' : 'en';
  $('sign').classList.remove('on');
  $('sign').textContent = data.from ? `— ${data.from}` : '';

  const tint = mixc(scene.pal.tip || hex('#ffcf94'), hex('#ffcf94'), 0.55);
  atmos.setMode({ style: plan.style, golden: plan.golden, tint: plan.style === 'silk' ? tint : null });
  if (reduced) atmos.frame(0, 0);
  showScreen('today');
  document.title = `day ${plan.n} · a flower, daily`;

  typer.set(codeFor(plan, scene, data.her));
  $('code').classList.remove('rest');
  stage.start(plan, scene);
}

function revealNote() {
  if (noteShown) return;
  noteShown = true;
  const el = $('note');
  el.textContent = '';
  let i = 0;
  for (const part of noteText.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s+$/.test(part)) { el.append(document.createTextNode(part)); continue; }
    const w = document.createElement('span');
    w.className = 'w';
    w.textContent = part;
    w.style.animationDelay = `${reduced ? 0 : i * 75}ms`;
    el.append(w);
    i++;
  }
  setTimeout(() => $('sign').classList.add('on'), reduced ? 0 : i * 75 + 700);
}

function onProgress(p) {
  typer.show(p / 0.86);
  if (p >= 0.58) revealNote();
  if (p >= 1 && !codeRestTimer && !$('code').classList.contains('rest')) {
    codeRestTimer = setTimeout(() => { $('code').classList.add('rest'); codeRestTimer = 0; }, 3800);
  }
}

// ---------- the stage: whichever renderer today needs ----------
class Stage {
  constructor() {
    this.frame = $('frame');
    this.glyphCv = $('glyphCv');
    this.silkCv = $('silkCv');
    this.glowCv = $('silkGlow');
    this.petalCv = $('petalCv');
    this.pctx = this.petalCv.getContext('2d');
    this.glyph = null;
    this.silk = null;
    this.fn = (now, dt) => this.frameAt(now, dt);
    this.size = '';
  }

  start(plan, scene, { instant = reduced } = {}) {
    this.plan = plan;
    this.scene = scene;
    this.frame.dataset.style = plan.style;
    this.dur = plan.style === 'glyph' ? 7800 : 9800;
    this.t0 = performance.now() - (instant ? this.dur : 0);
    this.done = false;
    this.lastGlow = 0;
    const pal = scene.pal;
    const colours = pal.florets ? pal.florets.slice(1) : [pal.mid, pal.tip, mixc(pal.base, pal.mid, 0.5)];
    this.petals = reduced ? null : new Petals(petalCount(plan.style, plan.n), colours, plan.seed);
    this.size = '';
    this.layout();
    tasks.add(this.fn);
  }

  stop() { tasks.delete(this.fn); }
  // Jump to the fully bloomed picture right now (for the postcard).
  complete() {
    if (!this.plan) return;
    const now = performance.now();
    if (now - this.t0 < this.dur) this.t0 = now - this.dur;
    this.frameAt(now, 0);
  }
  pause() { this.pausedAt = performance.now(); }
  resume() {
    if (this.pausedAt && this.t0 != null) this.t0 += performance.now() - this.pausedAt;
    this.pausedAt = 0;
  }

  layout(force = false) {
    if (!this.plan) return;
    const r = this.frame.getBoundingClientRect();
    const w = Math.max(200, Math.floor(r.width)), h = Math.max(240, Math.floor(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = `${w}x${h}@${dpr}|${this.plan.seed}`;
    if (size === this.size && !force) return;
    this.size = size;
    this.w = w; this.h = h; this.dpr = dpr;
    this.petalCv.width = Math.round(w * dpr);
    this.petalCv.height = Math.round(h * dpr);
    this.petalCv.style.width = `${w}px`;
    this.petalCv.style.height = `${h}px`;
    this.pctx.clearRect(0, 0, this.petalCv.width, this.petalCv.height);
    if (this.plan.style === 'glyph') {
      if (!this.glyph) {
        this.glyph = makeGlyphRenderer(this.glyphCv);
        document.fonts?.load('700 12px "JetBrains Mono"').then(() => { this.glyph.atlasDirty = true; }).catch(() => {});
      }
      this.glyph.setGlyphs(glyphCharset(state.data?.her || ''));
      this.glyph.resize(w, h, dpr, w < 520 ? 4.4 : 5.2);
      this.view = fitView(this.glyph.cols, this.glyph.rows, this.scene, 0.06);
      this.cache = null;
    } else {
      if (!this.silk) this.silk = new SilkRenderer(this.silkCv, this.glowCv);
      this.silk.resize(w, h, dpr);
      this.silk.prepare(this.scene, fitView(this.silk.w, this.silk.h, this.scene, 0.07), w < 520 ? 0.85 : 1);
      this.done = false;
    }
  }

  frameAt(now, dt) {
    const p = clamp((now - this.t0) / this.dur);
    if (this.plan.style === 'glyph') this.drawGlyph(p, now / 1000, dt);
    else this.drawSilk(p, now, dt);
    onProgress(p);
  }

  drawGlyph(p, t, dt) {
    const g = this.glyph, ctx = g.sctx;
    ctx.clearRect(0, 0, g.cols, g.rows);
    if (p < 1 || !this.cache) {
      paintScene(ctx, this.scene, p, this.view, { detail: 10 });
      if (p >= 1) {
        const c = document.createElement('canvas');
        c.width = g.cols; c.height = g.rows;
        c.getContext('2d').drawImage(g.scene, 0, 0);
        this.cache = c;
      }
    } else ctx.drawImage(this.cache, 0, 0);
    if (this.petals) {
      this.petals.step(dt);
      this.petals.drawCells(ctx, g.cols, g.rows, smooth(clamp(p * 2)));
    }
    g.draw(t, 1);
  }

  drawSilk(p, now, dt) {
    const s = this.silk;
    if (!this.done) {
      s.drawTo(p);
      if (now - this.lastGlow > 450) { s.glowNow(); this.lastGlow = now; }
      if (p >= 1) { s.finish(); this.done = true; }
    }
    if (this.petals) {
      const c = this.pctx;
      c.clearRect(0, 0, this.petalCv.width, this.petalCv.height);
      this.petals.step(dt);
      this.petals.drawSoft(c, this.petalCv.width, this.petalCv.height, this.dpr, smooth(clamp(p * 1.4)));
    }
  }
}
const stage = new Stage();

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    atmos.resize();
    if (reduced) atmos.frame(0, 0);
    if (!$('today').hidden) stage.layout();
  }, 180);
});

$('frame').addEventListener('click', () => $('code').classList.toggle('rest'));
$('replay').addEventListener('click', () => {
  if (!state.view) return;
  $('code').classList.remove('rest');
  clearTimeout(codeRestTimer);
  codeRestTimer = 0;
  stage.start(state.view.plan, state.view.scene, { instant: false });
  window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
});
$('toGarden').addEventListener('click', () => showGarden());
$('gardenBack').addEventListener('click', () => showDay(state.today, { isToday: true }));
$('backToday').addEventListener('click', () => showDay(state.today, { isToday: true }));
$('keep').addEventListener('click', () => keepThisOne());

// ---------- the garden ----------
let gardenTimer = 0, thumbObserver = null;
function showGarden() {
  const data = state.data;
  state.today = todayYmd();
  const n = Math.max(1, dayIndex(data.start, state.today));
  $('gardenSub').textContent = n === 1 ? 'one flower so far. many more coming.' : `${words(n)} flowers so far, and counting.`;
  const beds = $('beds');
  beds.textContent = '';
  thumbObserver?.disconnect();
  thumbObserver = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      thumbObserver.unobserve(e.target);
      queueThumb(e.target);
    }
  }, { rootMargin: '300px 0px' });
  for (let i = n; i >= 1; i--) {
    const date = addDays(data.start, i - 1);
    const plan = planFor(data, date);
    const sp = SPECIES[plan.species];
    const li = document.createElement('li');
    li.className = `bed${i === n ? ' today' : ''}${plan.golden ? ' gold' : ''}`;
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', `day ${i}, ${longDate(date)}, ${sp.plural}`);
    const cv = document.createElement('canvas');
    cv.width = 240; cv.height = 300;
    cv.dataset.date = date;
    const cap = document.createElement('span');
    cap.className = 'cap';
    cap.innerHTML = `<span class="d">day ${i} · ${shortDate(date).toLowerCase()}</span><span class="f"></span>`;
    cap.querySelector('.f').textContent = sp.plural;
    b.append(cv, cap);
    b.addEventListener('click', () => showDay(date, { isToday: date === state.today }));
    li.append(b);
    beds.append(li);
    thumbObserver.observe(cv);
  }
  const paint = () => { $('tomorrow').textContent = countdown(msToMidnight()); };
  paint();
  clearInterval(gardenTimer);
  gardenTimer = setInterval(paint, 1000);
  atmos.setMode({ style: 'glyph', golden: false });
  showScreen('garden');
  document.title = 'your garden · a flower, daily';
}

const thumbQueue = [];
let thumbBusy = false;
function queueThumb(cv) {
  thumbQueue.push(cv);
  if (!thumbBusy) pumpThumbs();
}
function pumpThumbs() {
  const cv = thumbQueue.shift();
  if (!cv) { thumbBusy = false; return; }
  thumbBusy = true;
  const run = () => {
    try { renderThumb(cv); } catch (e) { console.warn(e); }
    pumpThumbs();
  };
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 300 });
  else setTimeout(run, 16);
}

function renderThumb(cv) {
  paintDay(cv, state.data, cv.dataset.date);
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
    this.small.width = 30; this.small.height = 40;
    this.view = fitView(30, 40, this.scene, 0.08);
    this.fn = now => this.draw(now);
    this.draw(performance.now(), true);
    if (!reduced) tasks.add(this.fn);
  },
  stop() { if (this.fn) tasks.delete(this.fn); this.fn = null; },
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

// ---------- keep this one: a postcard to save or share ----------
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

async function keepThisOne() {
  const v = state.view;
  if (!v) return;
  const btn = $('keep');
  btn.disabled = true;
  try {
    await Promise.all([
      document.fonts.load('46px Caveat'), document.fonts.load('600 42px Caveat'),
      document.fonts.load('italic 500 54px "Cormorant Garamond"'), document.fonts.load('22px "JetBrains Mono"'),
    ]).catch(() => {});
    stage.complete();
    const W = 1080, H = 1350;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0b0807';
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W * 0.3, -60, 0, W * 0.3, -60, H);
    glow.addColorStop(0, v.plan.golden ? 'rgba(224,189,116,0.2)' : 'rgba(255,207,148,0.11)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    const area = { x: 70, y: 50, w: 940, h: 780 };
    const layers = v.plan.style === 'glyph' ? [$('glyphCv'), $('petalCv')] : [$('silkGlow'), $('silkCv'), $('petalCv')];
    const ref = layers[0];
    const k = Math.min(area.w / ref.width, area.h / ref.height);
    const dw = ref.width * k, dh = ref.height * k;
    const dx = area.x + (area.w - dw) / 2, dy = area.y + (area.h - dh) / 2;
    for (const l of layers) {
      if (l === $('petalCv') && v.plan.style === 'glyph') continue;
      ctx.drawImage(l, dx, dy, dw, dh);
    }

    let y = 900;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#7d7068';
    ctx.font = '400 22px "JetBrains Mono", monospace';
    ctx.fillText(`day ${v.plan.n}  ·  ${longDate(v.date).toLowerCase()}`, 90, y);
    y += 66;
    ctx.fillStyle = '#f3e9dc';
    ctx.font = 'italic 500 54px "Cormorant Garamond", Georgia, serif';
    ctx.fillText($('flowerName').textContent, 90, y);
    y += 42;
    ctx.fillStyle = '#f0a8b6';
    ctx.font = '400 21px "JetBrains Mono", monospace';
    ctx.fillText(v.scene.sp.meaning, 90, y);

    let size = 46, lines;
    const room = H - 150 - (y + 40);
    do {
      ctx.font = `400 ${size}px Caveat, cursive`;
      lines = wrapLines(ctx, noteText, W - 180);
      if (lines.length * size * 1.22 <= room) break;
      size -= 2;
    } while (size > 26);
    ctx.fillStyle = '#f3e9dc';
    y += 40 + size;
    for (const line of lines) { ctx.fillText(line, 90, y); y += size * 1.22; }
    if (state.data.from) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f0a8b6';
      ctx.font = '600 42px Caveat, cursive';
      ctx.fillText(`— ${state.data.from}`, W - 90, H - 80);
    }

    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    const file = new File([blob], `flower-day-${v.plan.n}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file] });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  } catch (e) {
    if (e?.name !== 'AbortError') console.warn('postcard', e);
  } finally {
    btn.disabled = false;
  }
}

boot();
