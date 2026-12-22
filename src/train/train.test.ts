import { describe, expect, it } from 'vitest';
import { ALL_SOUNDS, STAGES, letterParts, soundOf } from '../content';
import { newCard, type Card } from '../engine/scheduler';
import { answerRound, emptyProgress, planSession, startRound, type Progress, type Round } from '../engine/session';
import { buildTrain, fitsSlot, helpFor, shedCars, spareLetters, trainOutcome, visibleCrates, wordCars } from './train';

// Source: the captain's ask to "Plan the letter train spelling game", approved with one car per
// letter, its own spelling card per word and 1 spare car: Bip says a word, the child taps its
// letter cars in spelling order, and every letter must be selected.

const allMet = ALL_SOUNDS.map((s) => s.letter);
const spell = (target: string): Card => newCard('spell', target);
const words = STAGES.flatMap((s) => s.words);

/** Load a train as a child who always taps the right car: the letters coupled, in order. */
function loadRight(target: string): string[] {
  const train = buildTrain(spell(target), allMet, 1, () => 0.3);
  const coupled = new Set<string>();
  const order: string[] = [];
  for (let slot = 0; slot < train.cars.length; slot++) {
    const crate = visibleCrates(train, coupled, slot).find((c) => fitsSlot(train, c, slot));
    expect(crate, `a car for slot ${slot} of ${target}`).toBeDefined();
    coupled.add(crate!.id);
    order.push(crate!.letter);
  }
  return order;
}

describe('cars load only in spelling order, and the train leaves when every car is on', () => {
  it.each(['ship', 'cake', 'dad'])('%s: one car per letter, coupled in order', (w) => {
    expect(loadRight(w).join('')).toBe(w);
    expect(wordCars(w).map((c) => c.letter).join('')).toBe(w);
  });

  it('refuses a car for a later slot: the p of "ship" does not fit before the h', () => {
    const train = buildTrain(spell('ship'), allMet, 1, () => 0.3);
    const crates = visibleCrates(train, new Set(['c0']), 1);
    expect(fitsSlot(train, crates.find((c) => c.letter === 'p')!, 1)).toBe(false);
    expect(fitsSlot(train, crates.find((c) => c.letter === 'h')!, 1)).toBe(true);
  });

  it('gives a letter used twice two crates: dad', () => {
    const train = buildTrain(spell('dad'), allMet, 0, () => 0.3);
    expect(train.crates.filter((c) => c.letter === 'd')).toHaveLength(2);
  });

  it('plays a sound when its last letter couples: sh at the h, a_e at the final e of cake', () => {
    expect(wordCars('ship').map((c) => c.plays)).toEqual([false, true, true, true]);
    expect(wordCars('cake').map((c) => c.plays)).toEqual([true, false, true, true]);
    expect(wordCars('cake')[3].sound).toBe('a_e');
  });

  // Source: the owner's pick on the letter teams page: ing is one tile, said as one chunk, and the same for ang, ong, ung, ink and ank.
  it('loads a taught ending as one car that says one chunk, in every word that has one', () => {
    expect(wordCars('sing').map((c) => [c.letter, c.plays])).toEqual([['s', true], ['ing', true]]);
    expect(loadRight('bring')).toEqual(['b', 'r', 'ing']);
    expect(loadRight('tongs')).toEqual(['t', 'ong', 's']);
    for (const w of STAGES.find((s) => s.n === 11)!.words) {
      expect(wordCars(w).filter((c) => /^(ing|ang|ong|ung|ink|ank)$/.test(c.letter)), w).toHaveLength(1);
      expect(loadRight(w).join('')).toBe(w);
    }
    // Learned in stage 7, before the ending is taught.
    expect(wordCars('ring').map((c) => c.letter)).toEqual(['r', 'i', 'n', 'g']);
  });

  it("swaps in the word's own clip: the th of this, the s of nose", () => {
    expect(wordCars('this')[1].clip).toBe('dh');
    expect(wordCars('nose')[2].clip).toBe('z');
  });
});

describe('spare cars', () => {
  it('never sound like a car of the word, for every word', () => {
    for (const w of words) {
      const clips = new Set(letterParts(w).sounds.map((p) => soundOf(p).clip));
      for (const l of wordCars(w).map((c) => c.letter)) if (allMet.includes(l)) clips.add(soundOf(l).clip);
      for (const spare of spareLetters(w, allMet, 3, () => 0.2)) {
        expect(clips.has(soundOf(spare).clip), `${spare} as a spare for ${w}`).toBe(false);
      }
    }
  });

  it('are never a letter that would spell the sound another way: no i or u for her, no a for feet', () => {
    for (let k = 0; k < 20; k++) {
      expect(spareLetters('her', allMet, 5, () => k / 20).filter((l) => 'iu'.includes(l))).toEqual([]);
      expect(spareLetters('feet', allMet, 5, () => k / 20)).not.toContain('a');
    }
  });

  it('brings a vowel not in the word first when a vowel is met', () => {
    const [first] = spareLetters('ship', allMet, 1, () => 0.4);
    expect(['a', 'e', 'o', 'u']).toContain(first);
  });

  it('takes fewer spares rather than a twin: sat with only s, a, t and p met has p', () => {
    expect(spareLetters('sat', ['s', 'a', 't', 'p'], 2, () => 0.5)).toEqual(['p']);
  });

  it('brings only met sounds', () => {
    expect(spareLetters('sat', ['s', 'a', 't', 'p', 'i'], 3, () => 0.5).sort()).toEqual(['i', 'p']);
  });
});

describe('the shed', () => {
  it('holds the k of cake, and the c and second k of kick', () => {
    expect(shedCars(wordCars('cake'))).toEqual([false, false, true, false]);
    expect(shedCars(wordCars('kick'))).toEqual([false, false, true, true]);
  });

  it('holds the k of every ck word', () => {
    for (const w of words.filter((x) => x.endsWith('ck') && !x.startsWith('k'))) {
      expect(shedCars(wordCars(w)).at(-1), w).toBe(true);
    }
  });

  it('shows a shed car only when its slot is next', () => {
    const train = buildTrain(spell('cake'), allMet, 0, () => 0.3);
    const ids = (slot: number, done: string[]) =>
      visibleCrates(train, new Set(done), slot)
        .map((c) => c.id)
        .sort();
    expect(ids(0, [])).toEqual(['c0', 'c1', 'c3']);
    expect(ids(2, ['c0', 'c1'])).toEqual(['c2', 'c3']);
  });

  it('holds back nothing in a word spelled one way for each sound: ship', () => {
    expect(shedCars(wordCars('ship'))).toEqual([false, false, false, false]);
  });
});

describe('outcome from the wrong cars at each slot', () => {
  it('is clean with none', () => {
    expect(trainOutcome([0, 0, 0])).toEqual({ outcome: 'clean', wrongTaps: 0 });
  });
  it('is hint when each slot had at most one wrong car', () => {
    expect(trainOutcome([0, 1, 1])).toEqual({ outcome: 'hint', wrongTaps: 2 });
  });
  it('is shown when any slot needed its right car to glow', () => {
    expect(trainOutcome([0, 2, 0])).toEqual({ outcome: 'shown', wrongTaps: 2 });
  });
  it('helps with a hint on the first wrong car and a glow on the second', () => {
    expect([helpFor(1), helpFor(2)]).toEqual(['hint', 'glow']);
  });
});

describe('sound trains', () => {
  it('are one car, and the yard holds the hunt tiles with exactly one right', () => {
    const train = buildTrain(newCard('sound', 'a'), ['s', 'a', 't', 'p'], 1, () => 0.3);
    expect(train.cars).toHaveLength(1);
    expect(train.crates).toHaveLength(3);
    expect(train.crates.filter((c) => fitsSlot(train, c, 0)).map((c) => c.letter)).toEqual(['a']);
  });
});

/** Progress with every sound of stages 1..`through` met, in box 2, not yet due. */
function progressWith(through: number, cards: Card[] = []): Progress {
  const p: Progress = { ...emptyProgress(), sessions: 5, lastAccuracy: 0.9, cards: {} };
  for (const st of STAGES.filter((s) => s.n <= through))
    for (const s of st.sounds) p.cards[`sound:${s.letter}`] = { ...newCard('sound', s.letter), seen: true, box: 2, dueSession: 99 };
  for (const c of cards) p.cards[c.id] = c;
  return p;
}

describe('a train round', () => {
  const read = { ...newCard('read', 'sat'), seen: true, box: 1, dueSession: 1 };
  const spoken = { ...newCard('spell', 'pat'), seen: true, box: 1, dueSession: 1 };

  it('asks no reading card, and a mixed round asks no spelling card', () => {
    const p = progressWith(3, [read, spoken]);
    const ids = (mode: 'mixed' | 'train') => planSession(p, () => 0.5, mode).queue.map((q) => q.cardId);
    expect(ids('train').some((id) => id.startsWith('read:'))).toBe(false);
    expect(ids('train')).toContain('spell:pat');
    expect(ids('mixed').some((id) => id.startsWith('spell:'))).toBe(false);
    expect(ids('mixed')).toContain('read:sat');
  });

  it('opens new words for spelling by the reading rule: newest stage first, as many as the score allows', () => {
    const plan = planSession(progressWith(3), () => 0.5, 'train');
    expect(Object.keys(plan.cards).filter((id) => id.startsWith('spell:'))).toEqual(['spell:got', 'spell:dog', 'spell:cat', 'spell:kit']);
  });

  it('moves only the spelling card of a spelled word', () => {
    const p = progressWith(3, [read, spoken]);
    let round: Round = startRound(planSession(p, () => 0.5, 'train'));
    // Hints, not clean answers: a run of clean ones earns a bonus sound, which can push a review card out of the round.
    while (round.current && round.current.cardId !== 'spell:pat') round = answerRound(round, 'hint', 0).round;
    round = answerRound(round, 'clean', 0).round;
    expect(round.plan.cards['spell:pat'].box).toBe(2);
    expect(round.plan.cards['read:sat']).toEqual(read);
  });

  it('asks at most 10 trains; a train with a wrong car comes back after 2 others; a right one never returns', () => {
    let round: Round = startRound(planSession(progressWith(5), () => 0.5, 'train'));
    const asked: string[] = [];
    while (round.current) {
      const first = asked.length === 0;
      asked.push(round.current.cardId);
      round = answerRound(round, first ? 'hint' : 'clean', first ? 1 : 0).round;
    }
    expect(asked.length).toBeLessThanOrEqual(10);
    expect(asked.indexOf(asked[0], 1)).toBe(3);
    expect(asked.filter((id) => id === asked[1])).toHaveLength(1);
  });

  it("counts only sound trains toward the round's accuracy", () => {
    let round: Round = startRound(planSession(progressWith(3), () => 0.5, 'train'));
    while (round.current) {
      const spelling = round.current.cardId.startsWith('spell:');
      round = answerRound(round, spelling ? 'shown' : 'clean', spelling ? 2 : 0).round;
    }
    expect(round.soundScored).toBeGreaterThan(0);
    expect(round.soundClean).toBe(round.soundScored);
  });
});
