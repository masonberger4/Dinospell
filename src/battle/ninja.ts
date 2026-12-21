// Ninja Bip's rules, kept apart from the pictures so they can be tested.
// Every right answer throws a star: the boss's minions pop one per star, then the
// boss comes in for the rest of the round, one heart per question left, so
// its last heart goes on the round's last question. In a 10-question round
// that is 5 minions, then 5 hearts.

import { BIP_HEARTS } from './battle';

/** A boss's hearts in a full round of 10 questions. */
export const BOSS_HEARTS = 5;

export interface NinjaRecord {
  /** Missions won, against any boss. */
  wins: number;
  /** Times each boss was beaten, by boss id (see ninjaBosses.ts). */
  beaten: Record<string, number>;
  /** The boss of the last mission won, so the next one is someone else. */
  last?: string;
  /** Every arena fought in, so a newly unlocked one comes first. */
  placesSeen?: string[];
}

export const emptyNinja = (): NinjaRecord => ({ wins: 0, beaten: {} });

export interface NinjaState {
  phase: 'bots' | 'boss';
  /** Minions popped this mission. */
  popped: number;
  bip: number;
  /** Against the minions, at 1 heart Bip's shield is up and bumps do nothing. */
  shield: boolean;
  /** The boss's hearts. */
  boss: number;
  /** The hearts the boss came with. */
  bossMax: number;
  /** Times Bip ran out of hearts against the boss and got them back. */
  retries: number;
  won: boolean;
}

export function startNinja(): NinjaState {
  return { phase: 'bots', popped: 0, bip: BIP_HEARTS, shield: false, boss: BOSS_HEARTS, bossMax: BOSS_HEARTS, retries: 0, won: false };
}

/** The boss comes in with `hearts` hearts and Bip gets full hearts. */
function bossRound(s: NinjaState, hearts: number): NinjaState {
  return { ...s, phase: 'boss', bip: BIP_HEARTS, shield: false, boss: hearts, bossMax: hearts };
}

/**
 * A right answer throws a star. `left` is the questions still to ask in the
 * round after this one. A minion pops; once the questions left are no more
 * than the minions popped, the boss comes with one heart for each.
 * Against the boss a star takes one heart. The mission is won on the round's last
 * question whatever happens, so it always ends.
 */
export function ninjaHit(s: NinjaState, left: number): NinjaState {
  if (s.won) return s;
  if (s.phase === 'bots') {
    const t = { ...s, popped: s.popped + 1 };
    // A round too short for the boss to come still ends in a win.
    if (left <= 0) return { ...t, won: true };
    return left <= t.popped ? bossRound(t, Math.min(BOSS_HEARTS, left)) : t;
  }
  const boss = left <= 0 ? 0 : s.boss - 1;
  return { ...s, boss, won: boss <= 0 };
}

/** A wrong tap: a minion or the boss bumps Bip. */
export function ninjaBump(s: NinjaState): { state: NinjaState; retry: boolean } {
  if (s.won) return { state: s, retry: false };
  if (s.phase === 'bots') {
    const bip = Math.max(1, s.bip - 1);
    return { state: { ...s, bip, shield: bip === 1 }, retry: false };
  }
  const bip = s.bip - 1;
  if (bip > 0) return { state: { ...s, bip }, retry: false };
  // "Let's try again!": Bip's hearts fill up. The boss keeps the hearts
  // it has, so it still falls on the round's last question.
  return { state: { ...s, bip: BIP_HEARTS, retries: s.retries + 1 }, retry: true };
}
