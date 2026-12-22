// The vault: everything personal (her name, the notes) is encrypted with
// AES-GCM. A random data key encrypts the notes; each accepted answer to the
// secret question wraps that data key (PBKDF2-SHA256). The studio has its own
// passphrase (authorLocks), so her answer opens her garden but not the studio,
// where future notes live. Works in browsers and Node.

const subtle = globalThis.crypto.subtle;
const te = new TextEncoder();
const td = new TextDecoder();
const rand = n => globalThis.crypto.getRandomValues(new Uint8Array(n));

export function toB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(b64) {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}

// "14 Feb", "14-feb" and " 14 FEB " all become "14feb"; dates become "20240214".
export const normalizeAnswer = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

async function keyFromAnswer(answer, salt, iterations) {
  const base = await subtle.importKey('raw', te.encode(normalizeAnswer(answer)), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

const dataKey = raw => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function makeLocks(raw, answers, iterations) {
  const locks = [];
  for (const answer of answers) {
    if (!normalizeAnswer(answer)) continue;
    const salt = rand(16);
    const iv = rand(12);
    const k = await keyFromAnswer(answer, salt, iterations);
    const wrapped = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, k, raw));
    locks.push({ salt: toB64(salt), iv: toB64(iv), key: toB64(wrapped) });
  }
  if (!locks.length) throw new Error('At least one non-empty answer is needed');
  return locks;
}

export function newDataKey() {
  return rand(32);
}

export async function seal({ data, raw, answers, locks, authorLocks, question, hint = '', answerType = 'text', iterations = 250000 }) {
  const iv = rand(12);
  const body = te.encode(JSON.stringify(data));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, await dataKey(raw), body));
  const vault = {
    v: 1,
    question,
    hint,
    answerType,
    kdf: { name: 'PBKDF2-SHA256', iterations },
    locks: locks || (await makeLocks(raw, answers, iterations)),
    iv: toB64(iv),
    data: toB64(ct),
  };
  if (authorLocks?.length) vault.authorLocks = authorLocks;
  return vault;
}

// Returns the raw data key for a right answer, or null.
// which: 'locks' (her answers) or 'authorLocks' (the studio passphrase).
export async function unlock(vault, answer, which = 'locks') {
  if (!normalizeAnswer(answer)) return null;
  for (const lock of vault[which] || []) {
    try {
      const k = await keyFromAnswer(answer, fromB64(lock.salt), vault.kdf.iterations);
      return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(lock.iv) }, k, fromB64(lock.key)));
    } catch {
      // wrong answer for this lock; try the next one
    }
  }
  return null;
}

export async function openVault(vault, raw) {
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(vault.iv) }, await dataKey(raw), fromB64(vault.data));
  return JSON.parse(td.decode(pt));
}

// Re-encrypt edited data with the same data key, so her saved key keeps
// working. Locks, question and hint stay unless 'over' replaces them.
export function reseal(vault, data, raw, over = {}) {
  return seal({
    data,
    raw,
    locks: over.locks || vault.locks,
    authorLocks: 'authorLocks' in over ? over.authorLocks : vault.authorLocks,
    question: over.question ?? vault.question,
    hint: over.hint ?? vault.hint,
    answerType: over.answerType ?? vault.answerType,
    iterations: vault.kdf.iterations,
  });
}
