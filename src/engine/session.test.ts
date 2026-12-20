import { describe, expect, it } from 'vitest';
import { STAGES } from '../content';
import { newCard, type Card } from './scheduler';
import { emptyProgress, planSession, readingStage, type Progress } from './session';

// The captain's ask: "it doesn't seem like there is any progression to harder words or it is just taking
// too long". New words follow the newest sounds, so harder words come as soon as their sounds are met.

const seen = (kind: 'sound' | 'read', target: string, box = 1): Card => ({ ...newCard(kind, target), seen: true, box });

/** Progress with every sound of stages 1..`through` met (except `skip`) and the given words already met. */
function progressWith(through: number, readWords: string[] = [], skip: string[] = []): Progress {
  const cards: Record<string, Card> = {};
  for (const st of STAGES.filter((s) => s.n <= through))
    for (const s of st.sounds) if (!skip.includes(s.letter)) cards[`sound:${s.letter}`] = seen('sound', s.letter);
  for (const w of readWords) cards[`read:${w}`] = seen('read', w);
  return { ...emptyProgress(), sessions: 5, lastAccuracy: 0.6, cards };
}

/** The words a plan newly adds. */
const newWords = (before: Progress): string[] =>
  Object.keys(planSession(before, () => 0.5).cards)
    .filter((id) => id.startsWith('read:') && !before.cards[id])
    .map((id) => id.slice(5));

const wordsOf = (...stages: number[]) => STAGES.filter((s) => stages.includes(s.n)).flatMap((s) => s.words);

describe('new words follow the newest sounds', () => {
  it('picks 2 words from the newest stage whose sounds are met, in list order', () => {
    expect(newWords(progressWith(3))).toEqual(['got', 'dog']);
  });

  it('turns to older stages only when the newest has no ready word left', () => {
    expect(newWords(progressWith(3, wordsOf(3)))).toEqual(['it', 'in']);
  });

  it('adds nothing when every ready word is met', () => {
    expect(newWords(progressWith(3, wordsOf(1, 2, 3)))).toEqual([]);
  });
});

describe('a stage with no sounds of its own', () => {
  const taught = wordsOf(1, 2, 3, 4, 5, 6, 7, 8);

  it('stays shut while any earlier sound is unmet, though its words could be read', () => {
    // "stop" is made of sounds from stages 1-3 only, but "or" (stage 8) is not met yet.
    expect(newWords(progressWith(8, taught, ['or']))).toEqual([]);
  });

  it('opens once every earlier sound is met', () => {
    expect(newWords(progressWith(8, taught))).toEqual(['stop', 'frog']);
  });
});

describe('readingStage', () => {
  it('is the newest stage a met word is listed in', () => {
    expect(readingStage(progressWith(3).cards)).toBeNull();
    expect(readingStage(progressWith(3, ['sat', 'dog']).cards)).toBe(3);
    expect(readingStage(progressWith(8, ['sat', 'stop']).cards)).toBe(9);
  });

  // Backups are restored unchecked, and the grown-ups page (backup, reset) must still open.
  it('skips a saved word that is no longer in the content', () => {
    expect(readingStage(progressWith(3, ['sat', 'zzyzx']).cards)).toBe(1);
    expect(readingStage(progressWith(3, ['zzyzx']).cards)).toBeNull();
  });
});
