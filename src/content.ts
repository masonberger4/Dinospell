// Learning content: Letters and Sounds order, American pronunciation.
// Milestone 1 ships stages 1 and 2; later stages follow the build plan.

export interface Sound {
  letter: string;
  /** Picture cue shown with the sound. */
  emoji: string;
  keyword: string;
  /**
   * The pure sound, in Kokoro's pronunciation markup: [shown text](/IPA phonemes/).
   * The browser fallback voice reads only the shown text.
   */
  pure: string;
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
      { letter: 's', emoji: '🐍', keyword: 'snake', pure: '[sss](/sss/)' },
      { letter: 'a', emoji: '🍎', keyword: 'apple', pure: '[a](/æ/)' },
      { letter: 't', emoji: '🐯', keyword: 'tiger', pure: '[t](/t/)' },
      { letter: 'p', emoji: '🐷', keyword: 'pig', pure: '[p](/p/)' },
    ],
    words: ['at', 'sat', 'pat', 'tap', 'sap'],
  },
  {
    n: 2,
    sounds: [
      { letter: 'i', emoji: '🐛', keyword: 'insect', pure: '[i](/ɪ/)' },
      { letter: 'n', emoji: '🪺', keyword: 'nest', pure: '[nnn](/nnn/)' },
      { letter: 'm', emoji: '🌙', keyword: 'moon', pure: '[mmm](/mmm/)' },
      { letter: 'd', emoji: '🐶', keyword: 'dog', pure: '[d](/d/)' },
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
