import { describe, expect, it } from 'vitest';
import { applyOutcome, buildQueue, classify, newCard, newSoundsAllowed, requeue, weakest } from './scheduler';
import { bonusSound, emptyProgress, planSession, type Progress } from './session';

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
  const q = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((cardId) => ({ cardId, step: 0 }));
  /** Miss x once, then answer everything right: how many more times is x asked? */
  const run = (first: 'shown' | 'hint') => {
    let out = requeue(q, { cardId: 'x', step: 0 }, first);
    let repeats = 0;
    while (out.length) {
      const [item, ...rest] = out;
      if (item.cardId === 'x') repeats++;
      out = requeue(rest, item, 'clean');
    }
    return repeats;
  };
  it('a miss comes back four more times: after 1, 2, 3 and 4 other questions', () => {
    let out = requeue(q, { cardId: 'x', step: 0 }, 'shown');
    expect(out[1]).toEqual({ cardId: 'x', step: 1 });
    out = requeue(q, { cardId: 'x', step: 1 }, 'clean');
    expect(out[2]).toEqual({ cardId: 'x', step: 2 });
    out = requeue(q, { cardId: 'x', step: 2 }, 'clean');
    expect(out[3]).toEqual({ cardId: 'x', step: 3 });
    out = requeue(q, { cardId: 'x', step: 3 }, 'clean');
    expect(out[4]).toEqual({ cardId: 'x', step: 4 });
    expect(requeue(q, { cardId: 'x', step: 4 }, 'clean')).toHaveLength(7);
    expect(run('shown')).toBe(4);
  });
  it('a hint comes back three more times', () => {
    const out = requeue(q, { cardId: 'x', step: 0 }, 'hint');
    expect(out[2]).toEqual({ cardId: 'x', step: 2 });
    expect(run('hint')).toBe(3);
  });
  it('a slip on a repeat starts the climb again', () => {
    expect(requeue(q, { cardId: 'x', step: 3 }, 'shown')[1]).toEqual({ cardId: 'x', step: 1 });
    expect(requeue(q, { cardId: 'x', step: 3 }, 'hint')[2]).toEqual({ cardId: 'x', step: 2 });
  });
  it('stops when no other questions are left to space it with', () => {
    expect(requeue([], { cardId: 'x', step: 2 }, 'clean')).toEqual([]);
    expect(requeue([], { cardId: 'x', step: 0 }, 'shown')).toEqual([{ cardId: 'x', step: 1 }]);
  });
  it('a clean first answer is not re-asked, and drops its later repeat', () => {
    expect(requeue(q, { cardId: 'x', step: 0 }, 'clean')).toHaveLength(7);
    expect(requeue(q, { cardId: 'c', step: 0 }, 'clean').map((i) => i.cardId)).toEqual(['a', 'b', 'd', 'e', 'f', 'g']);
  });
});

describe('pacing', () => {
  it('pauses below 70% and adds more new sounds the more answers were right', () => {
    expect(newSoundsAllowed(0.6)).toBe(0);
    expect(newSoundsAllowed(0.8)).toBe(1);
    expect(newSoundsAllowed(0.9)).toBe(2);
    expect(newSoundsAllowed(1)).toBe(3);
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

describe('buildQueue repeats weak cards', () => {
  it('asks a card missed last session twice', () => {
    const cards = [
      { ...newCard('sound', 's'), seen: true, box: 0, dueSession: 2 },
      { ...newCard('sound', 'a'), seen: true, box: 2, dueSession: 2 },
      { ...newCard('sound', 't'), seen: true, box: 2, dueSession: 2 },
    ];
    const q = buildQueue(cards, 2, [], 10, seeded());
    expect(q.filter((i) => i.cardId === 'sound:s')).toHaveLength(2);
    expect(q.filter((i) => i.cardId === 'sound:a')).toHaveLength(1);
  });
});

describe('bonusSound (move on mid-session after a run of right answers)', () => {
  const known = () => {
    const cards: Progress['cards'] = {};
    for (const l of ['s', 'a', 't']) cards[`sound:${l}`] = { ...newCard('sound', l), seen: true, box: 2 };
    return cards;
  };
  it('after 4 clean answers in a row, the next sound comes now', () => {
    expect(bonusSound(known(), [], 3, 0)).toBeNull();
    expect(bonusSound(known(), [], 4, 0)).toBe('p');
    expect(bonusSound(known(), ['p'], 4, 1)).toBe('i');
  });
  it('at most two per session', () => expect(bonusSound(known(), [], 4, 2)).toBeNull());
  it('not while several sounds are still weak', () => {
    const cards = known();
    for (const l of ['s', 'a', 't']) cards[`sound:${l}`].box = 1;
    expect(bonusSound(cards, [], 6, 0)).toBeNull();
  });
  it('sounds met today do not block it', () => {
    const cards: Progress['cards'] = {};
    for (const l of ['s', 'a', 't']) cards[`sound:${l}`] = { ...newCard('sound', l), seen: true, box: 1 };
    expect(bonusSound(cards, ['s', 'a', 't'], 4, 0)).toBe('p');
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
    expect(plan.meet).toEqual(['p', 'i', 'n']);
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
