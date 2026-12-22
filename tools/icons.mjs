// Draws the app icon: a pixel tulip on velvet black. No dependencies.
//   node tools/icons.mjs   → assets/icons/icon-192.png, icon-512.png, apple-touch-icon.png

import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = resolve(ROOT, 'assets/icons');

const ART = [
  '................',
  '................',
  '.....P..P..P....',
  '....PP.PLP.PP...',
  '....PPPPLPPPP...',
  '....RPPPLPPPR...',
  '....RPPPPPPPR...',
  '....RRPPPPPRR...',
  '.....RRPPPRR....',
  '......RRRRR.....',
  '........G.......',
  '...gg...G.......',
  '....ggg.G..gg...',
  '.....ggGG.gg....',
  '........Ggg.....',
  '........G.......',
];
const COLOURS = {
  '.': [11, 8, 7], P: [240, 168, 182], L: [255, 222, 228], R: [217, 101, 127], G: [122, 164, 87], g: [74, 120, 64],
};
const GRID = 24, PAD = 4; // the 16-pixel tulip sits inside a 24-cell square, safe for round masks

function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const gx = Math.floor((x * GRID) / size) - PAD, gy = Math.floor((y * GRID) / size) - PAD;
      const ch = gx >= 0 && gx < 16 && gy >= 0 && gy < 16 ? ART[gy][gx] : '.';
      const c = COLOURS[ch];
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; raw[o + 3] = 255;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

mkdirSync(OUT, { recursive: true });
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(resolve(OUT, name), png(size));
  console.log(`${name} ${size}×${size}`);
}
