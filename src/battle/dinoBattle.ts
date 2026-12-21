import { dueBoss, pickOpponent, type BattleRecord, type Opponent } from './battle';
import { trophyOf } from '../engine/road';

/** Dino Battle's opponents. Rusty, Clank and Zippy come with wins; Puff, Glimmer and Big Boss Boomer with reading trophies. */
export const OPPONENTS: Opponent[] = [
  { id: 'rusty', name: 'Rusty', kind: 'rex', hearts: 8, unlockAt: 0 },
  { id: 'clank', name: 'Clank', kind: 'triceratops', hearts: 8, unlockAt: 2 },
  { id: 'zippy', name: 'Zippy', kind: 'raptor', hearts: 8, unlockAt: 4 },
  { id: 'puff', name: 'Puff', kind: 'duckbill', hearts: 8, unlockAt: 0, trophy: trophyOf('puff') },
  { id: 'glimmer', name: 'Glimmer', kind: 'longneck', hearts: 8, unlockAt: 0, trophy: trophyOf('glimmer') },
  { id: 'boomer', name: 'Big Boss Boomer', kind: 'spino', hearts: 8, unlockAt: 0, trophy: trophyOf('boomer'), boss: true },
];

/** Who Bip meets in the level check. Not an opponent: no battle picks it, and it never bumps Bip. */
export const TRAINING_BOT: Opponent = { id: 'tumbles', name: 'Tumbles', kind: 'tumbler', hearts: 8, unlockAt: 0 };

/** The sticker Big Boss Boomer gives, every time he falls. */
export const BOOMER_STICKER = 'Big Boss Boomer sticker';

export type DinoPlace = 'grass' | 'beach' | 'snow' | 'crater';

/** Dino Battle's arenas in unlock order. Grass is always open. */
export const DINO_PLACES: { id: DinoPlace; trophy: number }[] = [
  { id: 'grass', trophy: 0 },
  { id: 'beach', trophy: trophyOf('beach') },
  { id: 'snow', trophy: trophyOf('snow') },
  { id: 'crater', trophy: trophyOf('crater') },
];

/** Where to fight: Boomer always in his crater; otherwise the newest arena not yet fought in, then each open one in turn. */
export function pickPlace(opp: Opponent, rec: BattleRecord, trophies: number): DinoPlace {
  if (opp.id === 'boomer') return 'crater';
  const open = DINO_PLACES.filter((p) => p.trophy <= trophies);
  const seen = rec.placesSeen ?? [];
  const fresh = open.filter((p) => p.id !== 'grass' && !seen.includes(p.id)).pop();
  if (fresh) return fresh.id;
  const at = open.findIndex((p) => p.id === rec.place);
  return open[(at + 1) % open.length].id;
}

/** The next Dino Battle: a boss when one is due, otherwise `pickOpponent`. `trophies` are the trophies whose unlocks were revealed (`Progress.revealed`), not the ones merely celebrated. */
export function pickBattle(rec: BattleRecord, trophies: number, rand: () => number = Math.random): { opponent: Opponent; place: DinoPlace } {
  const opponent = dueBoss(OPPONENTS, rec, trophies) ?? pickOpponent(OPPONENTS, rec, rand, trophies);
  return { opponent, place: pickPlace(opponent, rec, trophies) };
}
