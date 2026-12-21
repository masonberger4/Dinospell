import { describe, expect, it } from 'vitest';
import { BABY_IDS, KINDS, STARTERS, hatchBaby, kindName, loadBabies, newestFound, totalHatched, type Babies } from './babies';
import { emptyProgress, migrate } from '../engine/session';

// Source: the egg hatch plan the captain approved (babies in a My babies nursery, a new baby only
// from the golden egg): 24 babies, the first three eggs ever hatch fixed starters, ordinary eggs
// hatch found babies, and the golden egg brings one not found until all 24 are found.

const rand = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

describe('the book of 24', () => {
  it('is 8 kinds in 3 colors', () => {
    expect(KINDS).toHaveLength(8);
    expect(new Set(BABY_IDS).size).toBe(24);
  });
  it('names a baby by its kind', () => {
    expect(kindName('triceratops-yellow')).toBe('triceratops');
    expect(kindName('trex-teal')).toBe('T. rex');
  });
});

describe('which baby an egg brings, on the golden pace', () => {
  it('hatches the teal T. rex, yellow triceratops and purple long-neck for the first three eggs ever', () => {
    let babies: Babies = {};
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const h = hatchBaby(babies, false, rand(i));
      ids.push(h.id);
      expect(h.isNew).toBe(true);
      babies = h.babies;
    }
    expect(ids).toEqual(['trex-teal', 'triceratops-yellow', 'longneck-purple']);
    expect(STARTERS).toEqual(ids);
  });

  it('hatches only found babies from ordinary eggs after the first three', () => {
    let babies: Babies = { 'trex-teal': 1, 'triceratops-yellow': 1, 'longneck-purple': 1 };
    for (let i = 0; i < 60; i++) {
      const h = hatchBaby(babies, false, rand(i));
      expect(h.isNew).toBe(false);
      expect(STARTERS).toContain(h.id);
      babies = h.babies;
    }
    expect(totalHatched(babies)).toBe(63);
  });

  it('brings a baby not found from the golden egg, 21 golden eggs filling the book', () => {
    let babies: Babies = { 'trex-teal': 1, 'triceratops-yellow': 1, 'longneck-purple': 1 };
    for (let i = 0; i < 21; i++) {
      const h = hatchBaby(babies, true, rand(i));
      expect(h.isNew).toBe(true);
      babies = h.babies;
    }
    expect(Object.keys(babies).sort()).toEqual([...BABY_IDS].sort());
  });

  it('makes the golden egg random once the book is full', () => {
    const full = Object.fromEntries(BABY_IDS.map((id) => [id, 1]));
    const h = hatchBaby(full, true, rand(3));
    expect(h.isNew).toBe(false);
    expect(h.babies[h.id]).toBe(2);
  });
});

describe('which baby an egg brings, on the any pace', () => {
  it('lets an ordinary egg bring any of the 24, and the golden egg one not found', () => {
    const seen = new Set<string>();
    const random = rand(7);
    let babies: Babies = {};
    for (let i = 0; i < 400; i++) {
      const h = hatchBaby(babies, false, random, 'any');
      seen.add(h.id);
      babies = h.babies;
    }
    expect(seen.size).toBe(24);
    expect(hatchBaby({ 'trex-teal': 2 }, true, rand(1), 'any').isNew).toBe(true);
  });
});

describe('the saved book', () => {
  it('reads back only real babies with a count of 1 or more, in saved order', () => {
    const babies = loadBabies({ 'raptor-teal': 2, 'bogus-teal': 5, 'trex-teal': 0, 'duckbill-purple': '3', 'stegosaurus-yellow': 1 });
    expect(Object.entries(babies)).toEqual([
      ['raptor-teal', 2],
      ['stegosaurus-yellow', 1],
    ]);
  });
  it('lists the 12 newest found, newest first', () => {
    const babies = Object.fromEntries(BABY_IDS.slice(0, 15).map((id) => [id, 1]));
    expect(newestFound(babies)).toEqual(BABY_IDS.slice(3, 15).reverse());
  });
  it('loads an old record with no babies, and keeps babies when they are there', () => {
    const old = emptyProgress();
    expect(migrate({ ...old, version: 2 }).babies).toBeUndefined();
    expect(migrate({ ...old, version: 2, babies: { 'trex-teal': 2 } }).babies).toEqual({ 'trex-teal': 2 });
    expect(migrate({ ...old, version: 1, babies: 'junk' }).babies).toEqual({});
  });
});
