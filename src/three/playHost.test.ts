// @vitest-environment happy-dom
import * as T from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARRIVE_S, FLY_S, LetterSet } from './letters';
import { eggShape } from './letterShapes';
import { TileMirror, mountPlay, type PlayScene } from './playHost';
import { Lens, frameCamera, type Rect, type SeatRules } from './seats';

// Source: piece 2 of the approved 3D makeover plan. Real buttons stay underneath for taps, the
// keyboard and the tests, with a letter object over each one. This test's browser has no
// layout, so each button is given a box by hand.

const W = 366;
const H = 560;
const cam = new T.PerspectiveCamera(30, 1, 0.1, 200);
const framed = frameCamera(cam, { at: new T.Vector3(0, 1.5, 0), fit: [8.4, 4.1] }, W, H, { x: 0, y: 0, w: W, h: 275 });
const lens = new Lens(cam, W, H);
const rules: SeatRules = { ground: 0, near: 1.3, far: framed.dist * 0.96, step: 0.3, deep: 0.5, side: 0.16 };

/** The picture starts 10 px in and 50 px down the page. */
const PAGE = { x: 10, y: 50 };
const boxed = (el: Element, r: Rect) => {
  el.getBoundingClientRect = () => ({ left: r.x, top: r.y, width: r.w, height: r.h, right: r.x + r.w, bottom: r.y + r.h, x: r.x, y: r.y, toJSON: () => r }) as DOMRect;
};

let frame: HTMLDivElement;
let host: HTMLDivElement;
let tray: HTMLDivElement;
let set: LetterSet;
let mirror: TileMirror;

function tile(label: string, at: Rect, cls = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = `tile ${cls}`;
  b.textContent = label;
  boxed(b, { ...at, x: at.x + PAGE.x, y: at.y + PAGE.y });
  tray.append(b);
  return b;
}
/** A frame of the game: read the buttons, move the letters, mark the buttons. */
function frames(s: number): void {
  for (let t = 0; t < s - 1e-9; t += 1 / 60) {
    mirror.sync(lens, rules);
    set.update(1 / 60);
    mirror.mark();
  }
}
const face = (label: string) => set.faces(lens).find((f) => f.label === label);

beforeEach(() => {
  document.body.innerHTML = '<div class="game-frame"><div class="gf-stage3d"></div><div class="gf-scene"></div><div class="gf-answers"><button class="replay">again</button><div class="choices"></div></div></div>';
  frame = document.querySelector('.game-frame')!;
  host = document.querySelector('.gf-stage3d')!;
  tray = document.querySelector('.choices')!;
  boxed(host, { x: PAGE.x, y: PAGE.y, w: W, h: H });
  set = new LetterSet(new T.Scene(), eggShape());
  mirror = new TileMirror(frame, host, set);
});
afterEach(() => {
  set.dispose();
  document.body.innerHTML = '';
});

describe('TileMirror', () => {
  it('gives every answer button a letter exactly where the button is, and nothing else one', () => {
    const sh = tile('sh', { x: 88, y: 318, w: 98, h: 96 });
    tile('m', { x: 200, y: 318, w: 77, h: 96 });
    tile('ing', { x: 60, y: 436, w: 150, h: 96 });
    frames(ARRIVE_S + 0.1);
    // The speaker button is not an answer.
    expect(set.count).toBe(3);
    const f = face('sh')!;
    expect(f.x).toBeCloseTo(88, 3);
    expect(f.y).toBeCloseTo(318, 3);
    expect(f.w).toBeCloseTo(98, 3);
    expect(f.h).toBeCloseTo(96, 3);
    expect(face('ing')!.w).toBeCloseTo(150, 3);
    // At rest the button shows its own text.
    expect(sh.dataset.l3d).toBe('rest');
  });

  it('marks a button while the picture is drawing its letters', () => {
    const a = tile('a', { x: 88, y: 318, w: 77, h: 96 });
    frames(1 / 60);
    expect(a.dataset.l3d).toBe('move');
    frames(ARRIVE_S + 0.1);
    expect(a.dataset.l3d).toBe('rest');
  });

  it('follows a button that moves: a drag, or a new layout', () => {
    const a = tile('a', { x: 88, y: 318, w: 77, h: 96 });
    frames(ARRIVE_S + 0.1);
    boxed(a, { x: 140 + PAGE.x, y: 250 + PAGE.y, w: 77, h: 96 });
    a.classList.add('dragging');
    frames(1 / 60);
    expect(face('a')!.x).toBeCloseTo(140, 3);
    expect(face('a')!.y).toBeCloseTo(250, 3);
    // While a finger holds it, the picture draws its letters, so text and body move as one.
    expect(a.dataset.l3d).toBe('move');
  });

  it('reads how a tile is from its classes: a wrong tap shakes it once', () => {
    const a = tile('a', { x: 88, y: 318, w: 77, h: 96 });
    frames(ARRIVE_S + 0.1);
    a.classList.add('bounce');
    frames(0.12);
    expect(face('a')!.skew).toBeGreaterThan(1);
    // The class stays for half a second; the shake does not start over.
    frames(0.6);
    expect(face('a')!.skew).toBeLessThan(0.001);
    expect(a.dataset.l3d).toBe('rest');
  });

  it('lets a letter go when its button leaves the page', () => {
    const a = tile('a', { x: 88, y: 318, w: 77, h: 96 });
    frames(ARRIVE_S + 0.1);
    a.remove();
    frames(0.4);
    expect(set.count).toBe(0);
  });

  it('skips a button with no size: one not laid out yet', () => {
    tile('a', { x: 0, y: 0, w: 0, h: 0 });
    frames(0.1);
    expect(set.count).toBe(0);
  });

  it('flies a tapped button letter to its target, by the button or by its data-key', async () => {
    const a = tile('a', { x: 88, y: 318, w: 77, h: 96 });
    const b = tile('b', { x: 200, y: 318, w: 77, h: 96 });
    b.dataset.key = 'crate-7';
    frames(ARRIVE_S + 0.1);
    const spot = new T.Object3D();
    spot.position.set(1, 1, 0);
    const one = mirror.fly(a, { object: spot, size: 0.7, keep: true });
    const two = mirror.fly('crate-7', { at: new T.Vector3(0, 1, 0) });
    // The buttons show nothing from the moment their letters leave.
    expect(a.dataset.l3d).toBe('move');
    expect(b.dataset.l3d).toBe('move');
    frames(FLY_S + 0.4);
    await Promise.all([one, two]);
    // One stayed where it landed, the other is gone; neither button gets a new letter while it is on the page.
    expect(set.count).toBe(1);
    expect(face('a')!.mode).toBe('dock');
    frames(0.2);
    expect(set.count).toBe(1);
    expect(a.dataset.l3d).toBe('move');
  });

  it('paints the letters where the button has its own text, on a whole pixel of the screen', () => {
    // A stand-in for the browser: a type that rises 0.9683 of its size and hangs 0.2415 below
    // the line, in whole pixels, and a screen with two pixels to each pixel of the page.
    const pen = new Proxy({ font: '' } as Record<string, unknown>, {
      get: (o, k) =>
        k === 'measureText'
          ? () => {
              const px = parseFloat(/([\d.]+)px/.exec(String(o.font))?.[1] ?? '0');
              return { fontBoundingBoxAscent: Math.round(px * 0.9683), fontBoundingBoxDescent: Math.round(px * 0.2415), width: px };
            }
          : k in o
            ? o[k as string]
            : () => undefined,
      set: (o, k, v) => ((o[k as string] = v), true),
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never);
    vi.stubGlobal('devicePixelRatio', 2);
    // The page says the text's box starts 14 px down the button and is 99 px tall: the type's
    // rise (79) and hang (20) counted in pixels of the page, not of the screen (79.5 and 20).
    const text = { left: 30, top: 0, width: 80, height: 99 };
    vi.spyOn(document, 'createRange').mockReturnValue({ selectNodeContents: () => undefined, getBoundingClientRect: () => text } as never);
    try {
      const put = vi.spyOn(set, 'put');
      const b = tile('ch', { x: 20, y: 318.3, w: 145, h: 128 });
      b.style.fontSize = '82px';
      text.top = 318.3 + PAGE.y + 14;
      text.left = 20 + PAGE.x + 30;
      mirror.sync(lens, rules);
      // First the line as the page lays it out: 14 + 79 below the button's top, a little left of center.
      expect(put.mock.lastCall![1].font.base).toBeCloseTo(93, 5);
      expect(put.mock.lastCall![1].font.dx).toBeCloseTo(30 + 40 - 72.5, 5);
      // The button has not moved, so its own text will show here: on a whole pixel of the screen.
      mirror.sync(lens, rules);
      const base = put.mock.lastCall![1].font.base!;
      expect(base).toBeCloseTo(93.2, 5);
      expect(((318.3 + PAGE.y + base) * 2) % 1).toBeCloseTo(0, 5);
      // A drag moves the button: nothing is read again until it stops.
      const calls = (document.createRange as unknown as { mock: { calls: unknown[] } }).mock.calls.length;
      boxed(b, { x: 40 + PAGE.x, y: 300 + PAGE.y, w: 145, h: 128 });
      mirror.sync(lens, rules);
      expect((document.createRange as unknown as { mock: { calls: unknown[] } }).mock.calls.length).toBe(calls);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });

  it('settles at once for a button it does not know', async () => {
    await mirror.fly(document.createElement('button'), { at: new T.Vector3() });
    await mirror.fly('no-such-key', { at: new T.Vector3() });
  });
});

describe('mountPlay', () => {
  const scene = (): PlayScene & { gone: boolean } => ({
    scene: new T.Scene(),
    shape: eggShape(),
    frame: () => ({ at: new T.Vector3(0, 1.5, 0), fit: [8, 4] }),
    update() {},
    gone: false,
    dispose() {
      this.gone = true;
    },
  });

  it('marks the frame while 3D is on, hands the game its scene, and cleans up after', () => {
    const play = mountPlay(host, () => scene());
    expect(frame.dataset.gf3d).toBe('on');
    expect(frame.style.getPropertyValue('--gf3d-ink')).toBe('#112233');
    expect(play.scene.gone).toBe(false);
    expect(play.measure()).toEqual([]);
    play.unmount();
    expect(frame.dataset.gf3d).toBeUndefined();
    expect(frame.style.getPropertyValue('--gf3d-ink')).toBe('');
  });

  it('gives the scene the camera, the rig for shows and the frame to listen on', () => {
    let kit: Parameters<Parameters<typeof mountPlay>[1]>[0] | undefined;
    const play = mountPlay(host, (k) => {
      kit = k;
      return scene();
    });
    expect(kit!.camera).toBe(play.camera);
    expect(kit!.root).toBe(frame);
    expect(typeof kit!.calm()).toBe('boolean');
    expect(kit!.rig.atHome).toBe(true);
    play.unmount();
  });
});
