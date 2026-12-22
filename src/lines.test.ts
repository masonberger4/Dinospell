// Intent (the approved Bip lines plan): praise comes from bags, streak lines come only
// at 3, 5, 7 and 10 in a row, opponents react to some hits, and every new line is listed
// in allLines() so the voice clips get made.
import { beforeEach, describe, expect, it } from 'vitest';
import { drawBag, keptBag } from './bag';
import { NINJA_BOSSES } from './battle/ninjaBosses';
import { OPPONENTS } from './battle/dinoBattle';
import { allLines, L, nextPraise, nextReaction, PRAISE, REACTIONS, startRoundLines, STREAK_LINES } from './lines';

/** A repeatable stand-in for Math.random. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

describe('a bag of lines', () => {
  it('plays every line once before any repeats, and a refilled bag never starts with the line just said', () => {
    const all = [...PRAISE.clean];
    const draw = keptBag(all);
    const rand = seeded(7);
    let last = '';
    for (let round = 0; round < 20; round++) {
      const said = Array.from({ length: all.length }, () => draw(rand));
      expect([...said].sort()).toEqual([...all].sort());
      if (round) expect(said[0]).not.toBe(last);
      last = said[said.length - 1];
    }
  });

  it('two lines take turns', () => {
    const draw = keptBag(['a', 'b']);
    const rand = seeded(3);
    const said = Array.from({ length: 8 }, () => draw(rand));
    for (let i = 1; i < said.length; i++) expect(said[i]).not.toBe(said[i - 1]);
  });

  it('a single line can be drawn again and again', () => {
    expect(drawBag([], ['x'], 'x').item).toBe('x');
  });
});

describe('praise', () => {
  beforeEach(startRoundLines);

  it('has 10 lines for a right first tap, 8 after one wrong tap and 8 after the glow', () => {
    expect([PRAISE.clean.length, PRAISE.tried.length, PRAISE.shown.length]).toEqual([10, 8, 8]);
    expect(PRAISE.clean[0]).toBe('Yes! Great job!');
    expect(PRAISE.tried[0]).toBe('Yes! You kept trying!');
    expect(PRAISE.shown[0]).toBe('You got it!');
  });

  it('says a streak line only at 3, 5, 7 and 10 right answers in a row', () => {
    const streakTexts = new Set(Object.values(STREAK_LINES).flat());
    const atStreak = [] as number[];
    for (let n = 1; n <= 12; n++) if (streakTexts.has(nextPraise(0, false).text)) atStreak.push(n);
    expect(atStreak).toEqual([3, 5, 7, 10]);
  });

  it('the two lines at 3, 5 and 7 take turns, and the first-tap bag is not used up by a streak line', () => {
    const said: string[] = [];
    for (let round = 0; round < 2; round++) {
      startRoundLines();
      for (let n = 1; n <= 7; n++) said.push(nextPraise(0, false).text);
    }
    const three = said.filter((t) => STREAK_LINES[3].includes(t));
    expect(three).toHaveLength(2);
    expect(three[0]).not.toBe(three[1]);
  });

  it('a wrong tap ends the streak, and the glow and the retry have their own lines', () => {
    nextPraise(0, false);
    nextPraise(0, false);
    expect(PRAISE.tried).toContain(nextPraise(1, false).text);
    // Two right answers since the wrong tap: no "Three in a row!" yet.
    expect(PRAISE.clean).toContain(nextPraise(0, false).text);
    expect(PRAISE.clean).toContain(nextPraise(0, false).text);
    expect(PRAISE.shown).toContain(nextPraise(2, true).text);
  });
});

describe('hit reactions', () => {
  beforeEach(startRoundLines);

  it('are 3 lines for each opponent and boss', () => {
    for (const id of [...OPPONENTS, ...NINJA_BOSSES].map((c) => c.id)) expect(REACTIONS[id], id).toHaveLength(3);
  });

  it('come on about 1 hit in 3 and never on two hits in a row', () => {
    const rand = seeded(11);
    const hits = Array.from({ length: 3000 }, () => nextReaction('rusty', rand));
    const said = hits.map((h) => h !== null);
    for (let i = 1; i < said.length; i++) expect(said[i] && said[i - 1]).toBe(false);
    const rate = said.filter(Boolean).length / said.length;
    expect(rate).toBeGreaterThan(0.2);
    expect(rate).toBeLessThan(0.4);
  });

  it('are the character’s own lines', () => {
    const rand = seeded(5);
    for (let i = 0; i < 50; i++) {
      const r = nextReaction('clank', rand);
      if (r) expect(REACTIONS.clank).toContain(r.text);
    }
  });
});

describe('the new lines are listed so voice clips get made', () => {
  const texts = new Set(allLines().map((l) => l.text));

  it('every praise, streak, reaction and return line is in allLines()', () => {
    const wanted = [...Object.values(PRAISE), ...Object.values(STREAK_LINES), ...Object.values(REACTIONS)].flat();
    for (const t of wanted) expect(texts.has(t), t).toBe(true);
    expect(wanted).toHaveLength(26 + 7 + 33);
  });

  it('every return line is in allLines()', () => {
    for (const o of OPPONENTS) for (const beaten of [3, 4]) expect(texts.has(L.oppBack(o.id, beaten).text), o.name).toBe(true);
    for (const b of NINJA_BOSSES.filter((x) => x.id !== 'grumble')) expect(texts.has(L.bossBack(b).text), b.name).toBe(true);
  });

  it('every lava river line is in allLines(), and the two fall lines take turns', () => {
    const river = [L.riverGo(), L.riverFall(1), L.riverFall(2), L.riverAgain(), L.riverCrossed()];
    for (const l of river) expect(texts.has(l.text), l.text).toBe(true);
    expect(L.riverFall(2).text).not.toBe(L.riverFall(1).text);
    expect(L.riverFall(3)).toEqual(L.riverFall(1));
  });

  it('opponents say the planned return lines', () => {
    expect(L.oppBack('rusty', 3).text).toBe("Rusty is back! Let's battle!");
    expect(L.oppBack('rusty', 4).text).toBe("It's me, Rusty! Ready to play?");
    expect(L.oppBack('zippy', 3).text).toBe('Catch me if you can!');
    expect(L.bossBack(NINJA_BOSSES[1]).text).toBe('Hi-yah! Sneaky Stego is back!');
  });
});
