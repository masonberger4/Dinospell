// The bosses of Ninja Bip, in the order they unlock, and the saved record of
// which ones a child has beaten. Which boss a mission has is picked by Dino
// Battle's pickOpponent rule.

import type { NinjaPlace } from '../three/ninja';
import { pickOpponent } from './battle';
import { trophyOf } from '../engine/road';
import { emptyNinja, type NinjaRecord } from './ninja';

export type NinjaBossKind = 'grumble' | 'stego' | 'swoop' | 'chomp' | 'bonk';

export interface NinjaBoss {
  id: NinjaBossKind;
  name: string;
  /** What its five minions are called, plural: "Gloom Bots". */
  minions: string;
  /** Where its missions are played; Captain Grumble alternates with each win. */
  arena: NinjaPlace | 'alternate';
  /** Ninja wins before this boss can turn up. */
  unlockAt: number;
  /** The id of the sticker a win against it gives (see BOSS_STICKERS). */
  sticker: string;
}

export const GRUMBLE_ID = 'grumble';

/** Captain Grumble first, then one boss more every 2 wins. */
export const NINJA_BOSSES: NinjaBoss[] = [
  { id: 'grumble', name: 'Captain Grumble', minions: 'Gloom Bots', arena: 'alternate', unlockAt: 0, sticker: 'Captain Grumble medal' },
  { id: 'stego', name: 'Sneaky Stego', minions: 'Spinner Bots', arena: 'bamboo', unlockAt: 2, sticker: 'Sneaky Stego sticker' },
  { id: 'swoop', name: 'Swoop', minions: 'Lantern Bots', arena: 'bamboo', unlockAt: 4, sticker: 'Swoop sticker' },
  { id: 'chomp', name: 'Master Chomp', minions: 'Poof Bots', arena: 'roof', unlockAt: 6, sticker: 'Master Chomp sticker' },
  { id: 'bonk', name: 'Bonk', minions: 'Bamboo Bots', arena: 'roof', unlockAt: 8, sticker: 'Bonk sticker' },
];

/** An unlocked boss never beaten comes first, otherwise any unlocked boss but last time's. */
export function pickNinjaBoss(rec: NinjaRecord, rand: () => number = Math.random): NinjaBoss {
  return pickOpponent(NINJA_BOSSES, rec, rand);
}

/** Ninja Bip's arenas in unlock order. The roof and the bamboo are always open; the roof is first so wins alternate as they always did. */
export const NINJA_PLACES: { id: NinjaPlace; trophy: number }[] = [
  { id: 'roof', trophy: 0 },
  { id: 'bamboo', trophy: 0 },
  { id: 'castle', trophy: trophyOf('castle') },
];

/** The arena of a mission against `boss`. Captain Grumble's alternate with each win. */
export function bossArena(boss: NinjaBoss, rec: NinjaRecord, trophies = 0): NinjaPlace {
  const open = NINJA_PLACES.filter((p) => p.trophy <= trophies);
  // A newly unlocked place comes first, whoever the boss is.
  const fresh = open.filter((p) => p.trophy > 0 && !(rec.placesSeen ?? []).includes(p.id)).pop();
  if (fresh) return fresh.id;
  return boss.arena === 'alternate' ? open[rec.wins % open.length].id : boss.arena;
}

/** A win against `boss`. */
export function recordNinjaWin(rec: NinjaRecord, boss: NinjaBoss, place?: NinjaPlace): NinjaRecord {
  const seen = place ? [...new Set([...(rec.placesSeen ?? []), place])] : rec.placesSeen;
  return {
    ...(seen ? { placesSeen: seen } : {}),
    wins: rec.wins + 1,
    beaten: { ...rec.beaten, [boss.id]: (rec.beaten[boss.id] ?? 0) + 1 },
    last: boss.id,
  };
}

const count = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/**
 * Read a saved record. Before there were other bosses it held only `wins`,
 * every one a win against Captain Grumble; that loads as Captain Grumble
 * beaten that many times.
 */
export function loadNinja(raw: unknown): NinjaRecord {
  if (!raw || typeof raw !== 'object') return emptyNinja();
  const r = raw as { wins?: unknown; beaten?: unknown; last?: unknown };
  const wins = count(r.wins);
  if (!r.beaten || typeof r.beaten !== 'object') return wins ? { wins, beaten: { [GRUMBLE_ID]: wins } } : emptyNinja();
  const beaten: Record<string, number> = {};
  for (const [id, n] of Object.entries(r.beaten)) if (count(n)) beaten[id] = count(n);
  const raws = (raw as { placesSeen?: unknown }).placesSeen;
  const seen = Array.isArray(raws) ? raws.filter((p): p is string => typeof p === 'string') : [];
  return { wins, beaten, ...(typeof r.last === 'string' && r.last ? { last: r.last } : {}), ...(seen.length ? { placesSeen: seen } : {}) };
}
