import { ALL_SOUNDS, ALL_WORDS } from '../content';
import type { Card } from './scheduler';

/** Everything the road counts: every sound and every word the game teaches. */
export const ROAD_TOTAL = ALL_SOUNDS.length + ALL_WORDS.length;

/**
 * The reading road: one trophy for every 20 sounds and words met, in any game, and the last when every
 * one is met. The plan said 195 in all (38 sounds), but the content has 46 sounds (the four magic e
 * sounds and the doubled letters included) and 157 words, so the last mark follows the content.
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

/** What a trophy brings besides the cup. Nothing here is playable until the new cast is built. */
export interface RoadUnlock {
  id: string;
  kind: 'character' | 'place';
  name: string;
  /** Where it plays. */
  game: 'Dino Battle' | 'Ninja Bip';
  /** A color for its dark shape lighting up in the trophy moment. */
  color: string;
}

/** The unlocks the captain ticked, by trophy. Trophies 1, 2 and 9 bring the cup alone. */
export const ROAD_UNLOCKS: Record<number, RoadUnlock> = {
  3: { id: 'beach', kind: 'place', name: 'Sunny beach arena', game: 'Dino Battle', color: '#ffd166' },
  4: { id: 'puff', kind: 'character', name: 'Puff', game: 'Dino Battle', color: '#7fd8be' },
  5: { id: 'castle', kind: 'place', name: 'Moonlit castle arena', game: 'Ninja Bip', color: '#8f9bd8' },
  6: { id: 'glimmer', kind: 'character', name: 'Glimmer', game: 'Dino Battle', color: '#b79ae0' },
  7: { id: 'snow', kind: 'place', name: 'Snowy hill arena', game: 'Dino Battle', color: '#bfe3f5' },
  8: { id: 'crater', kind: 'place', name: "Boomer's crater arena", game: 'Dino Battle', color: '#e0764f' },
  10: { id: 'boomer', kind: 'character', name: 'Big Boss Boomer', game: 'Dino Battle', color: '#d94f4f' },
};

/** What one trophy moment shows: trophies earned since the last one celebrated. */
export interface TrophyMoment {
  /** Trophies earned in all. */
  total: number;
  /** The trophies this moment celebrates, in order. */
  fresh: number[];
  unlocks: RoadUnlock[];
  /** Sounds and words met so far. */
  learned: number;
}

/** The moment to show now, or null when every earned trophy was already celebrated. Several at once make one catch-up. */
export function pendingTrophy(cards: Record<string, Card>, celebrated: number | undefined): TrophyMoment | null {
  const count = learned(cards);
  const total = trophiesAt(count);
  const done = celebrated ?? 0;
  if (total <= done) return null;
  const fresh = Array.from({ length: total - done }, (_, i) => done + i + 1);
  return { total, fresh, unlocks: fresh.flatMap((t) => (ROAD_UNLOCKS[t] ? [ROAD_UNLOCKS[t]] : [])), learned: count };
}
