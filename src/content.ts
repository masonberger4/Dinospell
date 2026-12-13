// Learning content: Letters and Sounds order, American pronunciation.
// All eight stages from the build plan. Pure sounds are clean clips cut from
// whole words (see scripts/make_sounds.py); letters with the same sound share a clip.

export interface Sound {
  letter: string;
  /** Picture cue shown with the sound. */
  emoji: string;
  keyword: string;
  /** The recorded pure sound: public/sounds/<clip>.mp3, made by scripts/make_sounds.py. */
  clip: string;
  /**
   * The pure sound in Kokoro's pronunciation markup: [shown text](/IPA phonemes/).
   * Only the browser fallback voice uses it (it reads the shown text).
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
      { letter: 's', emoji: '🐍', keyword: 'snake', clip: 's', pure: '[s](/sss/)' },
      { letter: 'a', emoji: '🍎', keyword: 'apple', clip: 'a', pure: '[a](/æ/)' },
      { letter: 't', emoji: '🐯', keyword: 'tiger', clip: 't', pure: '[t](/t/)' },
      { letter: 'p', emoji: '🐷', keyword: 'pig', clip: 'p', pure: '[p](/p/)' },
    ],
    words: ['at', 'sat', 'pat', 'tap', 'sap'],
  },
  {
    n: 2,
    sounds: [
      { letter: 'i', emoji: '🐛', keyword: 'insect', clip: 'i', pure: '[i](/ɪ/)' },
      { letter: 'n', emoji: '🪺', keyword: 'nest', clip: 'n', pure: '[n](/nnn/)' },
      { letter: 'm', emoji: '🐭', keyword: 'mouse', clip: 'm', pure: '[m](/mmm/)' },
      { letter: 'd', emoji: '🐶', keyword: 'dog', clip: 'd', pure: '[d](/d/)' },
    ],
    words: ['it', 'in', 'sit', 'pin', 'tin', 'man', 'map', 'mat', 'nap', 'dad', 'dip', 'pit'],
  },
  {
    n: 3,
    sounds: [
      { letter: 'g', emoji: '🐐', keyword: 'goat', clip: 'g', pure: '[g](/ɡ/)' },
      { letter: 'o', emoji: '🐙', keyword: 'octopus', clip: 'o', pure: '[o](/ɑ/)' },
      { letter: 'c', emoji: '🐱', keyword: 'cat', clip: 'k', pure: '[c](/k/)' },
      { letter: 'k', emoji: '🪁', keyword: 'kite', clip: 'k', pure: '[k](/k/)' },
    ],
    words: ['got', 'dog', 'cat', 'kit', 'cod', 'can', 'cap', 'dig', 'pig', 'top', 'pot', 'not', 'tag', 'kid'],
  },
  {
    n: 4,
    sounds: [
      { letter: 'ck', emoji: '🦆', keyword: 'duck', clip: 'k', pure: '[ck](/k/)' },
      { letter: 'e', emoji: '🥚', keyword: 'egg', clip: 'e', pure: '[e](/ɛ/)' },
      { letter: 'u', emoji: '☂️', keyword: 'umbrella', clip: 'u', pure: '[u](/ʌ/)' },
      { letter: 'r', emoji: '🐰', keyword: 'rabbit', clip: 'r', pure: '[r](/ɹɹɹ/)' },
    ],
    words: ['sock', 'kick', 'pen', 'sun', 'red', 'rock', 'net', 'pet', 'cup', 'mud', 'rat', 'run', 'duck', 'neck'],
  },
  {
    n: 5,
    sounds: [
      { letter: 'h', emoji: '🎩', keyword: 'hat', clip: 'h', pure: '[h](/h/)' },
      { letter: 'b', emoji: '⚽', keyword: 'ball', clip: 'b', pure: '[b](/b/)' },
      { letter: 'f', emoji: '🐟', keyword: 'fish', clip: 'f', pure: '[f](/fff/)' },
      { letter: 'ff', emoji: '🧁', keyword: 'muffin', clip: 'f', pure: '[ff](/fff/)' },
      { letter: 'l', emoji: '🦁', keyword: 'lion', clip: 'l', pure: '[l](/lll/)' },
      { letter: 'll', emoji: '🔔', keyword: 'bell', clip: 'l', pure: '[ll](/lll/)' },
      { letter: 'ss', emoji: '👗', keyword: 'dress', clip: 's', pure: '[ss](/sss/)' },
    ],
    words: ['hat', 'big', 'fun', 'puff', 'bell', 'miss', 'hop', 'bed', 'fan', 'leg', 'doll', 'hug', 'bus', 'lip', 'fell'],
  },
  {
    n: 6,
    sounds: [
      { letter: 'j', emoji: '🫙', keyword: 'jar', clip: 'j', pure: '[j](/ʤ/)' },
      { letter: 'v', emoji: '🚐', keyword: 'van', clip: 'v', pure: '[v](/vvv/)' },
      { letter: 'w', emoji: '🕸️', keyword: 'web', clip: 'w', pure: '[w](/w/)' },
      { letter: 'x', emoji: '🦊', keyword: 'fox', clip: 'ks', pure: '[x](/ks/)' },
      { letter: 'y', emoji: '🪀', keyword: 'yo-yo', clip: 'y', pure: '[y](/j/)' },
      { letter: 'z', emoji: '🦓', keyword: 'zebra', clip: 'z', pure: '[z](/zzz/)' },
      { letter: 'zz', emoji: '🥤', keyword: 'fizz', clip: 'z', pure: '[zz](/zzz/)' },
      { letter: 'qu', emoji: '👑', keyword: 'queen', clip: 'kw', pure: '[qu](/kw/)' },
    ],
    words: ['jam', 'van', 'wet', 'fox', 'yes', 'zip', 'quiz', 'jet', 'web', 'box', 'six', 'yum', 'buzz', 'quit', 'wig'],
  },
  {
    n: 7,
    sounds: [
      { letter: 'sh', emoji: '🚢', keyword: 'ship', clip: 'sh', pure: '[sh](/ʃʃʃ/)' },
      { letter: 'ch', emoji: '🐥', keyword: 'chick', clip: 'ch', pure: '[ch](/ʧ/)' },
      { letter: 'th', emoji: '👍', keyword: 'thumb', clip: 'th', pure: '[th](/θθθ/)' },
      { letter: 'ng', emoji: '💍', keyword: 'ring', clip: 'ng', pure: '[ng](/ŋŋŋ/)' },
    ],
    words: ['ship', 'chip', 'fish', 'shop', 'chin', 'chop', 'thin', 'moth', 'this', 'ring', 'king', 'song', 'rich', 'much'],
  },
  {
    n: 8,
    sounds: [
      { letter: 'ee', emoji: '🐝', keyword: 'bee', clip: 'ee', pure: '[ee](/i/)' },
      { letter: 'ai', emoji: '🌧️', keyword: 'rain', clip: 'ai', pure: '[ai](/A/)' },
      { letter: 'oa', emoji: '⛵', keyword: 'boat', clip: 'oa', pure: '[oa](/O/)' },
      { letter: 'igh', emoji: '🌃', keyword: 'night', clip: 'igh', pure: '[igh](/I/)' },
      { letter: 'oo', emoji: '🌙', keyword: 'moon', clip: 'oo', pure: '[oo](/u/)' },
      { letter: 'ar', emoji: '🚗', keyword: 'car', clip: 'ar', pure: '[ar](/ɑɹ/)' },
      { letter: 'or', emoji: '🍴', keyword: 'fork', clip: 'or', pure: '[or](/ɔɹ/)' },
    ],
    words: ['see', 'feet', 'sheep', 'rain', 'tail', 'boat', 'coat', 'night', 'light', 'moon', 'food', 'car', 'park', 'fork', 'corn'],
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

/** Every grapheme the game teaches, longest first, for splitting words. */
const GRAPHEMES = [...new Set(ALL_SOUNDS.map((s) => s.letter))].sort((a, b) => b.length - a.length);

/** Split a word into the sounds it is spelled with: "night" -> ["n", "igh", "t"]. */
export function graphemes(word: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < word.length) {
    const g = GRAPHEMES.find((x) => word.startsWith(x, i)) ?? word[i];
    out.push(g);
    i += g.length;
  }
  return out;
}

/** A word is ready once every sound in it has been introduced. */
export function wordReady(word: string, introduced: Set<string>): boolean {
  return graphemes(word).every((g) => introduced.has(g));
}
