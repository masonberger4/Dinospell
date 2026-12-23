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

## Ninja Bip in 3D
`README.md` (Ninja Bip) says how it plays.
- The scene is `src/three/ninja.ts` on the frame's 3D host, with `src/battle/NinjaShell.tsx` as the page side. The places are in `src/three/ninjaPlaces.ts`, and the answer letters are paper scrolls (`src/three/ninjaLetters.ts`).
- Four places: rooftops, bamboo forest, blossom garden and castle. `NINJA_PLACES` in `src/battle/ninjaBosses.ts` is the one list, for missions and for the Trophy room.
- The owner decided that the blossom garden gets its own Trophy room tile.
- The builder chose these, not the owner: the garden itself, that it is open from the start with no trophy and is Swoop's home, its tile's name, drawing and spoken line, and that the right scroll flies to Bip's hand, so the throw comes about 0.3 seconds later.
- A new place tile needs an entry in `NINJA_PLACES` or `DINO_PLACES`, a name in `PLACE_NAMES` (`src/components/roomTiles.ts`), a drawing in `Postcard` (`src/components/Unlocks.tsx`) and a new spoken line.
- Bip and two Gloom Bots alone are 68 draw calls and 7,900 triangles, so a lighter picture needs lighter characters.

## Answer letters in a 3D scene
`README.md` explains how a game uses them.
- The real buttons stay where the frame puts them, and each 3D body is placed from its button. So a letter is never smaller than the flat tile, and taps, the keyboard and the tests work as before.
- At rest the letter is the button's own text. It is painted in 3D only while it moves. The builder chose this, and that resting letters draw in front of the scenery.
- `npm run check:letters` measures the letters at five screen sizes. It takes about six minutes and is not part of the pull request checks. It does not cover Volcano run's river, whose buttons and scene `npm run check:layout` checks.
- Give a new question a new box element for its tiles (a React `key`), because the frame remembers the fullest list it has fitted in a box.
- A button whose letter has flown stays empty for as long as it is on the page.

## Lessons for 3D scenes
- Watch the cost of Bip: a real shadow draws him twice, so give him a soft spot (`blob`) instead.
- To measure: `npm run check:layout -- --cost`, or add `?fps` to the game's address.
- When 3D arrives in the middle of a word, use the `hold` option of `useStage3D` and switch at the next question. The kit cannot show letters that are already placed.
- `Director.skip()` does nothing in a show's first 0.3 seconds. Call `close()` when the game moves on.
- The camera is framed once per screen shape. Zooming outside a show would move resting letters off their buttons.
- Things nearer the camera than the action look bigger. Leave a margin, about 5% to 15%, or they are cut off.
- A place's clear middle is fixed when it is built. Something long, such as a train track, needs `clear: { x: 13 }`.
- See-through objects vanish against snow. Make them solid with a dark edge.
- A scene's `shown()` must use fixed spots, because models have no position before the first frame.
- `Show.sparks` makes one mesh per spark. Use `src/three/bursts.ts`.
- `data-right` on answer tiles exists only in development builds, so scripted play needs `npm run dev`.
- Resizing a WebGL canvas in a ResizeObserver clears it after the frame's draw, so draw again.
- three.js draws a see-through double-sided material twice. Keep glow meshes one-sided.
- three.js sizes Points as if the view were 90 degrees tall. Divide by `tan(fov / 2)`.
- Put flat ground layers under y = 0, where `baseScene()` has its shadow floor, or they hide the shadows.
- `npm run build` does not type-check `preview/`.
