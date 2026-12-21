import { describe, expect, it } from 'vitest';
import { answerRound, emptyProgress, migrate, planSession, startRound, type Progress } from '../engine/session';
import { newCard } from '../engine/scheduler';
import { ALL_SOUNDS } from '../content';

// Source: the egg hatch plan the captain approved: an Egg hatch round is planned by planSession in
// train mode under today's rules (Meet the sound, at most 10 questions, only missed ones return),
// only sound questions set lastAccuracy, and the saved book survives a backup. The baby each answer
// hatches is tested through the app in App.egg.test.tsx.

const rand = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

/** A child with the first 8 sounds met, as after a few rounds. */
function known(): Progress {
  const p = emptyProgress();
  for (const s of ALL_SOUNDS.slice(0, 8)) p.cards[`sound:${s.letter}`] = { ...newCard('sound', s.letter), seen: true, box: 3, dueSession: 0 };
  // A word already read: an Egg hatch round must still never ask it as reading.
  p.cards['read:sat'] = { ...newCard('read', 'sat'), seen: true, box: 0, dueSession: 0 };
  p.sessions = 6;
  p.lastAccuracy = 0.85;
  return p;
}

describe('an Egg hatch round', () => {
  it('asks only sound and spelling cards, at most 10 questions', () => {
    let round = startRound(planSession(known(), rand(5), 'train'));
    const kinds: string[] = [];
    while (round.current) {
      kinds.push(round.current.cardId.split(':')[0]);
      round = answerRound(round, 'clean', 0).round;
    }
    expect(kinds.length).toBeLessThanOrEqual(10);
    expect(kinds.every((k) => k === 'sound' || k === 'spell')).toBe(true);
  });

  it('opens a first round with three sound questions and no word', () => {
    const round = startRound(planSession(emptyProgress(), rand(2), 'train'));
    expect([round.current, ...round.queue].map((q) => q!.cardId.split(':')[0])).toEqual(['sound', 'sound', 'sound']);
  });
});

describe('the saved book through a backup', () => {
  it('keeps every baby and its count, newest last, through a backup file', () => {
    const progress: Progress = { ...known(), babies: { 'raptor-teal': 3, 'duckbill-purple': 1, 'trex-yellow': 2 } };
    const restored = migrate(JSON.parse(JSON.stringify(progress)));
    expect(Object.entries(restored.babies!)).toEqual([
      ['raptor-teal', 3],
      ['duckbill-purple', 1],
      ['trex-yellow', 2],
    ]);
  });
});
