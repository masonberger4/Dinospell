// Source: the approved "Trophy room plan" (part 1, the reading road): one reading trophy for every
// 20 sounds and words met in any game, the last when every one is met; the count celebrated is saved in Progress.trophies;
// a save without it loads and celebrates once; every new line is in allLines().
import { describe, expect, it } from 'vitest';
import { ALL_SOUNDS, ALL_WORDS } from '../content';
import { allLines, L } from '../lines';
import { newCard, type Card } from './scheduler';
import { answerRound, emptyProgress, migrate, planSession, startRound, type Progress } from './session';
import { learned, pendingTrophy, ROAD_TOTAL, ROAD_UNLOCKS, TROPHY_MARKS, trophies, trophiesAt } from './road';

const met = (kind: 'sound' | 'read' | 'spell', target: string): Card => ({ ...newCard(kind, target), seen: true, box: 1 });
const rand = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

describe('learned', () => {
  it('counts every sound and word the game teaches: 46 sounds and 157 words, 203 in all', () => {
    expect([ALL_SOUNDS.length, ALL_WORDS.length, ROAD_TOTAL]).toEqual([46, 157, 203]);
    const all: Record<string, Card> = {};
    for (const s of ALL_SOUNDS) all[`sound:${s.letter}`] = met('sound', s.letter);
    for (const w of ALL_WORDS) all[`read:${w}`] = met('read', w);
    expect(learned(all)).toBe(203);
    expect(trophies(all)).toBe(10);
  });

  it('counts a word read and spelled once, and a word only spelled', () => {
    expect(learned({ 'read:sat': met('read', 'sat'), 'spell:sat': met('spell', 'sat') })).toBe(1);
    expect(learned({ 'spell:sat': met('spell', 'sat') })).toBe(1);
  });

  it('leaves out cards not seen yet and cards the content no longer lists', () => {
    expect(learned({ 'sound:s': newCard('sound', 's'), 'read:zzyzx': met('read', 'zzyzx'), 'sound:qq': met('sound', 'qq') })).toBe(0);
  });
});

describe('trophies', () => {
  it('counts the marks reached', () => {
    expect(TROPHY_MARKS).toEqual([20, 40, 60, 80, 100, 120, 140, 160, 180, 203]);
    expect([0, 19, 20, 39, 40, 202, 203].map(trophiesAt)).toEqual([0, 0, 1, 1, 2, 9, 10]);
  });

  it('maps the ticked unlocks to trophies 3, 4, 5, 6, 7, 8 and 10 only', () => {
    expect(Object.entries(ROAD_UNLOCKS).map(([t, u]) => [+t, u.id])).toEqual([
      [3, 'beach'],
      [4, 'puff'],
      [5, 'castle'],
      [6, 'glimmer'],
      [7, 'snow'],
      [8, 'crater'],
      [10, 'boomer'],
    ]);
  });
});

describe('a real run at 90% right', () => {
  it('reaches trophy 10 in the round that meets the last word, and not before', () => {
    const roll = rand(11);
    let progress: Progress = emptyProgress();
    let before = 0;
    let rounds = 0;
    while (learned(progress.cards) < ROAD_TOTAL && rounds < 400) {
      before = trophies(progress.cards);
      let round = startRound(planSession(progress, roll));
      while (round.current) {
        const right = roll() < 0.9;
        round = answerRound(round, right ? 'clean' : 'hint', right ? 0 : 1).round;
      }
      progress = { ...progress, cards: round.plan.cards, sessions: round.plan.session, lastAccuracy: round.clean / (round.scored.length || 1) };
      rounds++;
    }
    expect(learned(progress.cards)).toBe(203);
    expect(trophies(progress.cards)).toBe(10);
    expect(before).toBeLessThan(10);
    expect(rounds).toBeGreaterThan(30);
  });
});

describe('Progress.trophies', () => {
  const earned = (n: number): Record<string, Card> =>
    Object.fromEntries(ALL_SOUNDS.slice(0, n).map((s) => [`sound:${s.letter}`, met('sound', s.letter)]));

  it('a save without it loads, celebrates what it has earned once as a single catch-up, then stays quiet', () => {
    const old = JSON.parse(JSON.stringify({ ...emptyProgress(), cards: earned(25) }));
    const p = migrate(old);
    expect(p.trophies).toBeUndefined();
    const first = pendingTrophy(p.cards, p.trophies)!;
    expect(first.fresh).toEqual([1]);
    expect(pendingTrophy(p.cards, first.total)).toBeNull();
  });

  it('several trophies at once make one catch-up moment with every unlock', () => {
    const cards: Record<string, Card> = { ...earned(38) };
    for (const w of ALL_WORDS.slice(0, 82)) cards[`read:${w}`] = met('read', w);
    const m = pendingTrophy(cards, 1)!;
    expect([m.total, m.fresh, m.unlocks.map((u) => u.id)]).toEqual([6, [2, 3, 4, 5, 6], ['beach', 'puff', 'castle', 'glimmer']]);
  });

  it('migrate and a backup keep the count, and drop one that is not a number', () => {
    const kept = migrate(JSON.parse(JSON.stringify({ ...emptyProgress(), trophies: 4 })));
    expect(kept.trophies).toBe(4);
    expect(migrate({ ...emptyProgress(), trophies: 'x' }).trophies).toBeUndefined();
    expect(migrate({ ...emptyProgress(), trophies: 99 }).trophies).toBe(10);
  });
});

describe('the trophy lines', () => {
  it('are all in allLines(), so their clips get made', () => {
    const said = new Set(allLines().map((l) => l.text));
    const wanted = [
      ...Array.from({ length: 9 }, (_, i) => `A reading trophy! You know ${(i + 1) * 20} sounds and words!`),
      'Every sound and every word! You did it!',
      ...Array.from({ length: 9 }, (_, i) => `You already have ${i + 2} reading trophies!`),
      'A new place is coming to Dino Battle: the sunny beach!',
      'Someone new is coming to Dino Battle: Puff!',
      'A new place is coming to Ninja Bip: the moonlit castle!',
      'Someone new is coming to Dino Battle: Glimmer!',
      'A new place is coming to Dino Battle: the snowy hill!',
      "A new place is coming to Dino Battle: Boomer's crater!",
      'Someone new is coming to Dino Battle: Big Boss Boomer!',
    ];
    expect(wanted).toHaveLength(9 + 1 + 9 + 7);
    for (const t of wanted) expect(said.has(t), t).toBe(true);
    expect(Object.values(ROAD_UNLOCKS).map((u) => L.reveal(u).text)).toEqual(wanted.slice(-7));
    expect(L.trophy(1).text).toBe('A reading trophy! You know 20 sounds and words!');
  });
});
