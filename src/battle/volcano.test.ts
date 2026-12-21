import { describe, expect, it } from 'vitest';
import { SOUND_ORDER } from '../content';
import { classify, newCard } from '../engine/scheduler';
import { emptyProgress, migrate, planSession, SESSION_QUESTIONS, startRound, type Progress } from '../engine/session';
import { volcanoTurn } from './turns';
import {
  emptyVolcano,
  loadVolcano,
  nextTreasure,
  recordVolcano,
  startVolcano,
  superJumpNext,
  TREASURES,
  volcanoCross,
  volcanoSize,
  type VolcanoState,
} from './volcano';

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

/** A child after 8 rounds: 12 sounds met, so round 9 plans a full 10 questions. */
function eightRoundsIn(): Progress {
  const p = emptyProgress();
  p.sessions = 8;
  p.lastAccuracy = 0.8;
  SOUND_ORDER.slice(0, 12).forEach((l, i) => {
    p.cards[`sound:${l}`] = { ...newCard('sound', l), seen: true, box: 2 + (i % 3), dueSession: 9 + (i % 4), right: 4, helped: 1 };
  });
  return p;
}

/** One Volcano run, played as the app plays it: the wrong taps of each answer come from `taps`. */
function play(p: Progress, taps: (n: number) => number, seed = 1) {
  let round = startRound(planSession(p, seeded(seed)));
  let state = startVolcano();
  const crossed: number[] = [];
  const supers: boolean[] = [];
  let n = 0;
  while (round.current && !state.won) {
    const wrongTaps = taps(n++);
    supers.push(superJumpNext(state));
    ({ round, state } = volcanoTurn(round, state, classify(wrongTaps, 2000), wrongTaps));
    crossed.push(state.crossed);
  }
  return { round, state, crossed, supers, answered: n };
}

const starts: [string, () => Progress][] = [
  ['first round', emptyProgress],
  ['ninth round', eightRoundsIn],
];

// Source: the 10-question rule (a minigame asks at most SESSION_QUESTIONS), and "a run is one
// round of the existing engine": one stream per answered question, ending on the round's last.
describe.each(starts)('Volcano run, %s', (_name, start) => {
  it('crosses one stream per answered question and ends on the round’s last question, never past 10', () => {
    const r = play(start(), () => 0);
    expect(r.crossed).toEqual(r.crossed.map((_, i) => i + 1));
    expect(r.state.crossed).toBe(r.answered);
    expect(r.state.won).toBe(true);
    expect(r.round.current).toBeNull();
    expect(r.answered).toBe(r.round.asked);
    expect(r.answered).toBeLessThanOrEqual(SESSION_QUESTIONS);
  });

  // Source: this plan ("Bip never falls; a run never goes backward").
  it('wrong taps never end a run early or take a stream back', () => {
    for (const taps of [() => 2, (n: number) => n % 2, () => 1]) {
      const r = play(start(), taps);
      expect(r.crossed.every((c, i) => c === i + 1), 'every question crosses exactly one more stream').toBe(true);
      expect(r.state.won).toBe(true);
      expect(r.round.current).toBeNull();
      expect(r.answered).toBeLessThanOrEqual(SESSION_QUESTIONS);
    }
  });
});

// Source: this plan, rule 7 (three right first taps in a row make the next jump a super jump, for show only).
describe('super jump', () => {
  const ok = (s: VolcanoState) => volcanoCross(s, 5, true);
  it('comes after three right first taps in a row, and uses the streak up', () => {
    let s = startVolcano();
    const flags: boolean[] = [];
    for (let i = 0; i < 5; i++) {
      flags.push(superJumpNext(s));
      s = ok(s);
    }
    expect(flags).toEqual([false, false, false, true, false]);
  });

  it('a wrong tap breaks the streak but crosses the stream all the same', () => {
    let s = ok(ok(startVolcano()));
    s = volcanoCross(s, 5, false);
    expect(s.streak).toBe(0);
    expect(s.crossed).toBe(3);
    expect(superJumpNext(ok(ok(s)))).toBe(false);
  });
});

// Source: this plan, rule 10 (size follows crossed / (crossed + questions left)).
describe('the volcano ahead', () => {
  it('grows from nothing to full size as streams are crossed', () => {
    expect(volcanoSize(0, 10)).toBe(0);
    expect(volcanoSize(3, 7)).toBeCloseTo(0.3);
    expect(volcanoSize(10, 0)).toBe(1);
  });
});

// Source: this plan, rules 12 and 14 (treasures in order, then any; an older save loads unchanged).
describe('treasures', () => {
  it('each finished run gives the next treasure not found yet, then one of the five', () => {
    let rec = emptyVolcano();
    const given: string[] = [];
    for (let i = 0; i < 5; i++) {
      const t = nextTreasure(rec.found);
      given.push(t.id);
      rec = recordVolcano(rec, t);
    }
    expect(given).toEqual(['smiley volcano', 'fire gem', 'lava rock buddy', 'flame boots', 'golden footprint']);
    expect(rec).toEqual({ runs: 5, found: given });
    const after = nextTreasure(rec.found, () => 0.5);
    expect(TREASURES.map((t) => t.id)).toContain(after.id);
    expect(recordVolcano(rec, after)).toEqual({ runs: 6, found: given });
  });

  it('a save from before volcano run loads unchanged, with no volcano record', () => {
    const old = { ...emptyProgress(), stars: 12, sessions: 3 };
    expect(migrate(old)).toEqual(old);
    expect('volcano' in migrate(old)).toBe(false);
  });

  it('a saved volcano record survives a reload, and a damaged one is cleaned', () => {
    const saved = { ...emptyProgress(), volcano: { runs: 2, found: ['smiley volcano', 'fire gem'] } };
    expect(migrate(saved).volcano).toEqual(saved.volcano);
    expect(loadVolcano({ runs: -3, found: ['fire gem', 'fire gem', 'nope'] })).toEqual({ runs: 0, found: ['fire gem'] });
  });
});
