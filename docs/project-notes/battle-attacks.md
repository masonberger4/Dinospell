# Bip's attacks

- Bip has 20 attacks, listed in `src/battle/attacks.ts` and animated in `src/three/moves.ts`.
- They come from a shuffled bag that carries over between battles: all 20 play before any repeats, and none plays twice in a row. The attack does not depend on the question type, although `README.md` still says so in its Dino Battle section.
- `flyPart` in `moves.ts` takes off Bip's head, jaw or arm and puts it back.
- `npm run build:attack-preview` builds a page for watching every attack.

The random order, the bigger finish on the last hit and the speeds were the builder's choices. The owner has not confirmed them.
