// Source: the owner's saved picks on the fast track page: a check that takes big jumps then narrows in,
// marks what it finds as known with light review, only moves forward, stops by 25 questions, can be undone;
// new words follow the score (2 to 5 a round); a new sound is asked once before its lesson.
import { describe, expect, it } from 'vitest';
import { ALL_SOUNDS, STAGES } from '../content';
import { answerCheck, applyCheck, CHECK_MAX, KNOWN_BOX, loadCheck, startCheck, undoCheck, type Check } from './check';
import { newCard, newWordsAllowed, type Card } from './scheduler';
import { answerRound, emptyProgress, knewSound, lessonOwed, migrate, planSession, startRound, type Progress } from './session';

const stageOfCard = (c: Card) => STAGES.find((s) => (c.kind === 'sound' ? s.sounds.some((x) => x.letter === c.target) : s.words.includes(c.target)))!.n;

/** Small repeatable random numbers. */
const seeded = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Play a check: the child is right on the first tap when `knows` says so. */
function play(p: Progress, knows: (c: Card) => boolean, random = seeded(1)): { check: Check; stages: number[] } {
  let c = startCheck(p.cards, random)!;
  const stages: number[] = [];
  while (c.current) {
    if (stages.at(-1) !== c.stage) stages.push(c.stage);
    c = answerCheck(c, knows(c.current) ? 0 : 1, random);
  }
  return { check: c, stages };
}

describe('the level check', () => {
  it('starts in the middle and finds exactly the stage a child knows, for every stage', () => {
    for (let known = 0; known <= STAGES.length; known++) {
      for (let seed = 0; seed < 20; seed++) {
        const { check, stages } = play(emptyProgress(), (c) => stageOfCard(c) <= known, seeded(seed));
        expect(stages[0]).toBe(5);
        expect(check.lo).toBe(known);
        expect(check.asked).toBeLessThanOrEqual(CHECK_MAX);
      }
    }
  });

  it('never asks one card twice, nor more than 25 questions, however the child answers', () => {
    for (let seed = 0; seed < 500; seed++) {
      const r = seeded(seed);
      const { check } = play(emptyProgress(), () => r() < 0.7, r);
      expect(new Set(check.used).size).toBe(check.used.length);
      expect(check.asked).toBeLessThanOrEqual(CHECK_MAX);
    }
  });

  it('forgives one slip on a stage', () => {
    let slipped = false;
    const { check } = play(emptyProgress(), (c) => {
      if (!slipped) return !(slipped = true);
      return stageOfCard(c) <= 6;
    });
    expect(check.lo).toBe(6);
  });

  it('rarely places a child who only guesses (1 tap in 3 is right) past stage 2', () => {
    let far = 0;
    for (let seed = 0; seed < 2000; seed++) {
      const r = seeded(seed);
      if (play(emptyProgress(), () => r() < 1 / 3, r).check.lo > 2) far++;
    }
    expect(far / 2000).toBeLessThan(0.05);
  });

  it('has nothing to ask a child who met everything', () => {
    const cards: Record<string, Card> = {};
    for (const s of STAGES) {
      for (const x of s.sounds) cards[`sound:${x.letter}`] = { ...newCard('sound', x.letter), seen: true };
      for (const w of s.words) cards[`read:${w}`] = { ...newCard('read', w), seen: true };
    }
    expect(startCheck(cards)).toBeNull();
  });
});

describe('saving a check', () => {
  const had = (kind: 'sound' | 'read', target: string, box: number): Card => ({ ...newCard(kind, target), seen: true, box, dueSession: 7, right: 2 });
  const start = (): Progress => ({
    ...emptyProgress(),
    sessions: 6,
    lastAccuracy: 1,
    cards: { 'sound:s': had('sound', 's', 5), 'sound:a': had('sound', 'a', 1), 'read:at': had('read', 'at', 0), 'sound:sh': had('sound', 'sh', 1) },
  });
  const checked = () => {
    const p = start();
    const { check } = play(p, (c) => stageOfCard(c) <= 4 && c.id !== 'read:at');
    return { p, check, after: applyCheck(p, check, '2026-12-21') };
  };

  it('marks everything up to the stage known, in the middle box, and the next round teaches the stage after', () => {
    const { after, check } = checked();
    expect(check.lo).toBe(4);
    for (const s of STAGES.filter((x) => x.n <= 4)) {
      for (const x of s.sounds) expect(after.cards[`sound:${x.letter}`].seen).toBe(true);
      for (const w of s.words) expect(after.cards[`read:${w}`].seen).toBe(true);
    }
    expect(after.cards['sound:d'].box).toBe(KNOWN_BOX);
    expect(after.cards['read:duck'].dueSession).toBeGreaterThan(after.sessions + 1);
    expect(planSession(after).meet).toEqual(STAGES[4].sounds.slice(0, 3).map((x) => x.letter));
  });

  it('only moves cards forward, and leaves a missed one in practice', () => {
    const { p, after } = checked();
    expect(after.cards['sound:s']).toEqual(p.cards['sound:s']); // mastered stays mastered
    expect(after.cards['sound:a'].box).toBe(KNOWN_BOX);
    expect(after.cards['read:at']).toEqual(p.cards['read:at']); // missed last time
    expect(after.cards['sound:sh']).toEqual(p.cards['sound:sh']); // past the stage
    expect(after.sessions).toBe(p.sessions);
  });

  it('does not bring all the known cards back in one round', () => {
    const { check } = play(emptyProgress(), () => true);
    const after = applyCheck(emptyProgress(), check, '');
    const due: Record<number, number> = {};
    for (const c of Object.values(after.cards)) due[c.dueSession] = (due[c.dueSession] ?? 0) + 1;
    expect(Math.max(...Object.values(due))).toBeLessThanOrEqual(4);
  });

  it('is undone exactly, except cards practiced since', () => {
    const { p, after } = checked();
    expect(undoCheck(after)).toEqual(p);
    const later = { ...after, cards: { ...after.cards, 'sound:d': { ...after.cards['sound:d'], box: 4, dueSession: 30 } } };
    const undone = undoCheck(later);
    expect(undone.cards['sound:d'].box).toBe(4);
    expect(undone.cards['sound:n']).toBeUndefined();
    expect(undone.check).toBeUndefined();
  });

  it('survives a save, and a broken record in a backup is dropped', () => {
    const { after } = checked();
    expect(migrate(structuredClone(after)).check).toEqual(after.check);
    expect(migrate({ ...emptyProgress(), check: 'x' }).check).toBeUndefined();
    expect(loadCheck({ stage: 3 })).toBeUndefined();
  });
});

describe('new words follow the score', () => {
  it('gives 2 to 5, and 2 while 3 words wait after a miss', () => {
    expect([null, 0.5, 0.7, 0.85, 0.95, 1].map((a) => newWordsAllowed(a))).toEqual([2, 2, 3, 4, 5, 5]);
    expect(newWordsAllowed(1, 3)).toBe(2);
  });

  it('leaves at least 3 questions of a round for review', () => {
    const cards: Record<string, Card> = {};
    for (const s of ALL_SOUNDS.slice(0, 16)) cards[`sound:${s.letter}`] = { ...newCard('sound', s.letter), seen: true, box: 3 };
    const plan = planSession({ ...emptyProgress(), sessions: 5, lastAccuracy: 1, cards });
    expect(plan.meet.length).toBe(3);
    expect(plan.queue.filter((q) => !plan.cards[q.cardId].seen).length).toBe(7);
    expect(plan.queue.length).toBe(10);
  });
});

describe('a new sound the child already knew', () => {
  const round = () => {
    let r = startRound(planSession(emptyProgress()));
    for (const l of r.plan.meet) r = knewSound(r, l);
    return r;
  };

  it('counts as known once its question is right too', () => {
    const r = round();
    const id = r.current!.cardId;
    expect(answerRound(r, 'clean', 0).round.plan.cards[id].box).toBe(KNOWN_BOX);
    expect(answerRound({ ...r, tried: [] }, 'clean', 0).round.plan.cards[id].box).toBe(1);
  });

  it('gets its lesson after all when its question is missed', () => {
    const r = round();
    expect(lessonOwed(r, 1)).toBe(r.plan.cards[r.current!.cardId].target);
    expect(lessonOwed(r, 0)).toBeNull();
    expect(lessonOwed({ ...r, tried: [] }, 1)).toBeNull();
    expect(answerRound(r, 'hint', 1).round.plan.cards[r.current!.cardId].box).toBe(0);
  });
});
