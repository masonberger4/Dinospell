// Intent: DINO-71's approved plan for Bip's outfit shelf (prices, saved progress, buying and the saving goal).
import { describe, expect, it } from 'vitest';
import { emptyProgress, migrate } from './engine/session';
import { BANDS, buyOutfit, emptyOutfits, loadOutfits, OUTFITS, outfitsIn, PAINTS, PAID, TRAILS, wearOutfit } from './outfits';
import { allLines } from './lines';

describe('the outfit catalog', () => {
  it('prices every paid outfit from 15 to 60 stars, and each id is unique', () => {
    expect(PAID.every((x) => x.price >= 15 && x.price <= 60)).toBe(true);
    expect(new Set(OUTFITS.map((x) => x.id)).size).toBe(OUTFITS.length);
    expect(PAID.map((x) => x.price).reduce((a, b) => a + b, 0)).toBe(685);
  });

  it('has the approved shelves and prices', () => {
    expect(outfitsIn('hat').map((x) => [x.id, x.price])).toEqual([
      ['hat:party', 15],
      ['hat:cap', 20],
      ['hat:cowboy', 30],
      ['hat:propeller', 35],
      ['hat:wizard', 45],
      ['hat:crown', 60],
    ]);
    expect(outfitsIn('trail').map((x) => x.price)).toEqual([20, 25, 30, 35, 50]);
    expect(outfitsIn('band').map((x) => x.price)).toEqual([0, 15, 15, 20, 25, 35]);
    expect(outfitsIn('paint').map((x) => x.price)).toEqual([0, 20, 25, 30, 35, 40, 60]);
  });

  it('has a palette entry for every paint, headband and trail', () => {
    for (const x of outfitsIn('paint')) expect(PAINTS[x.id.slice(6)]).toBeDefined();
    for (const x of outfitsIn('band')) expect(BANDS[x.id.slice(5)]).toBeDefined();
    for (const x of outfitsIn('trail')) expect(TRAILS[x.id.slice(6)]?.colors.length).toBeGreaterThan(0);
  });

  it('has the five new voice lines in allLines()', () => {
    const texts = allLines().map((l) => l.text);
    for (const t of ['Ooh! Do you like it?', 'I love it! Thank you!', "That one needs more stars. Let's save up for it!", 'We have enough stars for it now!', 'I wear headbands in Ninja Bip!'])
      expect(texts).toContain(t);
  });
});

describe('saved outfits', () => {
  const today = { ...emptyProgress(), stars: 77 };

  it('loads a save from before outfits as plain teal Bip with every star kept', () => {
    const p = migrate(today);
    expect(p.stars).toBe(77);
    expect(p.version).toBe(2);
    expect(p.outfits).toBeUndefined();
  });

  it('keeps known owned ids once, and drops unknown ones', () => {
    const o = loadOutfits({ owned: ['hat:crown', 'hat:crown', 'hat:laser', 42, 'paint:teal'], worn: { hat: 'hat:crown' } });
    expect(o.owned).toEqual(['hat:crown']);
    expect(o.worn).toEqual({ hat: 'hat:crown' });
  });

  it('keeps a worn slot only when that outfit is owned and belongs to the slot', () => {
    const o = loadOutfits({ owned: ['hat:cap'], worn: { hat: 'hat:crown', paint: 'hat:cap', trail: 'trail:hearts' } });
    expect(o.worn).toEqual({});
  });

  it('keeps the goal only when it is known and not owned', () => {
    expect(loadOutfits({ owned: [], worn: {}, goal: 'hat:crown' }).goal).toBe('hat:crown');
    expect(loadOutfits({ owned: ['hat:crown'], worn: {}, goal: 'hat:crown' }).goal).toBeUndefined();
    expect(loadOutfits({ owned: [], worn: {}, goal: 'hat:nope' }).goal).toBeUndefined();
  });

  it('loads outfits through migrate and keeps them in a backup', () => {
    const p = migrate({ ...today, outfits: { owned: ['trail:hearts', 'bogus'], worn: { trail: 'trail:hearts' } } });
    expect(p.outfits).toEqual({ owned: ['trail:hearts'], worn: { trail: 'trail:hearts' } });
    // A backup file is the saved JSON, and importing it goes through migrate again.
    expect(migrate(JSON.parse(JSON.stringify(p))).outfits).toEqual(p.outfits);
  });
});

describe('buying outfits', () => {
  it('deducts the price, owns the outfit and wears it', () => {
    const r = buyOutfit(100, emptyOutfits(), 'hat:cowboy');
    expect(r.result).toBe('bought');
    expect(r.stars).toBe(70);
    expect(r.outfits.owned).toEqual(['hat:cowboy']);
    expect(r.outfits.worn.hat).toBe('hat:cowboy');
  });

  it('with too few stars keeps them, buys nothing and sets the goal', () => {
    const r = buyOutfit(10, emptyOutfits(), 'hat:crown');
    expect(r.result).toBe('short');
    expect(r.stars).toBe(10);
    expect(r.outfits.owned).toEqual([]);
    expect(r.outfits.goal).toBe('hat:crown');
  });

  it('replaces the goal with another too-dear tap, and clears it when bought', () => {
    const first = buyOutfit(5, emptyOutfits(), 'hat:crown').outfits;
    expect(buyOutfit(5, first, 'paint:galaxy').outfits.goal).toBe('paint:galaxy');
    expect(buyOutfit(60, first, 'hat:crown').outfits.goal).toBeUndefined();
  });

  it('keeps a goal that is a different outfit when something cheaper is bought', () => {
    const saving = buyOutfit(5, emptyOutfits(), 'hat:crown').outfits;
    expect(buyOutfit(20, saving, 'trail:hearts').outfits.goal).toBe('hat:crown');
  });

  it('wears and takes off owned outfits, and a free tile takes the slot off', () => {
    const own = { owned: ['hat:cap', 'hat:crown'], worn: { hat: 'hat:cap' } };
    expect(wearOutfit(own, 'hat', 'hat:crown').worn.hat).toBe('hat:crown');
    expect(wearOutfit(own, 'hat', 'hat:cap').worn.hat).toBeUndefined();
    expect(wearOutfit(own, 'hat', undefined).worn.hat).toBeUndefined();
    expect(wearOutfit(own, 'hat', 'hat:party').worn.hat).toBeUndefined();
  });
});
