// How a game's answer tiles best fill the room the frame gives them. No DOM, so the tests can run it.

export interface FitInput {
  /** The room for the tiles, in px. */
  w: number;
  h: number;
  /** How many tiles. */
  n: number;
  /** A tile's width as a share of its height. Every tile in a group is the same size. */
  aspect: number;
  /** The space between tiles, across and down. */
  gapX: number;
  gapY: number;
  /** The tallest a tile may be. */
  max: number;
}

export interface Fit {
  cols: number;
  rows: number;
  /** A tile's height in px. Its width is this times the aspect. */
  size: number;
}

/** A layout with more rows must be this much bigger to be worth the extra rows. */
const WORTH_A_ROW = 1.12;

/**
 * The rows and columns that give the biggest tiles. One row is tried first, and a layout with
 * more rows wins only when its tiles are clearly bigger, so three tiles stay side by side
 * wherever they fit well.
 */
export function fitTiles({ w, h, n, aspect, gapX, gapY, max }: FitInput): Fit {
  let best: Fit = { cols: Math.max(1, n), rows: 1, size: 0 };
  for (let cols = n; cols >= 1; cols--) {
    const rows = Math.ceil(n / cols);
    // Fewer columns would make the same number of rows: those rows are more even and never smaller.
    if (cols > 1 && Math.ceil(n / (cols - 1)) === rows) continue;
    const size = Math.min(max, (w - (cols - 1) * gapX) / (cols * aspect), (h - (rows - 1) * gapY) / rows);
    if (size > best.size * WORTH_A_ROW) best = { cols, rows, size };
  }
  return { ...best, size: Math.max(0, Math.floor(best.size)) };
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

/** Room each side of a label inside its tile, border included, as a share of the tile's height. */
export const LABEL_ROOM = 0.36;

/**
 * A tile's width as a share of its height, for a label `em` wide (in font sizes). One letter
 * always fits the look's own shape; a letter team or a word makes the tile as wide as it needs.
 */
export function tileAspect(look: TileLook, em: number, chars: number, word: boolean): number {
  if (chars <= 1) return look.aspect;
  return Math.max(look.aspect, em * (word ? look.words : look.letters) + LABEL_ROOM);
}

/**
 * The shape and letter size for a group of tiles whose widest label needs the shape `needs`:
 * that shape, or the widest the look allows with the letters shrunk to fit it.
 */
export function tileShape(look: TileLook, needs: number, word: boolean): { aspect: number; letters: number } {
  const letters = word ? look.words : look.letters;
  const widest = Math.max(look.aspect, look.widest ?? Infinity);
  if (needs <= widest) return { aspect: needs, letters };
  return { aspect: widest, letters: (letters * (widest - LABEL_ROOM)) / (needs - LABEL_ROOM) };
}
