// The rules of a battle, kept apart from the pictures so they can be tested.
// The learning engine still picks every question; a battle only turns each
// answer into hearts.

export interface Opponent {
  id: string;
  name: string;
  /** What kind of robot dinosaur it is, for the 3D model. */
  kind: 'rex' | 'triceratops' | 'raptor';
  hearts: number;
  /** Battles won before this opponent can turn up. */
  unlockAt: number;
  boss?: boolean;
}

export interface BattleRecord {
  /** Battles won in Dino Battle. */
  wins: number;
  /** Times each opponent was beaten, by id. */
  beaten: Record<string, number>;
  /** The opponent of the last battle, so the next one is someone else. */
  last?: string;
  /** Bosses beaten at least once. */
  bosses: string[];
}

export const emptyRecord = (): BattleRecord => ({ wins: 0, beaten: {}, bosses: [] });

export const BIP_HEARTS = 3;

export interface BattleState {
  oppMax: number;
  /** Opponent hearts left. Normal opponents lose part of a heart, so this can be fractional. */
  opp: number;
  bip: number;
  boss: boolean;
  /** Normal battles: at 1 heart Bip's shield is up and bumps do nothing. */
  shield: boolean;
  /** Boss battles only: Bip ran out of hearts and the fight starts again. */
  retries: number;
  won: boolean;
}

/** Hearts left under which a normal opponent's hearts all look empty. */
export const EMPTY_HEARTS = 0.2;

export function startBattle(o: Opponent): BattleState {
  return { oppMax: o.hearts, opp: o.hearts, bip: BIP_HEARTS, boss: !!o.boss, shield: false, retries: 0, won: false };
}

/** A wrong tap: the opponent bumps Bip. Returns the new state and whether the boss fight restarts. */
export function bump(s: BattleState): { state: BattleState; retry: boolean } {
  if (s.won) return { state: s, retry: false };
  if (!s.boss) {
    const bip = Math.max(1, s.bip - 1);
    return { state: { ...s, bip, shield: bip === 1 }, retry: false };
  }
  const bip = s.bip - 1;
  if (bip > 0) return { state: { ...s, bip }, retry: false };
  // Only a boss can win. "Let's try again!": full hearts on both sides.
  return { state: { ...s, bip: BIP_HEARTS, opp: s.oppMax, retries: s.retries + 1 }, retry: true };
}

/**
 * A right answer lands an attack. `done` is questions answered so far, this one
 * included, and `left` the questions still waiting in the session.
 *
 * A normal opponent's hearts follow the session, so it falls on the last
 * question, or sooner once its hearts are gone: one session is one battle, and
 * it always ends in a win. A boss loses one heart a hit and can outlast the questions.
 */
export function hit(s: BattleState, done: number, left: number): BattleState {
  if (s.won) return s;
  if (s.boss) {
    const opp = s.opp - 1;
    return { ...s, opp, won: opp <= 0 };
  }
  if (left <= 0) return { ...s, opp: 0, won: true };
  // Hearts are fractional, so every hit shows: at least a fifth of what is left
  // comes off, and more when the session is nearly over. Never empty-looking until it falls.
  const target = (s.oppMax * left) / (done + left);
  const opp = Math.min(target, s.opp * 0.8);
  // Below this the hearts are drawn empty, so the opponent falls even if misses
  // and bonus sounds keep the queue from draining.
  if (opp < EMPTY_HEARTS) return { ...s, opp: 0, won: true };
  return { ...s, opp };
}

/** Who to fight next: a newly unlocked opponent first, otherwise anyone but last time's. */
export function pickOpponent(list: Opponent[], rec: BattleRecord, rand: () => number = Math.random): Opponent {
  const open = list.filter((o) => !o.boss && o.unlockAt <= rec.wins);
  const fresh = open.find((o) => !rec.beaten[o.id]);
  if (fresh) return fresh;
  const others = open.filter((o) => o.id !== rec.last);
  const pool = others.length ? others : open;
  return pool[Math.floor(rand() * pool.length)];
}

/** Record a win against an opponent. */
export function recordWin(rec: BattleRecord, o: Opponent): BattleRecord {
  return {
    ...rec,
    wins: rec.wins + 1,
    beaten: { ...rec.beaten, [o.id]: (rec.beaten[o.id] ?? 0) + 1 },
    last: o.id,
    bosses: o.boss && !rec.bosses.includes(o.id) ? [...rec.bosses, o.id] : rec.bosses,
  };
}

export type Move = 'zap' | 'spin' | 'roar';

/** Bip's attack depends on the question: Sound hunt zaps, Blend it spins, magic e vowels roar. */
export function moveFor(card: { kind: string; target: string }): Move {
  if (card.kind === 'read') return 'spin';
  return card.target.includes('_') ? 'roar' : 'zap';
}
