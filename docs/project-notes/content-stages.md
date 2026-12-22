# Sounds, words and stages

The content is in `src/content.ts`: 72 sounds and 283 words in 16 stages.

- Stages 1 to 8 follow the Letters and Sounds order.
- Stage 9 is two consonants together (stop, frog, train). It has 32 words and no new sounds, so it opens only once every earlier sound has been met.
- Stage 10 is magic e: a_e, i_e, o_e and u_e, shown on tiles as "a‑e". It was stage 9 before the consonant stage was added, so older pull requests call it stage 9.
- Stages 11 to 16 are the letter teams, 126 words.

## How magic e is taught
- Each long vowel is taught against its short partner. Meet the sound shows a pair: cap and cape, kit and kite, hop and hope, cub and cube.
- Once both are known, Sound hunt always offers the short and long partners together, and its hint plays short, then long.
- Blend it always offers the real partner word.
- a_e, i_e and o_e reuse the ai, igh and oa clips. u_e has its own clip, `yoo`.

## Letter teams (chosen by the owner, built 2026-12-22)
`README.md` lists the 26 teams by stage. The owner's choices:
- They come after magic e, as new stages.
- Endings such as ing are one tile, said as one chunk.
- When teams share a sound, teach one first (er) and the others (ir, ur) a little later.
- Every team has a picture word and 4 to 6 easy words. A word appears only after every sound in it has been met.
- Stars, stickers and trophies already earned are kept.
- kn, wr, -ed and -le are left for later.

How they were built:
- The second oo (book) and ow (snow) have their own ids, `oo2` and `ow2`. `showLetter` writes them as oo and ow.
- A word is split with the teams its own stage knows, so "ring" stays r, i, ng.
- One tile applies to Sound hunt. The spelling games spell a team letter by letter, like sh. That is the builder's reading, and the owner has not been asked.
- `riverRocks` (`src/battle/lava.ts`) and `wordCars` (`src/train/train.ts`) both count one per written letter. Change them together.
- Keep words to 5 letters. A 7-letter word ran off the side of Volcano run and Egg hatch at 390 px wide.
- The builder picked the words. Nobody has checked every new word clip by ear; speech recognition could not make out "paw".

A shortcut on the grown-ups page to jump ahead to magic e was suggested but never decided or built.
