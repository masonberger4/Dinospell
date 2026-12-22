// Source: the approved "Trophy room plan" (part 1, the reading road): one reading trophy for every
// 20 sounds and words met in any game, the last when every one is met; the count celebrated is saved in Progress.trophies;
// a save without it loads and celebrates once; every new line is in allLines().
import { describe, expect, it } from 'vitest';
import { ALL_SOUNDS, ALL_WORDS, STAGES } from '../content';
import { allLines, L } from '../lines';
import { newCard, type Card } from './scheduler';
import { answerRound, emptyProgress, migrate, planSession, startRound, type Progress } from './session';
import { learned, pendingTrophy, ROAD_TOTAL, ROAD_UNLOCKS, TROPHY_COUNT, TROPHY_MARKS, trophies, trophiesAt } from './road';

const met = (kind: 'sound' | 'read' | 'spell', target: string): Card => ({ ...newCard(kind, target), seen: true, box: 1 });
const rand = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

describe('learned', () => {
  it('counts every sound and word the game teaches', () => {
    const all: Record<string, Card> = {};
    for (const s of ALL_SOUNDS) all[`sound:${s.letter}`] = met('sound', s.letter);
    for (const w of ALL_WORDS) all[`read:${w}`] = met('read', w);
    expect(learned(all)).toBe(ROAD_TOTAL);
    expect(trophies(all)).toBe(TROPHY_COUNT);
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
    expect(TROPHY_MARKS.slice(0, -1)).toEqual(TROPHY_MARKS.slice(0, -1).map((_, i) => (i + 1) * 20));
    expect(TROPHY_MARKS.at(-1)).toBe(ROAD_TOTAL);
    expect(ROAD_TOTAL - TROPHY_MARKS.at(-2)!).toBeLessThanOrEqual(20);
    expect([0, 19, 20, 39, 40, ROAD_TOTAL - 1, ROAD_TOTAL].map(trophiesAt)).toEqual([0, 0, 1, 1, 2, TROPHY_COUNT - 1, TROPHY_COUNT]);
  });

  // The owner's rule for the letter teams: trophies already earned are kept. Before them, trophy 10 came at all 203 sounds and words.
  it('keeps all ten trophies of a save that had met everything before the letter teams', () => {
    const cards: Record<string, Card> = {};
    for (const st of STAGES.filter((s) => s.n <= 10)) {
      for (const s of st.sounds) cards[`sound:${s.letter}`] = { ...met('sound', s.letter), box: 3 };
      for (const w of st.words) cards[`read:${w}`] = met('read', w);
    }
    const p = migrate(JSON.parse(JSON.stringify({ ...emptyProgress(), cards, trophies: 10, revealed: 10, stars: 7, lastAccuracy: 1 })));
    expect(learned(p.cards)).toBe(203);
    expect(trophies(p.cards)).toBe(10);
    expect([p.trophies, p.revealed, p.stars]).toEqual([10, 10, 7]);
    expect(pendingTrophy(p.cards, p.trophies, p.revealed)).toBeNull();
    expect(planSession(p).meet[0]).toBe('ing');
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
  it('reaches the last trophy in the round that meets the last word, and not before', () => {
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
    expect(learned(progress.cards)).toBe(ROAD_TOTAL);
    expect(trophies(progress.cards)).toBe(TROPHY_COUNT);
    expect(before).toBeLessThan(TROPHY_COUNT);
    expect(rounds).toBeGreaterThan(30);
  });
});

describe('revealing unlocks already celebrated', () => {
  // Source: the captain's reading road choice, "Cup alone now; the new characters' part reveals them later",
  // including ones already earned and an existing save's catch-up.
  const cards = (): Record<string, Card> => {
    const c: Record<string, Card> = Object.fromEntries(ALL_SOUNDS.slice(0, 46).map((s) => [`sound:${s.letter}`, met('sound', s.letter)]));
    for (const w of ALL_WORDS.slice(0, 82)) c[`read:${w}`] = met('read', w);
    return c;
  };

  it('a save with 6 trophies celebrated and none revealed gets a moment with no new trophy and every unlock so far', () => {
    const m = pendingTrophy(cards(), 6, 0)!;
    expect([m.total, m.fresh, m.reveal]).toEqual([6, [], [3, 4, 5, 6]]);
  });

  it('once revealed, nothing more is pending until a new trophy arrives', () => {
    expect(pendingTrophy(cards(), 6, 6)).toBeNull();
  });

  it('a new trophy reveals only what is after the revealed count', () => {
    const m = pendingTrophy(cards(), 5, 5)!;
    expect([m.fresh, m.reveal]).toEqual([[6], [6]]);
  });

  it('migrate keeps the revealed count and drops a bad one', () => {
    expect(migrate(JSON.parse(JSON.stringify({ ...emptyProgress(), revealed: 4 }))).revealed).toBe(4);
    expect(migrate(JSON.parse(JSON.stringify({ ...emptyProgress(), revealed: 'x' }))).revealed).toBeUndefined();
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

  it('several trophies at once make one catch-up moment and names every trophy', () => {
    const cards: Record<string, Card> = { ...earned(38) };
    for (const w of ALL_WORDS.slice(0, 82)) cards[`read:${w}`] = met('read', w);
    const m = pendingTrophy(cards, 1)!;
    expect([m.total, m.fresh]).toEqual([6, [2, 3, 4, 5, 6]]);
  });

  it('migrate and a backup keep the count, and drop one that is not a number', () => {
    const kept = migrate(JSON.parse(JSON.stringify({ ...emptyProgress(), trophies: 4 })));
    expect(kept.trophies).toBe(4);
    expect(migrate({ ...emptyProgress(), trophies: 'x' }).trophies).toBeUndefined();
    expect(migrate({ ...emptyProgress(), trophies: 99 }).trophies).toBe(TROPHY_COUNT);
  });
});

describe('the trophy lines', () => {
  it('are all in allLines(), so their clips get made', () => {
    const said = new Set(allLines().map((l) => l.text));
    const wanted = [
      ...Array.from({ length: TROPHY_COUNT - 1 }, (_, i) => `A reading trophy! You know ${(i + 1) * 20} sounds and words!`),
      'Every sound and every word! You did it!',
      ...Array.from({ length: TROPHY_COUNT - 1 }, (_, i) => `You already have ${i + 2} reading trophies!`),
    ];
    for (const t of wanted) expect(said.has(t), t).toBe(true);
    expect(L.trophy(1).text).toBe('A reading trophy! You know 20 sounds and words!');
  });
});
