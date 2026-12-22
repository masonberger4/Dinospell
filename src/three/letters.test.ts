// @vitest-environment happy-dom
import * as T from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { LOOK } from './look';
import { ARRIVE_S, FLY_S, LEAVE_S, LetterSet, SHAKE_S, letterMaterial, type LetterSpec } from './letters';
import { LETTER_SHAPES, eggShape } from './letterShapes';
import { Lens, frameCamera, seatFor, type Rect, type SeatRules } from './seats';

// Source: piece 2 of the approved 3D makeover plan. A letter object holds one, two or three
// letters, faces the viewer, is still while it is an answer, and is at least as big on screen
// as its flat tile. A tapped letter flies from its place to a target in the scene. No WebGL
// here: the set is driven by hand and read back.

const W = 366;
const H = 560;
const cam = new T.PerspectiveCamera(30, 1, 0.1, 200);
const framed = frameCamera(cam, { at: new T.Vector3(0, 1.5, 0), fit: [8.4, 4.1] }, W, H, { x: 0, y: 0, w: W, h: 275 });
const lens = new Lens(cam, W, H);
const rules: SeatRules = { ground: 0, near: 1.3, far: framed.dist * 0.96, step: 0.3, deep: 0.5, side: 0.16 };
const FONT = { family: 'sans-serif', weight: '700', px: 60, spacing: 0 };
const FACES: Rect[] = [
  { x: 88, y: 318, w: 98, h: 96 },
  { x: 200, y: 318, w: 77, h: 96 },
  { x: 290, y: 436, w: 150, h: 96 },
];
const spec = (i: number, label: string, more: Partial<LetterSpec> = {}): LetterSpec => ({
  label,
  seat: seatFor(lens, FACES[i], rules),
  face: { w: FACES[i].w, h: FACES[i].h },
  font: FONT,
  ...more,
});

let set: LetterSet;
let calm = false;
function make(cap = 16): LetterSet {
  calm = false;
  set = new LetterSet(new T.Scene(), eggShape(), { cap, calm: () => calm });
  return set;
}
/** Run the set for `s` seconds in small frames. */
function run(s: number): void {
  for (let t = 0; t < s - 1e-9; t += 1 / 60) set.update(1 / 60);
}
const face = (key: string) => set.faces(lens).find((f) => f.key === key)!;
/** What the picture draws for each letter: how far forward, and how solid. */
const drawn = (i: number) => {
  const mesh = set.group.children.find((c): c is T.InstancedMesh => c instanceof T.InstancedMesh && c.renderOrder === 32)!;
  const a = mesh.geometry.getAttribute('aLetter');
  return { front: a.getX(i), solid: a.getY(i), count: mesh.count };
};

afterEach(() => {
  set?.dispose();
  LOOK.paceX = 1;
});

describe('a letter at rest', () => {
  it('holds one, two or three letters, each exactly over its button box', () => {
    make();
    set.put('a', spec(1, 'm'));
    set.put('b', spec(0, 'sh'));
    set.put('c', spec(2, 'ing'));
    run(ARRIVE_S + 0.1);
    expect(set.count).toBe(3);
    for (const [key, i, label] of [['a', 1, 'm'], ['b', 0, 'sh'], ['c', 2, 'ing']] as const) {
      const f = face(key);
      expect(f.label).toBe(label);
      expect(f.mode).toBe('seat');
      expect(f.x).toBeCloseTo(FACES[i].x, 3);
      expect(f.y).toBeCloseTo(FACES[i].y, 3);
      expect(f.w).toBeCloseTo(FACES[i].w, 3);
      expect(f.h).toBeCloseTo(FACES[i].h, 3);
      expect(f.skew).toBeLessThan(0.001);
    }
  });

  it('is still: nothing about it changes from one frame to the next', () => {
    make();
    set.put('a', spec(0, 'sh'));
    run(ARRIVE_S + 0.1);
    const before = face('a');
    run(1.3);
    expect(face('a')).toEqual(before);
  });

  it('is drawn in front of everything else in the scene, and solid', () => {
    make();
    set.put('a', spec(0, 'a'));
    run(ARRIVE_S + 0.1);
    expect(drawn(0)).toMatchObject({ front: 1, solid: 1, count: 1 });
  });

  it('shows the button own text at rest, and paints its letters only while it moves', () => {
    make();
    set.put('a', spec(0, 'a'));
    set.update(1 / 60);
    expect(set.painted('a')).toBe(true);
    run(ARRIVE_S + 0.1);
    expect(set.painted('a')).toBe(false);
    set.paintAll = true;
    set.update(1 / 60);
    expect(set.painted('a')).toBe(true);
    // Painted on request, and still at rest.
    expect(face('a').still).toBe(true);
  });

  it('says when it is still: not while it arrives or shakes', () => {
    make();
    set.put('a', spec(0, 'a'));
    set.update(1 / 60);
    expect(face('a').still).toBe(false);
    run(ARRIVE_S + 0.1);
    expect(face('a').still).toBe(true);
    set.shake('a');
    set.update(1 / 60);
    expect(face('a').still).toBe(false);
    run(SHAKE_S + 0.1);
    expect(face('a').still).toBe(true);
  });

  it('never runs backwards: a frame stamped before the last one changes nothing', () => {
    make();
    set.put('a', spec(0, 'a'));
    set.update(-1.3);
    run(ARRIVE_S + 0.1);
    expect(face('a').still).toBe(true);
    expect(face('a').w).toBeCloseTo(FACES[0].w, 3);
  });

  it('moves with its button when the layout changes', () => {
    make();
    set.put('a', spec(0, 'a'));
    run(ARRIVE_S + 0.1);
    set.put('a', spec(1, 'a'));
    set.update(1 / 60);
    expect(face('a').x).toBeCloseTo(FACES[1].x, 3);
    expect(face('a').w).toBeCloseTo(FACES[1].w, 3);
  });

  it('shakes on a wrong tap, then is still and square again', () => {
    make();
    set.put('a', spec(0, 'a'));
    run(ARRIVE_S + 0.1);
    set.shake('a');
    run(SHAKE_S * 0.3);
    expect(face('a').skew).toBeGreaterThan(1);
    expect(set.painted('a')).toBe(true);
    run(SHAKE_S);
    expect(face('a').skew).toBeLessThan(0.001);
    expect(set.painted('a')).toBe(false);
  });

  it('fades when it has been tried, as the flat tile does', () => {
    make();
    set.put('a', spec(0, 'a'));
    run(ARRIVE_S + 0.1);
    set.put('a', spec(0, 'a', { faded: true }));
    run(1);
    expect(drawn(0).solid).toBeCloseTo(0.2, 2);
    // Its box has not moved or shrunk.
    expect(face('a').w).toBeCloseTo(FACES[0].w, 3);
  });

  it('glows for the hint without moving', () => {
    make();
    set.put('a', spec(0, 'a'));
    run(ARRIVE_S + 0.1);
    const before = face('a');
    const calls = set.cost().calls;
    set.put('a', spec(0, 'a', { glow: true }));
    run(0.5);
    expect(face('a')).toEqual(before);
    // The glow is one more card in the same draw call as the shadows.
    expect(set.cost().calls).toBe(calls);
    expect(set.cost().triangles).toBeGreaterThan(0);
  });

  it('shrinks away when its button goes', () => {
    make();
    set.put('a', spec(0, 'a'));
    run(ARRIVE_S + 0.1);
    set.drop('a');
    expect(set.mode('a')).toBe('leave');
    run(LEAVE_S + 0.05);
    expect(set.has('a')).toBe(false);
  });

  it('stays on its button while a show moves the camera', () => {
    make();
    set.put('a', spec(0, 'sh'));
    run(ARRIVE_S + 0.1);
    // The camera pushes in and swings: the letter is carried with it.
    const moved = cam.clone();
    moved.position.set(1.2, 2.4, 6);
    moved.lookAt(0.5, 1.4, 0);
    moved.updateMatrixWorld();
    set.carry.multiplyMatrices(moved.matrixWorld, cam.matrixWorldInverse);
    set.update(1 / 60);
    const f = set.faces(new Lens(moved, W, H)).find((x) => x.key === 'a')!;
    expect(f.x).toBeCloseTo(FACES[0].x, 2);
    expect(f.y).toBeCloseTo(FACES[0].y, 2);
    expect(f.w).toBeCloseTo(FACES[0].w, 2);
    expect(f.skew).toBeLessThan(0.01);
  });

  it('holds no more than its cap', () => {
    make(2);
    expect(set.put('a', spec(0, 'a'))).toBe(true);
    expect(set.put('b', spec(1, 'b'))).toBe(true);
    expect(set.put('c', spec(2, 'c'))).toBe(false);
    expect(set.count).toBe(2);
  });

  it('costs the same few draw calls however many letters there are', () => {
    make();
    for (let i = 0; i < 8; i++) set.put(`k${i}`, spec(i % 3, 'a'));
    set.paintAll = true;
    run(0.2);
    // Bodies, shadows and the painted letters. (No sheet to paint from here, so two.)
    expect(set.cost().calls).toBeLessThanOrEqual(4);
    expect(set.cost().triangles).toBeLessThan(8 * 320);
  });
});

describe('a calm letter (reduced motion)', () => {
  it('fades in and blinks instead of growing and shaking', () => {
    make();
    calm = true;
    set.put('a', spec(0, 'a'));
    set.update(ARRIVE_S / 2);
    expect(face('a').w).toBeCloseTo(FACES[0].w, 3);
    expect(drawn(0).solid).toBeLessThan(1);
    run(ARRIVE_S);
    set.shake('a');
    run(SHAKE_S * 0.3);
    expect(face('a').skew).toBeLessThan(0.001);
  });
});

describe('a flying letter', () => {
  it('flies from its place to a target in the scene and lands there', async () => {
    make();
    set.put('a', spec(0, 'sh'));
    run(ARRIVE_S + 0.1);
    const at = new T.Vector3(1, 1.2, 0);
    let landed = false;
    const flight = set.fly('a', { at, size: 0.8 }).then(() => (landed = true));
    expect(set.mode('a')).toBe('fly');
    run(FLY_S / 2);
    await Promise.resolve();
    expect(landed).toBe(false);
    expect(set.painted('a')).toBe(true);
    // Half way it is between the two, above the straight line, and on its way to its true depth.
    const mid = face('a');
    expect(mid.y).toBeLessThan(FACES[0].y);
    expect(drawn(0).front).toBeGreaterThan(0);
    expect(drawn(0).front).toBeLessThan(1);
    run(FLY_S / 2 + 0.05);
    await flight;
    expect(landed).toBe(true);
    // It is gone on landing unless asked to stay.
    expect(set.has('a')).toBe(false);
  });

  it('can stay where it landed, moving with the thing it landed on', async () => {
    make();
    set.put('a', spec(0, 'sh'));
    run(ARRIVE_S + 0.1);
    const car = new T.Object3D();
    car.position.set(1, 0.9, 0);
    const flight = set.fly('a', { object: car, size: 0.8, keep: true });
    run(FLY_S + 0.5);
    await flight;
    expect(set.mode('a')).toBe('dock');
    const there = lens.toScreen(car.position);
    const f = face('a');
    // (The thing faces straight ahead, not the tilted camera, so its picture is a hair off square.)
    expect(Math.abs(f.x + f.w / 2 - there.x)).toBeLessThan(0.5);
    expect(Math.abs(f.y + f.h / 2 - there.y)).toBeLessThan(0.5);
    // Its face is the size asked for, with the tile's own shape, in its true place in the scene.
    expect(Math.abs(f.h - 0.8 / (lens.perPx * there.depth))).toBeLessThan(1);
    expect(f.w / f.h).toBeCloseTo(FACES[0].w / FACES[0].h, 1);
    expect(drawn(0).front).toBe(0);
    // The train pulls away and its letter goes with it.
    car.position.x = 3;
    set.update(1 / 60);
    expect(Math.abs(face('a').x + face('a').w / 2 - lens.toScreen(car.position).x)).toBeLessThan(0.5);
    // A button can no longer claim it.
    expect(set.put('a', spec(0, 'sh'))).toBe(false);
    set.release();
    expect(set.has('a')).toBe(false);
  });

  it('never keeps a game waiting: no such letter, or a scene that is closed', async () => {
    make();
    await set.fly('nobody', { at: new T.Vector3() });
    set.put('a', spec(0, 'a'));
    run(ARRIVE_S + 0.1);
    const flight = set.fly('a', { at: new T.Vector3(0, 1, 0) });
    set.dispose();
    await flight;
  });

  it('flies straight and quicker when motion is reduced', async () => {
    make();
    set.put('a', spec(0, 'a'));
    run(ARRIVE_S + 0.1);
    calm = true;
    const from = face('a');
    const to = new T.Vector3(0, 0.2, 3);
    const flight = set.fly('a', { at: to, keep: true });
    run((FLY_S * 0.6) / 2);
    const mid = face('a');
    const end = lens.toScreen(to);
    // On the straight line between the two, give or take the view's own bend.
    expect(mid.skew).toBeLessThan(0.001);
    expect(mid.y + mid.h / 2).toBeGreaterThan(Math.min(from.y + from.h / 2, end.y) - 1);
    run((FLY_S * 0.6) / 2 + 0.05);
    await flight;
    expect(set.mode('a')).toBe('dock');
  });

  it('follows the pace setting', async () => {
    make();
    LOOK.paceX = 2;
    set.put('a', spec(0, 'a'));
    run(ARRIVE_S);
    const flight = set.fly('a', { at: new T.Vector3(0, 1, 0), keep: true });
    run(FLY_S / 2 + 0.05);
    await flight;
    expect(set.mode('a')).toBe('dock');
  });
});

describe('letterMaterial', () => {
  it('adds the forward draw and the fade to a material of three.js own', () => {
    const m = letterMaterial(new T.MeshToonMaterial());
    const shader = { vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}', fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n}' };
    m.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain('attribute vec2 aLetter;');
    expect(shader.vertexShader).toContain('gl_Position.z = mix(');
    expect(shader.fragmentShader).toContain('diffuseColor.a *= vLetterAlpha;');
    expect(m.transparent).toBe(true);
    expect(shader.vertexShader).not.toContain('gl_Position.z -=');
    expect(m.customProgramCacheKey()).toBe('letter0');
  });

  it('draws a lifted material a little nearer, and compiles it apart from the others', () => {
    const m = letterMaterial(new T.MeshBasicMaterial(), 0.0002);
    const shader = { vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}', fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n}' };
    m.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain('gl_Position.z -= 0.000200 * gl_Position.w;');
    expect(m.customProgramCacheKey()).not.toBe(letterMaterial(new T.MeshBasicMaterial()).customProgramCacheKey());
  });
});

describe('the ready-made bodies', () => {
  it.each(Object.keys(LETTER_SHAPES) as (keyof typeof LETTER_SHAPES)[])('%s fits its tile: one unit wide and tall, its face at the front', (name) => {
    const shape = LETTER_SHAPES[name]();
    const g = shape.geometry;
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.min.x).toBeGreaterThanOrEqual(-0.5001);
    expect(b.max.x).toBeLessThanOrEqual(0.5001);
    expect(b.min.y).toBeGreaterThanOrEqual(-0.5001);
    expect(b.max.y).toBeLessThanOrEqual(0.5001);
    // As wide and as tall as the button, so the body is never smaller than the flat tile.
    expect(b.max.x - b.min.x).toBeGreaterThan(0.98);
    expect(b.max.y - b.min.y).toBeGreaterThan(0.98);
    expect(b.max.z).toBeCloseTo(0, 3);
    expect(b.min.z).toBeGreaterThanOrEqual(-1.0001);
    // Shaded by its own colors, and light enough for eight on a tablet.
    expect(g.getAttribute('color')).toBeTruthy();
    const triangles = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    expect(triangles).toBeLessThanOrEqual(300);
    expect(shape.deep).toBeGreaterThan(0.2);
    expect(shape.deep).toBeLessThan(1);
    g.dispose();
    shape.material.dispose();
  });
});
