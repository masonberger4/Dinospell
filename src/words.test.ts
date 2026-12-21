// Every word the child learns plays from its own clip in public/words (scripts/make_words.py). A word
// with no clip would play in the browser's robotic voice, and one still among Bip's lines would be
// made on its own by the voice model, which says short words badly.
import { describe, expect, it } from 'vitest';
import { ALL_WORDS } from './content';
import { allLines, L, wordClips } from './lines';

const onDisk = Object.keys(import.meta.glob('../public/words/*.mp3')).map((path) => path.split('/').pop()!.replace('.mp3', ''));

describe('word clips', () => {
  it('every word has a clip, and every clip is used', () => {
    expect([...onDisk].sort(), 'Make missing clips with scripts/make_words.py').toEqual(wordClips().sort());
  });

  it('a prompt says the word from its clip', () => {
    expect(ALL_WORDS.length).toBeGreaterThan(100);
    for (const w of ALL_WORDS) expect([L.blendPrompt(w)].flat().at(-1)).toEqual({ text: `${w}.`, word: w });
  });

  it('leaves no word on its own for the voice model to say', () => {
    const texts = new Set(allLines().map((l) => l.text));
    for (const w of ALL_WORDS) expect(texts.has(`${w}.`), w).toBe(false);
  });
});
