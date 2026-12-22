# Devices and screen sizes

Laptop first. The game must also play well on a Fire tablet in the Silk browser, and it is played in an iPhone browser held upright.

## One screen, no scrolling
- All six games share one frame (`src/frame/GameFrame.tsx`, with the plan in its top comment). The scene is above the answers, or beside them on a phone held sideways. Volcano run drawn flat, for devices without 3D, has its own layout in `src/lava/lava.css`.
- Inside the scene, size things in `cqw`, `cqh` and `cqmin`, so they shrink with the scene and not the screen.
- `npm run check:layout` opens the games at five screen sizes, Volcano run both in 3D and flat, and fails when something is off-screen, squashed or overlapping. It takes a few minutes and is not part of the pull request checks, so run it by hand after a layout change. Add a new game to `GAMES` in `scripts/check-layout.ts`.
- `npm test` cannot catch overlaps, because its test browser has no layout.
- The speaker button must never sit on top of the game.

## Known gaps
- The frame needs Safari 16 or later.
- Checked only in headless Chromium. Not tried in Safari on a real iPhone, or on a real Fire tablet.
