// Learning content: Letters and Sounds order, American pronunciation.
// The eight stages from the build plan, then consonants together, magic e and the letter teams. Pure sounds are clean clips of a person's
// recordings (see "Voice and letter sounds"
// in the README); letters with the same sound share a clip.

export interface Sound {
  /**
   * The letters, and the sound's id in saved progress. Letters that make a second sound end in a 2:
   * oo2 is the oo of "book" (oo is "moon"), ow2 the ow of "snow" (ow is "cow"). showLetter drops it.
   */
  letter: string;
  /** Picture cue shown with the sound. */
  emoji: string;
  keyword: string;
  /** The pure sound: public/sounds/<clip>.mp3. */
  clip: string;
  /**
   * The pure sound in Kokoro's pronunciation markup: [shown text](/IPA phonemes/).
   * Only the browser fallback voice uses it (it reads the shown text).
   */
  pure: string;
  /**
   * Magic e (split digraphs): a short word and the same word with e on the end,
   * shown and said together so the child hears the vowel change: cap -> cape.
   */
  pair?: [string, string];
  /** For a long vowel, its short partner letter (a_e -> a), practised side by side. */
  short?: string;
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
  {
    // Two consonants together (Letters and Sounds phase 4). It teaches no sound of its own: its words
    // open once every sound of the stages before it is met (see stageOpen). The first 22 use only
    // stage 1-5 sounds, the last 10 need sounds of stages 6-8.
    n: 9,
    sounds: [],
    words: [
      'stop', 'frog', 'drum', 'step', 'spin', 'trip', 'flag', 'crab', 'clap', 'plum', 'hand',
      'tent', 'nest', 'belt', 'gift', 'pond', 'best', 'sand', 'lamp', 'milk', 'help', 'spot',
      'jump', 'swim', 'twin', 'crash', 'fresh', 'chimp', 'train', 'sweet', 'spoon', 'start',
    ],
  },
  {
    // Long vowels with magic e (split digraphs, Letters and Sounds phase 5):
    // the e on the end makes the vowel say its name. Each one is taught against
    // its short sound with minimal pairs (cap / cape), which is how the child
    // learns to hear and read the difference between short and long vowels.
    n: 10,
    sounds: [
      { letter: 'a_e', emoji: '🎂', keyword: 'cake', clip: 'ai', pure: '[a-e](/A/)', pair: ['cap', 'cape'], short: 'a' },
      { letter: 'i_e', emoji: '🚲', keyword: 'bike', clip: 'igh', pure: '[i-e](/I/)', pair: ['kit', 'kite'], short: 'i' },
      { letter: 'o_e', emoji: '🦴', keyword: 'bone', clip: 'oa', pure: '[o-e](/O/)', pair: ['hop', 'hope'], short: 'o' },
      { letter: 'u_e', emoji: '🧊', keyword: 'cube', clip: 'yoo', pure: '[u-e](/ju/)', pair: ['cub', 'cube'], short: 'u' },
    ],
    words: [
      'cake', 'tape', 'cape', 'game', 'gate', 'made', 'bike', 'kite', 'time', 'five', 'pine', 'ride',
      'bone', 'home', 'rope', 'note', 'hope', 'nose', 'cube', 'cute', 'mule',
    ],
  },
  {
    // Letter teams. Each stage is a handful of new sounds, or new ways to write a sound already met. Teams that
    // share a sound are kept in different stages: er, then ir, then ur; ow, then ou; oi, then oy.
    // This stage is the endings said as one chunk.
    n: 11,
    sounds: [
      { letter: 'ing', emoji: '💍', keyword: 'ring', clip: 'ing', pure: '[ing](/ɪŋ/)' },
      { letter: 'ang', emoji: '💥', keyword: 'bang', clip: 'ang', pure: '[ang](/æŋ/)' },
      { letter: 'ong', emoji: '🎵', keyword: 'song', clip: 'ong', pure: '[ong](/ɔŋ/)' },
      { letter: 'ung', emoji: '🫁', keyword: 'lung', clip: 'ung', pure: '[ung](/ʌŋ/)' },
      { letter: 'ink', emoji: '🌸', keyword: 'pink', clip: 'ink', pure: '[ink](/ɪŋk/)' },
      { letter: 'ank', emoji: '🏦', keyword: 'bank', clip: 'ank', pure: '[ank](/æŋk/)' },
    ],
    words: [
      'sing', 'wing', 'thing', 'swing', 'bring', 'bang', 'rang', 'fang', 'hang', 'long', 'gong', 'tongs',
      'pong', 'lung', 'hung', 'sung', 'swung', 'pink', 'wink', 'sink', 'drink', 'think', 'bank', 'tank',
      'thank', 'blank',
    ],
  },
  {
    n: 12,
    sounds: [
      { letter: 'er', emoji: '🌿', keyword: 'fern', clip: 'er', pure: '[er](/ɜɹ/)' },
      { letter: 'ow', emoji: '🐄', keyword: 'cow', clip: 'ow', pure: '[ow](/W/)' },
      { letter: 'oi', emoji: '🪙', keyword: 'coin', clip: 'oy', pure: '[oi](/Y/)' },
      { letter: 'aw', emoji: '🪚', keyword: 'saw', clip: 'aw', pure: '[aw](/ɔ/)' },
    ],
    words: [
      'her', 'fern', 'under', 'river', 'never', 'cow', 'now', 'down', 'town', 'owl', 'brown', 'coin',
      'oil', 'boil', 'join', 'point', 'saw', 'paw', 'jaw', 'draw', 'claw',
    ],
  },
  {
    n: 13,
    sounds: [
      { letter: 'ear', emoji: '👂', keyword: 'ear', clip: 'ear', pure: '[ear](/ɪɹ/)' },
      { letter: 'air', emoji: '💇', keyword: 'hair', clip: 'air', pure: '[air](/ɛɹ/)' },
      { letter: 'oo2', emoji: '📖', keyword: 'book', clip: 'uu', pure: '[oo](/ʊ/)' },
    ],
    words: [
      'ear', 'near', 'hear', 'year', 'beard', 'air', 'hair', 'chair', 'pair', 'fair', 'book', 'look',
      'cook', 'foot', 'good', 'wood',
    ],
  },
  {
    // Second ways to write the long vowels.
    n: 14,
    sounds: [
      { letter: 'ay', emoji: '🌞', keyword: 'day', clip: 'ai', pure: '[ay](/A/)' },
      { letter: 'ea', emoji: '🍃', keyword: 'leaf', clip: 'ee', pure: '[ea](/i/)' },
      { letter: 'ow2', emoji: '❄️', keyword: 'snow', clip: 'oa', pure: '[ow](/O/)' },
      { letter: 'ie', emoji: '🥧', keyword: 'pie', clip: 'igh', pure: '[ie](/I/)' },
    ],
    words: [
      'day', 'play', 'say', 'way', 'stay', 'eat', 'leaf', 'seat', 'team', 'beach', 'dream', 'snow',
      'slow', 'grow', 'blow', 'show', 'pie', 'tie', 'tried', 'cried', 'fried',
    ],
  },
  {
    n: 15,
    sounds: [
      { letter: 'ou', emoji: '🚪', keyword: 'out', clip: 'ow', pure: '[ou](/W/)' },
      { letter: 'oy', emoji: '👦', keyword: 'boy', clip: 'oy', pure: '[oy](/Y/)' },
      { letter: 'ir', emoji: '🐦', keyword: 'bird', clip: 'er', pure: '[ir](/ɜɹ/)' },
      { letter: 'ew', emoji: '😋', keyword: 'chew', clip: 'oo', pure: '[ew](/u/)' },
    ],
    words: [
      'out', 'loud', 'cloud', 'round', 'shout', 'boy', 'toy', 'joy', 'soy', 'bird', 'girl', 'dirt',
      'shirt', 'first', 'chew', 'new', 'grew', 'flew', 'stew',
    ],
  },
  {
    n: 16,
    sounds: [
      { letter: 'ur', emoji: '🧸', keyword: 'fur', clip: 'er', pure: '[ur](/ɜɹ/)' },
      { letter: 'ue', emoji: '🔵', keyword: 'blue', clip: 'oo', pure: '[ue](/u/)' },
      { letter: 'wh', emoji: '🐳', keyword: 'whale', clip: 'w', pure: '[wh](/w/)' },
      { letter: 'ph', emoji: '📱', keyword: 'phone', clip: 'f', pure: '[ph](/fff/)' },
      { letter: 'tch', emoji: '🔥', keyword: 'match', clip: 'ch', pure: '[tch](/ʧ/)' },
    ],
    words: [
      'fur', 'turn', 'burn', 'hurt', 'surf', 'blue', 'glue', 'true', 'clue', 'when', 'whip', 'whale',
      'white', 'wheel', 'phone', 'graph', 'morph', 'humph', 'match', 'catch', 'hatch', 'patch', 'fetch',
    ],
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

/** The stage a word is listed in. */
export function stageOf(word: string): Stage {
  const s = STAGES.find((x) => x.words.includes(word));
  if (!s) throw new Error(`Unknown word ${word}`);
  return s;
}

/** All words, newest stage first, list order within a stage: the order new words are picked in. */
export const WORDS_NEWEST_FIRST: string[] = [...STAGES].reverse().flatMap((s) => s.words);

/**
 * A stage's words may be picked once it teaches a sound of its own, or, when it teaches none,
 * once every sound of the stages before it is met: it is a stage of practice, not of new sounds.
 */
export function stageOpen(stage: Stage, introduced: Set<string>): boolean {
  if (stage.sounds.length > 0) return true;
  return STAGES.filter((s) => s.n < stage.n).every((s) => s.sounds.every((x) => introduced.has(x.letter)));
}

/** The letters a sound is written with: the oo2 of "book" is written oo. */
const written = (letter: string) => letter.replace('2', '');

/** How a sound is written on a tile: the magic e sound a_e is shown as "a‑e", and oo2 as "oo". */
export const showLetter = (letter: string) => written(letter).replace('_', '\u2011');

const longestFirst = (sounds: Sound[]): string[] =>
  [...new Set(sounds.map((s) => written(s.letter)))].filter((g) => !g.includes('_')).sort((a, b) => b.length - a.length);

/** Every grapheme the game teaches, longest first, for splitting words. Split digraphs are handled apart. */
const GRAPHEMES = longestFirst(ALL_SOUNDS);

/**
 * A listed word is split with the graphemes taught by its own stage: "ring" is r, i, ng in stage 7,
 * before the chunk "ing" is taught, while "sing" in stage 11 is s, ing.
 */
const WORD_GRAPHEMES = new Map<string, string[]>(
  STAGES.flatMap((stage) => {
    const known = longestFirst(STAGES.filter((s) => s.n <= stage.n).flatMap((s) => s.sounds));
    return stage.words.map((w) => [w, known] as const);
  }),
);

/** Words where letters with two sounds make their second one: the oo of "book", the ow of "snow". */
const SECOND_SOUND: Record<string, string> = Object.fromEntries([
  ...['book', 'look', 'cook', 'foot', 'good', 'wood'].map((w) => [w, 'oo2']),
  ...['snow', 'slow', 'grow', 'blow', 'show'].map((w) => [w, 'ow2']),
]);

/** The vowel of a magic e word: "cake" -> its "a" is at index 1. -1 when there is none. */
function magicVowel(word: string): number {
  const m = /([aiou])([bcdfgklmnprstvz])e$/.exec(word);
  return m ? m.index : -1;
}

// Each split is kept: Blend it splits every taught word each time it picks a question's wrong words.
// Callers share the kept arrays, which is why graphemes returns them readonly.
const SPLIT = new Map<string, readonly string[]>();

/**
 * Split a word into the sounds it is spelled with, in the order they are said:
 * "night" -> ["n", "igh", "t"], "cake" -> ["c", "a_e", "k"].
 */
export function graphemes(word: string): readonly string[] {
  let sounds = SPLIT.get(word);
  if (!sounds) SPLIT.set(word, (sounds = letterParts(word).sounds));
  return sounds;
}

/**
 * The sounds of a word, plus which sound each letter belongs to, for showing a
 * word with its sounds lit up: in "cake" the a and the final e both light up for a_e.
 */
export function letterParts(word: string): { sounds: string[]; letterSound: number[] } {
  const v = magicVowel(word);
  const body = v >= 0 ? word.slice(0, -1) : word;
  const known = WORD_GRAPHEMES.get(word) ?? GRAPHEMES;
  const second = SECOND_SOUND[word];
  const sounds: string[] = [];
  const letterSound: number[] = [];
  let i = 0;
  while (i < body.length) {
    const g = i === v ? `${word[v]}_e` : (known.find((x) => body.startsWith(x, i)) ?? body[i]);
    const len = i === v ? 1 : g.length;
    for (let k = 0; k < len; k++) letterSound.push(sounds.length);
    sounds.push(second && written(second) === g ? second : g);
    i += len;
  }
  if (v >= 0) letterSound.push(letterSound[v]);
  return { sounds, letterSound };
}

/** Write a word back from its sounds: ["c", "a_e", "k"] -> "cake". */
export function spell(sounds: readonly string[]): string {
  const magic = sounds.find((g) => g.includes('_'));
  return sounds.map((g) => (g.includes('_') ? g[0] : written(g))).join('') + (magic ? 'e' : '');
}

/**
 * The short and long partner of a word, if it is one of a pair the child can read:
 * "cape" -> "cap", "cap" -> "cape".
 */
export function vowelPartner(word: string, introduced: Set<string>): string | null {
  const other = magicVowel(word) >= 0 ? word.slice(0, -1) : `${word}e`;
  return REAL_WORDS.has(other) && wordReady(other, introduced) ? other : null;
}

/** Real words that may be shown, so a made-up partner like "tine" never appears. */
const REAL_WORDS = new Set([
  ...ALL_WORDS,
  ...ALL_SOUNDS.flatMap((s) => s.pair ?? []),
  // Short partners of magic e words that are not taught words themselves.
  'cub', 'cut', 'mad', 'rid',
]);

/** A word is ready once every sound in it has been introduced. */
export function wordReady(word: string, introduced: Set<string>): boolean {
  return graphemes(word).every((g) => introduced.has(g));
}

/** In these words a letter makes a different sound from the one it was taught with: "this" has the voiced th, "nose" a z. */
const BLEND_CLIPS: Record<string, Record<string, string>> = {
  this: { th: 'dh' },
  nose: { s: 'z' },
  tongs: { s: 'z' },
};
export const blendClip = (word: string, grapheme: string): string | undefined => BLEND_CLIPS[word]?.[grapheme];

/** Two sounds are the same when they play the same clip: s and ss, f and ff, a_e and ai. */
export const sameSound = (a: string, b: string): boolean => soundOf(a).clip === soundOf(b).clip;

/** Clips too close to tell apart as answers: the oo of "moon" and the u-e of "cube" (chew, tube), the o of "hot" and aw, ng and the endings with it. */
const CLOSE = [['oo', 'yoo'], ['o', 'aw'], ...['ing', 'ang', 'ong', 'ung', 'ink', 'ank'].map((c) => ['ng', c])];

/** Every sound these letters can make: oo is said as in "moon" and as in "book". */
const clipsOf = (letter: string): string[] => ALL_SOUNDS.filter((s) => written(s.letter) === written(letter)).map((s) => s.clip);

/**
 * Two tiles that must not be offered together, as both could be right: they are written the same,
 * or some sound of one is, or is close to, some sound of the other. The long o is oa and also ow.
 */
export const confusable = (a: string, b: string): boolean =>
  clipsOf(a).some((x) => clipsOf(b).some((y) => x === y || CLOSE.some((c) => c.includes(x) && c.includes(y))));

/** Ending chunks as the clips they are made of, so the "king" of k, i, ng and a made-up "cing" of c, ing count as alike. */
const CHUNK: Record<string, string> = { ing: 'i ng', ang: 'a ng', ong: 'o ng', ung: 'u ng', ink: 'i ng k', ank: 'a ng k' };

/** An ending said and spelled as one chunk: ing, ang, ong, ung, ink, ank. */
export const isChunk = (letter: string): boolean => letter in CHUNK;

/** What a word sounds like: its letter clips, with the word's own swaps (nose: s=z). Words with equal keys are said alike. */
export const wordSoundKey = (word: string): string =>
  graphemes(word)
    .map((g) => blendClip(word, g) ?? soundOf(g).clip)
    .map((clip) => CHUNK[clip] ?? clip)
    .join(' ');
