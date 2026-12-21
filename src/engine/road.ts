import { ALL_SOUNDS, ALL_WORDS } from '../content';
import type { Card } from './scheduler';

/** Everything the road counts: every sound and every word the game teaches. */
export const ROAD_TOTAL = ALL_SOUNDS.length + ALL_WORDS.length;

/**
 * The reading road: one trophy for every 20 sounds and words met, in any game, and the last when every
 * one is met: every sound (magic e and doubled letters included) and every word the content lists.
 */
export const TROPHY_MARKS = [20, 40, 60, 80, 100, 120, 140, 160, 180, ROAD_TOTAL] as const;
export const TROPHY_COUNT = TROPHY_MARKS.length;

/** Sounds met, plus words met in a reading or a spelling card. A card the content no longer lists counts for nothing. */
export function learned(cards: Record<string, Card>): number {
  let n = 0;
  for (const s of ALL_SOUNDS) if (cards[`sound:${s.letter}`]?.seen) n++;
  for (const w of ALL_WORDS) if (cards[`read:${w}`]?.seen || cards[`spell:${w}`]?.seen) n++;
  return n;
}

/** Trophies earned at this many sounds and words learned. */
export const trophiesAt = (count: number): number => TROPHY_MARKS.filter((m) => count >= m).length;

export const trophies = (cards: Record<string, Card>): number => trophiesAt(learned(cards));

/** What a trophy brings besides the cup. */
export interface RoadUnlock {
  id: string;
  kind: 'character' | 'place';
  name: string;
}

/** The unlocks the captain ticked, by trophy. Trophies 1, 2 and 9 bring the cup alone. */
export const ROAD_UNLOCKS: Record<number, RoadUnlock> = {
  3: { id: 'beach', kind: 'place', name: 'Sunny beach arena' },
  4: { id: 'puff', kind: 'character', name: 'Puff' },
  5: { id: 'castle', kind: 'place', name: 'Moonlit castle arena' },
  6: { id: 'glimmer', kind: 'character', name: 'Glimmer' },
  7: { id: 'snow', kind: 'place', name: 'Snowy hill arena' },
  8: { id: 'crater', kind: 'place', name: "Boomer's crater arena" },
  10: { id: 'boomer', kind: 'character', name: 'Big Boss Boomer' },
};

/** What one trophy moment shows: trophies earned since the last one celebrated. */
export interface TrophyMoment {
  /** Trophies earned in all. */
  total: number;
  /** The trophies this moment celebrates, in order. */
  fresh: number[];
}

/** The moment to show now, or null when every earned trophy was already celebrated. Several at once make one catch-up. */
export function pendingTrophy(cards: Record<string, Card>, celebrated: number | undefined): TrophyMoment | null {
  const total = trophiesAt(learned(cards));
  const done = celebrated ?? 0;
  if (total <= done) return null;
  const fresh = Array.from({ length: total - done }, (_, i) => done + i + 1);
  return { total, fresh };
}

/** The trophy that brings the unlock `id`, so no list of opponents or places repeats the number. */
export function trophyOf(id: string): number {
  const at = Object.entries(ROAD_UNLOCKS).find(([, u]) => u.id === id);
  if (!at) throw new Error(`no road unlock ${id}`);
  return Number(at[0]);
}

/** Each road unlock in trophy order, with the trophy that brings it. */
export const ROAD_LIST: (RoadUnlock & { trophy: number })[] = Object.entries(ROAD_UNLOCKS)
  .map(([n, u]) => ({ ...u, trophy: Number(n) }))
  .sort((a, b) => a.trophy - b.trophy);
