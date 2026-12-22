// @vitest-environment happy-dom
// Source: piece 5 of the approved 3D makeover plan (Egg hatch in 3D): a 3D egg in a nest with
// 3D Bip beside it; a right letter flies to the egg, which rocks and cracks; the show between
// words pops the shell and brings the baby out; every show ends within about three seconds,
// a tap skips it, and a skipped show still leaves the game as the full one would.
import * as T from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BABY_IDS, KINDS } from '../egg/babies';
import { BABY_EYES, babyGeometry } from './babies3d';
import { CamRig, SHOW_CAP_S } from './director';
import { eggScene, type EggScene } from './eggScene';
import type { PlayKit } from './playHost';

/** A stand-in for the 2D canvas the soft shadows are drawn with: every call does nothing. */
const pen: unknown = new Proxy(() => pen, { get: () => pen, set: () => true, apply: () => pen });

let root: HTMLDivElement;
let scene: EggScene;
let calm = false;
let t = 0;
/** Run the scene for `s` seconds, a frame at a time. */
const run = (s: number) => {
  for (let i = 0; i < Math.round(s * 60); i++) scene.update((t += 1 / 60), 1 / 60);
};
const named = (name: string) => scene.shown!().find((x) => x.name === name);
const five = [{ wide: 0.81 }, { wide: 0.81 }, { wide: 0.81 }, { wide: 0.81, group: 0 }, { wide: 0.81, group: 0 }];

function make(place?: 'snow'): EggScene {
  const kit: PlayKit = { camera: new T.PerspectiveCamera(30, 1.4, 0.1, 200), rig: new CamRig(), calm: () => calm, root };
  kit.camera.position.set(0, 4, 12);
  return eggScene({ place })(kit);
}
const crackDrawn = () => scene.look().crack;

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

describe('the 3D babies', () => {
  it('has a model for every baby the game can hatch, each light enough for a tablet', () => {
    for (const id of BABY_IDS) {
      const geo = babyGeometry(id);
      geo.computeBoundingBox();
      expect(geo.index!.count / 3, id).toBeLessThanOrEqual(1400);
      // It stands on the ground and its eyes are on its body.
      expect(geo.boundingBox!.min.y, id).toBeGreaterThan(-0.02);
      expect(geo.attributes.color, id).toBeDefined();
      geo.dispose();
    }
    for (const k of KINDS) expect(BABY_EYES[k.id], k.id).toBeGreaterThan(0.4);
  });
});

describe('the egg scene', () => {
  it('shows Bip and the egg, and a row with a space for each piece of the word', () => {
    expect(named('the word row')).toBeUndefined();
    scene.newEgg(five);
    const row = named('the word row')!.box;
    expect(named('Bip')).toBeDefined();
    expect(named('the egg')).toBeDefined();
    // The spaces run left to right in word order, the same height, inside the row's width.
    const xs = five.map((_, i) => scene.space(i).getWorldPosition(new T.Vector3()).x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(row.max.x - row.min.x).toBeLessThanOrEqual(5.6 + 1e-6);
    expect(new Set(five.map((_, i) => scene.space(i).userData.size)).size).toBe(1);
  });

  it('makes a short word\'s letters bigger than a long word\'s, and never taller than the tallest', () => {
    scene.newEgg([{ wide: 0.81 }, { wide: 0.81 }, { wide: 0.81 }]);
    const short = scene.space(0).userData.size as number;
    scene.newEgg([...five, { wide: 1.1 }]);
    const long = scene.space(0).userData.size as number;
    expect(short).toBeGreaterThan(long);
    expect(short).toBeLessThanOrEqual(1.6);
    scene.newEgg([{ wide: 1.1 }]);
    expect(scene.space(0).userData.size).toBeLessThanOrEqual(1.6);
  });

  it('cracks a little more with each letter that lands, and all the way before it hatches', () => {
    scene.newEgg(five);
    run(0.5);
    expect(crackDrawn()).toBe(0);
    scene.landed(1, 5);
    run(0.6);
    const one = crackDrawn();
    expect(one).toBeGreaterThan(0);
    scene.landed(3, 5);
    run(0.6);
    const three = crackDrawn();
    expect(three).toBeGreaterThan(one);
    scene.rock(0.7);
    run(0.7);
    expect(crackDrawn()).toBeGreaterThan(three);
  });

  it('lifts the space whose sound is being read out, and sets it down again', () => {
    scene.newEgg(five);
    const y = scene.space(2).position.y;
    scene.setLit(2);
    run(0.5);
    expect(scene.space(2).position.y).toBeGreaterThan(y + 0.15);
    expect(scene.space(1).position.y).toBeCloseTo(y, 5);
    scene.setLit(-1);
    run(0.5);
    expect(scene.space(2).position.y).toBeCloseTo(y, 2);
  });

  it('plays the hatching show in under the cap and leaves the baby out and the word row gone', async () => {
    scene.newEgg(five);
    let ended = '';
    void scene.hatch('trex-teal').then((how) => (ended = how));
    expect(named('the word row')).toBeUndefined();
    run(SHOW_CAP_S);
    await Promise.resolve();
    expect(ended).toBe('played');
    expect(scene.look()).toMatchObject({ crack: 1, cap: false, baby: { out: true } });
    expect(scene.look().baby!.turn).toBeCloseTo(0, 5);
  });

  it('leaves the same picture when the show is skipped by a tap', async () => {
    scene.newEgg(five);
    const played = make();
    played.newEgg(five);
    void played.hatch('longneck-purple');
    for (let i = 0; i < SHOW_CAP_S * 60; i++) played.update(i / 60, 1 / 60);
    let ended = '';
    void scene.hatch('longneck-purple').then((how) => (ended = how));
    run(0.5);
    root.dispatchEvent(new Event('pointerup'));
    await Promise.resolve();
    expect(ended).toBe('skipped');
    // The cap is off and the baby is out and facing front, as after the whole show.
    const [now, whole] = [scene.look(), played.look()];
    expect(now.cap).toBe(whole.cap);
    expect(now.baby!.out).toBe(true);
    // A baby that is out bobs a little while it waits, so its height is only roughly the same.
    expect(now.baby!.up).toBeCloseTo(whole.baby!.up, 1);
    expect(now.baby!.turn).toBeCloseTo(whole.baby!.turn, 5);
    played.dispose();
  });

  it('gives the next egg a whole shell again, even if the show was still playing', () => {
    scene.newEgg(five);
    void scene.hatch('raptor-yellow');
    run(0.2);
    scene.newEgg([{ wide: 0.81 }]);
    run(0.6);
    expect(crackDrawn()).toBe(0);
    expect(named('the word row')).toBeDefined();
    // Nothing of the old show moves the new egg.
    run(1);
    expect(scene.look()).toMatchObject({ crack: 0, cap: true, baby: null });
  });

  it('turns the round\'s last egg gold, with no word row, and can show it already hatched', () => {
    scene.newEgg([], true);
    expect(named('the word row')).toBeUndefined();
    scene.landed(2, 3);
    run(0.6);
    expect(crackDrawn()).toBeGreaterThan(0);
    scene.hatched('pterodactyl-purple');
    run(0.1);
    expect(scene.look()).toMatchObject({ crack: 1, cap: false, golden: true, baby: { out: true } });
  });

  it('plays a calmer, shorter show when the device asks for less motion', async () => {
    calm = true;
    scene.newEgg(five);
    let ended = '';
    void scene.hatch('duckbill-teal').then((how) => (ended = how));
    run(1.0);
    await Promise.resolve();
    expect(ended).toBe('played');
    expect(scene.look()).toMatchObject({ cap: false, baby: { out: true } });
  });
});
