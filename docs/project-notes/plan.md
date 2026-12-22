# Plan and status

## Built (2026-12-21)
- Six games on the home screen: Dino Battle, Ninja Bip, Letter train, Egg hatch, Volcano run and Fossil dig.
- Around them: sticker shop and Bip outfits, Trophy room, fossil museum, nursery, reading trophies and the power meter.
- `README.md` describes each one. Its Status section still describes milestone 1 and is out of date.

## Pacing
- A round asks at most 10 questions. Only a missed card comes back in the round, after 2 others.
- New words follow the last round's score, 2 to 5 a round, newest stage first (`newWordsAllowed` in `src/engine/scheduler.ts`). A round never adds more than 7 new cards in all. Due sounds come before due words in the same box.
- Try it first: a new sound is asked once before its lesson. A right answer skips the lesson, and a miss later in the round brings it back.
- Level check: a grown-up starts it from the grown-ups page, as a battle with Tumbles the training bot. It takes big jumps, then narrows in, and asks at most 25 questions. Known cards go to box 3 for light review, and the same page can undo it (`src/engine/check.ts`). It checks reading only, so spelling cards are not marked as known.
- In a simulation of a child who gets everything right, playing only Dino Battle and Ninja Bip, all words were met by round 38. All sounds were met by round 27, or by round 10 when the child already knows them and skips the lessons.
- The owner chose the check, the light review, words that follow the score, trying first, and that only a grown-up starts the check. The builder chose the name and look of Tumbles, forgiving one slip per stage, and asking the edge stage twice.

## Not built
- The planned activities First sound, What sound?, sight words and Silly sentences.
- The full progress chart for grown-ups.
- Five more planned games: Dino Derby, Volcano Escape, Space Blaster, Egg Rescue and Robot Builder. Volcano run and Egg hatch were built later on similar themes. Whether they replace two of these is not recorded.

## Being built (2026-12-22)
- Letter teams such as er, ing and ow ([content-stages.md](content-stages.md)).
- The lava river game, which replaces Volcano run ([battle-games.md](battle-games.md)).
- A plan to make Letter train, Egg hatch and Fossil dig fit phones and look more 3D. The owner has not chosen its options yet.

## Never tested
- The level check has not been tried with a real child.
- Nothing has been tested on a real Fire tablet. 3D speed there is the main risk.

## Building and deploying
- A push to `main` deploys to GitHub Pages through Actions.
- New spoken lines need clips. `voice.yml` makes them and commits them to the branch, then starts `test.yml` by hand, because GitHub holds test runs started by the Actions bot's own pushes.
- Never put `[skip ci]` in that bot commit. A squash merge copies the text into the commit on `main`, which skips the deploy.
