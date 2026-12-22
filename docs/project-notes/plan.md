# Plan and status

## Built (2026-12-21)
- Six games on the home screen: Dino Battle, Ninja Bip, Letter train, Egg hatch, Volcano run and Fossil dig. Volcano run is now the 3D lava river ([battle-games.md](battle-games.md)).
- Around them: sticker shop and Bip outfits, Trophy room, fossil museum, nursery, reading trophies and the power meter.
- Letter teams such as er, ing and ow, in stages 11 to 16 ([content-stages.md](content-stages.md)).
- `README.md` describes each one. Its Status section still describes milestone 1 and is out of date.

## Pacing
- A round asks at most 10 questions. Only a missed card comes back in the round, after 2 others.
- New words follow the last round's score, 2 to 5 a round, newest stage first (`newWordsAllowed` in `src/engine/scheduler.ts`). A round never adds more than 7 new cards in all. Due sounds come before due words in the same box.
- Try it first: a new sound is asked once before its lesson. A right answer skips the lesson, and a miss later in the round brings it back.
- Level check: a grown-up starts it from the grown-ups page, as a battle with Tumbles the training bot. It takes big jumps, then narrows in, and asks at most 25 questions. Known cards go to box 3 for light review, and the same page can undo it (`src/engine/check.ts`). It checks reading only, so spelling cards are not marked as known. A second look that fails drops the level further each time, because with 16 stages a guessing child was placed too high slightly more than 5% of the time. The builder chose that.
- In a simulation of a child who gets everything right, playing only Dino Battle and Ninja Bip, all words were met by round 38. All sounds were met by round 27, or by round 10 when the child already knows them and skips the lessons.
- The owner chose the check, the light review, words that follow the score, trying first, and that only a grown-up starts the check. The builder chose the name and look of Tumbles, forgiving one slip per stage, and asking the edge stage twice.

## Not built
- The planned activities First sound, What sound?, sight words and Silly sentences.
- The full progress chart for grown-ups.
- Five more planned games: Dino Derby, Volcano Escape, Space Blaster, Egg Rescue and Robot Builder. Volcano run and Egg hatch were built later on similar themes. Whether they replace two of these is not recorded.

## 3D makeover (chosen by the owner 2026-12-22, built the same day)
- Letter train, Egg hatch and Fossil dig, plus a fresh pass on Dino Battle and Ninja Bip.
- Everything in 3D, letters included. Cartoon shapes, richer scenery, several places per game, and a short lively show between questions.
- One phone screen, upright or sideways, with no scrolling.
- Only the look changes. Letters stay big and still, the flat drawings stay as a backup, and Bip says nothing new.
- The builder reads this as letters on 3D objects that are at least as big as today's tiles, face the player and hold still.
- Order: phone fit, the places kit and the show kit; then letters you can tap in a 3D scene; then Egg hatch; then the other four games; then a final check. The owner sees it when all of it is done.
- The phone fit is merged and in all five games ([devices.md](devices.md)).
- The places kit is merged: `src/three/places.ts`, with a test page in `preview/places.html`. It has a meadow, beach, snow, canyon and cave. The builder chose to have both of the last two.
- Tappable 3D letters are merged ([battle-build.md](battle-build.md)).
- Egg hatch is rebuilt in 3D, the first of the five games (`src/three/eggScene.ts`; `README.md` says how it plays). The builder chose these, not the owner: right letters fly to a row of blank eggs in front of the nest instead of onto the big egg, the place changes each round, and a word started in the flat picture stays flat until the next word. The flat game is the backup. It was checked only in a headless browser.
- Letter train is rebuilt in 3D (`src/three/trainScene.ts`; `README.md` says how it plays). The builder chose these, not the owner: Bip drives a red steam engine instead of being the engine, the place changes each round, the next question waits for the train to leave (under two seconds), and a word started in the flat picture stays flat until the next word. The flat game is the backup. It was checked only in a headless browser.
- Fossil dig is rebuilt in 3D (`src/three/digScene.ts`; `README.md` says how it plays). The builder chose these, not the owner: the skeleton is modelled from the flat drawing's own shapes and lies in a rock wall with a dark hollow for each bone, a right answer's sand block flies into the wall, the bones lock in when the game has counted them, the place changes each dig, the finished skeleton stays in the picture with the prize where the answers were, and the sand is the same flat canvas over the 3D blocks. The flat game is the backup. It was checked only in a headless browser.
- Dino Battle's arena and Ninja Bip's missions are on the same kit (`src/three/arenaScene.ts`, `src/three/ninja.ts`; [battle-build.md](battle-build.md)). The builder chose the power cell letters, the scroll letters and Ninja Bip's new blossom garden.
- Final check (2026-12-22): all six games, Volcano run included, pass `npm run check:layout` in 3D and flat at five screen sizes, 140 screens. Every picture but Fossil dig's is heavier than the plan's guide of 49 draw calls and 8,000 triangles; `README.md` has the numbers under Dino Battle. The guide came from older, lighter models, and nobody has measured speed on a real device.
- The check found that the 3D picture went blank for one frame whenever it changed size (a phone turned, or quality stepped down). `src/three/stage.ts` now draws again after sizing.
- The show kit is merged: `src/three/director.ts` and `src/three/bursts.ts`, with a test page in `preview/show/`. A show lasts at most 3 seconds, a tap skips it, and it always finishes any step that changes the game.

## Never tested
- The level check has not been tried with a real child.
- Nothing has been tested on a real Fire tablet or in Safari on a real iPhone. 3D speed on the Fire tablet is the main risk: every game now draws 3D, and most pictures are 10,000 to 15,000 triangles.

## Building and deploying
- A push to `main` deploys to GitHub Pages through Actions.
- New spoken lines need clips. `voice.yml` makes them and commits them to the branch, then starts `test.yml` by hand, because GitHub holds test runs started by the Actions bot's own pushes.
- Never put `[skip ci]` in that bot commit. A squash merge copies the text into the commit on `main`, which skips the deploy.
