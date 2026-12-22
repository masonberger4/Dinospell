// How a game's answer tiles best fill the room the frame gives them. No DOM, so the tests can run it.

export interface PackInput {
  /** The room for the tiles, in px. */
  w: number;
  h: number;
  /** Each tile's width as a share of its height, in the order the tiles are shown. Every tile is the same height. */
  aspects: number[];
  /** The space between tiles, across and down. */
  gapX: number;
  gapY: number;
  /** The tallest a tile may be. */
  max: number;
}

export interface Packing {
  rows: number;
  /** A tile's height in px. Its width is this times its aspect, rounded down. */
  size: number;
  /** The width the rows wrap in: as narrow as keeps this many rows, so the rows come out even. */
  wrap: number;
}

/** A layout with more rows must be this much bigger to be worth the extra rows. */
const WORTH_A_ROW = 1.12;

/** A tile's width in px at a height. */
export const tileWidth = (aspect: number, size: number): number => Math.floor(aspect * size);

/** The rows the tiles take when they wrap, left to right, in a width. */
function rowsIn(aspects: number[], size: number, width: number, gapX: number): number {
  let rows = 1;
  let used = 0;
  for (const a of aspects) {
    const tile = tileWidth(a, size);
    if (used > 0 && used + gapX + tile > width) {
      rows++;
      used = tile;
    } else used += (used > 0 ? gapX : 0) + tile;
    if (tile > width) return Infinity;
  }
  return rows;
}

/** The largest whole number from `lo` to `hi` that passes, when every number below a passing one passes too. */
function largest(lo: number, hi: number, passes: (n: number) => boolean): number {
  if (hi < lo || !passes(lo)) return lo - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (passes(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * The biggest tiles that fit the room, and the rows they make. One row is tried first, and a
 * layout with more rows wins only when its tiles are clearly bigger, so three tiles stay side
 * by side wherever they fit well. The tiles may differ in width: a letter team's tile is wider.
 */
export function packTiles({ w, h, aspects, gapX, gapY, max }: PackInput): Packing {
  const n = aspects.length;
  let best: Packing = { rows: 1, size: 0, wrap: w };
  for (let rows = 1; rows <= n; rows++) {
    const tallest = Math.floor(Math.min(max, (h - (rows - 1) * gapY) / rows));
    const size = largest(1, tallest, (s) => rowsIn(aspects, s, w, gapX) <= rows);
    if (size > best.size * WORTH_A_ROW) best = { rows, size, wrap: w };
  }
  if (best.size > 0) {
    // The narrowest width that still makes this many rows: 3 and 3, not 5 and 1.
    const { rows, size } = best;
    best.wrap = w - largest(0, w, (cut) => rowsIn(aspects, size, w - cut, gapX) <= rows);
  }
  return best;
}

/** What a tile's look needs from its label. */
export interface TileLook {
  /** A one-letter tile's width as a share of its height. */
  aspect: number;
  /** Letter height (font size) as a share of the tile's height: for sounds, and for whole words. */
  letters: number;
  words: number;
  /** The tallest a tile grows, in px. */
  max: number;
  /** The widest shape a tile may take. A label that needs more gets smaller letters instead. */
  widest?: number;
}

/** A square letter tile, as in Dino Battle. */
export const SQUARE_TILE: TileLook = { aspect: 1, letters: 0.64, words: 0.55, max: 128 };

/** Room each side of a label inside its tile, border included, as a share of the tile's height. */
export const LABEL_ROOM = 0.36;

/**
 * A tile's shape and letter size for a label `em` wide (in font sizes). One letter always fits
 * the look's own shape. A letter team or a word makes the tile as wide as it needs, up to the
 * widest the look allows; past that the letters shrink to fit.
 */
export function tileShape(look: TileLook, em: number, chars: number, word: boolean): { aspect: number; letters: number } {
  const letters = word ? look.words : look.letters;
  if (chars <= 1) return { aspect: look.aspect, letters };
  const needs = Math.max(look.aspect, em * letters + LABEL_ROOM);
  const widest = Math.max(look.aspect, look.widest ?? Infinity);
  if (needs <= widest) return { aspect: needs, letters };
  return { aspect: widest, letters: (letters * (widest - LABEL_ROOM)) / (needs - LABEL_ROOM) };
}
