// Learning content: Letters and Sounds order, American pronunciation.
// All eight stages from the build plan. Pure sounds use Kokoro's IPA markup
// (A, I, O are its diphthongs for the vowels in rain, night and boat).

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
      { letter: 's', emoji: '🐍', keyword: 'snake', pure: '[s](/sss/)' },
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
      { letter: 'n', emoji: '🪺', keyword: 'nest', pure: '[n](/nnn/)' },
      { letter: 'm', emoji: '🐭', keyword: 'mouse', pure: '[m](/mmm/)' },
      { letter: 'd', emoji: '🐶', keyword: 'dog', pure: '[d](/d/)' },
    ],
    words: ['it', 'in', 'sit', 'pin', 'tin', 'man', 'map', 'mat', 'nap', 'dad', 'dip', 'pit'],
  },
  {
    n: 3,
    sounds: [
      { letter: 'g', emoji: '🐐', keyword: 'goat', pure: '[g](/ɡ/)' },
      { letter: 'o', emoji: '🐙', keyword: 'octopus', pure: '[o](/ɑ/)' },
      { letter: 'c', emoji: '🐱', keyword: 'cat', pure: '[c](/k/)' },
      { letter: 'k', emoji: '🪁', keyword: 'kite', pure: '[k](/k/)' },
    ],
    words: ['got', 'dog', 'cat', 'kit', 'cod', 'can', 'cap', 'dig', 'pig', 'top', 'pot', 'not', 'tag', 'kid'],
  },
  {
    n: 4,
    sounds: [
      { letter: 'ck', emoji: '🦆', keyword: 'duck', pure: '[ck](/k/)' },
      { letter: 'e', emoji: '🥚', keyword: 'egg', pure: '[e](/ɛ/)' },
      { letter: 'u', emoji: '☂️', keyword: 'umbrella', pure: '[u](/ʌ/)' },
      { letter: 'r', emoji: '🐰', keyword: 'rabbit', pure: '[r](/ɹɹɹ/)' },
    ],
    words: ['sock', 'kick', 'pen', 'sun', 'red', 'rock', 'net', 'pet', 'cup', 'mud', 'rat', 'run', 'duck', 'neck'],
  },
  {
    n: 5,
    sounds: [
      { letter: 'h', emoji: '🎩', keyword: 'hat', pure: '[h](/h/)' },
      { letter: 'b', emoji: '⚽', keyword: 'ball', pure: '[b](/b/)' },
      { letter: 'f', emoji: '🐟', keyword: 'fish', pure: '[f](/fff/)' },
      { letter: 'ff', emoji: '🧁', keyword: 'muffin', pure: '[ff](/fff/)' },
      { letter: 'l', emoji: '🦁', keyword: 'lion', pure: '[l](/lll/)' },
      { letter: 'll', emoji: '🔔', keyword: 'bell', pure: '[ll](/lll/)' },
      { letter: 'ss', emoji: '👗', keyword: 'dress', pure: '[ss](/sss/)' },
    ],
    words: ['hat', 'big', 'fun', 'puff', 'bell', 'miss', 'hop', 'bed', 'fan', 'leg', 'doll', 'hug', 'bus', 'lip', 'fell'],
  },
  {
    n: 6,
    sounds: [
      { letter: 'j', emoji: '🫙', keyword: 'jar', pure: '[j](/ʤ/)' },
      { letter: 'v', emoji: '🚐', keyword: 'van', pure: '[v](/vvv/)' },
      { letter: 'w', emoji: '🕸️', keyword: 'web', pure: '[w](/w/)' },
      { letter: 'x', emoji: '🦊', keyword: 'fox', pure: '[x](/ks/)' },
      { letter: 'y', emoji: '🪀', keyword: 'yo-yo', pure: '[y](/j/)' },
      { letter: 'z', emoji: '🦓', keyword: 'zebra', pure: '[z](/zzz/)' },
      { letter: 'zz', emoji: '🥤', keyword: 'fizz', pure: '[zz](/zzz/)' },
      { letter: 'qu', emoji: '👑', keyword: 'queen', pure: '[qu](/kw/)' },
    ],
    words: ['jam', 'van', 'wet', 'fox', 'yes', 'zip', 'quiz', 'jet', 'web', 'box', 'six', 'yum', 'buzz', 'quit', 'wig'],
  },
  {
    n: 7,
    sounds: [
      { letter: 'sh', emoji: '🚢', keyword: 'ship', pure: '[sh](/ʃʃʃ/)' },
      { letter: 'ch', emoji: '🐥', keyword: 'chick', pure: '[ch](/ʧ/)' },
      { letter: 'th', emoji: '👍', keyword: 'thumb', pure: '[th](/θθθ/)' },
      { letter: 'ng', emoji: '💍', keyword: 'ring', pure: '[ng](/ŋŋŋ/)' },
    ],
    words: ['ship', 'chip', 'fish', 'shop', 'chin', 'chop', 'thin', 'moth', 'this', 'ring', 'king', 'song', 'rich', 'much'],
  },
  {
    n: 8,
    sounds: [
      { letter: 'ee', emoji: '🐝', keyword: 'bee', pure: '[ee](/i/)' },
      { letter: 'ai', emoji: '🌧️', keyword: 'rain', pure: '[ai](/A/)' },
      { letter: 'oa', emoji: '⛵', keyword: 'boat', pure: '[oa](/O/)' },
      { letter: 'igh', emoji: '🌃', keyword: 'night', pure: '[igh](/I/)' },
      { letter: 'oo', emoji: '🌙', keyword: 'moon', pure: '[oo](/u/)' },
      { letter: 'ar', emoji: '🚗', keyword: 'car', pure: '[ar](/ɑɹ/)' },
      { letter: 'or', emoji: '🍴', keyword: 'fork', pure: '[or](/ɔɹ/)' },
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
