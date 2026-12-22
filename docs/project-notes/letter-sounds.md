# Letter sounds

`README.md` explains how the clips are made and checked. These are the rules and lessons behind it.

## The owner's rules
- No effects or processing on voiced sounds. Stretching and pitch processing made m and n sound electronic.
- Hold long consonants such as m and n, the way s is held, but only if the voice really holds them.
- A pure sound comes with its picture word ("mmm, like mouse"). Blending uses the pure sounds alone.
- Only real people's recordings, from open-licensed sources. No computer voice, no stretching, no effects. The owner heard voice-model remakes beside the recordings and turned them down as robotic.
- Do not plan on the owner recording them.
- The owner's ear decides. Offer clips side by side; measurements once favoured the voice model over the recordings the owner preferred.

## Now
- All 51 clips, 13 of them added for the letter teams, are Kitkit School recordings (Apache 2.0 and CC BY 4.0, credited in the game). `scripts/import_kitkit.py` makes them again.
- Kitkit School has a second take of most sounds. The owner chose it for all 22 sounds offered.
- `scripts/check_sounds.py` accepts a, u, th (thumb) and ng as chosen by ear.

## Lessons
The first, second and third are from when the voice model made the clips.
- Very short vowels stretched to about 2.5 times their length sounded wrong. Cut them from slowly spoken words instead.
- The first g, b and d clips were about 60 ms long and could not be heard. A short lead of silence and a longer clip fixed that.
- The voice model can hum m, n and ng for about 0.45 s when asked for a string of them. Asking for l, v, z or r the same way gave a plain hum.
- The recorder page at `/record/` and `scripts/import_recordings.py` still exist but are not used.
