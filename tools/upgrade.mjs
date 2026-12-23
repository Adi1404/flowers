// Moves the real bouquets file to the new format, on this laptop only:
//   - every day she has seen becomes a bouquet with the same flower and note
//   - the message library = private/library.json + the first version's notes
//   - same data key and the same locks, so her saved unlock keeps working
//   - the first version's fields stay, so an old copy of the page still works
//
//   node tools/upgrade.mjs          newest of the live file and data/vault.json
//   node tools/upgrade.mjs --local  only data/vault.json
//   node tools/upgrade.mjs --dry    show what would change, write nothing
//
// It writes data/vault.json (and a copy of the old file in private/). Nothing
// goes online until that file is published.

import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises';
import { openVault, reseal, fromB64 } from '../assets/js/vault.js';
import { upgrade } from '../assets/js/gifts.js';
import { mergeLibrary, notesToLibrary } from '../assets/js/library.js';

const LIVE = 'https://cookie.adityapatel.tech/data/vault.json';
const root = new URL('../', import.meta.url);
const at = (p) => new URL(p, root);
const args = new Set(process.argv.slice(2));

const raw = fromB64((await readFile(at('private/datakey.b64'), 'utf8')).trim());
const local = JSON.parse(await readFile(at('data/vault.json'), 'utf8'));
const read = async (vault) => ({ vault, data: await openVault(vault, raw) });

let pick = await read(local);
let from = 'data/vault.json';
const localRev = pick.data.rev || 0;
if (!args.has('--local')) {
  try {
    const res = await fetch(`${LIVE}?fresh=${Date.now()}`, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const live = await read(await res.json());
    if ((live.data.rev || 0) > (pick.data.rev || 0)) {
      pick = live;
      from = 'the live site';
    }
    console.log(`live file: rev ${live.data.rev || 0}, this laptop: rev ${localRev}`);
  } catch (e) {
    console.log(`could not read the live file (${e.message}); using data/vault.json`);
  }
}

const old = pick.data;
if (Array.isArray(old.bouquets)) {
  console.log(`${from} is already in the new format (${old.bouquets.length} bouquets). Nothing to do.`);
} else {
  await write();
}

async function write() {
  const data = upgrade(old);
  let extra = [];
  try {
    extra = JSON.parse(await readFile(at('private/library.json'), 'utf8'));
  } catch {
    console.log('no private/library.json: the library is the old notes only');
  }
  data.library = mergeLibrary(extra, notesToLibrary(old.notes || []));
  data.rev = (old.rev || 0) + 1;

  const en = data.library.filter((e) => e.lang === 'en').length;
  console.log(`from ${from} (rev ${old.rev || 0}) -> rev ${data.rev}`);
  console.log(`bouquets: ${data.bouquets.map((b) => `${b.id} (${b.look}, ${b.flowers.map((f) => f.kind).join('+')}, ${b.message.text ? 'with note' : 'no note'})`).join('; ')}`);
  console.log(`messages: ${data.library.length} (${en} English, ${data.library.length - en} Hinglish)`);

  if (args.has('--dry')) {
    console.log('dry run: nothing written');
    return;
  }

  await mkdir(at('private/'), { recursive: true });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  await copyFile(at('data/vault.json'), at(`private/vault-before-upgrade-${stamp}.json`));
  if (pick.vault !== local) await writeFile(at(`private/vault-live-rev${old.rev || 0}.json`), JSON.stringify(pick.vault));
  const next = await reseal(pick.vault, data, raw);
  const check = await openVault(next, raw); // make sure it opens with the same key
  if (check.bouquets.length !== data.bouquets.length) throw new Error('the new file did not read back the same');
  await writeFile(at('data/vault.json'), JSON.stringify(next));
  console.log(`wrote data/vault.json (old copy kept in private/)`);
}
