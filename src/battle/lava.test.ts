import { describe, expect, it } from 'vitest';
import { SOUND_ORDER } from '../content';
import { newCard } from '../engine/scheduler';
import { emptyProgress, planRivers, startRound, type Progress } from '../engine/session';
import { LAVA_HEARTS, lavaCross, lavaFall, lavaHop, RIVERS, riverOutcome, riverRocks, rockGlows, startLava, type LavaState } from './lava';
import { lavaTurn } from './turns';

// Source: the lava river plan the owner approved: three rivers a round, one rock per letter, a fall
// costs one of 3 hearts and puts Bip back on his rock, no hearts starts the river over with the
// right rocks glowing, one star per rock, and each word reported once, when its river is crossed.

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

/** A child with the first `sounds` sounds met, who has spelled `words`. */
function child(sounds: number, words: string[] = []): Progress {
  const p = emptyProgress();
  p.sessions = 8;
  p.lastAccuracy = 0.8;
  for (const l of SOUND_ORDER.slice(0, sounds)) p.cards[`sound:${l}`] = { ...newCard('sound', l), seen: true, box: 3, dueSession: 12, right: 4 };
  for (const w of words) p.cards[`spell:${w}`] = { ...newCard('spell', w), seen: true, box: 1, dueSession: 9, right: 1 };
  return p;
}

const hops = (s: LavaState, n: number, rocks = n): LavaState => (n ? hops(lavaHop(s, rocks).state, n - 1, rocks) : s);
const falls = (s: LavaState, n: number): LavaState => (n ? falls(lavaFall(s).state, n - 1) : s);

/** A whole round. `wrong(river, rock)` is the falls on the way to that rock, the first time Bip tries for it. */
function play(p: Progress, wrong: (river: number, rock: number) => number, seed = 1) {
  let round = startRound(planRivers(p, seeded(seed)));
  let state = startLava();
  const asked: string[] = [];
  let rocks = 0;
  let supers = 0;
  while (round.current && !state.won) {
    const card = round.plan.cards[round.current.cardId];
    const n = riverRocks(card);
    const river = asked.length;
    asked.push(card.id);
    rocks += n;
    const tried = new Set<number>();
    while (state.rock < n) {
      const at = state.rock;
      if (!tried.has(at)) {
        tried.add(at);
        state = falls(state, wrong(river, at));
        if (state.rock !== at) continue;
      }
      const h = lavaHop(state, n);
      state = h.state;
      if (h.super) supers++;
    }
    ({ round, state } = lavaTurn(round, state));
  }
  return { round, state, asked, rocks, supers };
}

describe('one river', () => {
  it('a right letter takes Bip one rock on, never past the last one', () => {
    const s = lavaHop(startLava(), 3).state;
    expect(s).toMatchObject({ rock: 1, hearts: 3, stars: 1 });
    expect(hops(startLava(), 5, 3)).toMatchObject({ rock: 3, stars: 3 });
  });

  it('a fall takes one heart and Bip is back on the rock he stood on', () => {
    const { state, restart } = lavaFall(hops(startLava(), 2, 3));
    expect(restart).toBe(false);
    expect(state).toMatchObject({ rock: 2, hearts: LAVA_HEARTS - 1, retry: false });
    expect(lavaFall(startLava()).state.rock).toBe(0);
  });

  it('the second fall on the way to one rock makes it glow, and the next rock does not', () => {
    const once = falls(hops(startLava(), 1, 3), 1);
    expect(rockGlows(once)).toBe(false);
    const twice = falls(once, 1);
    expect(rockGlows(twice)).toBe(true);
    expect(rockGlows(lavaHop(twice, 3).state)).toBe(false);
  });

  it('the third fall starts the river over: near bank, full hearts, every right rock glowing', () => {
    // One fall at each of three rocks: hearts are for the river, not for a rock.
    let s = startLava();
    s = falls(s, 1);
    s = falls(lavaHop(s, 4).state, 1);
    const { state, restart } = lavaFall(lavaHop(s, 4).state);
    expect(restart).toBe(true);
    expect(state).toMatchObject({ rock: 0, hearts: LAVA_HEARTS, retry: true, rivers: 0 });
    for (let i = 0; i < 4; i++) expect(rockGlows(hops(state, i, 4))).toBe(true);
    expect(riverOutcome(state)).toEqual({ outcome: 'shown', wrongTaps: 3 });
  });

  it('reports no falls as clean, one at a rock as a hint, and two at a rock as shown', () => {
    expect(riverOutcome(hops(startLava(), 3))).toEqual({ outcome: 'clean', wrongTaps: 0 });
    const spread = falls(hops(falls(startLava(), 1), 2, 3), 1);
    expect(riverOutcome(spread)).toEqual({ outcome: 'hint', wrongTaps: 2 });
    expect(riverOutcome(hops(falls(startLava(), 2), 3))).toEqual({ outcome: 'shown', wrongTaps: 2 });
  });

  it('crossing it gives a fresh river with full hearts and keeps the stars and the meter', () => {
    const s = lavaCross(hops(falls(startLava(), 3), 3), 1);
    expect(s).toMatchObject({ rivers: 1, rock: 0, hearts: LAVA_HEARTS, retry: false, falls: [], reached: 0, stars: 3, won: false });
    expect(s.meter.power).toBe(2);
    expect(lavaCross(s, 0)).toMatchObject({ rivers: 2, won: true });
  });

  it('nothing moves once the round is won', () => {
    const s = lavaCross(startLava(), 0);
    expect(lavaHop(s, 3).state).toBe(s);
    expect(lavaFall(s).state).toBe(s);
    expect(lavaCross(s, 0)).toBe(s);
  });
});

describe('stars and the power meter', () => {
  it('a rock pays its star and its pip once, however often the river starts over', () => {
    const before = hops(startLava(), 2, 3);
    expect(before).toMatchObject({ stars: 2, meter: { power: 2, supers: 0 } });
    const over = falls(before, 3);
    const again = hops(over, 2, 3);
    expect(again).toMatchObject({ rock: 2, stars: 2, meter: { power: 2, supers: 0 } });
    // The third rock is new, so it pays its star, but Bip fell on the way to it: no pip.
    expect(lavaHop(again, 3)).toMatchObject({ star: true, super: false, state: { stars: 3, meter: { power: 2 } } });
  });

  it('the third rock landed with no fall is a super jump, and a rock after a fall holds the meter', () => {
    let s = hops(startLava(), 2, 4);
    s = lavaHop(falls(s, 1), 4).state;
    expect(s.meter).toEqual({ power: 2, supers: 0 });
    const h = lavaHop(s, 4);
    expect(h).toMatchObject({ star: true, super: true, state: { meter: { power: 0, supers: 1 } } });
  });
});

describe('a whole round', () => {
  const p = child(12, ['sat', 'pin']);

  it('is three different words, won on the last far bank, with a star for each rock', () => {
    const r = play(p, () => 0);
    expect(r.asked).toHaveLength(RIVERS);
    expect(new Set(r.asked).size).toBe(RIVERS);
    expect(r.asked.every((id) => id.startsWith('spell:'))).toBe(true);
    expect(r.state).toMatchObject({ rivers: RIVERS, won: true, stars: r.rocks });
    expect(r.state.meter.supers).toBe(Math.floor(r.rocks / 3));
    expect(r.supers).toBe(r.state.meter.supers);
    expect(r.round.current).toBeNull();
    expect(r.round.clean).toBe(RIVERS);
  });

  it('always ends after three rivers and pays each rock once, however many falls', () => {
    for (const seed of [1, 2, 3, 4])
      for (const wrong of [() => 1, () => 2, () => 3, () => 7, (river: number, rock: number) => (river + rock) % 4]) {
        const r = play(p, wrong, seed);
        expect(r.asked).toHaveLength(RIVERS);
        expect(r.state).toMatchObject({ rivers: RIVERS, won: true, stars: r.rocks });
        expect(r.round.current).toBeNull();
      }
  });

  it('a river that started over is reported once, as shown', () => {
    // Only the last river, so nothing is left for its word to come back to.
    const r = play(p, (river, rock) => (river === 2 && rock === 1 ? 3 : 0));
    const id = r.asked[2];
    expect(r.round.asked).toBe(RIVERS);
    expect(r.round.scored.filter((x) => x === id)).toHaveLength(1);
    expect(r.round.plan.cards[id]).toMatchObject({ box: 0, helped: 1, dueSession: r.round.plan.session + 1 });
  });

  it('a first word that was missed takes the third river, and the word it replaced stays due', () => {
    const planned = planRivers(p, seeded(1)).queue.map((q) => q.cardId);
    const r = play(p, (river, rock) => (river === 0 && rock === 0 ? 1 : 0));
    expect(r.asked[0]).toBe(planned[0]);
    expect(r.asked[2]).toBe(planned[0]);
    const dropped = planned.filter((id) => !r.asked.includes(id));
    expect(dropped).toHaveLength(1);
    expect(r.round.scored).not.toContain(dropped[0]);
  });

  it('nothing is reported before the last rock', () => {
    const round = startRound(planRivers(p, seeded(1)));
    const s = hops(startLava(), 1, 3);
    expect(lavaTurn(round, s)).toEqual({ round, state: s, bonus: null });
  });

  it('a break in the middle of a river comes back to the same rock, hearts and word', () => {
    const round = startRound(planRivers(p, seeded(1)));
    const rocks = riverRocks(round.plan.cards[round.current!.cardId]);
    const before = falls(hops(startLava(), rocks - 1, rocks), 1);
    // The app keeps only plain data through a break, so a copy must play on just the same.
    const [round2, back] = JSON.parse(JSON.stringify([round, before])) as [typeof round, LavaState];
    expect(back).toMatchObject({ rock: rocks - 1, hearts: LAVA_HEARTS - 1 });
    expect(rockGlows(falls(back, 1))).toBe(true);
    expect(lavaTurn(round2, lavaHop(back, rocks).state)).toEqual(lavaTurn(round, lavaHop(before, rocks).state));
  });
});

describe('the round plan', () => {
  const kinds = (p: Progress, seed = 1) => planRivers(p, seeded(seed)).queue.map((q) => q.cardId.split(':')[0]);

  it('always plans three different cards, for any number of sounds met', () => {
    for (let n = 0; n <= SOUND_ORDER.length; n++) {
      const { queue, cards } = planRivers(child(n), seeded(n + 1));
      expect(new Set(queue.map((q) => q.cardId)).size, `${n} sounds`).toBe(RIVERS);
      expect(queue.every((q) => cards[q.cardId] && cards[q.cardId].kind !== 'read')).toBe(true);
    }
  });

  it('meets no sounds once three are known, even after a perfect round', () => {
    for (const n of [3, 6, 12]) expect(planRivers({ ...child(n), lastAccuracy: 1 }, seeded(1)).meet).toEqual([]);
  });

  it('a brand new child meets three sounds and gets three one-rock rivers', () => {
    const plan = planRivers(emptyProgress(), seeded(1));
    expect(plan.meet).toHaveLength(3);
    expect(plan.queue.map((q) => q.cardId).sort()).toEqual(plan.meet.map((l) => `sound:${l}`).sort());
    const r = play(emptyProgress(), () => 0);
    expect(r).toMatchObject({ rocks: 3, state: { won: true, stars: 3 } });
  });

  it('a sound fills a river only when there are fewer than three words to spell', () => {
    // Words just spelled right, or known for good, are still words to spell: they come before a sound.
    const p = child(3);
    const ready = planRivers(p, seeded(1)).queue.filter((q) => q.cardId.startsWith('spell:'));
    expect(ready.length).toBeLessThan(RIVERS);
    expect(kinds(p).filter((k) => k === 'sound')).toHaveLength(RIVERS - ready.length);
    const resting = child(3, ['sat', 'pin', 'tap']);
    for (const w of ['sat', 'pin', 'tap']) Object.assign(resting.cards[`spell:${w}`], { box: 5, dueSession: 30, rightRound: 8 });
    expect(kinds(resting)).toEqual(['spell', 'spell', 'spell']);
  });

  it('keeps room for review: one new word of three, two after a strong round', () => {
    const spelled = ['sat', 'pin', 'tap', 'sit', 'pat'];
    const fresh = (acc: number) => {
      const p = { ...child(12, spelled), lastAccuracy: acc };
      return planRivers(p, seeded(1)).queue.filter((q) => !p.cards[q.cardId]).length;
    };
    expect(fresh(0.5)).toBe(1);
    expect(fresh(0.8)).toBe(1);
    expect(fresh(1)).toBe(2);
  });
});

describe('a river has as many rocks as the word has train cars', () => {
  it('one per letter, and one for an ending such as ing', () => {
    expect(['ship', 'sing', 'think', 'tongs'].map((w) => riverRocks(newCard('spell', w)))).toEqual([4, 2, 3, 3]);
    expect(riverRocks(newCard('sound', 'ing'))).toBe(1);
  });
});
