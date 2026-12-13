# Dinospell

A phonics game that teaches a 4-year-old to read and spell, guided by Bip, a friendly robot dinosaur.

- **Method:** systematic synthetic phonics, following the Letters and Sounds order with American pronunciation.
- **Adaptive:** every skill is a card in a Leitner box (0–5). Cards that needed help come back sooner, both later in the same session (after 1, 2, then 3 other questions) and in the next session; strong cards drift out to every 15 sessions. See `src/engine/`.
- **Private:** progress is saved only in this browser (IndexedDB). The grown-ups page (press and hold the gear for 3 seconds) has backup and restore.

## Play

Open the GitHub Pages site for this repo in Chrome or Edge on a laptop, turn the sound on, and press the big play button.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # adaptive model tests
npm run build   # production build in dist/
```

Pushing to `main` deploys to GitHub Pages (Settings → Pages → Source: GitHub Actions).

## Status

Milestone 1 (playable first slice): stages 1–2 sounds (s a t p i n m d), Meet the sound, Sound hunt, Blend it, saved progress, simple grown-ups page. Voice is a placeholder browser voice; milestone 2 adds the free Kokoro robot voice and clean recordings of the pure sounds.
