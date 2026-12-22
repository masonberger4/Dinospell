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
- The 3D view is `src/lava/River3D.tsx`, with the flat picture as its backup. The green banks, blue sky, smiling volcano, pale stones and yellow next rock are the builder's choices. To see it: `npm run dev`, then `/preview/lava.html?words=pig,ship,sheep`.

## Dino Battle's arena in 3D
`README.md` (Dino Battle, "In 3D") says how it plays.
- The arena is `src/three/arenaScene.ts` on the frame's 3D host, with `src/battle/BattleShell.tsx` as the page side. Its places are in `src/three/arenaPlaces.ts`.
- The builder chose these, not the owner: the answer letters are power cells; the right one flies into Bip before he attacks, which adds about 0.4 seconds to a turn; the scene between turns never holds the next question up; three such scenes take turns; Boomer's crater is a place of its own and the other three arenas are the kit's meadow, beach and snow.
- The play host keeps resting letters fixed on the screen while a show moves the camera. So a show may run over a live question.
- `makeShow` in `src/three/show.ts` takes the host's camera rig as a third argument, so the shakes of hits and bumps reach the camera the frame moves.
- The view is as tall as the opponent needs: its top is a fixed room over the opponent's head, where the name plate sits.
- The fighters cast no real shadows any more. Before, at full quality, each was drawn twice: the same battle on a phone screen went from about 143 draw calls and 21,500 triangles to about 80 and 14,800, in a headless browser.

## Answer letters in a 3D scene
`README.md` explains how a game uses them.
- The real buttons stay where the frame puts them, and each 3D body is placed from its button. So a letter is never smaller than the flat tile, and taps, the keyboard and the tests work as before.
- At rest the letter is the button's own text. It is painted in 3D only while it moves. The builder chose this, and that resting letters draw in front of the scenery.
- `npm run check:letters` measures the letters at five screen sizes. It takes about six minutes and is not part of the pull request checks. It does not cover Volcano run's river, whose buttons and scene `npm run check:layout` checks.
- Give a new question a new box element for its tiles (a React `key`), because the frame remembers the fullest list it has fitted in a box.
- A button whose letter has flown stays empty for as long as it is on the page.

## Lessons for 3D scenes
- Watch the cost of Bip: he is drawn twice while his shadow is on.
- three.js draws a see-through double-sided material twice. Keep glow meshes one-sided.
- three.js sizes Points as if the view were 90 degrees tall. Divide by `tan(fov / 2)`.
- Put flat ground layers under y = 0, where `baseScene()` has its shadow floor, or they hide the shadows.
- `npm run build` does not type-check `preview/`.
