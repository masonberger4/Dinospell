import { describe, expect, it } from 'vitest';
import { SOUND_ORDER } from '../content';
import { classify, newCard } from '../engine/scheduler';
import { answerRound, emptyProgress, planSession, startRound, type Progress } from '../engine/session';
import { bump, startBattle } from './battle';
import { BONES, startDig } from './dig';
import { OPPONENTS } from './dinoBattle';
import { ninjaBump, startNinja } from './ninja';
import { charge, chargeMeter, emptyMeter, type Meter } from './power';
import { digTurn, dinoTurn, ninjaTurn, volcanoTurn } from './turns';
import { startVolcano } from './volcano';

// Source: the approved power meter plan (idea 1 of the gameplay review): a right answer on the
// first tap fills one of three pips, however slow; an answer after any wrong tap leaves the meter
// as it is; the third pip is a super move and starts the meter again. A round pays one star per
// question plus one per super, so 10 questions and 3 supers make 13. Fossil dig has the same meter
// (its plan, meter-fossil-dig): a super sends that answer's bones to the wall and the bones stay as planned.
// Egg hatch has it too (meter-egg-hatch): its rounds are answerRound's, with no hearts, and a super hatch is a bonus star.

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

/** A child after 8 rounds with 12 sounds met, so round 9 plans a full 10 questions. */
function eightRoundsIn(): Progress {
  const p = emptyProgress();
  p.sessions = 8;
  p.lastAccuracy = 0.8;
  SOUND_ORDER.slice(0, 12).forEach((l, i) => {
    p.cards[`sound:${l}`] = { ...newCard('sound', l), seen: true, box: 2 + (i % 3), dueSession: 9 + (i % 4), right: 4, helped: 1 };
  });
  return p;
}

/**
 * One round of a battle or a dig, played as the app plays it: the meter is charged by each
 * answer's wrong taps, beside the game's own turn. `taps(i)` is the wrong taps before the
 * right one on question i (from 0), and `ms` how long the child took.
 */
function play(game: 'dino' | 'ninja' | 'dig' | 'volcano' | 'egg', taps: (i: number) => number, ms = 2000) {
  let round = startRound(planSession(eightRoundsIn(), seeded(3)));
  let dino = startBattle(OPPONENTS[0]);
  let ninja = startNinja();
  let dig = startDig();
  let volcano = startVolcano();
  let meter: Meter = emptyMeter();
  /** The meter after each question, and whether that answer was a super move. */
  const meters: Meter[] = [];
  const supers: boolean[] = [];
  let i = 0;
  let won = false;
  /** The bones on the wall after each question, for a dig. */
  const bones: number[] = [];
  while (round.current && !won) {
    const wrongTaps = taps(i++);
    const outcome = classify(wrongTaps, ms);
    const charged = chargeMeter(meter, wrongTaps);
    meter = charged.meter;
    meters.push(meter);
    supers.push(charged.super);
    if (game === 'dino') {
      for (let k = 0; k < wrongTaps; k++) dino = bump(dino).state;
      const t = dinoTurn(round, dino, outcome, wrongTaps);
      ({ round, state: dino } = t);
      won = dino.won;
    } else if (game === 'egg') {
      ({ round } = answerRound(round, outcome, wrongTaps));
      won = !round.current;
    } else if (game === 'dig') {
      const t = digTurn(round, dig, outcome, wrongTaps);
      ({ round, state: dig } = t);
      bones.push(dig.bones);
      won = dig.won;
    } else if (game === 'volcano') {
      const t = volcanoTurn(round, volcano, outcome, wrongTaps);
      ({ round, state: volcano } = t);
      won = volcano.won;
    } else {
      for (let k = 0; k < wrongTaps; k++) ninja = ninjaBump(ninja).state;
      const t = ninjaTurn(round, ninja, outcome, wrongTaps);
      ({ round, state: ninja } = t);
      won = ninja.won;
    }
  }
  return { round, meter, meters, supers, won, bones };
}

describe('charge', () => {
  it('fills a pip on a right first tap, makes a super on the third and starts again', () => {
    expect(charge(0, 0)).toEqual({ power: 1, super: false });
    expect(charge(1, 0)).toEqual({ power: 2, super: false });
    expect(charge(2, 0)).toEqual({ power: 0, super: true });
  });

  it('leaves the meter as it is after one or two wrong taps, and never empties it', () => {
    for (const power of [0, 1, 2]) {
      for (const wrongTaps of [1, 2, 5]) expect(charge(power, wrongTaps)).toEqual({ power, super: false });
    }
  });
});

describe.each(['dino', 'ninja', 'dig', 'volcano', 'egg'] as const)('the meter through a %s round', (game) => {
  it('fills with each first-tap answer, holds through wrong taps, and the third pip is a super that empties it', () => {
    // Questions 1-2 right, 3 after a wrong tap, 4 after two, then right, right, right.
    const taps = [0, 0, 1, 2, 0, 0, 0, 0, 0, 0];
    const r = play(game, (i) => taps[i]);
    expect(r.meters.slice(0, 7).map((m) => m.power)).toEqual([1, 2, 2, 2, 0, 1, 2]);
    expect(r.supers.slice(0, 7)).toEqual([false, false, false, false, true, false, false]);
    expect(r.meters[4].supers).toBe(1);
  });

  it('fills a pip for a slow right first tap, since the meter goes by taps and not speed', () => {
    const r = play(game, () => 0, 15000);
    expect(r.meters[0].power).toBe(1);
    expect(r.meters[1].power).toBe(2);
  });

  it('pays 10 questions and 3 supers as 13 stars when every answer is right on the first tap', () => {
    const r = play(game, () => 0);
    expect(r.won).toBe(true);
    expect(r.round.asked).toBe(10);
    expect(r.meter.supers).toBe(3);
    // The app saves the 3 bonus stars as the supers land and the 10 question stars at the end.
    expect(r.round.asked + r.meter.supers).toBe(13);
  });
});

describe('the meter through a dig', () => {
  it('a super answer sends its bones to the wall like any other, and the wall holds 10 bones at the end', () => {
    const r = play('dig', () => 0);
    expect(r.supers.filter(Boolean).length).toBe(3);
    expect(r.bones.every((b, i) => i === 0 || b >= r.bones[i - 1])).toBe(true);
    expect(r.bones[r.bones.length - 1]).toBe(BONES);
    expect(r.won).toBe(true);
  });

  it('wrong taps leave the meter and the bones on the wall as they are', () => {
    const clean = play('dig', () => 0);
    const slips = play('dig', (i) => (i === 1 ? 1 : 0));
    expect(slips.meters[1].power).toBe(clean.meters[0].power);
    expect(slips.bones[1]).toBeGreaterThanOrEqual(slips.bones[0]);
  });
});
