// Source: the approved "Trophy room plan", part 3 (trophy room): the room lists every character in unlock order,
// open or locked from a saved record; a locked tile names the wins or trophy it needs; collection counts come from
// saved babies, digs and treasures. Saved records are written out by hand, as a save file holds them.
import { describe, expect, it } from 'vitest';
import { emptyProgress } from '../engine/session';
import { allLines } from '../lines';
import { TROPHY_COUNT } from '../engine/road';
import { collections, cups, dinoTiles, ninjaTiles, placeTiles } from './roomTiles';

const save = (patch: object) => ({ ...emptyProgress(), ...patch });

describe('the trophy room tiles', () => {
  it('lists every Dino Battle character in unlock order, locked from a fresh save with what each needs', () => {
    const t = dinoTiles(emptyProgress());
    expect(t.map((x) => x.name)).toEqual(['Rusty', 'Clank', 'Zippy', 'Puff', 'Glimmer', 'Big Boss Boomer']);
    expect(t.map((x) => x.open)).toEqual([true, false, false, false, false, false]);
    expect(t.map((x) => x.need)).toEqual([null, '2 more wins', '4 more wins', 'Trophy 4', 'Trophy 6', 'Trophy 10']);
  });

  it('opens characters from wins and from revealed trophies, and counts times beaten', () => {
    const p = save({
      battles: { wins: 3, beaten: { rusty: 2, clank: 1 }, bosses: [] },
      revealed: 4,
    });
    const t = dinoTiles(p);
    expect(t.map((x) => x.open)).toEqual([true, true, false, true, false, false]);
    expect(t[1].beaten).toBe(1);
    expect(t[2].need).toBe('1 more win');
    expect(t[4].need).toBe('Trophy 6');
  });

  it('shows the sticker only after Boomer is beaten', () => {
    const base = { wins: 5, beaten: {}, bosses: [] };
    const unbeaten = dinoTiles(save({ battles: base, revealed: 10 })).at(-1)!;
    const beaten = dinoTiles(save({ battles: { ...base, beaten: { boomer: 2 }, bosses: ['boomer'] }, revealed: 10 })).at(-1)!;
    expect([unbeaten.sticker, beaten.sticker]).toEqual([null, 'Big Boss Boomer sticker']);
  });

  it('opens Ninja Bip bosses from ninja wins', () => {
    const t = ninjaTiles(save({ ninja: { wins: 4, beaten: { grumble: 3, stego: 1 } } }));
    expect(t.map((x) => x.open)).toEqual([true, true, true, false, false]);
    expect(t[3].need).toBe('2 more wins');
  });

  it('opens each new place at its trophy', () => {
    const t = placeTiles(save({ revealed: 5 }));
    expect(t.filter((x) => x.open).map((x) => x.id)).toEqual(['grass', 'beach', 'roof', 'bamboo', 'garden', 'castle']);
    expect(t.find((x) => x.id === 'snow')!.need).toBe('Trophy 7');
  });

  // Asked for by the owner: the new blossom garden gets its own tile.
  it('shows the blossom garden, open from the start', () => {
    const garden = placeTiles(save({})).find((x) => x.id === 'garden')!;
    expect(garden).toMatchObject({ name: 'Blossom garden', open: true, need: null, tell: 'place' });
  });

  it('draws a cup for every trophy, with the count still to go on the next one', () => {
    const c = cups(save({ trophies: 2 }));
    expect(c).toHaveLength(TROPHY_COUNT);
    expect(c.filter((x) => x.earned).map((x) => x.n)).toEqual([1, 2]);
    expect(c[2].toGo).toBe(60);
    expect(c[3].toGo).toBeNull();
    expect(c[2].unlock?.id).toBe('beach');
  });

  it('counts collections from saved babies, digs and treasures', () => {
    const c = collections(
      save({
        babies: { 'trex-teal': 2, 'raptor-purple': 1 },
        digs: { wins: 3, found: { trex: 2, stegosaurus: 1 } },
        volcano: { runs: 2, found: ['fire gem'] },
      }),
    );
    expect(c.babies).toEqual({ found: 2, of: 24 });
    expect(c.treasures.filter((t) => t.found).map((t) => t.id)).toEqual(['fire gem']);
    expect(c.treasures).toHaveLength(5);
    expect(c.fossils).toEqual({ found: 2, of: 8 });
  });

  it('puts every line a tile says in allLines', () => {
    const texts = new Set(allLines().map((l) => l.text));
    expect(texts.has('Welcome to your trophy room! Tap one to hear about it.')).toBe(true);
    expect(texts.has('Big Boss Boomer! You beat Big Boss Boomer!')).toBe(true);
    expect(texts.has('Moonlit castle arena! A place to play!')).toBe(true);
    expect(texts.has('Blossom garden! A place to play!')).toBe(true);
    expect(texts.has('Sneaky Stego is waiting to play with you!')).toBe(true);
  });
});
