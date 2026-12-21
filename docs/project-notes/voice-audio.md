# Bip's voice and audio loading

## Voice
- Every spoken line is in `src/lines.ts`. The free Kokoro voice `af_heart` makes the clips in GitHub Actions (`voice.yml`), on any branch other than `main` when a push changes `src/`.
- Words the child spells or reads, and picture phrases ("Like duck."), are not made there. `scripts/make_words.py` makes them in `public/words/` with the clearer voice `af_sarah`, cut from a sentence. A word said on its own by `af_heart` was often misheard ("pin" as "pen"). A new word needs a pronunciation in that script; `npm test` fails if its clip is missing.
- The browser's built-in voice was too hard to understand, so every line needs a recorded clip. `npm test` fails if one is missing.
- `voice.yml` pins `torch<2.16`, because Kokoro cannot start on 2.16.
- Open problem (2026-12-21): some spoken words still sound robotic or hard to understand.

## New audio loads by itself after an update
- The build hashes every mp3, and `clipUrl()` in `src/audio.ts` adds the hash to the address. New audio code must use `clipUrl()`, never a bare path. There is no version to bump by hand.
- `public/sw.js` always checks the server for pages and data files, and passes audio through untouched, because Safari needs its Range headers.
- Changing the cache name in `public/sw.js` clears old copies for everyone. Saved progress is not affected.
