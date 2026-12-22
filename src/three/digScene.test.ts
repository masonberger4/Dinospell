// @vitest-environment happy-dom
// Source: piece 7 of the approved 3D makeover plan (Fossil dig in 3D): a 3D dig pit and rock
// wall in one of several places; bones lock into the skeleton with dust as the show; every
// show ends within about three seconds, a tap skips it, and a skipped show still leaves the
// game as the full one would. Each scene should cost about what the Dino Battle arena does.
import * as T from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BONES, FOSSILS } from '../battle/dig';
import { CamRig, SHOW_CAP_S } from './director';
import { digParts, digScene, type DigScene } from './digScene';
import { SHEET, fossil3d } from './fossil3d';
import { PLACES, type PlaceId } from './places';
import type { PlayKit } from './playHost';

/** A stand-in for the 2D canvas the soft shadows are drawn with: every call does nothing. */
const pen: unknown = new Proxy(() => pen, { get: () => pen, set: () => true, apply: () => pen });

let root: HTMLDivElement;
let scene: DigScene;
let calm = false;
let t = 0;
/** Run the scene for `s` seconds, a frame at a time. */
const run = (s: number, on = scene) => {
  for (let i = 0; i < Math.round(s * 60); i++) on.update((t += 1 / 60), 1 / 60);
};
const named = (name: string) => scene.shown!().find((x) => x.name === name);
const aim = () => scene.target().getWorldPosition(new T.Vector3());

function make(o: { place?: PlaceId; fossil?: string; bones?: number } = {}): DigScene {
  const kit: PlayKit = { camera: new T.PerspectiveCamera(30, 1.4, 0.1, 200), rig: new CamRig(), calm: () => calm, root };
  kit.camera.position.set(0, 4, 12);
  return digScene(o)(kit);
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never);
  root = document.createElement('div');
  document.body.append(root);
  calm = false;
  t = 0;
  scene = make();
});
afterEach(() => {
  scene.dispose();
  root.remove();
  vi.restoreAllMocks();
});

describe('the 3D skeletons', () => {
  it('has every museum skeleton, light enough for a tablet, with only its front modelled', () => {
    for (const f of FOSSILS) {
      const s = fossil3d(f.id);
      expect(s.pieces, f.id).toHaveLength(BONES);
      expect(s.whole.index!.count / 3, f.id).toBeLessThanOrEqual(1500);
      expect(s.hollows.index!.count / 3, f.id).toBeLessThanOrEqual(700);
      s.whole.computeBoundingBox();
      const box = s.whole.boundingBox!;
      // It stands out of the wall, never into it, and stays on its sheet.
      expect(box.min.z, f.id).toBeGreaterThanOrEqual(0);
      expect(box.max.z, f.id).toBeLessThan(12);
      expect(box.min.x, f.id).toBeGreaterThanOrEqual(-SHEET[0] / 2 - 8);
      expect(box.max.x, f.id).toBeLessThanOrEqual(SHEET[0] / 2 + 8);
      expect(box.max.y - box.min.y, f.id).toBeLessThanOrEqual(SHEET[1]);
      // Drawing a few more corners shows a few more pieces, tail first.
      expect([...s.ends].sort((a, b) => a - b), f.id).toEqual(s.ends);
      expect(s.ends[BONES - 1], f.id).toBe(s.whole.index!.count);
      expect(s.hollowEnds[BONES - 1], f.id).toBe(s.hollows.index!.count);
      s.dispose();
    }
  });

  it('faces every bone out of the wall', () => {
    const s = fossil3d('triceratops');
    const n = s.whole.attributes.normal;
    let back = 0;
    for (let i = 0; i < n.count; i++) if (n.getZ(i) < -0.01) back++;
    expect(back).toBe(0);
    s.dispose();
  });

  it('gives each piece its own shape around its own middle, tail on the left and skull on the right', () => {
    for (const f of FOSSILS) {
      const s = fossil3d(f.id);
      for (const p of s.pieces) {
        // Every skeleton has something to show for every one of its ten pieces.
        expect(p.empty, f.id).toBe(false);
        p.geometry.computeBoundingBox();
        const mid = p.geometry.boundingBox!.getCenter(new T.Vector3());
        expect(Math.abs(mid.x), f.id).toBeLessThan(0.01);
        expect(Math.abs(mid.y), f.id).toBeLessThan(0.01);
      }
      expect(s.pieces[0].at.x, f.id).toBeLessThan(s.pieces[9].at.x);
      s.dispose();
    }
  });
});

describe('the dig scene', () => {
  it('shows Bip beside the skeleton in the wall, in any of the places', () => {
    expect(named('Bip')).toBeDefined();
    const wall = named('the skeleton')!.box;
    expect(named('Bip')!.box.max.x).toBeLessThan(wall.max.x);
    for (const place of PLACES) {
      const s = make({ place });
      run(0.1, s);
      expect(s.look().fossil).toBe('trex');
      s.dispose();
    }
  });

  it('costs little of its own: the wall and the pit together are a few hundred triangles', () => {
    const { wall, pit } = digParts();
    const triangles = (g: T.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
    expect(triangles(wall) + triangles(pit)).toBeLessThan(900);
    wall.dispose();
    pit.dispose();
  });

  it('starts a dig with the bones it already has, and aims the next block at the next piece', () => {
    scene.setFossil('stegosaurus', 0);
    const first = aim();
    scene.setFossil('stegosaurus', 6);
    expect(scene.look()).toMatchObject({ fossil: 'stegosaurus', bones: 6, locking: 0, out: 0 });
    // The pieces run from the tail on the left to the skull on the right.
    expect(aim().x).toBeGreaterThan(first.x);
    const wall = named('the skeleton')!.box;
    expect(aim().x).toBeGreaterThan(wall.min.x);
    expect(aim().x).toBeLessThan(wall.max.x);
    expect(scene.target().userData.size).toBeGreaterThan(0.4);
  });

  it('locks new bones into the wall as a show that ends under the cap', async () => {
    let ended = '';
    void scene.setBones(3).then((how) => (ended = how));
    run(0.3);
    // On their way in: not yet part of the wall.
    expect(scene.look()).toMatchObject({ bones: 0, locking: 3 });
    run(SHOW_CAP_S);
    await Promise.resolve();
    expect(ended).toBe('played');
    expect(scene.look()).toMatchObject({ bones: 3, locking: 0 });
  });

  it('keeps the show short however many bones come at once', async () => {
    let ended = '';
    void scene.setBones(BONES).then((how) => (ended = how));
    run(SHOW_CAP_S - 0.1);
    await Promise.resolve();
    expect(ended).toBe('played');
    expect(scene.look()).toMatchObject({ bones: BONES, locking: 0 });
  });

  it('leaves the same wall when the show is skipped by a tap, or cut short by the next bones', async () => {
    let ended = '';
    void scene.setBones(2).then((how) => (ended = how));
    run(0.5);
    root.dispatchEvent(new Event('pointerup'));
    await Promise.resolve();
    expect(ended).toBe('skipped');
    expect(scene.look()).toMatchObject({ bones: 2, locking: 0 });
    void scene.setBones(4).then((how) => (ended = how));
    run(0.2);
    void scene.setBones(5);
    await Promise.resolve();
    expect(ended).toBe('closed');
    run(SHOW_CAP_S);
    expect(scene.look()).toMatchObject({ bones: 5, locking: 0 });
  });

  it('plays a calmer, shorter show when the device asks for less motion', async () => {
    calm = true;
    let ended = '';
    void scene.setBones(2).then((how) => (ended = how));
    run(1.2);
    await Promise.resolve();
    expect(ended).toBe('played');
    expect(scene.look()).toMatchObject({ bones: 2, locking: 0 });
  });

  it('takes a thump on the wall and a super move\'s shine without changing the bones', () => {
    scene.setFossil('trex', 4);
    scene.thump();
    scene.thump({ super: true });
    scene.setShine(true);
    run(0.5);
    expect(scene.look()).toMatchObject({ bones: 4, shine: true });
    scene.setShine(false);
    expect(scene.look().shine).toBe(false);
  });

  it('brings the finished skeleton out of the wall, hopping, and in gold when it is a golden one', async () => {
    scene.setFossil('trex', BONES);
    let ended = '';
    void scene.celebrate(true).then((how) => (ended = how));
    run(1.1);
    expect(scene.look().hop).toBeGreaterThan(0);
    run(SHOW_CAP_S);
    await Promise.resolve();
    expect(ended).toBe('played');
    const end = scene.look();
    expect(end).toMatchObject({ bones: BONES, gold: true, hop: 0 });
    expect(end.out).toBeCloseTo(1, 5);
  });

  it('can show the ending with no show, and a plain skeleton stays bone', () => {
    scene.setFossil('spinosaurus', 7);
    scene.finished(false);
    run(0.2);
    expect(scene.look()).toMatchObject({ fossil: 'spinosaurus', bones: BONES, gold: false, out: 1 });
    // A new dig puts everything back.
    scene.setFossil('trex', 0);
    expect(scene.look()).toMatchObject({ fossil: 'trex', bones: 0, gold: false, out: 0 });
  });
});
