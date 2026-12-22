# Bip's voice and audio loading

## Voice
- Every spoken line is in `src/lines.ts`. The free Kokoro voice `af_heart` makes the clips in GitHub Actions (`voice.yml`), on any branch other than `main` when a push changes `src/`.
- Words the child spells or reads, and picture phrases ("Like duck."), are not made there. `scripts/make_words.py` makes them in `public/words/` with the clearer voice `af_sarah`, cut from a sentence. A word said on its own by `af_heart` was often misheard ("pin" as "pen"). A new word needs a pronunciation in that script; `npm test` fails if its clip is missing.
- The owner compared five deliveries by ear and picked "slow and lively". `scripts/make_voice.py` makes each sentence on its own at speed 0.8 with a wider rise and fall in pitch (1.25), and puts a 0.35 s pause between sentences. Do not go back to whole lines in one go: Kokoro runs short sentences together ("Yes! You fixed it!").
- Kokoro leaves about 1 second of silence around a line. The script cuts it to 0.1 s at each end and matches the loudness of the word clips. The pauses between clips are set in `gapBetween()` in `src/audio.ts`.
- Slowed sentences got a stray "uh" before them ("ROAR" was heard as "Aurora") and an "s" after them. `LEAD` and `TAIL` in the script stop that. If you change the speed, check the clips with speech recognition again: too short a `LEAD` loses the first sound.
- Kokoro spells out sounds like "Grr" ("gee are are"). `SOUNDS` in the script says how to say them. Add any new one there.
- The browser's built-in voice was too hard to understand, so every line needs a recorded clip. `npm test` fails if one is missing.
- `voice.yml` runs Kokoro from its ONNX files on GitHub, without torch. Versions are pinned in `scripts/voice-requirements.txt`.
- The owner compared the old and new word clips and prefers the new ones. Do not go back to slowed-down word clips: they were misheard most often.
- The Kitkit School recordings were not used for whole words. The main speaker sounds British, and clear American takes cover fewer than half of the words.
- Do not push to a branch while `voice.yml` is running, because its commit then fails. Wait for its commit, or run it again.

## New audio loads by itself after an update
- The build hashes every mp3, and `clipUrl()` in `src/audio.ts` adds the hash to the address. New audio code must use `clipUrl()`, never a bare path. There is no version to bump by hand.
- `public/sw.js` always checks the server for pages and data files, and passes audio through untouched, because Safari needs its Range headers.
- Changing the cache name in `public/sw.js` clears old copies for everyone. Saved progress is not affected.
