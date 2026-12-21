// The rules of a battle, kept apart from the pictures so they can be tested.
// The learning engine still picks every question; a battle only turns each
// answer into hearts.

export interface Opponent {
  id: string;
  name: string;
  /** What kind of robot dinosaur it is, for the 3D model. */
  kind: 'rex' | 'triceratops' | 'raptor' | 'duckbill' | 'longneck' | 'spino' | 'tumbler';
  hearts: number;
  /** Battles won before this opponent can turn up. */
  unlockAt: number;
  /** Reading trophies the child needs first (see ROAD_UNLOCKS); missing means none. */
  trophy?: number;
  /** A boss does not join the ordinary turns: it comes when `dueBoss` says. It fights like any opponent. */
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
  /** The arena of the last battle won, so the next one is somewhere else. Missing in a record from before the places. */
  place?: string;
  /** Every arena fought in, so a newly unlocked one comes first. */
  placesSeen?: string[];
  /** `wins` when a boss was last beaten: it comes back BOSS_EVERY wins later. */
  bossAt?: number;
}

/** Dino Battle wins between one visit of a boss and the next. */
export const BOSS_EVERY = 5;

export const emptyRecord = (): BattleRecord => ({ wins: 0, beaten: {}, bosses: [] });

export const BIP_HEARTS = 3;

export interface BattleState {
  oppMax: number;
  /** Opponent hearts left. Normal opponents lose part of a heart, so this can be fractional. */
  opp: number;
  bip: number;
  /** At 1 heart Bip's shield is up and bumps do nothing, so a battle is always won. */
  shield: boolean;
  won: boolean;
}

/** Hearts left under which a normal opponent's hearts all look empty. */
export const EMPTY_HEARTS = 0.2;

export function startBattle(o: Opponent): BattleState {
  return { oppMax: o.hearts, opp: o.hearts, bip: BIP_HEARTS, shield: false, won: false };
}

/** A wrong tap: the opponent bumps Bip, who never drops below 1 heart. */
export function bump(s: BattleState): BattleState {
  if (s.won) return s;
  const bip = Math.max(1, s.bip - 1);
  return { ...s, bip, shield: bip === 1 };
}

/**
 * A right answer lands an attack. `done` is questions answered so far, this one
 * included, and `left` the questions still waiting in the session.
 *
 * Every opponent's hearts follow the session, so it falls on the last
 * question, or sooner once its hearts are gone: one session is one battle, and
 * it always ends in a win.
 */
export function hit(s: BattleState, done: number, left: number): BattleState {
  if (s.won) return s;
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

/** Who to fight next: a newly unlocked opponent first, otherwise anyone but last time's. Ninja Bip picks its bosses with it too. `trophies` are the reading trophies whose unlocks a trophy moment has revealed (`Progress.revealed`), never `Progress.trophies`, which can run ahead of what the child has seen. */
export function pickOpponent<O extends { id: string; unlockAt: number; trophy?: number; boss?: boolean }>(
  list: O[],
  rec: Pick<BattleRecord, 'wins' | 'beaten' | 'last'>,
  rand: () => number = Math.random,
  trophies = 0,
): O {
  const open = list.filter((o) => !o.boss && o.unlockAt <= rec.wins && (o.trophy ?? 0) <= trophies);
  const fresh = open.find((o) => !rec.beaten[o.id]);
  if (fresh) return fresh;
  const others = open.filter((o) => o.id !== rec.last);
  const pool = others.length ? others : open;
  return pool[Math.floor(rand() * pool.length)];
}

/** The boss who is due: unlocked by the road, and never beaten or last beaten BOSS_EVERY wins ago. */
export function dueBoss<O extends { id: string; trophy?: number; boss?: boolean }>(list: O[], rec: BattleRecord, trophies: number): O | undefined {
  return list.find((o) => o.boss && (o.trophy ?? 0) <= trophies && (!rec.beaten[o.id] || rec.wins - (rec.bossAt ?? 0) >= BOSS_EVERY));
}

/** Record a win against an opponent, in the arena `place` when it is known. */
export function recordWin(rec: BattleRecord, o: Opponent, place?: string): BattleRecord {
  const wins = rec.wins + 1;
  return {
    ...rec,
    wins,
    beaten: { ...rec.beaten, [o.id]: (rec.beaten[o.id] ?? 0) + 1 },
    last: o.id,
    bosses: o.boss && !rec.bosses.includes(o.id) ? [...rec.bosses, o.id] : rec.bosses,
    ...(o.boss ? { bossAt: wins } : {}),
    ...(place ? { place, placesSeen: [...new Set([...(rec.placesSeen ?? []), place])] } : {}),
  };
}
