// Ninja Bip's rules, kept apart from the pictures so they can be tested.
// Every right answer throws a star: Gloom Bots pop one per star, then Captain
// Grumble flies in for the rest of the round, one heart per question left, so
// his last heart goes on the round's last question. In a 10-question round
// that is 5 Gloom Bots, then 5 hearts.

import { BIP_HEARTS } from './battle';

/** Captain Grumble's hearts in a full round of 10 questions. */
export const BOSS_HEARTS = 5;

export interface NinjaRecord {
  /** Missions won, against any boss. */
  wins: number;
  /** Times each boss was beaten, by boss id (see ninjaBosses.ts). */
  beaten: Record<string, number>;
  /** The boss of the last mission won, so the next one is someone else. */
  last?: string;
}

export const emptyNinja = (): NinjaRecord => ({ wins: 0, beaten: {} });

export interface NinjaState {
  phase: 'bots' | 'boss';
  /** Gloom Bots popped this mission. */
  popped: number;
  bip: number;
  /** Against Gloom Bots, at 1 heart Bip's shield is up and bumps do nothing. */
  shield: boolean;
  /** Captain Grumble's hearts. */
  boss: number;
  /** The hearts Captain Grumble came with. */
  bossMax: number;
  /** Times Bip ran out of hearts against Captain Grumble and got them back. */
  retries: number;
  won: boolean;
}

export function startNinja(): NinjaState {
  return { phase: 'bots', popped: 0, bip: BIP_HEARTS, shield: false, boss: BOSS_HEARTS, bossMax: BOSS_HEARTS, retries: 0, won: false };
}

/** Captain Grumble flies in with `hearts` hearts and Bip gets full hearts. */
function bossRound(s: NinjaState, hearts: number): NinjaState {
  return { ...s, phase: 'boss', bip: BIP_HEARTS, shield: false, boss: hearts, bossMax: hearts };
}

/**
 * A right answer throws a star. `left` is the questions still to ask in the
 * round after this one. A Gloom Bot pops; once the questions left are no more
 * than the Gloom Bots popped, Captain Grumble comes with one heart for each.
 * Against him a star takes one heart. The mission is won on the round's last
 * question whatever happens, so it always ends.
 */
export function ninjaHit(s: NinjaState, left: number): NinjaState {
  if (s.won) return s;
  if (s.phase === 'bots') {
    const t = { ...s, popped: s.popped + 1 };
    // A round too short for Captain Grumble to come still ends in a win.
    if (left <= 0) return { ...t, won: true };
    return left <= t.popped ? bossRound(t, Math.min(BOSS_HEARTS, left)) : t;
  }
  const boss = left <= 0 ? 0 : s.boss - 1;
  return { ...s, boss, won: boss <= 0 };
}

/** A wrong tap: a Gloom Bot or Captain Grumble bumps Bip. */
export function ninjaBump(s: NinjaState): { state: NinjaState; retry: boolean } {
  if (s.won) return { state: s, retry: false };
  if (s.phase === 'bots') {
    const bip = Math.max(1, s.bip - 1);
    return { state: { ...s, bip, shield: bip === 1 }, retry: false };
  }
  const bip = s.bip - 1;
  if (bip > 0) return { state: { ...s, bip }, retry: false };
  // "Let's try again!": Bip's hearts fill up. Captain Grumble keeps the hearts
  // he has, so he still falls on the round's last question.
  return { state: { ...s, bip: BIP_HEARTS, retries: s.retries + 1 }, retry: true };
}
