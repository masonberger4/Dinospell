import { ALL_SOUNDS, ALL_WORDS, graphemes, soundOf, confusable, spell, vowelPartner, wordReady, wordSoundKey } from './content';

export type Random = () => number;

export function shuffle<T>(xs: T[], random: Random = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The long vowel paired with a short one, or the long vowel itself: "a" -> "a_e", "a_e" -> "a_e". */
export function longOf(letter: string): string | undefined {
  return ALL_SOUNDS.find((s) => s.short && (s.letter === letter || s.short === letter))?.letter;
}

/** The short or long partner of a vowel, when it has been met. */
export function huntPartner(target: string, introduced: string[]): string | undefined {
  const long = longOf(target);
  return long ? [long, soundOf(long).short!].find((l) => l !== target && introduced.includes(l)) : undefined;
}

/**
 * Sound hunt tiles: the right letter, its short/long partner if met, then random met
 * letters, never two tiles that can make the same sound. Fewer than 3 tiles if nothing else is left.
 */
export function huntChoices(target: string, introduced: string[], random: Random = Math.random): string[] {
  const picks = [target];
  const add = (l: string | undefined) => {
    if (l && picks.length < 3 && !picks.some((p) => confusable(p, l))) picks.push(l);
  };
  add(huntPartner(target, introduced));
  for (const l of shuffle(introduced, random)) add(l);
  return shuffle(picks, random);
}

/** Two wrong words for Blend it: the partner word first, then real words, then made-up swaps; none sounds like another pick. */
export function blendDistractors(target: string, introduced: string[], random: Random = Math.random): string[] {
  const known = new Set(introduced);
  const parts = graphemes(target);
  const picks: string[] = [];
  const keys = new Set([wordSoundKey(target)]);
  const add = (w: string) => {
    if (picks.length >= 2 || w === target || keys.has(wordSoundKey(w))) return;
    picks.push(w);
    keys.add(wordSoundKey(w));
  };
  // Its short or long partner first (cap / cape), so the vowel sound has to be read.
  const partner = vowelPartner(target, known);
  if (partner) add(partner);
  const real = ALL_WORDS.filter((w) => w !== target && w !== partner && graphemes(w).length === parts.length && wordReady(w, known));
  for (const w of shuffle(real, random)) add(w);
  // Not enough real words yet: swap one sound for another known sound.
  let guard = 0;
  while (picks.length < 2 && guard++ < 50) {
    const i = Math.floor(random() * parts.length);
    const l = introduced[Math.floor(random() * introduced.length)];
    // Keep a magic e word's vowel as it is: only swap consonants in and out.
    if (parts[i].includes('_') || l.includes('_')) continue;
    add(spell([...parts.slice(0, i), l, ...parts.slice(i + 1)]));
  }
  return picks;
}
