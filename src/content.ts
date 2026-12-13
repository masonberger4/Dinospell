// Learning content: Letters and Sounds order, American pronunciation.
// Milestone 1 ships stages 1 and 2; later stages follow the build plan.

export interface Sound {
  letter: string;
  /** Picture cue shown with the sound. */
  emoji: string;
  keyword: string;
  /**
   * Placeholder spoken form until the clean human recordings are added.
   * Browser voices cannot say a pure sound, so they say the sound plus a key word.
   */
  say: string;
}

export interface Stage {
  n: number;
  sounds: Sound[];
  words: string[];
}

export const STAGES: Stage[] = [
  {
    n: 1,
    sounds: [
      { letter: 's', emoji: '🐍', keyword: 'snake', say: 'sss, like snake' },
      { letter: 'a', emoji: '🍎', keyword: 'apple', say: 'a, like apple' },
      { letter: 't', emoji: '🐯', keyword: 'tiger', say: 't, like tiger' },
      { letter: 'p', emoji: '🐷', keyword: 'pig', say: 'p, like pig' },
    ],
    words: ['at', 'sat', 'pat', 'tap', 'sap'],
  },
  {
    n: 2,
    sounds: [
      { letter: 'i', emoji: '🐛', keyword: 'insect', say: 'i, like insect' },
      { letter: 'n', emoji: '🪺', keyword: 'nest', say: 'nnn, like nest' },
      { letter: 'm', emoji: '🌙', keyword: 'moon', say: 'mmm, like moon' },
      { letter: 'd', emoji: '🐶', keyword: 'dog', say: 'd, like dog' },
    ],
    words: ['it', 'in', 'sit', 'pin', 'tin', 'man', 'map', 'mat', 'nap', 'dad', 'dip', 'pit'],
  },
];

export const ALL_SOUNDS: Sound[] = STAGES.flatMap((s) => s.sounds);

export function soundOf(letter: string): Sound {
  const s = ALL_SOUNDS.find((x) => x.letter === letter);
  if (!s) throw new Error(`Unknown sound ${letter}`);
  return s;
}

/** Sound letters in teaching order. */
export const SOUND_ORDER: string[] = ALL_SOUNDS.map((s) => s.letter);

/** All words, with the stage that introduces them. */
export const ALL_WORDS: string[] = STAGES.flatMap((s) => s.words);

/** A word is ready once every letter in it has been introduced. */
export function wordReady(word: string, introduced: Set<string>): boolean {
  return [...word].every((ch) => introduced.has(ch));
}
