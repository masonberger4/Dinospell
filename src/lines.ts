// Every line Bip says, in one place. The game speaks these, and
// scripts/list-lines.ts lists them all so the voice clips can be made ahead of time.
import { ALL_SOUNDS, ALL_WORDS, soundOf } from './content';

export interface Line {
  text: string;
  slow?: boolean;
  /** A pure letter sound: played from its clean clip in public/sounds, not the voice model. */
  pure?: boolean;
  /** The pure sound's clip id (public/sounds/<clip>.mp3). */
  clip?: string;
  /** Play the clip twice with a pause: "sss ... sss". */
  twice?: boolean;
}

/** Something Bip says: one clip, or several played in a row with short pauses. */
export type Speech = Line | Line[];

/** The sound said twice, slowly and clearly: "sss ... sss". */
const pureTwice = (letter: string): Line => ({ ...L.pure(letter), twice: true });
const likeWord = (letter: string): Line => ({ text: `Like ${soundOf(letter).keyword}.` });

export const L = {
  /** The sound once, for blending a word sound by sound. */
  pure: (letter: string): Line => {
    const s = soundOf(letter);
    return { text: `${s.pure}.`, pure: true, clip: s.clip };
  },
  sound: (letter: string): Speech => [pureTwice(letter), likeWord(letter)],
  meetIntro: (letter: string): Speech => [
    { text: 'Beep boop! A new sound battery! This letter says:' },
    pureTwice(letter),
    likeWord(letter),
  ],
  bonus: (): Line => ({ text: 'Wow, you are so fast! You powered up a bonus sound!' }),
  meetTap: (): Line => ({ text: 'Tap the letter to hear it again.' }),
  huntPrompt: (letter: string): Speech => [{ text: 'Find the letter that says:' }, pureTwice(letter)],
  huntHint: (letter: string): Speech => [{ text: 'Listen.' }, pureTwice(letter), likeWord(letter)],
  blendPrompt: (word: string): Line => ({ text: `Which word says... ${word}?` }),
  word: (word: string): Line => ({ text: `${word}.` }),
  wordSlow: (word: string): Line => ({ text: `${word}.`, slow: true }),
  praise: (kind: 'clean' | 'tried' | 'shown'): Line => ({
    text: { clean: 'Beep boop, yes!', tried: 'Yes! You kept trying!', shown: 'You got it!' }[kind],
  }),
  showIt: (): Line => ({ text: 'This one! Tap it.' }),
  start: (): Line => ({ text: "Beep boop! Let's power up!" }),
  shop: (): Line => ({ text: 'Welcome to the sticker shop! Tap a sticker to buy it with your stars.' }),
  needStars: (): Line => ({ text: 'Ooh, that one needs more stars. Play again to earn more!' }),
  bought: (): Line => ({ text: 'Beep boop! Great choice! It is in your sticker tray.' }),
  scene: (): Line => ({ text: 'Tap a sticker, then tap the picture to stick it on!' }),
  finish: (stars: number): Line => ({ text: `ROAR! You powered up Bip! You earned ${stars} stars!` }),
};

/** Max stars in one session that get a recorded finish line. */
export const MAX_STARS_LINE = 40;

export function allLines(): Line[] {
  const out: Speech[] = [];
  for (const { letter } of ALL_SOUNDS) {
    out.push(L.pure(letter), L.sound(letter), L.meetIntro(letter), L.huntPrompt(letter), L.huntHint(letter));
  }
  for (const w of ALL_WORDS) out.push(L.blendPrompt(w), L.word(w), L.wordSlow(w));
  out.push(L.bonus(), L.meetTap(), L.praise('clean'), L.praise('tried'), L.praise('shown'), L.showIt(), L.start());
  out.push(L.shop(), L.needStars(), L.bought(), L.scene());
  for (let n = 1; n <= MAX_STARS_LINE; n++) out.push(L.finish(n));
  // Pure sounds are clips in public/sounds, not made by the voice model.
  return out.flat().filter((l) => !l.pure);
}

/** The key a clip is stored under. */
export const lineKey = (l: Line) => `${l.pure ? 'pure|' : ''}${l.slow ? 'slow|' : ''}${l.text}`;

/** What a voice without Kokoro's markup should read: "[sss](/sss/)" becomes "sss". */
export const plainText = (text: string) => text.replace(/\[([^\]]+)\]\(\/[^)]*\/\)/g, '$1');
