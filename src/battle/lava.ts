// Lava river's rules, kept apart from the pictures so they can be tested.
// Each question is one river and each letter of its word is one rock. A right
// letter takes Bip one rock on; a wrong one drops him in with a plop, he loses
// a heart and comes back where he stood. With no hearts left the river starts
// over with its right rocks glowing. The state is plain data and holds all of
// this, so a break in the middle of a river comes back to the same rock.

import type { Card, Outcome } from '../engine/scheduler';
import { helpFor, trainOutcome, wordCars } from '../train/train';
import { chargeMeter, emptyMeter, type Meter } from './power';

/** Rivers in a round, before the volcano. */
export const RIVERS = 3;
/** Bip's hearts at the start of each river. */
export const LAVA_HEARTS = 3;

export interface LavaState {
  /** Rivers crossed so far. */
  rivers: number;
  /** Rocks crossed in this river: 0 is the near bank, 2 is standing on the second rock. */
  rock: number;
  hearts: number;
  /** This river has started over, so the right rock glows at every step. */
  retry: boolean;
  /** Falls on the way to each rock of this river, the tries before it started over included. */
  falls: number[];
  /** The furthest rock reached in this river, on any try: a rock pays its star once. */
  reached: number;
  /** Rocks reached this round, one star each. The bonus stars are `meter.supers`. */
  stars: number;
  /** The power meter, charged by each new rock. */
  meter: Meter;
  /** The last river is crossed: Bip is at the volcano. */
  won: boolean;
}

const freshRiver = () => ({ rock: 0, hearts: LAVA_HEARTS, retry: false, falls: [], reached: 0 });

export const startLava = (): LavaState => ({ rivers: 0, ...freshRiver(), stars: 0, meter: emptyMeter(), won: false });

/** The rocks in a card's river, the same as its train cars: one per letter of a word (an ending such as ing is one), or a single one for a sound. */
export const riverRocks = (card: Card): number => (card.kind === 'sound' ? 1 : wordCars(card.target).length);

const fallsAt = (s: LavaState, rock: number) => s.falls[rock] ?? 0;

/** The next rock glows: after two falls on the way to it, or all along a river that started over. */
export const rockGlows = (s: LavaState): boolean => s.retry || helpFor(fallsAt(s, s.rock)) === 'glow';

/**
 * A right letter: Bip hops to the next of the river's `rocks`. A rock reached for
 * the first time pays a star, and with no fall on the way to it also fills a pip;
 * the third pip makes the hop a super jump.
 */
export function lavaHop(s: LavaState, rocks: number): { state: LavaState; star: boolean; super: boolean } {
  if (s.won || s.rock >= rocks) return { state: s, star: false, super: false };
  const rock = s.rock + 1;
  if (rock <= s.reached) return { state: { ...s, rock }, star: false, super: false };
  const charged = chargeMeter(s.meter, fallsAt(s, s.rock));
  return { state: { ...s, rock, reached: rock, stars: s.stars + 1, meter: charged.meter }, star: true, super: charged.super };
}

/** A wrong letter: Bip falls in, loses a heart and is back where he stood, or on the near bank when it was his last. */
export function lavaFall(s: LavaState): { state: LavaState; restart: boolean } {
  if (s.won) return { state: s, restart: false };
  const falls = Array.from({ length: Math.max(s.falls.length, s.rock + 1) }, (_, i) => fallsAt(s, i) + (i === s.rock ? 1 : 0));
  if (s.hearts > 1) return { state: { ...s, falls, hearts: s.hearts - 1 }, restart: false };
  return { state: { ...s, falls, rock: 0, hearts: LAVA_HEARTS, retry: true }, restart: true };
}

/** How the river went, for the learning engine: every fall counts, and any glowing rock means the answer was shown. */
export function riverOutcome(s: LavaState): { outcome: Outcome; wrongTaps: number } {
  const o = trainOutcome(s.falls);
  return s.retry ? { ...o, outcome: 'shown' } : o;
}

/** Bip is on the far bank. `left` is the rivers still to cross; the round is won when there are none. */
export function lavaCross(s: LavaState, left: number): LavaState {
  if (s.won) return s;
  return { ...s, ...freshRiver(), rivers: s.rivers + 1, won: left <= 0 };
}
