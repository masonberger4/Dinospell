import * as T from 'three';
import { CamRig, prefersCalm } from './director';
import { LetterSet, type FlyTo, type LetterFace, type LetterFont, type LetterShape } from './letters';
import { Lens, frameCamera, seatFor, type Framing, type Rect, type Seat, type SeatRules } from './seats';
import { mount, type View } from './stage';
export { webglOk } from './stage';

// Puts a mini game's 3D scene in the game frame (src/frame) and its answer letters in the
// scene. The page side is src/frame/Stage3D.tsx; a game's scene is a function like
// `lettersDemo` in lettersDemo.ts.
//
// The picture is drawn behind the frame's scene and its answers. The camera is aimed so the
// scene's part shows the game's action, upright or sideways. The game's answer buttons stay
// exactly where and as big as the frame puts them, as real buttons: they only turn
// see-through, and each gets a 3D letter standing where it is. So a tap, the keyboard, a
// screen reader and the tests all meet the same buttons as in the flat game, and a letter is
// never smaller than its flat tile.

/** What the host hands a game's scene when it is made. */
export interface PlayKit {
  camera: T.PerspectiveCamera;
  /** The camera's moves for a show: hand it to a Director (director.ts). The host sets its home and applies it. */
  rig: CamRig;
  /** True when the device asks for less motion. */
  calm: () => boolean;
  /** The game's frame on the page: where `skipOnTap` listens. */
  root: HTMLElement;
}

/** A game's 3D scene. */
export interface PlayScene {
  scene: T.Scene;
  /** The body its answer letters take. */
  shape: LetterShape;
  /** The height of the ground the letters stand on. Left out, 0. */
  ground?: number;
  /**
   * What the scene's part of the screen must show. `wide` is that part's width over its
   * height. Asked again whenever the screen changes shape.
   */
  frame(wide: number): Framing;
  /** Every frame: the scene's own clock, actors and shows. The host moves the camera and the letters after it. */
  update(t: number, dt: number): void;
  setShadows?(on: boolean): void;
  /**
   * The scene's own things that must be seen to play, each as a box in the world: its
   * characters, and whatever shows the question. The layout check (scripts/check-layout.ts)
   * fails when one is outside the scene's part of the screen.
   */
  shown?(): { name: string; box: T.Box3 }[];
  dispose(): void;
}

/** One of the scene's own things, as the box it covers on the page in CSS pixels. */
export interface ShownThing extends Rect {
  name: string;
}

/** A letter's place on the page, for the measuring check. */
export interface MeasuredLetter extends LetterFace {
  /** Its button's box on the page, when it still has one. */
  button: Rect | null;
}

export interface Play<S extends PlayScene = PlayScene> {
  /** The game's own scene, for whatever else it can do. */
  scene: S;
  letters: LetterSet;
  camera: T.PerspectiveCamera;
  /**
   * Send an answer from its button to a target in the scene. `tile` is the button, or its
   * `data-key`. Call it in the tap, while the button is still on the page. Settles on landing.
   */
  fly(tile: string | Element, to: FlyTo): Promise<void>;
  /** Take away the letters that landed and stayed. */
  release(): void;
  /** Where every letter is on the page now, in CSS pixels. */
  measure(): MeasuredLetter[];
  /** Where the things the scene says must be seen are on the page now. */
  shown(): ShownThing[];
  unmount(): void;
}

/** A raised letter stands this much farther back for each unit it is lifted. */
const STEP = 0.3;
/** The most of a body's side or top that shows, as a part of its face's height. */
const SIDE = 0.16;

/** The answer buttons a frame holds. */
const TILES = '.gf-answers button.tile';

let made = 0;
const ids = new WeakMap<Element, string>();
function idOf(el: Element): string {
  let id = ids.get(el);
  if (!id) ids.set(el, (id = `tile${++made}`));
  return id;
}

let ruler: CanvasRenderingContext2D | null | undefined;

/**
 * Where a button really puts its text: the middle of the text from the middle of the button,
 * and the line the letters stand on from the button's top edge. The painted letters go to the
 * same place, so nothing jumps when the two swap.
 *
 * The page tells us the text's box but not that line, which sits a type's rise below the box's
 * top. Browsers round the rise to whole pixels, and some count pixels of the screen and some
 * pixels of the page, so both are tried and the one that gives the box's real height is kept.
 */
function textLine(el: HTMLElement, r: DOMRect, font: LetterFont, label: string): { dx?: number; base?: number } {
  if (typeof document.createRange !== 'function') return {};
  const range = document.createRange();
  range.selectNodeContents(el);
  const t = range.getBoundingClientRect?.();
  if (!t || t.width < 1 || t.height < 1) return {};
  const dx = t.left + t.width / 2 - (r.left + r.width / 2);
  if (!Number.isFinite(dx)) return {};
  if (ruler === undefined) ruler = document.createElement('canvas').getContext('2d');
  if (!ruler) return { dx };
  const dpr = typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1;
  let rise: number | undefined;
  let miss = Infinity;
  for (const k of dpr === 1 ? [1] : [dpr, 1]) {
    ruler.font = `${font.weight} ${font.px * k}px ${font.family}`;
    const m = ruler.measureText(label);
    if (!(m.fontBoundingBoxAscent > 0)) continue;
    const off = Math.abs((m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / k - t.height);
    if (off < miss - 0.01) {
      miss = off;
      rise = m.fontBoundingBoxAscent / k;
    }
  }
  if (rise === undefined) return { dx };
  return { dx, base: t.top - r.top + rise };
}

/**
 * A page draws a line of text on a whole pixel of the screen, wherever its button is. Move the
 * painted letters' line the same fraction of a pixel, for a button whose top edge is at `top`.
 */
function onPixel(font: LetterFont, top: number): LetterFont {
  if (font.base === undefined) return font;
  const dpr = typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const line = (top + font.base) * dpr;
  const nudge = (Math.round(line) - line) / dpr;
  return Math.abs(nudge) < 0.01 ? font : { ...font, base: font.base + nudge };
}

interface Seen {
  el: HTMLElement;
  /** What its look was read from: read again only when this changes. */
  sig: string;
  label: string;
  /** Its type as read from the button, and the same with its line on a whole pixel. */
  read: LetterFont;
  font: LetterFont;
  /** Where the button's top edge was when the line was put on a whole pixel. */
  top: number;
  bounced: boolean;
  /** Its seat, and the box and the view it was worked out for: worked out again only when they change. */
  seat: Seat | null;
  at: string;
  lens: Lens | null;
}

/**
 * Keeps a letter object for every answer button on the page, where the button is. The
 * button's classes say how it is: `faded`, `glow`, `bounce` (a wrong tap) and `dragging`.
 */
export class TileMirror {
  private root: HTMLElement;
  private host: HTMLElement;
  private set: LetterSet;
  private selector: string;
  private seen = new Map<string, Seen>();
  /** Buttons whose letter has flown: they stay empty for as long as they are on the page. */
  private spent = new WeakSet<Element>();

  constructor(root: HTMLElement, host: HTMLElement, set: LetterSet, selector = TILES) {
    this.root = root;
    this.host = host;
    this.set = set;
    this.selector = selector;
  }

  /** Read the buttons and seat their letters. Call every frame, before the set's update. */
  sync(lens: Lens, rules: SeatRules): void {
    const box = this.host.getBoundingClientRect();
    const live = new Set<string>();
    for (const el of this.root.querySelectorAll<HTMLElement>(this.selector)) {
      if (this.spent.has(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const id = idOf(el);
      live.add(id);
      const label = el.textContent ?? '';
      const sig = `${el.className}|${r.width}|${r.height}|${label}`;
      let s = this.seen.get(id);
      if (!s || s.sig !== sig) {
        const look = getComputedStyle(el);
        const font: LetterFont = { family: look.fontFamily, weight: look.fontWeight, px: parseFloat(look.fontSize) || r.height * 0.6, spacing: parseFloat(look.letterSpacing) || 0 };
        const read = { ...font, ...textLine(el, r, font, label) };
        s = {
          el,
          sig,
          label,
          read,
          font: read,
          top: NaN,
          bounced: s?.bounced ?? false,
          seat: null,
          at: '',
          lens: null,
        };
        this.seen.set(id, s);
      }
      const face = { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
      const at = `${face.x} ${face.y} ${face.w} ${face.h}`;
      if (!s.seat || s.at !== at || s.lens !== lens) {
        s.seat = seatFor(lens, face, rules);
        s.at = at;
        s.lens = lens;
      } else if (s.top !== r.top) {
        // The button has stopped: this is where its own text will show.
        s.font = onPixel(s.read, r.top);
        s.top = r.top;
      }
      const cl = el.classList;
      this.set.put(id, {
        label,
        seat: s.seat,
        face: { w: r.width, h: r.height },
        font: s.font,
        faded: cl.contains('faded'),
        glow: cl.contains('glow'),
        held: cl.contains('dragging'),
      });
      const bounce = cl.contains('bounce');
      if (bounce && !s.bounced) this.set.shake(id);
      s.bounced = bounce;
    }
    for (const [id, s] of this.seen) {
      if (live.has(id)) continue;
      this.set.drop(id);
      this.seen.delete(id);
      delete s.el.dataset.l3d;
    }
  }

  /**
   * Say on each button whether its own text shows (`rest`) or the 3D picture is drawing its
   * letters (`move`). Call every frame, after the set's update. A letter at rest is the
   * button's own text, as sharp as the screen, over its 3D body.
   */
  mark(): void {
    for (const [id, s] of this.seen) {
      const want = this.set.painted(id) ? 'move' : 'rest';
      if (s.el.dataset.l3d !== want) s.el.dataset.l3d = want;
    }
  }

  fly(tile: string | Element, to: FlyTo): Promise<void> {
    let id: string | undefined;
    if (typeof tile !== 'string') id = ids.get(tile);
    else for (const [k, s] of this.seen) if (s.el.dataset.key === tile) id = k;
    const s = id ? this.seen.get(id) : undefined;
    if (!id || !s) return Promise.resolve();
    // Its button may stay on the page a while yet: it shows nothing from now on.
    this.spent.add(s.el);
    s.el.dataset.l3d = 'move';
    this.seen.delete(id);
    return this.set.fly(id, to);
  }

  /** The button of each letter that has one. */
  buttons(): Map<string, HTMLElement> {
    return new Map([...this.seen].map(([id, s]) => [id, s.el]));
  }

  clear(): void {
    for (const s of this.seen.values()) delete s.el.dataset.l3d;
    this.seen.clear();
  }
}

export interface PlayOpts {
  /** The answer buttons, when they are not the frame's usual `.gf-answers button.tile`. */
  tiles?: string;
  /**
   * Have the 3D picture paint every letter, at rest too. Left out, a letter at rest is its
   * button's own text over its 3D body, which is sharper: the picture is drawn at a lower
   * resolution on a slow device, and the page's text is not.
   */
  paint?: boolean;
}

const SAME = new T.Matrix4();
/** Whether a move is no move at all, give or take the rounding. */
function close(m: T.Matrix4): boolean {
  for (let i = 0; i < 16; i++) if (Math.abs(m.elements[i] - SAME.elements[i]) > 1e-9) return false;
  return true;
}

/**
 * Show a game's scene in `el`, the box Stage3D.tsx puts behind the frame's scene and answers.
 * Check `webglOk()` first: without 3D the game plays flat.
 */
export function mountPlay<S extends PlayScene>(el: HTMLElement, make: (kit: PlayKit) => S, opts: PlayOpts = {}): Play<S> {
  const root = el.closest<HTMLElement>('.game-frame') ?? el.parentElement ?? el;
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 200);
  const rig = new CamRig();
  const play = make({ camera, rig, calm: prefersCalm, root });
  const ground = play.ground ?? 0;
  const letters = new LetterSet(play.scene, play.shape, { ground, calm: prefersCalm, paintAll: opts.paint });
  const mirror = new TileMirror(root, el, letters, opts.tiles);
  // The camera where it rests. Letters are seated by it, so a show that moves the real camera
  // moves the view of them too, like everything else in the scene.
  const still = new T.PerspectiveCamera();
  let lens: Lens | null = null;
  let rules: SeatRules = { ground, near: 1.2, far: 8, step: STEP, deep: play.shape.deep, side: SIDE };
  let w = 1;
  let h = 1;
  let framed = '';

  function reframe(): void {
    const box = el.getBoundingClientRect();
    let part: Rect = { x: 0, y: 0, w, h };
    const r = root.querySelector('.gf-scene')?.getBoundingClientRect();
    if (r && r.width > 1 && r.height > 1) part = { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
    const now = [w, h, part.x, part.y, part.w, part.h].join(' ');
    if (now === framed) return;
    framed = now;
    const f = frameCamera(camera, play.frame(part.w / part.h), w, h, part);
    rig.setHome(f.home, f.look);
    still.copy(camera);
    lens = new Lens(still, w, h);
    // Letters stand in front of the action, or beside it: never behind it.
    rules = { ground, near: Math.max(1.2, f.dist * 0.12), far: f.dist * 0.96, step: STEP, deep: play.shape.deep, side: SIDE };
  }

  const view: View = {
    scene: play.scene,
    camera,
    update(t, dt) {
      reframe();
      play.update(t, dt);
      rig.apply(camera);
      // A show or a shake has the camera off its home: the letters at rest go with it.
      camera.updateMatrixWorld();
      letters.carry.multiplyMatrices(camera.matrixWorld, still.matrixWorldInverse);
      if (close(letters.carry)) letters.carry.identity();
      if (lens) mirror.sync(lens, rules);
      letters.update(dt);
      mirror.mark();
    },
    resize(nw, nh) {
      w = nw;
      h = nh;
      framed = '';
      reframe();
      rig.apply(camera);
    },
    setShadows: (on) => play.setShadows?.(on),
    dispose() {
      letters.dispose();
      play.dispose();
    },
  };

  root.dataset.gf3d = 'on';
  root.style.setProperty('--gf3d-ink', play.shape.ink ?? '#112233');
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  const redraw = () => letters.redraw();
  fonts?.addEventListener?.('loadingdone', redraw);
  const off = mount(el, view);

  const handle: Play<S> = {
    scene: play,
    letters,
    camera,
    fly: (tile, to) => mirror.fly(tile, to),
    release: () => letters.release(),
    measure() {
      const box = el.getBoundingClientRect();
      const buttons = mirror.buttons();
      return letters.faces(new Lens(camera, w, h)).map((f) => {
        const b = buttons.get(f.key)?.getBoundingClientRect();
        return { ...f, x: f.x + box.left, y: f.y + box.top, button: b ? { x: b.left, y: b.top, w: b.width, h: b.height } : null };
      });
    },
    shown() {
      const box = el.getBoundingClientRect();
      camera.updateMatrixWorld();
      const corner = new T.Vector3();
      return (play.shown?.() ?? []).map(({ name, box: b }) => {
        const xs: number[] = [];
        const ys: number[] = [];
        for (let i = 0; i < 8; i++) {
          corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
          xs.push(((corner.x + 1) / 2) * w + box.left);
          ys.push(((1 - corner.y) / 2) * h + box.top);
        }
        const x = Math.min(...xs);
        const y = Math.min(...ys);
        return { name, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
      });
    },
    unmount() {
      fonts?.removeEventListener?.('loadingdone', redraw);
      mirror.clear();
      delete root.dataset.gf3d;
      root.style.removeProperty('--gf3d-ink');
      if (hooks.__letters3d === handle) delete hooks.__letters3d;
      off();
    },
  };
  // For the checks that measure the letters from a script (scripts/check-letters.ts).
  const hooks = window as unknown as { __letters3d?: Play };
  hooks.__letters3d = handle;
  return handle;
}
