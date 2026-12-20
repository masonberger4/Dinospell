import { describe, expect, it } from 'vitest';
import { SOUND_ORDER } from '../content';
import { classify, newCard } from '../engine/scheduler';
import { emptyProgress, planSession, startRound, type Progress, type Round } from '../engine/session';
import { bump, startBattle } from './battle';
import { OPPONENTS } from './dinoBattle';
import { ninjaBump, startNinja, type NinjaState } from './ninja';
import { dinoTurn, ninjaTurn } from './turns';

// Asked for: a question answered right does not come back in that round of a
// minigame; questions repeat only when answered wrong; a minigame asks at most
// 10 questions, so a battle is 10 and Ninja Bip is 5 robots and then 5
// questions for Captain Grumble.

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

/**
 * A child after 8 rounds: 12 sounds met, in boxes 2 to 4, three of them due
 * in round 9. Round 9 then plans 10 cards: 1 new sound, 2 new words and 7 met
 * sounds, and 4 quick right answers in a row earn a bonus sound.
 */
function eightRoundsIn(): Progress {
  const p = emptyProgress();
  p.sessions = 8;
  p.lastAccuracy = 0.8;
  SOUND_ORDER.slice(0, 12).forEach((l, i) => {
    p.cards[`sound:${l}`] = { ...newCard('sound', l), seen: true, box: 2 + (i % 3), dueSession: 9 + (i % 4), right: 4, helped: 1 };
  });
  return p;
}

/** How a child answers a card: wrong taps before the right one, and how long it took. */
type Child = (cardId: string, timesAskedBefore: number) => { wrongTaps: number; ms?: number };

const allRight: Child = () => ({ wrongTaps: 0 });
const allWrong: Child = () => ({ wrongTaps: 2 });
/** Right on its first tap, but slower than the 8 seconds a quick answer takes. */
const slowButRight: Child = () => ({ wrongTaps: 0, ms: 12000 });

interface Played {
  /** Card ids in the order asked. */
  asked: string[];
  /** Wrong taps on each question asked. */
  taps: number[];
  /** Bonus sounds met during the round. */
  bonus: string[];
  round: Round;
}

function answerOf(child: Child, asked: string[], id: string) {
  const { wrongTaps, ms = 2000 } = child(id, asked.filter((a) => a === id).length);
  return { wrongTaps, outcome: classify(wrongTaps, ms) };
}

/** One Dino Battle, played as the app plays it. */
function playDino(p: Progress, child: Child, seed = 1) {
  let round = startRound(planSession(p, seeded(seed)));
  let state = startBattle(OPPONENTS[0]);
  const played: Played = { asked: [], taps: [], bonus: [], round };
  /** Opponent hearts after each question; 0 once it falls. */
  const hearts: number[] = [];
  while (round.current && !state.won) {
    const id = round.current.cardId;
    const { wrongTaps, outcome } = answerOf(child, played.asked, id);
    played.asked.push(id);
    played.taps.push(wrongTaps);
    for (let i = 0; i < wrongTaps; i++) state = bump(state).state;
    const t = dinoTurn(round, state, outcome, wrongTaps);
    ({ round, state } = t);
    if (t.bonus) played.bonus.push(t.bonus);
    hearts.push(state.opp);
  }
  return { ...played, round, state, hearts };
}

/** One Ninja Bip mission, played as the app plays it. */
function playNinja(p: Progress, child: Child, seed = 1) {
  let round = startRound(planSession(p, seeded(seed)));
  let state = startNinja();
  const played: Played = { asked: [], taps: [], bonus: [], round };
  /** The mission after each question. */
  const states: NinjaState[] = [];
  while (round.current && !state.won) {
    const id = round.current.cardId;
    const { wrongTaps, outcome } = answerOf(child, played.asked, id);
    played.asked.push(id);
    played.taps.push(wrongTaps);
    for (let i = 0; i < wrongTaps; i++) state = ninjaBump(state).state;
    const t = ninjaTurn(round, state, outcome, wrongTaps);
    ({ round, state } = t);
    if (t.bonus) played.bonus.push(t.bonus);
    states.push(state);
  }
  return { ...played, round, state, states };
}

/**
 * Rounds of one game one after another from a new child's first, each starting
 * from the progress App.tsx saves when the round before ends.
 */
function playRounds(play: typeof playDino | typeof playNinja, child: Child, seed: number, rounds: number) {
  let p = emptyProgress();
  return Array.from({ length: rounds }, (_, i) => {
    const played = play(p, child, seed * 100 + i);
    const { plan, clean, scored } = played.round;
    p = { ...p, cards: plan.cards, sessions: plan.session, lastAccuracy: clean / (scored.length || 1) };
    return played;
  });
}

/** One wrong tap on the first go of some cards, picked by their last letter. */
const slipsOnSome: Child = (id, before) => ({ wrongTaps: before === 0 && id.charCodeAt(id.length - 1) % 2 ? 1 : 0 });
/** A wrong tap on every other question asked. */
const slipsOnEveryOther = (): Child => {
  let n = 0;
  return () => ({ wrongTaps: n++ % 2 });
};
/** A seeded child who taps wrong now and then, on any go. */
const sometimes = (seed: number): Child => {
  const rand = seeded(seed);
  return () => ({ wrongTaps: rand() < 0.3 ? 1 + Math.floor(rand() * 2) : 0, ms: rand() < 0.1 ? 9000 : 2000 });
};

const children: [string, Child][] = [
  ['all right', allRight],
  ['all wrong', allWrong],
  ['slow but right', slowButRight],
  ['slips on some cards', slipsOnSome],
  ...[3, 7, 11, 19].map((s): [string, Child] => [`taps wrong now and then (${s})`, sometimes(s)]),
];
const games = [
  ['Dino Battle', playDino],
  ['Ninja Bip', playNinja],
] as const;
const starts: [string, () => Progress][] = [
  ['first round', emptyProgress],
  ['ninth round', eightRoundsIn],
];

/** The first card asked in round 9 of eightRoundsIn with seed 1. */
const asked0 = planSession(eightRoundsIn(), seeded(1)).queue[0].cardId;

describe('a round of either game', () => {
  it('a card answered right on its first tap is not asked again that round, however slow', () => {
    for (const [, play] of games)
      for (const [, start] of starts)
        for (const [name, child] of children)
          for (const seed of [1, 2, 3]) {
            const { asked, taps } = play(start(), child, seed);
            asked.forEach((id, i) => {
              if (taps[i] === 0) expect(asked.slice(i + 1), `${name}: ${id}`).not.toContain(id);
            });
          }
  });

  it('a card answered with a wrong tap comes back after 2 other questions', () => {
    const missFirst: Child = (id, before) => ({ wrongTaps: id === asked0 && before === 0 ? 1 : 0 });
    for (const [, play] of games) {
      const { asked } = play(eightRoundsIn(), missFirst);
      expect(asked[3]).toBe(asked0);
      expect(asked.filter((id) => id === asked0)).toHaveLength(2);
    }
  });

  it('a card missed again on its return comes back again, 2 questions later', () => {
    const missTwice: Child = (id, before) => ({ wrongTaps: id === asked0 && before < 2 ? 1 : 0 });
    for (const [, play] of games) {
      const { asked } = play(eightRoundsIn(), missTwice);
      expect(asked.flatMap((id, i) => (id === asked0 ? [i] : []))).toEqual([0, 3, 6]);
    }
  });

  it('never asks more than 10 questions, even when every tap is wrong or bonus sounds join', () => {
    for (const [, play] of games)
      for (const [, start] of starts)
        for (const [name, child] of children)
          for (const seed of [1, 2, 3]) expect(play(start(), child, seed).asked.length, name).toBeLessThanOrEqual(10);
    // The bonus sounds above were counted: a quick child meets two in round 9.
    const quick = playDino(eightRoundsIn(), allRight);
    expect(quick.bonus).toHaveLength(2);
    expect(quick.asked).toHaveLength(10);
    expect(quick.asked).toEqual(expect.arrayContaining(quick.bonus.map((l) => `sound:${l}`)));
  });

  it('never asks the same card twice in a row', () => {
    for (const [, play] of games)
      for (const [, start] of starts)
        for (const [name, child] of children)
          for (const seed of [1, 2, 3]) {
            const { asked } = play(start(), child, seed);
            for (let i = 1; i < asked.length; i++) expect(asked[i], `${name}, question ${i + 1}`).not.toBe(asked[i - 1]);
          }
  });

  it('a planned card that gave up its place for a missed one is not scored and stays due', () => {
    const p = eightRoundsIn();
    const { asked, round } = playDino(p, allWrong);
    const planned = startRound(planSession(p, seeded(1))).plan.queue.map((q) => q.cardId);
    const skipped = planned.filter((id) => !asked.includes(id) && p.cards[id]);
    expect(skipped.length).toBeGreaterThan(0);
    for (const id of skipped) expect(round.plan.cards[id]).toEqual(p.cards[id]);
    expect(round.scored).toEqual([...new Set(asked)]);
  });

  // Asked for: a sound shown on the Meet the sound screen is asked that round,
  // or else not met again as "Here is a new sound!" in the next round. Seen
  // in a real Dino Battle: two bonus sounds took the places of i, met that
  // round, and the next round met i again as a bonus sound.
  it('a sound met on the Meet the sound screen is asked that round, and the next round does not meet it again', () => {
    const fresh: [string, () => Child][] = [
      ['all right', () => allRight],
      ...[3, 7, 11].map((s): [string, () => Child] => [`taps wrong now and then (${s})`, () => sometimes(s)]),
    ];
    for (const [game, play] of games)
      for (const [name, child] of fresh)
        for (const seed of [1, 2, 3]) {
          const rounds = playRounds(play, child(), seed, 12);
          rounds.forEach(({ asked, round }, i) => {
            const where = `${game}, ${name}, seed ${seed}, round ${i + 1}`;
            for (const l of round.plan.meet) {
              expect(asked, where).toContain(`sound:${l}`);
              expect(rounds[i + 1]?.round.plan.meet ?? [], where).not.toContain(l);
            }
          });
        }
  });

  it('a missed card not put right is due next round; put right, it keeps the round its box gives', () => {
    // sound:s sits in box 2, due in round 9. One wrong tap keeps its box,
    // which brings it back 2 rounds later, in round 11. Seed 2 plans it
    // second, and the other cards are right but slow, so no bonus sound
    // takes its place.
    const s = 'sound:s';
    expect(eightRoundsIn().cards[s]).toMatchObject({ box: 2, dueSession: 9 });
    const neverRight = playDino(eightRoundsIn(), (id) => (id === s ? { wrongTaps: 1 } : { wrongTaps: 0, ms: 12000 }), 2);
    expect(neverRight.asked.filter((id) => id === s).length).toBeGreaterThan(1);
    expect(neverRight.round.plan.cards[s]).toMatchObject({ box: 2, dueSession: 10 });
    const putRight = playDino(
      eightRoundsIn(),
      (id, before) => (id === s && before === 0 ? { wrongTaps: 1 } : { wrongTaps: 0, ms: 12000 }),
      2,
    );
    expect(putRight.asked.filter((id) => id === s)).toHaveLength(2);
    expect(putRight.round.plan.cards[s]).toMatchObject({ box: 2, dueSession: 11 });
  });
});

describe('Dino Battle', () => {
  it('the opponent falls on the round’s last question, never sooner', () => {
    for (const [, start] of starts)
      for (const [name, child] of children)
        for (const seed of [1, 2, 3]) {
          const { hearts, state, round } = playDino(start(), child, seed);
          expect(state.won, name).toBe(true);
          expect(round.current, name).toBeNull();
          expect(hearts.slice(0, -1).every((h) => h > 0), name).toBe(true);
        }
  });

  it('a round where the child slips on every other answer still ends, within 10 questions', () => {
    const { state, asked, round, taps } = playDino(eightRoundsIn(), slipsOnEveryOther());
    expect(taps.slice(0, 4)).toEqual([0, 1, 0, 1]);
    expect(state.won).toBe(true);
    expect(round.current).toBeNull();
    expect(asked.length).toBeLessThanOrEqual(10);
  });
});

describe('Ninja Bip', () => {
  it('a 10-question round pops 5 Gloom Bots, then Captain Grumble takes 5 stars, the last on question 10', () => {
    for (const [name, child] of children) {
      const { states, asked, round } = playNinja(eightRoundsIn(), child);
      expect(asked, name).toHaveLength(10);
      expect(states.slice(0, 4).every((s) => s.phase === 'bots'), name).toBe(true);
      expect(states[4], name).toMatchObject({ phase: 'boss', popped: 5, boss: 5, bossMax: 5 });
      expect(states.slice(5).map((s) => s.boss), name).toEqual([4, 3, 2, 1, 0]);
      expect(states.findIndex((s) => s.won), name).toBe(9);
      expect(round.current, name).toBeNull();
    }
  });

  it('a first round of 3 sounds is 2 Gloom Bots and 1 star on Captain Grumble', () => {
    const { states, asked } = playNinja(emptyProgress(), allRight);
    expect(asked).toHaveLength(3);
    expect(states.map((s) => s.phase)).toEqual(['bots', 'boss', 'boss']);
    expect(states[0].popped).toBe(1);
    expect(states[1]).toMatchObject({ popped: 2, boss: 1, bossMax: 1, won: false });
    expect(states[2]).toMatchObject({ boss: 0, won: true });
  });

  it('once Captain Grumble is here, a miss whose return would come after his last heart waits for next round', () => {
    // Every tap wrong in the first round: each card comes back while the
    // round has room, and Captain Grumble's hearts always match the questions left.
    const { states, asked, round } = playNinja(emptyProgress(), allWrong);
    const arrived = states.findIndex((s) => s.phase === 'boss');
    expect(arrived).toBeGreaterThanOrEqual(0);
    states.slice(arrived).forEach((s, i) => expect(s.boss).toBe(asked.length - arrived - 1 - i));
    expect(states.at(-1)?.won).toBe(true);
    expect(round.current).toBeNull();
    for (const id of new Set(asked)) expect(round.plan.cards[id].dueSession).toBe(round.plan.session + 1);
  });
});
