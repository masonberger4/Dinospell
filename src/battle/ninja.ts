// Ninja Bip's rules, kept apart from the pictures so they can be tested.
// Every right answer throws a star: Gloom Bots pop one per star, then Captain
// Grumble flies in for the last questions of the session. Only the boss can
// win: if Bip runs out of hearts against him, the boss round starts again.

import { BIP_HEARTS } from './battle';

/** Captain Grumble's hearts: a 3 hit round. */
export const BOSS_HEARTS = 3;
/** Captain Grumble turns up for the session's last questions. */
export const BOSS_QUESTIONS = 3;

export interface NinjaRecord {
  /** Missions won, so every Captain Grumble beaten. */
  wins: number;
}

export const emptyNinja = (): NinjaRecord => ({ wins: 0 });

export interface NinjaState {
  phase: 'bots' | 'boss';
  /** Gloom Bots popped this mission. */
  popped: number;
  bip: number;
  /** Against Gloom Bots, at 1 heart Bip's shield is up and bumps do nothing. */
  shield: boolean;
  /** Captain Grumble's hearts. */
  boss: number;
  /** Times Captain Grumble won and the boss round started again. */
  retries: number;
  won: boolean;
}

export function startNinja(): NinjaState {
  return { phase: 'bots', popped: 0, bip: BIP_HEARTS, shield: false, boss: BOSS_HEARTS, retries: 0, won: false };
}

/** The boss round: Captain Grumble flies in and Bip gets full hearts. */
function bossRound(s: NinjaState): NinjaState {
  return { ...s, phase: 'boss', bip: BIP_HEARTS, shield: false, boss: BOSS_HEARTS };
}

/**
 * A right answer throws a star. `left` is the questions still waiting in the
 * session after this one. A Gloom Bot pops; once only the last few questions
 * are left, Captain Grumble comes. Against him a star takes one heart.
 */
export function ninjaHit(s: NinjaState, left: number): NinjaState {
  if (s.won) return s;
  if (s.phase === 'bots') {
    const t = { ...s, popped: s.popped + 1 };
    return left <= BOSS_QUESTIONS ? bossRound(t) : t;
  }
  const boss = s.boss - 1;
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
  // "Let's try again!": full hearts on both sides, the boss round restarts.
  return { state: { ...s, bip: BIP_HEARTS, boss: BOSS_HEARTS, retries: s.retries + 1 }, retry: true };
}

/**
 * The session's questions ran out but Captain Grumble is still flying: one
 * more question, from this session's cards. Cards missed this session come
 * first, never the card just asked. Returns null if there is nothing to ask.
 */
export function extraCard(asked: string[], missed: string[], last: string | null, rand: () => number = Math.random): string | null {
  const pick = (ids: string[]) => {
    const pool = ids.filter((id) => id !== last);
    return pool.length ? pool[Math.floor(rand() * pool.length)] : null;
  };
  return pick(missed) ?? pick(asked) ?? last;
}
