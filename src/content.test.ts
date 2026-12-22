import { describe, expect, it } from 'vitest';
import { STAGES, graphemes, letterParts, showLetter, spell, vowelPartner, wordReady, ALL_WORDS, ALL_SOUNDS, blendClip, soundOf } from './content';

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

  // The owner's rule: "this" is sounded out with the voiced th and "nose" with a z, while Sound hunt keeps th as in thumb.
  it('swaps the sound clip for letters that sound different in a word', () => {
    expect(blendClip('this', 'th')).toBe('dh');
    expect(blendClip('nose', 's')).toBe('z');
    expect(blendClip('thin', 'th')).toBeUndefined();
    expect(blendClip('this', 's')).toBeUndefined();
    expect(soundOf('th').clip).toBe('th');
  });
});

// Source: the owner's saved picks on the letter teams page: 26 teams after magic e, each with a picture word and
// 4 to 6 words; ing and the other endings are one chunk; teams that share a sound come one at a time.
describe('letter teams', () => {
  const stages = STAGES.filter((s) => s.n > 10);
  const teams = stages.flatMap((s) => s.sounds);

  it('has all 26, in stages after magic e', () => {
    expect(teams.map((s) => showLetter(s.letter)).sort()).toEqual(
      ['er', 'ir', 'ur', 'ow', 'ou', 'oi', 'oy', 'aw', 'air', 'ear', 'oo', 'ing', 'ang', 'ong', 'ung', 'ink', 'ank', 'ay', 'ea', 'ow', 'ie', 'ew', 'ue', 'wh', 'ph', 'tch'].sort(),
    );
  });
  it('gives each team 4 to 6 words of its own stage', () => {
    for (const st of stages)
      for (const { letter } of st.sounds) {
        const n = st.words.filter((w) => graphemes(w).includes(letter)).length;
        expect(n, letter).toBeGreaterThanOrEqual(4);
        expect(n, letter).toBeLessThanOrEqual(6);
      }
  });
  it('never teaches two teams with one sound in the same stage', () => {
    for (const st of stages) expect(new Set(st.sounds.map((s) => s.clip)).size).toBe(st.sounds.length);
  });
  it('says an ending as one chunk, and leaves words learned before it split as they were', () => {
    expect(graphemes('sing')).toEqual(['s', 'ing']);
    expect(graphemes('think')).toEqual(['th', 'ink']);
    expect(graphemes('ring')).toEqual(['r', 'i', 'ng']);
    expect(graphemes('song')).toEqual(['s', 'o', 'ng']);
  });
  it('tells the two sounds of oo and ow apart, and writes them the same', () => {
    expect(graphemes('moon')).toEqual(['m', 'oo', 'n']);
    expect(graphemes('book')).toEqual(['b', 'oo2', 'k']);
    expect(graphemes('cow')).toEqual(['c', 'ow']);
    expect(graphemes('snow')).toEqual(['s', 'n', 'ow2']);
    expect(spell(['b', 'oo2', 'k'])).toBe('book');
    expect(letterParts('book').letterSound).toEqual([0, 1, 1, 2]);
    expect(showLetter('ow2')).toBe('ow');
  });
});
