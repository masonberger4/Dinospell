import { describe, expect, it } from 'vitest';
import { applyOutcome, buildQueue, classify, newCard, newSoundsAllowed, returnMissed, weakest, type Planned, type QueueItem } from './scheduler';
import { answerRound, bonusSound, emptyProgress, planSession, startRound, type Progress } from './session';

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe('classify', () => {
  it('no wrong taps and quick is clean', () => expect(classify(0, 2000)).toBe('clean'));
  it('slow but right counts as a hint', () => expect(classify(0, 9000)).toBe('hint'));
  // The captain's ask: a child who reads right but slowly must still move on. Blend it passes slowIsHint false.
  it('slow but right is clean when slowness does not count (Blend it)', () => expect(classify(0, 12000, false)).toBe('clean'));
  it('a wrong tap is still a hint however slowness counts', () => expect(classify(1, 12000, false)).toBe('hint'));
  it('one wrong tap is a hint',() => expect(classify(1, 1000)).toBe('hint'));
  it('two wrong taps means the answer was shown', () => expect(classify(2, 1000)).toBe('shown'));
});

describe('applyOutcome', () => {
  it('moves up one box on a clean answer and schedules by box', () => {
    let c = newCard('sound', 's');
    c = applyOutcome(c, 'clean', 1);
    expect(c.box).toBe(1);
    expect(c.dueSession).toBe(3);
    c = applyOutcome(c, 'clean', 3);
    expect(c.box).toBe(2);
    expect(c.dueSession).toBe(5);
    c = applyOutcome(c, 'clean', 5);
    expect(c.dueSession).toBe(9);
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

// Asked for: questions repeat in a round only when answered wrong, and a
// round has at most 10 questions.
describe('returnMissed (a missed card comes back in the same round)', () => {
  const ids = (q: QueueItem[]) => q.map((i) => i.cardId);
  const waiting = (cards: string[], step = 0) => cards.map((cardId) => ({ cardId, step }));
  const q = waiting(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  const x = { cardId: 'x', step: 0 };
  /** a, b, c and d are review cards; e, f and g are words new this round; m and n are sounds met this round. */
  const planned = (id: string): Planned => (['e', 'f', 'g'].includes(id) ? 'new' : ['m', 'n'].includes(id) ? 'met' : 'review');
  it('comes back after 2 other questions while the round has room', () => {
    expect(ids(returnMissed(q, x, 9, planned))).toEqual(['a', 'b', 'x', 'c', 'd', 'e', 'f', 'g']);
  });
  it('comes back after 1 other question when only 1 more fits', () => {
    expect(ids(returnMissed(waiting(['a']), x, 9, planned))).toEqual(['a', 'x']);
    expect(ids(returnMissed(waiting(['a', 'b']), x, 2, planned))).toEqual(['a', 'x']);
  });
  it('in a full round, takes the place of the last review card waiting, then of the last new word', () => {
    expect(ids(returnMissed(q, x, 7, planned))).toEqual(['a', 'b', 'x', 'c', 'e', 'f', 'g']);
    const allNew = waiting(['e', 'f', 'g']);
    expect(ids(returnMissed(allNew, x, 3, planned))).toEqual(['e', 'f', 'x']);
  });
  // Asked for: a sound shown on the Meet the sound screen is asked that round,
  // not met again as new in the next round.
  it('never takes the place of a sound met this round, even when it waits last', () => {
    expect(ids(returnMissed(waiting(['e', 'm', 'f', 'n']), x, 4, planned))).toEqual(['e', 'm', 'x', 'n']);
    const metOnly = waiting(['e', 'm', 'n']);
    expect(returnMissed(metOnly, x, 3, planned)).toEqual(metOnly);
  });
  it('is not asked again when no question fits between, or no planned question can give up its place', () => {
    expect(returnMissed([], x, 9, planned)).toEqual([]);
    expect(returnMissed(waiting(['a']), x, 1, planned)).toEqual(waiting(['a']));
    const returns = waiting(['a', 'b', 'c'], 1);
    expect(returnMissed(returns, x, 3, planned)).toEqual(returns);
  });
  it('a card missed again on its return comes back again the same way', () => {
    expect(returnMissed(q, { cardId: 'x', step: 1 }, 9, planned)[2]).toEqual({ cardId: 'x', step: 2 });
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
  // Asked for: a question repeats in a round only when it is answered wrong.
  it('plans each new card once', () => {
    const cards = [newCard('sound', 's'), newCard('sound', 'a')];
    const q = buildQueue(cards, 1, ['sound:s', 'sound:a'], 10, seeded());
    expect(q.map((i) => i.cardId).sort()).toEqual(['sound:a', 'sound:s']);
  });
});

describe('right answers skip the next round (DINO-35 skip_next)', () => {
  it('filler never picks a card answered right in the round before', () => {
    const cards = [
      { ...newCard('sound', 's'), seen: true, box: 2, dueSession: 6, rightRound: 4 },
      { ...newCard('sound', 'a'), seen: true, box: 2, dueSession: 6, rightRound: 3 },
    ];
    const q = buildQueue(cards, 5, [], 10, seeded());
    expect(q.map((i) => i.cardId)).toEqual(['sound:a']);
  });
});

describe('a first-tap right answer, however slow, is due at least 2 rounds later', () => {
  it.each([['clean'], ['hint']] as const)('%s with no wrong taps', (outcome) => {
    const r = startRound(planSession(emptyProgress(), seeded()));
    const id = r.current!.cardId;
    const done = answerRound(r, outcome, 0).round.plan.cards[id];
    expect(done.dueSession).toBeGreaterThanOrEqual(r.plan.session + 2);
    expect(done.rightRound).toBe(r.plan.session);
  });
  it('a missed card is still due next round', () => {
    const r = startRound(planSession(emptyProgress(), seeded()));
    const id = r.current!.cardId;
    expect(answerRound(r, 'hint', 1).round.plan.cards[id].dueSession).toBe(r.plan.session + 1);
  });
});

describe('buildQueue and weak cards', () => {
  // Asked for: a question repeats in a round only when it is answered wrong.
  it('plans a card missed last session once, like the rest', () => {
    const cards = [
      { ...newCard('sound', 's'), seen: true, box: 0, dueSession: 2 },
      { ...newCard('sound', 'a'), seen: true, box: 2, dueSession: 2 },
      { ...newCard('sound', 't'), seen: true, box: 2, dueSession: 2 },
    ];
    const q = buildQueue(cards, 2, [], 10, seeded());
    expect(q.map((i) => i.cardId).sort()).toEqual(['sound:a', 'sound:s', 'sound:t']);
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
  it('the consonants-together stage has 32 words after stage 8, 22 of them read with stage 1-5 sounds', () => {
    const st = STAGES.find((s) => s.n === 9)!;
    expect(STAGES.indexOf(st)).toBe(8);
    expect(st.sounds).toEqual([]);
    expect(st.words).toHaveLength(32);
    expect(new Set(ALL_WORDS).size).toBe(ALL_WORDS.length);
    const early = new Set(STAGES.filter((s) => s.n <= 5).flatMap((s) => s.sounds.map((x) => x.letter)));
    expect(st.words.filter((w) => wordReady(w, early))).toHaveLength(22);
  });
});
