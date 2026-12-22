import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { Lens, faceOnScreen, frameCamera, seatFor, type Framing, type Rect, type SeatRules } from './seats';

// Source: piece 2 of the approved 3D makeover plan. A letter object must face the viewer, hold
// still and be at least as big on screen as today's flat tile; an invisible button sits over
// each one. Here the button's box is the measure: the seat worked out for a box must show as
// exactly that box, upright and sideways.

const FRAMING: Framing = { at: new T.Vector3(0, 1.5, 0), fit: [8.4, 4.1] };

/** A phone upright: the scene on top, the answers below. And on its side: the scene on the left. */
const UPRIGHT = { w: 366, h: 560, part: { x: 0, y: 0, w: 366, h: 275 } };
const SIDEWAYS = { w: 796, h: 262, part: { x: 0, y: 36, w: 430, h: 226 } };

function view(v: { w: number; h: number; part: Rect }, f = FRAMING) {
  const cam = new T.PerspectiveCamera(30, 1, 0.1, 200);
  const framed = frameCamera(cam, f, v.w, v.h, v.part);
  const lens = new Lens(cam, v.w, v.h);
  const rules: SeatRules = { ground: 0, near: Math.max(1.2, framed.dist * 0.12), far: framed.dist * 0.96, step: 0.3, deep: 0.5, side: 0.16 };
  return { cam, framed, lens, rules };
}

describe('frameCamera', () => {
  it.each([
    ['upright', UPRIGHT],
    ['sideways', SIDEWAYS],
  ])('shows the action in the scene part of the screen, %s', (_name, v) => {
    const { lens } = view(v);
    const mid = lens.toScreen(FRAMING.at);
    expect(mid.x).toBeCloseTo(v.part.x + v.part.w / 2, 3);
    expect(mid.y).toBeCloseTo(v.part.y + v.part.h / 2, 3);
    // The whole width and height asked for are inside the part.
    for (const [dx, dy] of [
      [-4.2, 0],
      [4.2, 0],
      [0, 2.05],
      [0, -2.05],
    ]) {
      const p = lens.toScreen(new T.Vector3(dx, 1.5 + dy, 0));
      expect(p.x).toBeGreaterThanOrEqual(v.part.x - 0.5);
      expect(p.x).toBeLessThanOrEqual(v.part.x + v.part.w + 0.5);
      expect(p.y).toBeGreaterThanOrEqual(v.part.y - 0.5);
      expect(p.y).toBeLessThanOrEqual(v.part.y + v.part.h + 0.5);
    }
  });

  it('fills the part as far as its shape allows: one side of the action touches an edge', () => {
    const up = view(UPRIGHT).lens;
    expect(up.toScreen(new T.Vector3(-4.2, 1.5, 0)).x).toBeCloseTo(0, 0);
    const side = view(SIDEWAYS).lens;
    // Sideways the part is wide, so the height is what fits. The camera looks a little down, so the top is the near edge.
    expect(side.toScreen(new T.Vector3(0, 1.5 + 2.05, 0)).y).toBeLessThan(SIDEWAYS.part.y + 12);
  });

  it('keeps upright things upright all the way to the edge of the picture', () => {
    for (const v of [UPRIGHT, SIDEWAYS]) {
      const { lens } = view(v);
      for (const x of [-6, 0, 7]) {
        const foot = lens.toScreen(new T.Vector3(x, 0, 2));
        const head = lens.toScreen(new T.Vector3(x, 3, 2 - 3 * 0.19));
        // A pole leaning back with the camera's own tilt shows as a true upright line.
        expect(head.x).toBeCloseTo(foot.x, 3);
      }
    }
  });

  it('turns pixels into places and back', () => {
    const { lens } = view(UPRIGHT);
    const p = lens.at(120, 400, 5, new T.Vector3());
    const back = lens.toScreen(p);
    expect(back.x).toBeCloseTo(120, 4);
    expect(back.y).toBeCloseTo(400, 4);
    expect(back.depth).toBeCloseTo(5, 6);
  });
});

/** Two rows of three tiles in the answers' part, as the frame lays them out. */
const rows = (left: number, top: number, w: number, h: number, gapX: number, gapY: number): Rect[] =>
  [0, 1].flatMap((row) => [0, 1, 2].map((col) => ({ x: left + col * (w + gapX), y: top + row * (h + gapY), w, h })));

const TILES = {
  upright: rows(88, 318, 77, 96, 14, 22),
  sideways: rows(487, 20, 78, 97, 10, 18),
};

describe('seatFor', () => {
  it.each([
    ['upright', UPRIGHT, TILES.upright],
    ['sideways', SIDEWAYS, TILES.sideways],
  ])('a seat shows as exactly its button box, %s', (_name, v, tiles) => {
    const { lens, rules } = view(v);
    for (const face of tiles) {
      const s = seatFor(lens, face, rules);
      const on = faceOnScreen(lens, s.pos, s.quat, s.w, s.h);
      expect(on.x).toBeCloseTo(face.x, 3);
      expect(on.y).toBeCloseTo(face.y, 3);
      expect(on.w).toBeCloseTo(face.w, 3);
      expect(on.h).toBeCloseTo(face.h, 3);
      // Square on to the viewer: its corners make a true upright box.
      expect(on.skew).toBeLessThan(0.001);
    }
  });

  it('a wide tile for a letter team keeps its width', () => {
    const { lens, rules } = view(UPRIGHT);
    const face = { x: 60, y: 420, w: 150, h: 96 };
    const s = seatFor(lens, face, rules);
    expect(s.w / s.h).toBeCloseTo(150 / 96, 6);
  });

  it('upright, every letter stands on the ground in front of the action', () => {
    const { lens, rules, framed } = view(UPRIGHT);
    for (const face of TILES.upright) {
      const s = seatFor(lens, face, rules);
      expect(s.lift).toBe(0);
      expect(s.foot.y).toBeCloseTo(0, 6);
      expect(s.depth).toBeLessThan(framed.dist);
      expect(s.depth).toBeGreaterThanOrEqual(rules.near);
    }
    // The lower row is the nearer one.
    expect(seatFor(lens, TILES.upright[3], rules).depth).toBeLessThan(seatFor(lens, TILES.upright[0], rules).depth);
  });

  it('sideways, the bottom row stands on the ground and the top row is lifted behind it', () => {
    const { lens, rules } = view(SIDEWAYS);
    const top = seatFor(lens, TILES.sideways[0], rules);
    const bottom = seatFor(lens, TILES.sideways[3], rules);
    expect(bottom.lift).toBe(0);
    expect(top.lift).toBeGreaterThan(bottom.h * 0.5);
    expect(top.depth).toBeGreaterThan(bottom.depth);
  });

  it('lifted rows step back as they go up, so no stand runs through the letter below', () => {
    const { lens, rules } = view(SIDEWAYS);
    const low = seatFor(lens, { x: 500, y: 100, w: 78, h: 60 }, rules);
    const high = seatFor(lens, { x: 500, y: 20, w: 78, h: 60 }, rules);
    expect(low.lift).toBeGreaterThan(0);
    expect(high.lift).toBeGreaterThan(low.lift);
    expect(high.depth).toBeGreaterThan(low.depth + 0.1);
  });

  it('a body far from where the camera looks is thinned, so little of its top shows', () => {
    const { lens, rules } = view(UPRIGHT);
    const face = TILES.upright[4];
    const s = seatFor(lens, face, rules);
    expect(s.deep).toBeLessThanOrEqual(rules.deep * s.h);
    // Where the back of its top edge shows: no more than a sliver above the face.
    const back = new T.Vector3(0, s.h / 2, -s.deep).applyQuaternion(s.quat).add(s.pos);
    const sliver = face.y - lens.toScreen(back).y;
    expect(sliver).toBeGreaterThan(0);
    expect(sliver).toBeLessThanOrEqual(rules.side * face.h + 0.5);
  });

  it('a body near where the camera looks keeps its full depth', () => {
    const { lens, rules } = view({ w: 400, h: 400, part: { x: 0, y: 0, w: 400, h: 400 } });
    expect(lens.cx).toBeCloseTo(200, 3);
    expect(lens.cy).toBeCloseTo(200, 3);
    const s = seatFor(lens, { x: 180, y: 210, w: 40, h: 40 }, rules);
    expect(s.deep).toBeCloseTo(rules.deep * s.h, 6);
  });
});
