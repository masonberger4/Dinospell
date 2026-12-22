// Letter train rules: which cars a word needs, which spare cars wait in the yard, which cars
// wait in the shed, and how wrong cars make an outcome. No React, so the tests can play them.
import { ALL_SOUNDS, blendClip, isChunk, letterParts, sameSound, showLetter, soundOf } from '../content';
import { huntChoices, shuffle, type Random } from '../choices';
import type { Card, Outcome } from '../engine/scheduler';

/** The spare cars in a yard: set by the preview of the plan the captain approved. */
export const SPARE_CARS = 1;

const VOWELS = ['a', 'e', 'i', 'o', 'u'];

/** One flatcar's load: a letter, or a whole ending such as "ing", and the sound it joins in. */
export interface Car {
  letter: string;
  /** The sound this letter is part of: a sound card's whole letter, or a word's sound such as "sh" or "a_e". */
  sound: string;
  /** This letter is the last of its sound, so the sound plays when it couples; earlier letters of the sound couple silently. */
  plays: boolean;
  /** Letters that make one sound share a group: sh, ck, ai, and a with its magic e. */
  group: number;
  /** The word's own clip for this sound, when it differs from the sound's usual one (the th of "this"). */
  clip?: string;
}

/** A letter crate in the yard. A crate for a car carries its slot; a spare has none. */
export interface Crate {
  id: string;
  letter: string;
  slot?: number;
}

export interface Train {
  cars: Car[];
  crates: Crate[];
}

/** The clip a lone letter makes, or undefined for a letter the game has no sound for. */
const letterClip = (letter: string): string | undefined => ALL_SOUNDS.find((s) => s.letter === letter)?.clip;

/** The cars of a word in spelling order: one per letter, but a taught ending (the ing of "sing") is one car, said as one chunk. */
export function wordCars(word: string): Car[] {
  const { sounds, letterSound } = letterParts(word);
  return [...word].flatMap((letter, i): Car[] => {
    const g = letterSound[i];
    const sound = sounds[g];
    if (isChunk(sound)) return letterSound.indexOf(g) === i ? [{ letter: sound, sound, plays: true, group: g }] : [];
    return [{ letter, sound, plays: letterSound.lastIndexOf(g) === i, group: g, clip: blendClip(word, sound) }];
  });
}

/**
 * Cars that wait in a shed until their slot is next: a car whose lone-letter sound matches
 * an earlier car with a different letter (the k of "cake", the c and second k of "kick").
 * Otherwise the child could tell c from k by ear and not need to know the spelling.
 */
export function shedCars(cars: Car[]): boolean[] {
  return cars.map((car, i) => {
    const clip = letterClip(car.letter);
    return clip !== undefined && cars.slice(0, i).some((c) => c.letter !== car.letter && letterClip(c.letter) === clip);
  });
}

/**
 * Letters that would spell a sound of the word another taught way: the i and u of ir and ur beside
 * "her", the a of ea beside "feet". The child cannot tell by ear that such a spare is wrong.
 */
function otherSpellings(cars: Car[]): Set<string> {
  const out = new Set<string>();
  for (const { sound } of cars) {
    const shown = showLetter(sound);
    if (shown.length < 2) continue;
    for (const s of ALL_SOUNDS) {
      const other = showLetter(s.letter);
      if (sameSound(sound, s.letter) && other.length === shown.length) for (const l of other) if (!shown.includes(l)) out.add(l);
    }
  }
  return out;
}

/**
 * Spare letters for a word's yard: one vowel not in the word when one is met, then
 * consonants, all from met sounds. A spare never sounds like a car of the word, and never
 * like another spare, nor would it spell the word's sound another way, so there are fewer spares rather than a twin.
 */
export function spareLetters(word: string, introduced: string[], count: number, random: Random = Math.random): string[] {
  const cars = wordCars(word);
  const taken = new Set<string>();
  for (const c of cars) {
    taken.add(soundOf(c.sound).clip);
    const own = letterClip(c.letter);
    if (own) taken.add(own);
    if (c.clip) taken.add(c.clip);
  }
  const letters = new Set([...word, ...otherSpellings(cars)]);
  const pool = shuffle(
    introduced.filter((l) => l.length === 1 && !letters.has(l) && letterClip(l) !== undefined),
    random,
  );
  // The first vowel in the shuffled pool goes first, then the consonants in order.
  const ordered = [...pool.filter((l) => VOWELS.includes(l)).slice(0, 1), ...pool.filter((l) => !VOWELS.includes(l))];
  const spares: string[] = [];
  for (const l of ordered) {
    const clip = letterClip(l)!;
    if (spares.length >= count || taken.has(clip)) continue;
    spares.push(l);
    taken.add(clip);
  }
  return spares;
}

/** The yard for a card: a word's cars and spares shuffled, or a sound card's tiles as one-car crates. */
export function buildTrain(card: Card, introduced: string[], spares: number = SPARE_CARS, random: Random = Math.random): Train {
  if (card.kind === 'sound') {
    const sound = card.target;
    return {
      cars: [{ letter: sound, sound, plays: true, group: 0 }],
      crates: huntChoices(sound, introduced, random).map((letter, i) => ({ id: `t${i}`, letter, ...(letter === sound ? { slot: 0 } : {}) })),
    };
  }
  const cars = wordCars(card.target);
  const crates: Crate[] = [
    ...cars.map((c, slot) => ({ id: `c${slot}`, letter: c.letter, slot })),
    ...spareLetters(card.target, introduced, spares, random).map((letter, i) => ({ id: `s${i}`, letter })),
  ];
  return { cars, crates: shuffle(crates, random) };
}

/**
 * The crates the child sees with `slot` next: every crate not yet coupled or faded, except a
 * shed car, which appears only once its own slot is next.
 */
export function visibleCrates(train: Train, gone: ReadonlySet<string>, slot: number): Crate[] {
  const shed = shedCars(train.cars);
  return train.crates.filter((c) => !gone.has(c.id) && !(c.slot !== undefined && shed[c.slot] && c.slot !== slot));
}

/** A crate is right when its letter is the next car's: a twin crate (the second d of "dad") will do. */
export const fitsSlot = (train: Train, crate: Crate, slot: number): boolean => crate.letter === train.cars[slot]?.letter;

/** What a wrong car at a slot brings: the first a hint (the word said slowly, the next sound), the second the right car glowing. */
export type Help = 'hint' | 'glow';
export const helpFor = (wrongAtSlot: number): Help => (wrongAtSlot >= 2 ? 'glow' : 'hint');

/**
 * How a train went, from the wrong cars at each slot: clean with none, shown if any slot
 * needed its right car to glow, otherwise hint. A slow train is still clean.
 */
export function trainOutcome(wrongBySlot: number[]): { outcome: Outcome; wrongTaps: number } {
  const wrongTaps = wrongBySlot.reduce((a, b) => a + b, 0);
  const outcome: Outcome = wrongBySlot.some((w) => w >= 2) ? 'shown' : wrongTaps > 0 ? 'hint' : 'clean';
  return { outcome, wrongTaps };
}

/**
 * How many cars wide a word is on screen: a letter team on one car (the ing of "sing") is drawn
 * half as wide again. Egg hatch counts its spaces the same way.
 */
export const carWidths = (cars: readonly { letter: string }[]): number => cars.reduce((n, c) => n + (c.letter.length > 2 ? 1.5 : 1), 0);
