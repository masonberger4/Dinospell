// Every line Bip says, in one place. The game speaks these, and
// scripts/list-lines.ts lists them all so the voice clips can be made ahead of time.
import { ALL_SOUNDS, ALL_WORDS, soundOf } from './content';

export interface Line {
  text: string;
  slow?: boolean;
}

const soundSay = (letter: string) => {
  const s = soundOf(letter);
  return `${s.pure}, like ${s.keyword}`;
};

export const L = {
  pure: (letter: string): Line => ({ text: `${soundOf(letter).pure}.`, slow: true }),
  sound: (letter: string): Line => ({ text: `${soundSay(letter)}.` }),
  meetIntro: (letter: string): Line => ({ text: `Beep boop! A new sound battery! This letter says ${soundSay(letter)}.` }),
  meetTap: (): Line => ({ text: 'Tap the letter to hear it again.' }),
  huntPrompt: (letter: string): Line => ({ text: `Find the letter that says ${soundSay(letter)}.` }),
  huntHint: (letter: string): Line => ({ text: `Listen. ${soundSay(letter)}.`, slow: true }),
  blendPrompt: (word: string): Line => ({ text: `Which word says... ${word}?` }),
  word: (word: string): Line => ({ text: `${word}.` }),
  wordSlow: (word: string): Line => ({ text: `${word}.`, slow: true }),
  praise: (kind: 'clean' | 'tried' | 'shown'): Line => ({
    text: { clean: 'Beep boop, yes!', tried: 'Yes! You kept trying!', shown: 'You got it!' }[kind],
  }),
  showIt: (): Line => ({ text: 'This one! Tap it.' }),
  start: (): Line => ({ text: "Beep boop! Let's power up!" }),
  finish: (stars: number): Line => ({ text: `ROAR! You powered up Bip! You earned ${stars} stars!` }),
};

/** Max stars in one session that get a recorded finish line. */
export const MAX_STARS_LINE = 40;

export function allLines(): Line[] {
  const out: Line[] = [];
  for (const { letter } of ALL_SOUNDS) {
    out.push(L.pure(letter), L.sound(letter), L.meetIntro(letter), L.huntPrompt(letter), L.huntHint(letter));
  }
  for (const w of ALL_WORDS) out.push(L.blendPrompt(w), L.word(w), L.wordSlow(w));
  out.push(L.meetTap(), L.praise('clean'), L.praise('tried'), L.praise('shown'), L.showIt(), L.start());
  for (let n = 1; n <= MAX_STARS_LINE; n++) out.push(L.finish(n));
  return out;
}

/** The key a clip is stored under. */
export const lineKey = (l: Line) => `${l.slow ? 'slow|' : ''}${l.text}`;

/** What a voice without Kokoro's markup should read: "[sss](/sss/)" becomes "sss". */
export const plainText = (text: string) => text.replace(/\[([^\]]+)\]\(\/[^)]*\/\)/g, '$1');
