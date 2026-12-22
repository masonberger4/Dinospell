import { describe, expect, it } from 'vitest';
import { ALL_SOUNDS, ALL_WORDS, SOUND_ORDER, confusable, graphemes, sameSound, showLetter, soundOf, wordReady, wordSoundKey } from './content';
import { blendDistractors, huntChoices } from './choices';

// Source for every test here: the captain's ask — "sometimes letters that sound the same will appear at the same time
// and it is impossible to know which to choose. Ie ss or s, or f and ff".

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

describe('same-sound groups', () => {
  it('are exactly these 15, typed out', () => {
    const groups = new Map<string, string[]>();
    for (const s of ALL_SOUNDS) groups.set(s.clip, [...(groups.get(s.clip) ?? []), s.letter]);
    const shared = [...groups.values()].filter((g) => g.length > 1).map((g) => [...g].sort()).sort((a, b) => a[0].localeCompare(b[0]));
    expect(shared).toEqual([
      ['a_e', 'ai', 'ay'],
      ['c', 'ck', 'k'],
      ['ch', 'tch'],
      ['ea', 'ee'],
      ['er', 'ir', 'ur'],
      ['ew', 'oo', 'ue'],
      ['f', 'ff', 'ph'],
      ['i_e', 'ie', 'igh'],
      ['l', 'll'],
      ['o_e', 'oa', 'ow2'],
      ['oi', 'oy'],
      ['ou', 'ow'],
      ['s', 'ss'],
      ['w', 'wh'],
      ['z', 'zz'],
    ]);
    expect(sameSound('s', 'ss')).toBe(true);
    expect(sameSound('e', 'i')).toBe(false);
  });
});

describe('Sound hunt choices', () => {
  it('never show two letters with one sound, and fill 3 tiles, for every sound at every point in the teaching order', () => {
    for (let n = 1; n <= SOUND_ORDER.length; n++) {
      const introduced = SOUND_ORDER.slice(0, n);
      const distinct = new Set(introduced.map((l) => soundOf(l).clip)).size;
      for (const target of introduced) {
        for (const seed of SEEDS) {
          const tiles = huntChoices(target, introduced, seeded(seed));
          expect(tiles, `${target} after ${n}`).toContain(target);
          expect(tiles.length, `${target} after ${n}`).toBe(Math.min(3, distinct));
          expect(new Set(tiles.map((l) => soundOf(l).clip)).size, `${tiles} after ${n}`).toBe(tiles.length);
        }
      }
    }
  });
  // oo is "moon" and "book", ow is "cow" and "snow": a tile that can also make the sound asked for is a second right answer.
  it('never show two tiles that could both be right', () => {
    for (const target of ['oo', 'oo2', 'ow', 'ow2', 'oa', 'o_e', 'ou', 'u_e', 'ew', 'aw', 'ng', 'ing', 'er', 'wh', 'tch'])
      for (let seed = 1; seed <= 60; seed++) {
        const tiles = huntChoices(target, SOUND_ORDER, seeded(seed));
        expect(tiles).toHaveLength(3);
        expect(new Set(tiles.map(showLetter)).size).toBe(3);
        for (const t of tiles) if (t !== target) expect(confusable(t, target), `${t} beside ${target}`).toBe(false);
      }
    expect(confusable('oa', 'ow')).toBe(true);
    expect(confusable('ow', 'oa')).toBe(true);
    expect(confusable('ng', 'ing')).toBe(true);
    expect(confusable('ing', 'ang')).toBe(false);
  });
  it('still adds the short or long vowel partner', () => {
    const introduced = SOUND_ORDER;
    for (const seed of SEEDS) expect(huntChoices('a', introduced, seeded(seed))).toContain('a_e');
  });
});

describe('Blend it choices', () => {
  it('never offer two words that sound alike, for every word from the point it is ready', () => {
    for (const word of ALL_WORDS) {
      for (let n = 1; n <= SOUND_ORDER.length; n++) {
        const introduced = SOUND_ORDER.slice(0, n);
        if (!wordReady(word, new Set(introduced))) continue;
        for (const seed of SEEDS) {
          const tiles = [word, ...blendDistractors(word, introduced, seeded(seed))];
          expect(new Set(tiles.map(wordSoundKey)).size, `${tiles} after ${n}`).toBe(tiles.length);
          expect(tiles.length, `${word} after ${n}`).toBeGreaterThanOrEqual(2);
        }
      }
    }
    // Every word at every point it is ready, with every seed: about 7 s with the 10 test files running at once.
  }, 30_000);
  it('skips a made-up swap that says the same as the word (sat / ssat)', () => {
    const introduced = ['s', 'ss', 'a', 't', 'p'];
    expect(graphemes('sat')).toEqual(['s', 'a', 't']);
    for (let seed = 1; seed <= 30; seed++) {
      const tiles = [ 'sat', ...blendDistractors('sat', introduced, seeded(seed))];
      expect(new Set(tiles.map(wordSoundKey)).size).toBe(tiles.length);
    }
  });
  it('hears an ending chunk and its separate sounds as the same: king and a made-up cing', () => {
    expect(wordSoundKey('king')).toBe(wordSoundKey('cing'));
  });
  it('counts the word\'s own swaps: nose says z', () => {
    expect(wordSoundKey('nose')).not.toBe(wordSoundKey('nope'));
    expect(wordSoundKey('nose')).toContain('z');
  });
});
