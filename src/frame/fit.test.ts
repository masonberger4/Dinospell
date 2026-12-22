import { describe, expect, it } from 'vitest';
import { fitTiles, tileAspect, tileShape, type TileLook } from './fit';

const gaps = { gapX: 12, gapY: 20, max: 128 };
const TILE: TileLook = { aspect: 1, letters: 0.64, words: 0.5, max: 128 };

describe('fitTiles', () => {
  it('keeps three tiles in one row where a row fits well', () => {
    expect(fitTiles({ w: 700, h: 300, n: 3, aspect: 1, ...gaps })).toEqual({ cols: 3, rows: 1, size: 128 });
    // A phone held upright: three in a row are 80 px, and a 2 and 1 stack would not be much bigger.
    const phone = fitTiles({ w: 270, h: 200, n: 3, aspect: 1, ...gaps });
    expect(phone).toMatchObject({ cols: 3, rows: 1 });
    expect(phone.size).toBeGreaterThanOrEqual(80);
  });

  it('stacks three long words in a narrow room', () => {
    const fit = fitTiles({ w: 230, h: 220, n: 3, aspect: 2.1, ...gaps });
    expect(fit).toMatchObject({ cols: 1, rows: 3 });
    expect(fit.size).toBeGreaterThanOrEqual(56);
  });

  it('puts six crates in two rows of three on a phone, upright or on its side', () => {
    for (const [w, h] of [[270, 230], [290, 270]]) {
      const fit = fitTiles({ w, h, n: 6, aspect: 1, ...gaps, max: 96 });
      expect(fit).toMatchObject({ cols: 3, rows: 2 });
      expect(fit.size).toBeGreaterThanOrEqual(72);
    }
  });

  it('never makes tiles that spill out of the room', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8])
      for (const [w, h] of [[200, 120], [120, 300], [640, 90], [260, 260], [900, 400]])
        for (const aspect of [0.81, 1, 1.5, 2.3]) {
          const { cols, rows, size } = fitTiles({ w, h, n, aspect, ...gaps });
          expect(cols * rows).toBeGreaterThanOrEqual(n);
          expect(cols * size * aspect + (cols - 1) * gaps.gapX).toBeLessThanOrEqual(w + 0.001);
          expect(rows * size + (rows - 1) * gaps.gapY).toBeLessThanOrEqual(h + 0.001);
          expect(size).toBeLessThanOrEqual(gaps.max);
        }
  });

  it('does not grow past the tallest a tile may be', () => {
    expect(fitTiles({ w: 2000, h: 2000, n: 3, aspect: 1, ...gaps }).size).toBe(128);
  });
});

describe('tileAspect', () => {
  it('keeps a one-letter tile in its own shape, however wide the letter', () => {
    expect(tileAspect(TILE, 0.95, 1, false)).toBe(1);
    expect(tileAspect({ ...TILE, aspect: 0.81 }, 0.95, 1, false)).toBe(0.81);
  });

  it('widens a tile for a letter team or a word', () => {
    expect(tileAspect(TILE, 1.5, 3, false)).toBeCloseTo(1.5 * 0.64 + 0.36);
    expect(tileAspect(TILE, 3.2, 5, true)).toBeCloseTo(3.2 * 0.5 + 0.36);
    // Two narrow letters still fit the square.
    expect(tileAspect(TILE, 0.7, 2, false)).toBe(1);
  });
});

describe('tileShape', () => {
  const EGG: TileLook = { aspect: 0.81, letters: 0.54, words: 0.5, max: 112, widest: 1.1 };

  it('gives a label the shape it needs when the look allows it', () => {
    expect(tileShape(TILE, 2.1, true)).toEqual({ aspect: 2.1, letters: 0.5 });
    expect(tileShape(EGG, 0.81, false)).toEqual({ aspect: 0.81, letters: 0.54 });
  });

  it('keeps an egg an egg: a wide letter team gets smaller letters, not a wider egg', () => {
    const { aspect, letters } = tileShape(EGG, 1.3, false);
    expect(aspect).toBe(1.1);
    // The label is as wide in the tile as before: its room at each side is unchanged.
    expect(letters).toBeCloseTo((0.54 * (1.1 - 0.36)) / (1.3 - 0.36));
  });
});
