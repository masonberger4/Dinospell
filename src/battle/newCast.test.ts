// Source: the approved "Trophy room plan", part 2 (Puff, Glimmer, Big Boss Boomer and four places, unlocked by
// reading trophies): a road-locked opponent is never picked, a newly unlocked one comes first, Boomer comes after
// trophy 10 and then after every 5 wins, places take turns newest first, and a record without places loads.
import { describe, expect, it } from 'vitest';
import { BOSS_STICKERS, STICKERS, stickerById } from '../components/Stickers';
import { ROAD_UNLOCKS } from '../engine/road';
import { migrate } from '../engine/session';
import { emptyRecord, recordWin, type BattleRecord } from './battle';
import { OPPONENTS, pickBattle } from './dinoBattle';
import { emptyNinja, type NinjaRecord } from './ninja';
import { bossArena, loadNinja, NINJA_BOSSES, recordNinjaWin } from './ninjaBosses';

const at = (id: string) => Number(Object.entries(ROAD_UNLOCKS).find(([, u]) => u.id === id)![0]);
const byId = (id: string) => OPPONENTS.find((o) => o.id === id)!;

/** Fight `n` battles at `trophies`, recording each win; returns who and where, in order. */
function fight(rec: BattleRecord, trophies: number, n: number) {
  const seen: { id: string; place: string }[] = [];
  for (let i = 0; i < n; i++) {
    const { opponent, place } = pickBattle(rec, trophies, () => 0);
    seen.push({ id: opponent.id, place });
    rec = recordWin(rec, opponent, place);
  }
  return { rec, seen };
}

describe('road-locked opponents', () => {
  it('never come before their trophy, however many battles were won', () => {
    const veteran: BattleRecord = { ...emptyRecord(), wins: 40, beaten: { rusty: 14, clank: 13, zippy: 13 } };
    for (const trophies of [0, 1, at('puff') - 1]) {
      const { seen } = fight(veteran, trophies, 12);
      expect(seen.map((s) => s.id).filter((id) => ['puff', 'glimmer', 'boomer'].includes(id))).toEqual([]);
    }
  });

  it('a newly unlocked opponent comes first, one at a time: Puff at trophy 4, then Glimmer at 6', () => {
    const veteran: BattleRecord = { ...emptyRecord(), wins: 40, beaten: { rusty: 14, clank: 13, zippy: 13 }, last: 'zippy' };
    expect(fight(veteran, at('puff'), 1).seen[0].id).toBe('puff');
    const withPuff = fight(veteran, at('puff'), 1).rec;
    expect(fight(withPuff, at('glimmer'), 1).seen[0].id).toBe('glimmer');
  });

  it('a child with 6 trophies and no battles still starts with Rusty, ahead of Puff and Glimmer', () => {
    expect(fight(emptyRecord(), 6, 1).seen[0].id).toBe('rusty');
  });
});

describe('Big Boss Boomer', () => {
  const ready: BattleRecord = { ...emptyRecord(), wins: 20, beaten: { rusty: 5, clank: 5, zippy: 5, puff: 3, glimmer: 3 }, last: 'zippy' };

  it('does not come at trophy 9', () => {
    expect(fight(ready, at('boomer') - 1, 8).seen.map((s) => s.id)).not.toContain('boomer');
  });

  it('comes in the first battle after trophy 10, always in his crater, then after every 5 wins', () => {
    const { rec, seen } = fight(ready, at('boomer'), 12);
    const boomerAt = seen.flatMap((s, i) => (s.id === 'boomer' ? [i] : []));
    expect(boomerAt).toEqual([0, 6, 12].filter((i) => i < 12));
    expect(seen.filter((s) => s.id === 'boomer').every((s) => s.place === 'crater')).toBe(true);
    expect(rec.bosses).toEqual(['boomer']);
  });

  it('waits exactly 5 wins after his last battle', () => {
    let rec = recordWin(ready, byId('boomer'), 'crater');
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const { opponent, place } = pickBattle(rec, 10, () => 0);
      seen.push(opponent.id);
      rec = recordWin(rec, opponent, place);
    }
    expect(seen.indexOf('boomer')).toBe(5);
  });

  it('gives his own sticker, never sold in the shop', () => {
    expect(BOSS_STICKERS.map((s) => s.id)).toContain('Big Boss Boomer sticker');
    expect(STICKERS.map((s) => s.id)).not.toContain('Big Boss Boomer sticker');
    expect(typeof stickerById('Big Boss Boomer sticker')?.art).toBe('object');
  });
});

describe('places', () => {
  it('only grass before trophy 3', () => {
    expect(fight(emptyRecord(), 2, 5).seen.every((s) => s.place === 'grass')).toBe(true);
  });

  it('the newest unlocked place comes first (here beach was never seen either), then each open place takes a turn', () => {
    const { seen } = fight({ ...emptyRecord(), wins: 10, beaten: { rusty: 4, clank: 3, zippy: 3 }, placesSeen: ['grass'], place: 'grass' }, at('snow'), 6);
    expect(seen.map((s) => s.place)).toEqual(['snow', 'beach', 'snow', 'grass', 'beach', 'snow']);
  });

  it('a record saved before places loads and plays', () => {
    const old = migrate({ version: 2, sessions: 1, lastAccuracy: 0.9, cards: {}, stars: 3, history: [], battles: { wins: 3, beaten: { rusty: 2, clank: 1 }, last: 'clank', bosses: [] } });
    expect(old.battles.place).toBeUndefined();
    const { seen } = fight(old.battles, at('beach'), 2);
    expect(seen.map((s) => s.place)).toEqual(['beach', 'grass']);
  });
});

describe('Ninja Bip’s castle', () => {
  const grumble = NINJA_BOSSES[0];
  const stego = NINJA_BOSSES[1];

  // The garden joined these turns with the 3D makeover (piece 9 of its plan: "one more place").
  it('is closed before trophy 5, so Captain Grumble takes turns on the roof, in the bamboo and in the garden', () => {
    const places = [0, 1, 2, 3].map((wins) => bossArena(grumble, { ...emptyNinja(), wins, placesSeen: ['garden'] }, at('castle') - 1));
    expect(places).toEqual(['roof', 'bamboo', 'garden', 'roof']);
  });

  it('comes first once open, whoever the boss is, then joins Captain Grumble’s turns', () => {
    let rec: NinjaRecord = { ...emptyNinja(), wins: 6, beaten: { grumble: 2, stego: 2, swoop: 2 }, placesSeen: ['garden'] };
    expect(bossArena(stego, rec, at('castle'))).toBe('castle');
    rec = recordNinjaWin(rec, stego, 'castle');
    expect(bossArena(stego, rec, at('castle'))).toBe('bamboo');
    expect([0, 1, 2, 3].map((i) => bossArena(grumble, { ...rec, wins: 8 + i }, at('castle')))).toEqual(['roof', 'bamboo', 'garden', 'castle']);
  });

  it('keeps the places seen through a save, and a record without them loads', () => {
    const rec = recordNinjaWin(emptyNinja(), grumble, 'castle');
    expect(loadNinja(JSON.parse(JSON.stringify(rec))).placesSeen).toEqual(['castle']);
    expect(loadNinja({ wins: 2 }).placesSeen).toBeUndefined();
  });
});
