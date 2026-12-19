import { describe, expect, it } from 'vitest';
import { graphemes, letterParts, spell, vowelPartner, wordReady, ALL_WORDS, ALL_SOUNDS, blendClip, soundOf } from './content';

const all = new Set(ALL_SOUNDS.map((s) => s.letter));

describe('magic e words', () => {
  it('splits a magic e word into its sounds', () => {
    expect(graphemes('cake')).toEqual(['c', 'a_e', 'k']);
    expect(graphemes('home')).toEqual(['h', 'o_e', 'm']);
    expect(graphemes('night')).toEqual(['n', 'igh', 't']);
    expect(graphemes('see')).toEqual(['s', 'ee']);
  });
  it('lights the vowel and the e together', () => {
    expect(letterParts('cake').letterSound).toEqual([0, 1, 2, 1]);
  });
  it('spells words back', () => {
    for (const w of ALL_WORDS) expect(spell(graphemes(w))).toBe(w);
  });
  it('every taught word uses only taught sounds', () => {
    for (const w of ALL_WORDS) expect(wordReady(w, all), w).toBe(true);
  });
  it('pairs short and long words that are real', () => {
    expect(vowelPartner('cape', all)).toBe('cap');
    expect(vowelPartner('cap', all)).toBe('cape');
    expect(vowelPartner('kit', all)).toBe('kite');
    expect(vowelPartner('tin', all)).toBe(null);
    expect(vowelPartner('cap', new Set(['c', 'a', 'p']))).toBe(null);
  });

  // Mase's rule: "this" is sounded out with the voiced th and "nose" with a z, while Sound hunt keeps th as in thumb.
  it('swaps the sound clip for letters that sound different in a word', () => {
    expect(blendClip('this', 'th')).toBe('dh');
    expect(blendClip('nose', 's')).toBe('z');
    expect(blendClip('thin', 'th')).toBeUndefined();
    expect(blendClip('this', 's')).toBeUndefined();
    expect(soundOf('th').clip).toBe('th');
  });
});
