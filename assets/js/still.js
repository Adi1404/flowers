// Still pictures of a day's flower, drawn in one go: garden thumbnails and
// studio previews. Code-text days become a 2D character mosaic; silk days are
// stitched by silkStill.

import { makeRng } from './rng.js';
import { compose } from './arrange.js';
import { planFor } from './plan.js';
import { paintScene, fitView } from './paint.js';
import { silkStill } from './silk.js';
import { glyphCharset } from './glyph.js';
import { css } from './flora.js';

export function glyphStill(ctx, scene, w, h, cell, chars, seed) {
  const cols = Math.floor(w / cell), rows = Math.floor(h / cell);
  const sc = document.createElement('canvas');
  sc.width = cols; sc.height = rows;
  const sctx = sc.getContext('2d');
  paintScene(sctx, scene, 1, fitView(cols, rows, scene, 0.06), { detail: 8 });
  const px = sctx.getImageData(0, 0, cols, rows).data;
  const rng = makeRng(`${seed}|thumb`);
  ctx.font = `700 ${cell + 1}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ox = (w - cols * cell) / 2, oy = (h - rows * cell) / 2;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4, a = px[i + 3] / 255;
      if (a < 0.05) continue;
      const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const c = [px[i], px[i + 1], px[i + 2]].map(v => Math.max(0, Math.min(255, l + (v - l) * 1.45)));
      ctx.fillStyle = css(c.map(v => v * 0.24), a * 0.9);
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      ctx.fillStyle = css(c.map(v => Math.min(255, v * 1.7 + 12)), a);
      ctx.fillText(rng.pick(chars), ox + x * cell + cell / 2, oy + y * cell + cell * 0.56);
    }
  }
}

// Draw the whole day onto a canvas (black background). Returns the plan.
export function paintDay(cv, data, date, { cell = 6, density = 0.35 } = {}) {
  const plan = planFor(data, date);
  const scene = compose(plan);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, cv.width, cv.height);
  if (plan.style === 'silk') silkStill(ctx, scene, fitView(cv.width, cv.height, scene, 0.07), 1, density);
  else glyphStill(ctx, scene, cv.width, cv.height, cell, glyphCharset(data.her || ''), plan.seed);
  return plan;
}
