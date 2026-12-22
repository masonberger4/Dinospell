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
// the room they have: the biggest tiles that fit, all the same height, in as few rows as will do.
import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { packTiles, tileShape, tileWidth, type TileLook } from './fit';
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
 * their size while it is asked: the fit is for the fullest the box has been, so nothing
 * grows when a tile is used up.
 */
function useFit(frame: { current: HTMLDivElement | null }, look: TileLook): () => void {
  const state = useRef<{ box: HTMLElement | null; fullest: number[]; last: string; sizes: ResizeObserver | null; adds: MutationObserver | null }>({
    box: null,
    fullest: [],
    last: '',
    sizes: null,
    adds: null,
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
      s.adds?.disconnect();
      s.box = box;
      s.fullest = [];
      s.last = '';
      if (box) {
        s.sizes.observe(box);
        // A tile that joins later (a crate out of the shed) is sized as it arrives.
        s.adds?.observe(box, { childList: true });
      }
    }
    if (!box) return;
    const look = lookNow.current;
    const word = tiles[0].classList.contains('word');
    const shapes = tiles.map((t) => tileShape(look, labelEm(t), (t.textContent ?? '').length, word));
    const wide = (aspects: number[]) => aspects.reduce((sum, a) => sum + a, 0);
    const aspects = shapes.map((x) => x.aspect);
    if (aspects.length > s.fullest.length || (aspects.length === s.fullest.length && wide(aspects) > wide(s.fullest))) s.fullest = aspects;
    const w = box.clientWidth;
    const h = box.clientHeight;
    if (!w || !h) return;
    const now = `${w} ${h} ${s.fullest.join(' ')}`;
    if (now !== s.last) {
      s.last = now;
      const gapX = w < 300 ? 10 : 14;
      const gapY = gapX + SHADOW;
      // The ring of a glowing tile and the tile's shadow stay inside the box.
      const { size, wrap } = packTiles({ w: w - 2 * RING, h: h - SHADOW - RING, aspects: s.fullest, gapX, gapY, max: look.max });
      box.style.setProperty('--gf-th', `${size}px`);
      box.style.setProperty('--gf-gap-x', `${gapX}px`);
      box.style.setProperty('--gf-gap-y', `${gapY}px`);
      // Side room that makes the rows wrap where the fit put them, with a pixel to spare.
      box.style.setProperty('--gf-pad', `${Math.max(0, (w - wrap) / 2 - 1)}px`);
      box.dataset.tile = String(size);
    }
    const size = Number(box.dataset.tile);
    tiles.forEach((t, i) => {
      t.style.setProperty('--gf-tw', `${tileWidth(shapes[i].aspect, size)}px`);
      t.style.setProperty('--gf-font', `${Math.round(size * shapes[i].letters)}px`);
    });
  }).current;

  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined' || typeof MutationObserver === 'undefined') return;
    const s = state.current;
    s.sizes = new ResizeObserver(fit);
    s.adds = new MutationObserver(fit);
    // The letters' font may arrive after the first tiles: measure the labels again with it.
    let live = true;
    void document.fonts?.ready.then(() => {
      if (!live) return;
      widths.clear();
      s.last = '';
      s.fullest = [];
      fit();
    });
    fit();
    return () => {
      live = false;
      s.sizes?.disconnect();
      s.adds?.disconnect();
      s.sizes = null;
      s.adds = null;
      s.box = null;
    };
  }, [fit]);

  return fit;
}
