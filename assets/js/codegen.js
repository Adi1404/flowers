// The code that types itself out while the flower blooms: Python on
// code-text days, JavaScript on silk days. It names the day, her, the flower
// and what the flower means. Not runnable; it's a love letter in disguise.

import { makeRng } from './rng.js';

const LAST = [
  'for {her}, every day',
  'for {her}, always',
  'you, always you',
  'made at midnight, for you',
  'still yours',
  'today, tomorrow, every day',
  'smile, {her}',
  'one more reason to come back',
];

const q = s => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');

const PY = [
  c => `# ${c.tag} · for ${c.her}
# ${c.plural} mean ${c.meaning}
import numpy as np
from garden import Bouquet, Stem

her = "${q(c.her)}"
b = Bouquet(wrap="${c.wrap}", ribbon="${c.ribbon}")

for i in range(${c.stems}):
    t = np.linspace(0, 1, 64)
    w = np.sin(np.pi * t) ** 0.62
    petal = np.polyfit(t, w, deg=5)
    b.add(Stem("${c.label}", "${c.palette}", petal))

b.bloom(slowly=True)
print(f"${q(c.last)}")`,

  c => `# ${c.tag} · ${c.her}
# ${c.plural}: ${c.meaning}
import random
chars = list("${q(c.chars)}{}()[]<>=+*;:")
canvas = Canvas(cols=${c.cols}, rows=${c.rows})

for y, x in canvas.cells():
    tone = garden.colour_at(x, y)  # ${c.palette}
    if tone.alpha > 0:
        canvas.put(x, y, random.choice(chars), tone)

canvas.show()
print("${q(c.last)}")`,

  c => `# ${c.tag} · for ${c.her}
# ${c.label}: ${c.meaning}
from garden import Stem

flower = Stem("${c.label}", colour="${c.palette}")
for ring in range(${c.rings}):
    for k in range(${c.per}):
        flower.petal(angle=k * ${c.step} + ring * 18,
                     open=${c.open} - ring * 0.1)

flower.lean(0.18).bloom()
send(flower, to="${q(c.her)}")  # ${q(c.last)}`,
];

const JS = [
  c => `// ${c.tag} · for ${c.her}
// ${c.plural} mean ${c.meaning}
const threads = [];
for (const petal of ${c.id}.petals()) {
  for (let i = 0; i < ${c.threads}; i++) {
    threads.push(petal.thread(i, {
      colour: "${c.palette}",
      glow: 0.12,
    }));
  }
}
stitch(threads, { slowly: true });
whisper("${q(c.her)}", "${q(c.last)}");`,

  c => `// ${c.tag} · ${c.her}
const ${c.id} = new Flower("${c.label}", "${c.palette}");
${c.id}.rim.fur({ length: 3.8, light: "white" });
${c.id}.threads(${c.threads});

for (let t = 0; t <= 1; t += 1 / 600) {
  ${c.id}.open(ease(t));
  await nextFrame();
}
// ${c.meaning}
// ${c.last}`,

  c => `// ${c.tag} · for ${c.her}
// ${c.label}: ${c.meaning}
const branch = grow({ from: "soil", to: "light" });
for (const twig of branch.twigs(${c.twigs})) {
  twig.cluster("${c.label}", { blooms: ${c.per}, buds: 2 });
}
branch.stitch({ thread: "silk", glow: 0.1 });
remember("${q(c.her)}", "${q(c.last)}");`,
];

export function codeFor(plan, scene, her) {
  const rng = makeRng(`${plan.seed}|code`);
  const sp = scene.sp;
  const first = sp.layers[0] || { n: 5 };
  const name = her && her.trim() ? her.trim() : 'you';
  const c = {
    n: plan.n, tag: plan.tag || `day ${plan.n}`, her: name,
    label: sp.label, plural: sp.plural, meaning: sp.meaning,
    id: sp.label.replace(/[^a-z]/gi, '').toLowerCase() || 'flower',
    palette: scene.pal.name,
    wrap: scene.info.wrap || 'tissue', ribbon: scene.info.ribbon || 'silk',
    stems: scene.info.stems || 1,
    chars: [...name.replace(/\s+/g, '')].slice(0, 12).join(''),
    cols: rng.int(96, 128), rows: rng.int(130, 172),
    rings: sp.layers.length, per: first.n, step: Math.round(360 / first.n), open: 0.92,
    threads: rng.pick([600, 720, 900]), twigs: rng.int(4, 6),
    last: rng.pick(LAST).replace('{her}', name),
  };
  let lang, text;
  if (plan.style === 'glyph') {
    lang = 'py';
    const i = plan.composition === 'wrapped' ? rng.pick([0, 0, 1]) : rng.pick([1, 2, 2]);
    text = PY[i](c);
  } else {
    lang = 'js';
    const i = plan.composition === 'branch' ? 2 : rng.pick([0, 1]);
    text = JS[i](c);
  }
  return { lang, text };
}

const RX = {
  py: /(#[^\n]*)|(f?"(?:[^"\\\n]|\\.)*")|\b(\d+(?:\.\d+)?)\b|\b(import|from|as|for|in|def|return|if|else|True|False|None|lambda|with)\b|([A-Za-z_]\w*)(?=\()/g,
  js: /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*")|\b(\d+(?:\.\d+)?)\b|\b(const|let|for|of|new|return|function|await|async|if|else|true|false)\b|([A-Za-z_$][\w$]*)(?=\()/g,
};
const CLS = ['', 'com', 'str', 'num', 'kw', 'fn'];

export function highlight(lang, text) {
  const rx = new RegExp(RX[lang].source, 'g');
  const out = [];
  let last = 0, m;
  while ((m = rx.exec(text))) {
    if (m.index > last) out.push(['', text.slice(last, m.index)]);
    let g = 1;
    while (g < m.length && m[g] === undefined) g++;
    out.push([CLS[g] || '', m[0]]);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(['', text.slice(last)]);
  return out;
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export class CodeTyper {
  constructor(el) {
    this.el = el;
    this.tokens = [];
    this.total = 0;
    this.shown = -1;
  }

  set({ lang, text }) {
    this.tokens = highlight(lang, text);
    this.total = text.length;
    this.shown = -1;
    this.el.dataset.lang = lang;
  }

  show(f) {
    const n = Math.round(this.total * Math.min(1, Math.max(0, f)));
    if (n === this.shown) return;
    this.shown = n;
    let html = '', left = n;
    for (const [cls, text] of this.tokens) {
      if (left <= 0) break;
      const part = text.length <= left ? text : text.slice(0, left);
      left -= part.length;
      html += cls ? `<span class="${cls}">${esc(part)}</span>` : esc(part);
    }
    this.el.innerHTML = html + (n < this.total ? '<span class="caret"></span>' : '');
  }
}
