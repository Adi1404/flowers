// Encrypts the private seed into data/vault.json (first setup and local tests).
// After that the studio edits the vault directly, so this refuses to replace an
// existing vault unless you pass --force.
//
//   node tools/seal.mjs                          private/seed.json → data/vault.json
//   node tools/seal.mjs --start 2026-12-15 --force
//   node tools/seal.mjs --check "answer"         does this answer open the vault?
//
// Answers come from GARDEN_ANSWERS (several separated by |), then "answers" in
// the seed, else you are asked to type them. The data key is kept in
// private/datakey.b64 so sealing again never logs her phone out.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { seal, unlock, openVault, newDataKey, toB64, fromB64 } from '../assets/js/vault.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};

const seedPath = resolve(ROOT, opt('seed', 'private/seed.json'));
const outPath = resolve(ROOT, opt('out', 'data/vault.json'));
const keyPath = resolve(ROOT, opt('key', 'private/datakey.b64'));

function ask(question, hidden = false) {
  return new Promise(res => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) rl._writeToOutput = s => { if (s.includes(question)) process.stdout.write(s); };
    rl.question(question, a => { rl.close(); if (hidden) process.stdout.write('\n'); res(a); });
  });
}

if (args.includes('--check')) {
  const answer = opt('check', '');
  const vault = JSON.parse(await readFile(outPath, 'utf8'));
  const raw = await unlock(vault, answer);
  if (!raw) { console.log('no: that answer does not open the vault'); process.exit(1); }
  const data = await openVault(vault, raw);
  console.log(`yes: opens. ${data.notes?.length || 0} notes, ${data.special?.length || 0} special days, start ${data.start || '(not set)'}`);
  process.exit(0);
}

if (existsSync(outPath) && !args.includes('--force')) {
  console.error(`${outPath} already exists. The studio may have edited it. Pass --force to replace it.`);
  process.exit(1);
}

const seed = JSON.parse(await readFile(seedPath, 'utf8'));
const start = opt('start', null);
if (start) seed.data.start = start;

let answers = process.env.GARDEN_ANSWERS ? process.env.GARDEN_ANSWERS.split('|') : seed.answers || [];
answers = answers.map(s => s.trim()).filter(Boolean);
if (!answers.length && process.stdin.isTTY) {
  answers = (await ask('Answer(s) that open the garden, separated by | : ', true)).split('|').map(s => s.trim()).filter(Boolean);
}
if (!answers.length) {
  console.error('No answer given. Set GARDEN_ANSWERS, put "answers" in the seed, or run this in a terminal.');
  process.exit(1);
}

let raw;
if (existsSync(keyPath)) raw = fromB64((await readFile(keyPath, 'utf8')).trim());
else {
  raw = newDataKey();
  await mkdir(dirname(keyPath), { recursive: true });
  await writeFile(keyPath, toB64(raw) + '\n');
}

const vault = await seal({
  data: seed.data,
  raw,
  answers,
  question: seed.question || 'What is our word?',
  hint: seed.hint || '',
  answerType: seed.answerType || 'text',
  iterations: Number(opt('iterations', seed.iterations)) || 250000,
});
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(vault) + '\n');
console.log(`sealed ${seed.data.notes?.length || 0} notes and ${seed.data.special?.length || 0} special days for ${answers.length} answer(s) → ${outPath}`);
