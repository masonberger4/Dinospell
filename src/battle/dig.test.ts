import { describe, expect, it } from 'vitest';
import { classify } from '../engine/scheduler';
import { emptyProgress, migrate, planSession, startRound } from '../engine/session';
import { BONES, FOSSILS, digHit, emptyDig, isGold, loadDig, pickFossil, recordDig, startDig, type DigRecord } from './dig';
import { L, allLines, lineKey, type Line, type Speech } from '../lines';
import { digTurn } from './turns';

// Source: the captain's ask, "build another mini game that keeps the kids engaged"
// (Fossil dig, DINO-55's approved plan): 10 bones, floor(10 x asked / (asked + left)),
// never fewer, all 10 on the round's last question, and one of eight skeletons per dig.

/** The bones on the wall after each right answer of a round of `n` questions with no misses. */
function wallAfterEach(n: number): number[] {
  let s = startDig();
  const out: number[] = [];
  for (let asked = 1; asked <= n; asked++) {
    s = digHit(s, asked, n - asked);
    out.push(s.bones);
  }
  return out;
}

describe('digHit', () => {
  it('a 10-question round gains one bone per answer and has 10 on the last', () => {
    expect(wallAfterEach(10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('a 3-question round shows 3, 6, then 10', () => {
    expect(wallAfterEach(3)).toEqual([3, 6, 10]);
  });

  it('a question that returns after a miss never takes a bone away', () => {
    let s = digHit(startDig(), 5, 5);
    expect(s.bones).toBe(5);
    // A missed card joined the round again: the same share would now be 4 bones.
    s = digHit(s, 6, 7);
    expect(s.bones).toBe(5);
    expect(s.won).toBe(false);
  });

  it('is never finished before the round’s last question, for any round length and misses', () => {
    for (let asked = 1; asked <= 20; asked++)
      for (let left = 1; left <= 14; left++) {
        const s = digHit(startDig(), asked, left);
        expect(s.won).toBe(false);
        expect(s.bones).toBeLessThan(BONES);
      }
    expect(digHit(startDig(), 7, 0)).toEqual({ bones: BONES, won: true });
  });
});

const record = (found: Record<string, number>, last?: string): DigRecord => ({ wins: 0, found, ...(last ? { last } : {}) });
const all = (n: number) => Object.fromEntries(FOSSILS.map((f) => [f.id, n]));

describe('pickFossil', () => {
  it('a skeleton not found yet comes first, whatever the dice say', () => {
    const rec = record({ ...all(1), stegosaurus: 0, trex: 0 });
    for (const r of [0, 0.4, 0.99]) expect(['stegosaurus', 'trex']).toContain(pickFossil(rec, () => r).id);
  });

  it('once all are found, one not yet gold comes next', () => {
    const rec = record({ ...all(2), spinosaurus: 1 });
    expect(pickFossil(rec, () => 0.5).id).toBe('spinosaurus');
    expect(isGold(rec, 'spinosaurus')).toBe(false);
    expect(isGold(rec, 'trex')).toBe(true);
  });

  it('once all are gold, never last time’s', () => {
    for (const f of FOSSILS)
      for (const r of [0, 0.3, 0.6, 0.999]) expect(pickFossil(record(all(2), f.id), () => r).id).not.toBe(f.id);
  });

  it('recordDig counts the find and remembers it as the last', () => {
    const r = recordDig(recordDig(emptyDig(), 'trex'), 'trex');
    expect(r).toEqual({ wins: 2, found: { trex: 2 }, last: 'trex' });
  });
});

describe('loadDig', () => {
  it('a saved record with bad values loads clean', () => {
    const bad = { wins: -3, found: { trex: 'lots', triceratops: 2.7, unicorn: 4, stegosaurus: NaN }, last: 'unicorn' };
    expect(loadDig(bad)).toEqual({ wins: 0, found: { triceratops: 2 } });
    expect(loadDig('nonsense')).toEqual(emptyDig());
    expect(loadDig({ wins: 3, found: [1, 2] })).toEqual({ wins: 3, found: {} });
  });

  it('saved progress without digs loads unchanged, and with digs loads them', () => {
    const old = { ...emptyProgress(), stars: 7 };
    expect(migrate(old)).toEqual(old);
    expect('digs' in migrate(old)).toBe(false);
    const dug = migrate({ ...old, digs: { wins: 1, found: { trex: 1 }, last: 'trex' } });
    expect(dug.digs).toEqual({ wins: 1, found: { trex: 1 }, last: 'trex' });
  });
});

describe('a whole dig', () => {
  it('through the real planSession and digTurn ends with 10 bones on the last question, never sooner', () => {
    for (const wrongEvery of [0, 2, 3]) {
      let round = startRound(planSession(emptyProgress(), () => 0.5));
      let s = startDig();
      let n = 0;
      while (round.current) {
        const wrong = wrongEvery && n % wrongEvery === 1 ? 1 : 0;
        n++;
        const before = s.bones;
        ({ round, state: s } = digTurn(round, s, classify(wrong, 2000), wrong));
        expect(s.bones).toBeGreaterThanOrEqual(before);
        expect(s.won).toBe(!round.current);
      }
      expect(s).toEqual({ bones: BONES, won: true });
      expect(n).toBeLessThanOrEqual(10);
    }
  });
});

describe('Bip’s dig lines', () => {
  it('every line the dig and the museum can say is in allLines(), so each gets a voice clip', () => {
    const known = new Set(allLines().map(lineKey));
    const said: Speech[] = [L.digIntro(), L.digBrush(), L.digBlow(), L.digReveal(), L.museumWelcome(), L.museumShadow()];
    for (const f of FOSSILS) said.push(L.digFound(f), L.digGold(f), L.fossilFact(f));
    for (const l of said.flat() as Line[]) expect(known.has(lineKey(l)), l.text).toBe(true);
    expect(L.digFound(FOSSILS[1]).text).toBe('You found a Triceratops! It goes in your museum!');
    expect(L.fossilFact(FOSSILS[0]).text).toBe('T. rex! It had big teeth and tiny arms.');
  });
});
