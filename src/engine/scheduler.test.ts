import { describe, expect, it } from 'vitest';
import { applyOutcome, buildQueue, classify, newCard, newSoundsAllowed, requeue, weakest } from './scheduler';
import { emptyProgress, planSession, type Progress } from './session';

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe('classify', () => {
  it('no wrong taps and quick is clean', () => expect(classify(0, 2000)).toBe('clean'));
  it('slow but right counts as a hint', () => expect(classify(0, 9000)).toBe('hint'));
  it('one wrong tap is a hint', () => expect(classify(1, 1000)).toBe('hint'));
  it('two wrong taps means the answer was shown', () => expect(classify(2, 1000)).toBe('shown'));
});

describe('applyOutcome', () => {
  it('moves up one box on a clean answer and schedules by box', () => {
    let c = newCard('sound', 's');
    c = applyOutcome(c, 'clean', 1);
    expect(c.box).toBe(1);
    expect(c.dueSession).toBe(2);
    c = applyOutcome(c, 'clean', 2);
    expect(c.box).toBe(2);
    expect(c.dueSession).toBe(4);
    c = applyOutcome(c, 'clean', 4);
    expect(c.dueSession).toBe(8);
  });
  it('a hint keeps the box', () => {
    const c = applyOutcome({ ...newCard('sound', 's'), box: 3, seen: true }, 'hint', 5);
    expect(c.box).toBe(3);
    expect(c.helped).toBe(1);
  });
  it('needing the answer drops to box 0, due next session', () => {
    const c = applyOutcome({ ...newCard('sound', 's'), box: 4, seen: true }, 'shown', 5);
    expect(c.box).toBe(0);
    expect(c.dueSession).toBe(6);
  });
  it('caps at box 5, every 15 sessions', () => {
    const c = applyOutcome({ ...newCard('sound', 's'), box: 5, seen: true }, 'clean', 10);
    expect(c.box).toBe(5);
    expect(c.dueSession).toBe(25);
  });
});

describe('requeue (expanding retrieval in a session)', () => {
  const q = ['a', 'b', 'c', 'd', 'e'].map((cardId) => ({ cardId, step: 0 }));
  it('a missed card comes back after one other question', () => {
    const out = requeue(q, { cardId: 'x', step: 0 }, 'shown');
    expect(out[1]).toEqual({ cardId: 'x', step: 0 });
  });
  it('then after 2, then after 3, then stops', () => {
    let out = requeue(q, { cardId: 'x', step: 0 }, 'hint');
    expect(out[2].cardId).toBe('x');
    out = requeue(q, { cardId: 'x', step: 1 }, 'clean');
    expect(out[2]).toEqual({ cardId: 'x', step: 2 });
    out = requeue(q, { cardId: 'x', step: 2 }, 'clean');
    expect(out[3]).toEqual({ cardId: 'x', step: 3 });
    out = requeue(q, { cardId: 'x', step: 3 }, 'clean');
    expect(out).toHaveLength(5);
  });
  it('a clean first answer is not re-asked, and drops its later repeat', () => {
    expect(requeue(q, { cardId: 'x', step: 0 }, 'clean')).toHaveLength(5);
    expect(requeue(q, { cardId: 'c', step: 0 }, 'clean').map((i) => i.cardId)).toEqual(['a', 'b', 'd', 'e']);
  });
});

describe('pacing', () => {
  it('slows down below 70% and speeds up above 90%', () => {
    expect(newSoundsAllowed(0.6)).toBe(0);
    expect(newSoundsAllowed(0.8)).toBe(1);
    expect(newSoundsAllowed(0.95)).toBe(2);
  });
  it('weakest lists low boxes first', () => {
    const cards = [
      { ...newCard('sound', 's'), seen: true, box: 3 },
      { ...newCard('sound', 'a'), seen: true, box: 0, helped: 1 },
      { ...newCard('sound', 't'), seen: true, box: 0, helped: 4 },
    ];
    expect(weakest(cards, 2).map((c) => c.target)).toEqual(['t', 'a']);
  });
});

describe('buildQueue', () => {
  it('puts due weak cards in and leaves mastered, not-due cards out', () => {
    const cards = [
      { ...newCard('sound', 's'), seen: true, box: 1, dueSession: 3 },
      { ...newCard('sound', 'a'), seen: true, box: 5, dueSession: 20 },
    ];
    const q = buildQueue(cards, 3, [], 10, seeded());
    expect(q.map((i) => i.cardId)).toContain('sound:s');
    expect(q.map((i) => i.cardId)).not.toContain('sound:a');
  });
  it('asks each new card twice, never back to back', () => {
    const cards = [newCard('sound', 's'), newCard('sound', 'a')];
    const q = buildQueue(cards, 1, ['sound:s', 'sound:a'], 10, seeded());
    for (const id of ['sound:s', 'sound:a']) expect(q.filter((i) => i.cardId === id)).toHaveLength(2);
    for (let i = 1; i < q.length; i++) expect(q[i].cardId).not.toBe(q[i - 1].cardId);
  });
});

describe('planSession', () => {
  it('a child who knows nothing starts with s, a and t', () => {
    const plan = planSession(emptyProgress(), seeded());
    expect(plan.meet).toEqual(['s', 'a', 't']);
    expect(plan.queue.length).toBeGreaterThan(0);
  });

  it('adds words once their sounds are known, and pauses new sounds when many are weak', () => {
    const p: Progress = emptyProgress();
    p.sessions = 3;
    p.lastAccuracy = 0.95;
    for (const l of ['s', 'a', 't']) {
      p.cards[`sound:${l}`] = { ...newCard('sound', l), seen: true, box: 3, dueSession: 10 };
    }
    const plan = planSession(p, seeded());
    expect(plan.meet).toEqual(['p', 'i']);
    expect(Object.keys(plan.cards)).toContain('read:at');

    for (const l of ['s', 'a', 't']) p.cards[`sound:${l}`].box = 0;
    expect(planSession(p, seeded()).meet).toEqual([]);
  });

  it('simulated child: a sound answered wrongly returns sooner than one answered well', () => {
    let s = newCard('sound', 's');
    let a = newCard('sound', 'a');
    for (let session = 1; session <= 4; session++) {
      s = applyOutcome(s, 'clean', session);
      a = applyOutcome(a, 'shown', session);
    }
    expect(a.dueSession).toBeLessThan(s.dueSession);
  });
});

import { ALL_WORDS, STAGES, graphemes, wordReady } from '../content';

describe('content', () => {
  it('splits words into taught sounds', () => {
    expect(graphemes('night')).toEqual(['n', 'igh', 't']);
    expect(graphemes('buzz')).toEqual(['b', 'u', 'zz']);
    expect(graphemes('quiz')).toEqual(['qu', 'i', 'z']);
    expect(graphemes('sheep')).toEqual(['sh', 'ee', 'p']);
  });
  it('every word uses only sounds taught by its own stage or earlier', () => {
    const known = new Set<string>();
    for (const st of STAGES) {
      st.sounds.forEach((s) => known.add(s.letter));
      for (const w of st.words) expect(wordReady(w, known), `${w} in stage ${st.n}`).toBe(true);
    }
    expect(new Set(ALL_WORDS).size).toBeGreaterThan(90);
  });
});
