import { describe, expect, it } from 'vitest';
import { answerRound, emptyProgress, migrate, planSession, startRound, type Progress } from '../engine/session';
import { newCard } from '../engine/scheduler';
import { ALL_SOUNDS } from '../content';
import { BABY_IDS, STARTERS, hatchBaby, totalHatched, type Babies } from './babies';

// Source: the egg hatch plan the captain approved: an Egg hatch round is planned by planSession
// under today's rules (Meet the sound, at most 10 questions, only missed ones return), every right
// answer hatches a baby, the round ends with a golden egg bringing one not found, and the saved
// book survives a backup.

const rand = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

/** A child with the first 8 sounds met, as after a few rounds. */
function known(): Progress {
  const p = emptyProgress();
  for (const s of ALL_SOUNDS.slice(0, 8)) p.cards[`sound:${s.letter}`] = { ...newCard('sound', s.letter), seen: true, box: 3, dueSession: 0 };
  p.sessions = 6;
  p.lastAccuracy = 0.85;
  return p;
}

/** Play a whole Egg hatch round as the app does: a baby per right answer, then the golden egg. */
function playRound(progress: Progress, wrongEvery: number, random: () => number) {
  let round = startRound(planSession(progress, random, 'train'));
  let book: Babies = progress.babies ?? {};
  const kinds: string[] = [];
  const asked: string[] = [];
  let n = 0;
  while (round.current) {
    asked.push(round.current.cardId);
    const wrong = wrongEvery > 0 && n++ % wrongEvery === 0 ? 1 : 0;
    const h = hatchBaby(book, false, random);
    book = h.babies;
    kinds.push(round.current.cardId.split(':')[0]);
    round = answerRound(round, wrong ? 'hint' : 'clean', wrong).round;
  }
  const golden = hatchBaby(book, true, random);
  return { round, book: golden.babies, golden, asked, kinds };
}

describe('an Egg hatch round', () => {
  it('asks only sound and spelling cards, at most 10 questions, and hatches one baby per answer plus the golden egg', () => {
    const progress = known();
    const r = playRound(progress, 0, rand(5));
    expect(r.kinds.every((k) => k === 'sound' || k === 'spell')).toBe(true);
    expect(r.asked.length).toBeLessThanOrEqual(10);
    expect(r.asked).toHaveLength(r.round.asked);
    expect(totalHatched(r.book)).toBe(r.round.asked + 1);
  });

  it('brings a missed card back, so the round hatches a baby for every answer it asked', () => {
    const r = playRound(known(), 3, rand(9));
    expect(new Set(r.asked).size).toBeLessThan(r.asked.length);
    expect(totalHatched(r.book)).toBe(r.asked.length + 1);
  });

  it('hatches the three starters in a first round of three sounds, then a new baby from the golden egg', () => {
    const r = playRound(emptyProgress(), 0, rand(2));
    expect(r.asked).toHaveLength(3);
    expect(Object.keys(r.book).slice(0, 3)).toEqual(STARTERS);
    expect(r.golden.isNew).toBe(true);
    expect(Object.keys(r.book)).toHaveLength(4);
  });

  it('fills the book over 21 more rounds of one golden baby each', () => {
    let progress = known();
    progress = { ...progress, babies: { 'trex-teal': 1, 'triceratops-yellow': 1, 'longneck-purple': 1 } };
    for (let i = 0; i < 21; i++) {
      const r = playRound(progress, 0, rand(i + 1));
      progress = { ...progress, babies: r.book };
    }
    expect(Object.keys(progress.babies!)).toHaveLength(BABY_IDS.length);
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
