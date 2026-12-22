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
  { id: 'swoop', name: 'Swoop', minions: 'Lantern Bots', arena: 'garden', unlockAt: 4, sticker: 'Swoop sticker' },
  { id: 'chomp', name: 'Master Chomp', minions: 'Poof Bots', arena: 'roof', unlockAt: 6, sticker: 'Master Chomp sticker' },
  { id: 'bonk', name: 'Bonk', minions: 'Bamboo Bots', arena: 'roof', unlockAt: 8, sticker: 'Bonk sticker' },
];

/** An unlocked boss never beaten comes first, otherwise any unlocked boss but last time's. */
export function pickNinjaBoss(rec: NinjaRecord, rand: () => number = Math.random): NinjaBoss {
  return pickOpponent(NINJA_BOSSES, rec, rand);
}

/** Ninja Bip's arenas with a tile in the Trophy room, in unlock order. The roof and the bamboo are always open. */
export const NINJA_PLACES: { id: NinjaPlace; trophy: number }[] = [
  { id: 'roof', trophy: 0 },
  { id: 'bamboo', trophy: 0 },
  { id: 'castle', trophy: trophyOf('castle') },
];

/**
 * Every arena a mission can be played in, in the order Captain Grumble's missions take turns.
 * The roof is first, so a first mission is on the rooftops as it always was. The garden came
 * later (`added`) and is always open: a child who has won missions before meets it on the
 * next one. It has no tile in the Trophy room, where a tap on a place has Bip say its name:
 * Bip has no line for it.
 */
export const NINJA_ARENAS: { id: NinjaPlace; trophy: number; added?: boolean }[] = [NINJA_PLACES[0], NINJA_PLACES[1], { id: 'garden', trophy: 0, added: true }, NINJA_PLACES[2]];

/** The arena of a mission against `boss`. Captain Grumble's take turns with each win. */
export function bossArena(boss: NinjaBoss, rec: NinjaRecord, trophies = 0): NinjaPlace {
  const open = NINJA_ARENAS.filter((p) => p.trophy <= trophies);
  const seen = rec.placesSeen ?? [];
  // A newly unlocked place comes first, whoever the boss is. So does a place added to the game
  // since the child last won, once.
  const fresh = open.filter((p) => !seen.includes(p.id) && (p.trophy > 0 || (p.added && rec.wins > 0))).pop();
  if (fresh) return fresh.id;
  return boss.arena === 'alternate' ? open[rec.wins % open.length].id : boss.arena;
}

/** `?place=garden` in the page's address fixes the arena, for pictures. */
export function askedPlace(): NinjaPlace | null {
  const asked = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('place') : null;
  return NINJA_ARENAS.find((p) => p.id === asked)?.id ?? null;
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
