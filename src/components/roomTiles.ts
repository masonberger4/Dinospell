// What the Trophy room shows, worked out from the saved record alone. No React and no lines here:
// `lines.ts` lists the place names, so this file must not import it.
import type { Progress } from '../engine/session';
import { BOOMER_STICKER, OPPONENTS, DINO_PLACES } from '../battle/dinoBattle';
import { NINJA_BOSSES, NINJA_PLACES } from '../battle/ninjaBosses';
import { FOSSILS } from '../battle/dig';
import { TREASURES } from '../battle/volcano';
import { BABY_IDS, foundCount } from '../egg/babies';
import { learned, ROAD_UNLOCKS, TROPHY_COUNT, TROPHY_MARKS, type RoadUnlock } from '../engine/road';

export type Tell = 'beaten' | 'waiting' | 'place' | 'secretWins' | 'secretTrophy';

export interface Tile {
  id: string;
  name: string;
  open: boolean;
  /** Times beaten; characters only. */
  beaten: number;
  /** What a locked tile asks for: "2 more wins" or "Trophy 4". Null once open. */
  need: string | null;
  /** The sticker id won from this character, once beaten; bosses only. */
  sticker: string | null;
  tell: Tell;
}

const wins = (n: number) => `${n} more ${n === 1 ? 'win' : 'wins'}`;

/** Place names by arena id. The first four are always open. */
const PLACE_NAMES: Record<string, string> = {
  grass: 'Grassy meadow',
  roof: 'Rooftop',
  bamboo: 'Bamboo grove',
  garden: 'Blossom garden',
  beach: ROAD_UNLOCKS[3].name,
  snow: ROAD_UNLOCKS[7].name,
  crater: ROAD_UNLOCKS[8].name,
  castle: ROAD_UNLOCKS[5].name,
};
export const ROOM_PLACE_NAMES = Object.values(PLACE_NAMES);

export function dinoTiles(p: Progress): Tile[] {
  const rec = p.battles;
  const revealed = p.revealed ?? 0;
  return OPPONENTS.map((o) => {
    const winsOk = o.unlockAt <= rec.wins;
    const trophyOk = (o.trophy ?? 0) <= revealed;
    const open = winsOk && trophyOk;
    const beaten = rec.beaten[o.id] ?? 0;
    return {
      id: o.id,
      name: o.name,
      open,
      beaten,
      need: open ? null : !trophyOk ? `Trophy ${o.trophy}` : wins(o.unlockAt - rec.wins),
      sticker: o.boss && beaten > 0 ? BOOMER_STICKER : null,
      tell: !open ? (o.trophy ? 'secretTrophy' : 'secretWins') : beaten ? 'beaten' : 'waiting',
    };
  });
}

export function ninjaTiles(p: Progress): Tile[] {
  const wonAt = p.ninja?.wins ?? 0;
  return NINJA_BOSSES.map((b) => {
    const open = b.unlockAt <= wonAt;
    const beaten = p.ninja?.beaten[b.id] ?? 0;
    return {
      id: b.id,
      name: b.name,
      open,
      beaten,
      need: open ? null : wins(b.unlockAt - wonAt),
      sticker: beaten > 0 ? b.sticker : null,
      tell: !open ? 'secretWins' : beaten ? 'beaten' : 'waiting',
    };
  });
}

/** Every arena of both battle games in unlock order: Dino Battle's, then Ninja Bip's. Beach, snow and crater need their trophy; castle too. */
export function placeTiles(p: Progress): Tile[] {
  const revealed = p.revealed ?? 0;
  return [...DINO_PLACES, ...NINJA_PLACES].map((pl) => {
    const open = pl.trophy <= revealed;
    return {
      id: pl.id,
      name: PLACE_NAMES[pl.id],
      open,
      beaten: 0,
      need: open ? null : `Trophy ${pl.trophy}`,
      sticker: null,
      tell: open ? 'place' : 'secretTrophy',
    };
  });
}

export interface Cup {
  n: number;
  mark: number;
  earned: boolean;
  /** Sounds and words still to meet for this cup, on the next cup only. */
  toGo: number | null;
  unlock: (RoadUnlock & { open: boolean }) | null;
}

/** The cups of the reading road. A cup's unlock shows lit once its trophy moment revealed it. */
export function cups(p: Progress): Cup[] {
  const earned = p.trophies ?? 0;
  const met = learned(p.cards);
  const revealed = p.revealed ?? 0;
  return Array.from({ length: TROPHY_COUNT }, (_, i) => {
    const n = i + 1;
    const u = ROAD_UNLOCKS[n];
    return {
      n,
      mark: TROPHY_MARKS[i],
      earned: n <= earned,
      toGo: n === earned + 1 ? Math.max(0, TROPHY_MARKS[i] - met) : null,
      unlock: u ? { ...u, open: n <= revealed } : null,
    };
  });
}

export interface Collections {
  babies: { found: number; of: number };
  fossils: { found: number; of: number };
  treasures: { id: string; name: string; found: boolean }[];
}

export function collections(p: Progress): Collections {
  const found = new Set(p.volcano?.found ?? []);
  return {
    babies: { found: foundCount(p.babies ?? {}), of: BABY_IDS.length },
    fossils: { found: FOSSILS.filter((f) => p.digs?.found[f.id]).length, of: FOSSILS.length },
    treasures: TREASURES.map((t) => ({ id: t.id, name: t.name, found: found.has(t.id) })),
  };
}
