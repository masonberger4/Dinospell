# How the battles are built

- Rules sit apart from pictures so they can be tested: `src/battle/` has the rules and screens, and `src/three/` has the 3D models and scenes.
- three.js comes from npm and loads only when a 3D scene is needed.
- All scenes share one WebGL renderer. Quality steps down when frames are slow, and the level is remembered on the device under `dinospell-3d-quality`. Devices without WebGL get flat drawings.
- 3D has only been tested in a headless browser with software rendering, not on a real tablet.

## Reading road
One trophy per 20 sounds and words (`src/engine/road.ts`), 18 since the letter teams were added. Big Boss Boomer comes with trophy 10, now at 200. Trophies 11 to 18 give the cup alone.

## Hearts
An early version removed whole hearts only, so some right answers showed no damage. Hearts are now fractional, and every hit removes at least a fifth of what is left. Keep that, so each right answer visibly counts. The code is `hit()` in `src/battle/battle.ts`.

## Saved progress
Progress is version 2. New features add optional fields and leave the version alone, so older saves and backups still load. Do the same for anything new.
