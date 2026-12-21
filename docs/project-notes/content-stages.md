# Sounds, words and stages

The content is in `src/content.ts`: 46 sounds and 157 words in 10 stages.

- Stages 1 to 8 follow the Letters and Sounds order.
- Stage 9 is two consonants together (stop, frog, train). It has 32 words and no new sounds, so it opens only once every earlier sound has been met.
- Stage 10 is magic e: a_e, i_e, o_e and u_e, shown on tiles as "a‑e". It was stage 9 before the consonant stage was added, so older pull requests call it stage 9.

## How magic e is taught
- Each long vowel is taught against its short partner. Meet the sound shows a pair: cap and cape, kit and kite, hop and hope, cub and cube.
- Once both are known, Sound hunt always offers the short and long partners together, and its hint plays short, then long.
- Blend it always offers the real partner word.
- a_e, i_e and o_e reuse the ai, igh and oa clips. u_e has its own clip, `yoo`.

A shortcut on the grown-ups page to jump ahead to magic e was suggested but never decided or built.
