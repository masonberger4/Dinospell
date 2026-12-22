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

## Bip in Lava river
- `src/three/riverBip.ts` acts out every act in `src/lava/river.ts`, inside its time in `ACT_MS`. The scene gives it the spots and the lava's height, and moves the wrong rock by its `ride`.
- To watch the moves: `npx vite -c preview/river-bip/vite.config.ts`.
- The front flip, the spin out of the lava, the steam off his head and the giggle's bobbing are the builder's choices. The giggle has no sound of its own.

## Lessons for 3D scenes
- three.js draws a see-through double-sided material twice. Keep glow meshes one-sided.
- three.js sizes Points as if the view were 90 degrees tall. Divide by `tan(fov / 2)`.
- Put flat ground layers under y = 0, where `baseScene()` has its shadow floor, or they hide the shadows.
- `npm run build` does not type-check `preview/`.
