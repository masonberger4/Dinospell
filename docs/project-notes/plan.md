# Plan and status

## Built (2026-12-21)
- Six games on the home screen: Dino Battle, Ninja Bip, Letter train, Egg hatch, Volcano run and Fossil dig.
- Around them: sticker shop and Bip outfits, Trophy room, fossil museum, nursery, reading trophies and the power meter.
- `README.md` describes each one. Its Status section still describes milestone 1 and is out of date.

## Pacing
- A round asks at most 10 questions. Only a missed card comes back in the round, after 2 others.
- Each round adds up to 2 new words, newest stage first.
- In a simulation of a child who gets everything right, playing only Dino Battle and Ninja Bip, all 46 sounds were met by round 27 and all 157 words by round 83.

## Not built
- A placement check for children who already know some sounds.
- The planned activities First sound, What sound?, sight words and Silly sentences.
- The full progress chart for grown-ups.
- Five more planned games: Dino Derby, Volcano Escape, Space Blaster, Egg Rescue and Robot Builder. Volcano run and Egg hatch were built later on similar themes. Whether they replace two of these is not recorded.

## Never tested
- Nothing has been tested on a real Fire tablet. 3D speed there is the main risk.

## Building and deploying
- A push to `main` deploys to GitHub Pages through Actions.
- New spoken lines need clips. `voice.yml` makes them and commits them to the branch, then starts `test.yml` by hand, because GitHub holds test runs started by the Actions bot's own pushes.
- Never put `[skip ci]` in that bot commit. A squash merge copies the text into the commit on `main`, which skips the deploy.
