// The frame every game sits in, so each one fits a single screen with no scrolling.
//
//   upright (and tablets, laptops)      a phone on its side
//   +---------------------+             +-----------+-----------+
//   | top bar             |             | top bar   |           |
//   +---------------------+             +-----------+  speaker  |
//   | scene               |             | scene     |  answers  |
//   +---------------------+             |           |           |
//   | speaker   answers   |             +-----------+-----------+
//   +---------------------+
//
// The frame is a grid (frame.css). A game puts its picture in <FrameScene> and its speaker
// button and answer tiles in <FrameAnswers>; they may sit inside the game's own wrappers, as
// long as each wrapper has the class `gf-through`. The frame then sizes the answer tiles to
// the room they have: the biggest tiles that fit, all the same size, in as few rows as will do.
import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { fitTiles, tileAspect, tileShape, type TileLook } from './fit';
import './frame.css';

/** A square letter tile, as in Dino Battle. */
export const SQUARE_TILE: TileLook = { aspect: 1, letters: 0.64, words: 0.55, max: 128 };

interface Props extends Omit<ComponentProps<'div'>, 'children'> {
  /** The game's own bar above the scene: its stops, its eggs. */
  top?: ReactNode;
  /** The shape and size of this game's answer tiles. */
  tile?: TileLook;
  children: ReactNode;
}

export function GameFrame({ top, tile = SQUARE_TILE, className = '', children, ...rest }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const fit = useFit(frame, tile);
  // A new question brings new tiles: they are sized in the same pass, before anything is drawn.
  useLayoutEffect(fit);
  return (
    <div {...rest} ref={frame} className={`game-frame ${top ? '' : 'gf-no-top'} ${className}`}>
      {top && <div className="gf-top">{top}</div>}
      {children}
    </div>
  );
}

/** The game's picture. */
export function FrameScene({ className = '', ...rest }: ComponentProps<'div'>) {
  return <div {...rest} className={`gf-scene ${className}`} />;
}

/** The speaker button and the answer tiles. */
export function FrameAnswers({ className = '', ...rest }: ComponentProps<'div'>) {
  return <div {...rest} className={`gf-answers ${className}`} />;
}

/** The tile drawn under the tiles, and the room a glowing tile's ring needs. */
const SHADOW = 8;
const RING = 10;

const widths = new Map<string, number>();
let pen: CanvasRenderingContext2D | null | undefined;

/** A label's width in font sizes, in the tile's own font. */
function labelEm(tile: HTMLElement): number {
  const text = tile.textContent ?? '';
  const look = getComputedStyle(tile);
  const spacing = (parseFloat(look.letterSpacing) || 0) / (parseFloat(look.fontSize) || 1);
  const font = `${look.fontWeight} 100px ${look.fontFamily}`;
  const key = `${font}|${text}`;
  let em = widths.get(key);
  if (em === undefined) {
    if (pen === undefined) pen = document.createElement('canvas').getContext('2d');
    if (pen) {
      pen.font = font;
      em = pen.measureText(text).width / 100;
    } else em = text.length * 0.6;
    widths.set(key, em);
  }
  return em + text.length * spacing;
}

/**
 * Sizes the answer tiles to the box they sit in. The tiles' parent is that box: frame.css
 * stretches it over the room the answers have, whatever is in it. A question's tiles keep
 * their size while it is asked: the fit is for the most tiles and the widest label it has
 * shown, so nothing grows when a tile is used up.
 */
function useFit(frame: { current: HTMLDivElement | null }, look: TileLook): () => void {
  const state = useRef<{ box: HTMLElement | null; most: number; widest: number; last: string; sizes: ResizeObserver | null }>({
    box: null,
    most: 0,
    widest: 0,
    last: '',
    sizes: null,
  });
  const lookNow = useRef(look);
  lookNow.current = look;

  const fit = useRef(() => {
    const s = state.current;
    const root = frame.current;
    // No layout to measure (the tests' browser): the tiles keep the sizes frame.css falls back to.
    if (!root || !s.sizes) return;
    const tiles = [...root.querySelectorAll<HTMLElement>('.gf-answers .tile')];
    const box = tiles[0]?.parentElement ?? null;
    if (box !== s.box) {
      if (s.box) s.sizes.unobserve(s.box);
      s.box = box;
      s.most = 0;
      s.widest = 0;
      s.last = '';
      if (box) s.sizes.observe(box);
    }
    if (!box) return;
    const look = lookNow.current;
    const word = tiles[0].classList.contains('word');
    s.most = Math.max(s.most, tiles.length);
    for (const t of tiles) s.widest = Math.max(s.widest, tileAspect(look, labelEm(t), (t.textContent ?? '').length, word));
    const w = box.clientWidth;
    const h = box.clientHeight;
    const now = `${w} ${h} ${s.most} ${s.widest}`;
    if (now === s.last || !w || !h) return;
    s.last = now;
    const gapX = w < 300 ? 10 : 14;
    const gapY = gapX + SHADOW;
    // The ring of a glowing tile and the tile's shadow stay inside the box.
    const shape = tileShape(look, s.widest, word);
    const { cols, size } = fitTiles({ w: w - 2 * RING, h: h - SHADOW - RING, n: s.most, aspect: shape.aspect, gapX, gapY, max: look.max });
    const tw = Math.floor(size * shape.aspect);
    const row = cols * tw + (cols - 1) * gapX;
    box.style.setProperty('--gf-th', `${size}px`);
    box.style.setProperty('--gf-tw', `${tw}px`);
    box.style.setProperty('--gf-font', `${Math.round(size * shape.letters)}px`);
    box.style.setProperty('--gf-gap-x', `${gapX}px`);
    box.style.setProperty('--gf-gap-y', `${gapY}px`);
    // Side room that leaves exactly `cols` tiles to a row; the odd row is centred.
    box.style.setProperty('--gf-pad', `${Math.max(0, Math.floor((w - row) / 2) - 1)}px`);
  }).current;

  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const s = state.current;
    s.sizes = new ResizeObserver(fit);
    // The letters' font may arrive after the first tiles: measure the labels again with it.
    let live = true;
    void document.fonts?.ready.then(() => {
      if (!live) return;
      widths.clear();
      s.last = '';
      s.widest = 0;
      fit();
    });
    fit();
    return () => {
      live = false;
      s.sizes?.disconnect();
      s.sizes = null;
      s.box = null;
    };
  }, [fit]);

  return fit;
}
