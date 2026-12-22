# a flower, daily

A small private garden: one flower a day, drawn by code, with a note.

- Odd days are **code-text** flowers: a bouquet painted at one pixel per letter, every letter a character of code.
- Even days are **silk** flowers: thousands of glowing threads stitched one by one.
- Thirteen flowers take turns. Colours and arrangements change every day. Special days (day one, birthdays, festivals) can choose their own.
- Past days stay in **the garden**, and any flower can be kept as a postcard.

## Privacy

Everything personal (names, notes, dates) lives in `data/vault.json`, encrypted with AES-GCM. The key opens with the answer to a secret question; once opened, the device remembers it. The studio has its own passphrase. The plain-text notes never leave `private/`, which is not in this repository.

It is a love letter with a lock on it, not a bank: an answer that is easy to guess can be guessed.

## Running it locally

```
node tools/serve.mjs          # http://localhost:5178/  and  /studio/
```

No dependencies, no build step.

- `node tools/seal.mjs` encrypts `private/seed.json` into `data/vault.json` (first setup only; it refuses to replace an existing vault without `--force`).
- `node tools/seal.mjs --check "answer"` tells you whether an answer opens the vault.
- `node tools/icons.mjs` redraws the app icons.

## The studio

`/studio/` edits everything: a note or a different flower for any day, the notes that take turns, special days, names, Day 1, the question and answers. It saves to this laptop (through `tools/serve.mjs`) or publishes straight to GitHub with a fine-grained token that has *Contents: read and write* on this repository only. Days she has already seen are frozen when you publish, so later edits never rewrite her garden.
