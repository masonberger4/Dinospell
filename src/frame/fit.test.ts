import { describe, expect, it } from 'vitest';
import { packTiles, tileShape, tileWidth, type Packing, type TileLook } from './fit';

const gaps = { gapX: 12, gapY: 20, max: 128 };
const TILE: TileLook = { aspect: 1, letters: 0.64, words: 0.55, max: 128 };
const same = (n: number, aspect = 1) => Array.from({ length: n }, () => aspect);

/** The tiles in each row when they wrap in the packing's width, as the browser wraps them. */
function rowsOf(aspects: number[], p: Packing, gapX: number): number[][] {
  const rows: number[][] = [[]];
  let used = 0;
  for (const a of aspects) {
    const tile = tileWidth(a, p.size);
    if (used > 0 && used + gapX + tile > p.wrap) {
      rows.push([]);
      used = 0;
    }
    used += (used > 0 ? gapX : 0) + tile;
    rows.at(-1)!.push(a);
  }
  return rows;
}

describe('packTiles', () => {
  it('keeps three tiles in one row where a row fits well', () => {
    expect(packTiles({ w: 700, h: 300, aspects: same(3), ...gaps })).toMatchObject({ rows: 1, size: 128 });
    // A wide, low room: three in a row are 80 px, and a 2 and 1 stack could not be much bigger.
    const low = packTiles({ w: 270, h: 200, aspects: same(3), ...gaps });
    expect(low.rows).toBe(1);
    expect(low.size).toBeGreaterThanOrEqual(80);
  });

  it('stacks three long words in a narrow room', () => {
    const fit = packTiles({ w: 230, h: 220, aspects: same(3, 2.1), ...gaps });
    expect(fit.rows).toBe(3);
    expect(fit.size).toBeGreaterThanOrEqual(56);
  });

  it('puts six crates in two even rows on a phone, upright or on its side', () => {
    for (const [w, h] of [[270, 230], [290, 270]]) {
      const aspects = same(6);
      const fit = packTiles({ w, h, aspects, ...gaps, max: 96 });
      expect(fit.size).toBeGreaterThanOrEqual(72);
      expect(rowsOf(aspects, fit, gaps.gapX).map((r) => r.length)).toEqual([3, 3]);
    }
  });

  it('makes the rows even when the tiles are small for the room', () => {
    // Four tiles at their tallest would fit 3 and 1: the narrower wrap makes 2 and 2.
    const aspects = same(4);
    const fit = packTiles({ w: 330, h: 300, aspects, ...gaps, max: 96 });
    expect(fit.size).toBe(96);
    expect(rowsOf(aspects, fit, gaps.gapX).map((r) => r.length)).toEqual([2, 2]);
  });

  it('gives a letter team a wider tile beside one-letter tiles', () => {
    // j, u, m, p, ing and a spare: the ing crate is half as wide again.
    const aspects = [1, 1, 1.5, 1, 1, 1];
    const fit = packTiles({ w: 280, h: 250, aspects, ...gaps, max: 104 });
    const rows = rowsOf(aspects, fit, gaps.gapX);
    expect(rows).toHaveLength(fit.rows);
    expect(fit.size).toBeGreaterThanOrEqual(64);
  });

  it('never makes tiles that spill out of the room', () => {
    const shapes = [same(1), same(2), same(3), same(4), same(5, 0.81), same(6), same(7), same(8), same(3, 2.3), [1, 1.5, 1, 1, 1.4, 1], [2.1, 1.6, 2.3]];
    for (const aspects of shapes)
      for (const [w, h] of [[200, 120], [120, 300], [640, 90], [260, 260], [900, 400]]) {
        const fit = packTiles({ w, h, aspects, ...gaps });
        if (fit.size === 0) continue;
        const rows = rowsOf(aspects, fit, gaps.gapX);
        expect(rows).toHaveLength(fit.rows);
        expect(fit.wrap).toBeLessThanOrEqual(w);
        for (const row of rows) {
          const wide = row.reduce((sum, a) => sum + tileWidth(a, fit.size), 0) + (row.length - 1) * gaps.gapX;
          expect(wide).toBeLessThanOrEqual(fit.wrap);
        }
        expect(fit.rows * fit.size + (fit.rows - 1) * gaps.gapY).toBeLessThanOrEqual(h);
        expect(fit.size).toBeLessThanOrEqual(gaps.max);
      }
  });
});

describe('tileShape', () => {
  const EGG: TileLook = { aspect: 0.81, letters: 0.54, words: 0.5, max: 112, widest: 1.1 };

  it('keeps a one-letter tile in its own shape, however wide the letter', () => {
    expect(tileShape(TILE, 0.95, 1, false)).toEqual({ aspect: 1, letters: 0.64 });
    expect(tileShape(EGG, 0.95, 1, false)).toEqual({ aspect: 0.81, letters: 0.54 });
  });

  it('widens a tile for a letter team or a word', () => {
    expect(tileShape(TILE, 1.5, 3, false).aspect).toBeCloseTo(1.5 * 0.64 + 0.36);
    expect(tileShape(TILE, 3.2, 5, true)).toEqual({ aspect: 3.2 * 0.55 + 0.36, letters: 0.55 });
    // Two narrow letters still fit the square.
    expect(tileShape(TILE, 0.7, 2, false).aspect).toBe(1);
  });

  it('keeps an egg an egg: a wide letter team gets smaller letters, not a wider egg', () => {
    const { aspect, letters } = tileShape(EGG, 1.7, 3, false);
    expect(aspect).toBe(1.1);
    // The label takes the room the widest egg has for it.
    expect(1.7 * letters + 0.36).toBeCloseTo(1.1);
  });
});
