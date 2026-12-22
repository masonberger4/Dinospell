# Devices and screen sizes

Laptop first. The game must also play well on a Fire tablet in the Silk browser, and it is played in an iPhone browser held upright.

## One screen, no scrolling
- Dino Battle, Ninja Bip, Letter train, Egg hatch and Fossil dig share one frame (`src/frame/GameFrame.tsx`, with the plan in its top comment). The scene is above the answers, or beside them on a phone held sideways. Volcano run is not in the frame.
- Inside the scene, size things in `cqw`, `cqh` and `cqmin`, so they shrink with the scene and not the screen.
- `npm run check:layout` opens the five games at five screen sizes and fails when something is off-screen, squashed or overlapping. It takes about two minutes and is not part of the pull request checks, so run it by hand after a layout change. Add a new game to `GAMES` in `scripts/check-layout.ts`.
- `npm test` cannot catch overlaps, because its test browser has no layout.
- The speaker button must never sit on top of the game. In Volcano run it is above the stones. The "Narrow screens" section at the end of `src/index.css` now serves that game.

## Known gaps
- The frame needs Safari 16 or later.
- Checked only in headless Chromium. Not tried in Safari on a real iPhone, or on a real Fire tablet.
