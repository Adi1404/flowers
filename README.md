# flowers, for you

A small private page for one person: bouquets, sent when you choose.

- Each bouquet arrives in a sealed envelope: tap, and it opens and blooms full screen, in 3D, with a handwritten card.
- Eight looks: **Real**, **Cartoon**, **Comic**, **Watercolour**, **Ink sketch**, **Glass**, and the two drawn ones from the first version, **Code** (a bouquet painted in letters of code) and **Silk** (glowing threads).
- Seventeen flowers with their own colours, mixed freely (up to six kinds and 36 stems), with greenery, six arrangements (wrapped, hand-tied, vase, basket, heart box, single stem), six wraps, nine ribbons and nine backgrounds.
- A bouquet can open at a set time, with a countdown before it (or kept secret until then), play a little music-box tune, and link to "our song".
- Every bouquet stays in **all bouquets**. Any of them can be saved as a phone wallpaper or kept as a card.

## Privacy

Everything personal (names, messages, dates) lives in `data/vault.json`, encrypted with AES-GCM. The key opens with the answer to a secret question; once opened, the device remembers it. The studio has its own passphrase. Plain-text files never leave `private/`, which is not in this repository.

It is a love letter with a lock on it, not a bank: an answer that is easy to guess can be guessed.

## Running it locally

```
node tools/serve.mjs          # http://localhost:5178/  and  /studio/
```

No build step. three.js is in `vendor/three/`.

- `node tools/seal.mjs` encrypts `private/seed.json` into `data/vault.json` (first setup only; it refuses to replace an existing vault without `--force`).
- `node tools/seal.mjs --check "answer"` tells you whether an answer opens the vault.
- `node tools/upgrade.mjs` moves a first-version vault (one flower a day) to bouquets, keeping the same key and locks.
- `node tools/icons.mjs` redraws the app icons.

## The studio

`/studio/` makes the bouquets: look, flowers and colours, greenery, arrangement, wrap, ribbon, background, petals, the card (title, message, sign-off), music, and when it opens. New bouquets start as drafts, which she never sees. A library of messages in English and Hinglish, sorted by mood, can be used, edited or added to. "Send it to her" gives a link for WhatsApp.

It saves to this laptop (through `tools/serve.mjs`) or publishes straight to GitHub with a fine-grained token that has *Contents: read and write* on this repository only.
