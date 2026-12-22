import { ALL_SOUNDS, ALL_WORDS } from '../content';
import type { Card } from './scheduler';

/** Everything the road counts: every sound and every word the game teaches. */
export const ROAD_TOTAL = ALL_SOUNDS.length + ALL_WORDS.length;

/**
 * The reading road: one trophy for every 20 sounds and words met, in any game, and the last when every one
 * is met: every sound (magic e and doubled letters included) and every word the content lists. It grows
 * with the content, and marks are only ever added at the end, so a trophy once earned stays earned:
 * trophy 10 was the last, at all 203, before the letter teams came.
 */
export const TROPHY_MARKS: readonly number[] = [...Array.from({ length: Math.ceil(ROAD_TOTAL / 20) - 1 }, (_, i) => (i + 1) * 20), ROAD_TOTAL];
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

/** The unlocks the captain ticked, by trophy. Trophies 1, 2, 9 and those after 10 bring the cup alone. */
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
  /** The trophies this moment celebrates, in order. Empty when it only reveals unlocks celebrated earlier with the cup alone. */
  fresh: number[];
  /** The trophies whose unlock this moment reveals, in order: every one not yet revealed, those already celebrated included. */
  reveal: number[];
}

/**
 * The moment to show now, or null when every earned trophy was celebrated and every unlock revealed. Several at once make
 * one catch-up. `revealed` counts the trophies whose unlocks were shown; a save from before the new cast has celebrated
 * trophies with the cup alone and none revealed, so it passes 0 and sees them at its next Done.
 */
export function pendingTrophy(cards: Record<string, Card>, celebrated: number | undefined, revealed: number = celebrated ?? 0): TrophyMoment | null {
  const total = trophiesAt(learned(cards));
  const done = celebrated ?? 0;
  const upTo = (from: number) => Array.from({ length: Math.max(0, total - from) }, (_, i) => from + i + 1);
  const reveal = upTo(revealed).filter((n) => ROAD_UNLOCKS[n]);
  if (total <= done && !reveal.length) return null;
  return { total, fresh: upTo(done), reveal };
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
