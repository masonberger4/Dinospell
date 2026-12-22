// @vitest-environment happy-dom
// Source: piece 8 of the approved 3D makeover plan (Dino Battle fresh pass): richer scenery in
// the arena's places from the places kit, the answer letters as 3D objects in the arena, and
// the show kit between turns where the attacks leave a gap; the attacks and the battle rules
// do not change. And the plan's rules for every piece: letters stay big and still, a show
// lasts at most about three seconds, a tap skips it, and reduced motion gets a calmer one.
import * as T from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DINO_PLACES, OPPONENTS, TRAINING_BOT } from '../battle/dinoBattle';
import { ARENA_PLACES, arenaClear } from './arenaPlaces';
import { TURN_SHOWS, arenaScene, cellShape, turnShow, type ArenaOpts, type ArenaScene, type TurnParts } from './arenaScene';
import { CamRig, SHOW_CAP_S, showLength } from './director';
import { makePlace } from './places';
import type { PlayKit } from './playHost';
import { seatFor, frameCamera, Lens } from './seats';

vi.mock('../audio', () => ({ sfx: new Proxy({}, { get: () => () => {} }) }));

/** A stand-in for the 2D canvas the soft shadows are drawn with: every call does nothing. */
const pen: unknown = new Proxy(() => pen, { get: () => pen, set: () => true, apply: () => pen });

let root: HTMLDivElement;
let kit: PlayKit;
let scene: ArenaScene;
let calm = false;
let t = 0;
/** Run the scene for `s` seconds, a frame at a time. */
const run = (s: number) => {
  for (let i = 0; i < Math.round(s * 60); i++) scene.update((t += 1 / 60), 1 / 60);
};
/** Run the scene until `p` settles, and say how many seconds that took. */
async function until(p: Promise<unknown>, most = 12): Promise<number> {
  let done = false;
  void p.then(() => (done = true));
  let s = 0;
  for (; !done && s < most; s += 1 / 60) {
    scene.update((t += 1 / 60), 1 / 60);
    await Promise.resolve();
    await Promise.resolve();
  }
  expect(done, 'it settled').toBe(true);
  return s;
}
const named = (name: string) => scene.shown!().find((x) => x.name === name);
/** How far the camera is from where it rests. */
const away = () => (kit.rig.atHome ? 0 : 1);

function make(opts: Partial<ArenaOpts> = {}): ArenaScene {
  kit = { camera: new T.PerspectiveCamera(36, 1.4, 0.1, 200), rig: new CamRig(), calm: () => calm, root };
  kit.camera.position.set(0, 4, 12);
  return arenaScene({ kind: 'rex', entered: () => true, ...opts })(kit);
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

describe('the power cell the answer letters stand on', () => {
  it('fills its button, has its face at the front, and is light enough for eight on a tablet', () => {
    const shape = cellShape();
    shape.geometry.computeBoundingBox();
    const b = shape.geometry.boundingBox!;
    expect(b.min.x).toBeCloseTo(-0.5, 3);
    expect(b.max.x).toBeCloseTo(0.5, 3);
    expect(b.min.y).toBeCloseTo(-0.5, 3);
    expect(b.max.y).toBeCloseTo(0.5, 3);
    expect(b.max.z).toBeCloseTo(0, 3);
    expect(b.min.z).toBeGreaterThanOrEqual(-1 - 1e-6);
    expect(shape.geometry.attributes.position.count / 3).toBeLessThanOrEqual(340);
    expect(shape.tints!.length).toBeGreaterThanOrEqual(3);
    shape.geometry.dispose();
    shape.material.dispose();
  });

  it('holds dark letters on bright cells', () => {
    const shape = cellShape();
    const light = (hex: string) => {
      const c = new T.Color(hex);
      return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    };
    for (const tint of shape.tints!) expect((light(tint) + 0.05) / (light(shape.ink!) + 0.05), tint).toBeGreaterThan(7);
    shape.geometry.dispose();
    shape.material.dispose();
  });
});

describe('the arena', () => {
  it('has a place from the places kit for every arena, each at the kit\'s cost and with the fight\'s ground kept empty', () => {
    for (const { id } of DINO_PLACES) {
      for (const sideways of [false, true]) {
        const clear = arenaClear(sideways, id === 'crater');
        const s = new T.Scene();
        const place = makePlace(s, ARENA_PLACES[id], { clear, detail: 0 });
        const cost = place.cost();
        expect(cost.calls, id).toBeLessThanOrEqual(7);
        expect(cost.triangles, id).toBeLessThanOrEqual(4200);
        for (const spot of place.spots) {
          const inside = Math.abs(spot.x) + spot.r < clear.x && spot.z - spot.r > clear.back && spot.z + spot.r < clear.front;
          expect(inside, `${id}: something stands at ${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}`).toBe(false);
        }
        // Both battle pads are on the empty ground, with room around them for the attacks.
        expect(clear.x).toBeGreaterThan(2.9 + 1.9 + 2);
        expect(clear.back).toBeLessThan(-1.4 - 2.7);
        place.dispose();
      }
    }
  });

  it('shows Bip and every opponent whole, with room over its head for its name plate', () => {
    for (const o of [...OPPONENTS, TRAINING_BOT]) {
      scene.dispose();
      scene = make({ kind: o.kind });
      run(0.1);
      const f = scene.frame(1.4);
      const foe = named('the opponent')!.box;
      const bip = named('Bip')!.box;
      const top = f.at.y + f.fit[1] / 2;
      const foot = f.at.y - f.fit[1] / 2;
      expect(top - foe.max.y, o.name).toBeGreaterThan(1.2);
      expect(foot, o.name).toBeLessThan(-1);
      for (const box of [foe, bip]) {
        expect(box.min.x, o.name).toBeGreaterThan(-f.fit[0] / 2);
        expect(box.max.x, o.name).toBeLessThan(f.fit[0] / 2);
      }
    }
  });

  it('stands the letters in front of the fight, never behind it', () => {
    const cam = new T.PerspectiveCamera();
    // An upright phone: the fight in the top half of the picture, the answers in the bottom half.
    const f = frameCamera(cam, scene.frame(366 / 296), 366, 602, { x: 0, y: 0, w: 366, h: 296 });
    const lens = new Lens(cam, 366, 602);
    const rules = { ground: 0, near: Math.max(1.2, f.dist * 0.12), far: f.dist * 0.96, step: 0.3, deep: scene.shape.deep, side: 0.16 };
    const seat = seatFor(lens, { x: 120, y: 330, w: 128, h: 128 }, rules);
    // It stands on the ground, nearer than Bip's battle pad.
    expect(seat.lift).toBeCloseTo(0, 5);
    expect(seat.foot.z).toBeGreaterThan(1.6 + 1.9);
  });

  it('keeps an opponent that has not arrived out of sight, and walks it in', async () => {
    scene.dispose();
    scene = make({ entered: () => false });
    run(0.1);
    expect(scene.foeHere()).toBe(false);
    expect(named('the opponent')).toBeUndefined();
    const took = await until(scene.intro());
    expect(took).toBeGreaterThan(1.2);
    expect(scene.foeHere()).toBe(true);
    // The camera that waited on its pad is home again within the show's cap.
    run(SHOW_CAP_S);
    expect(away()).toBe(0);
  });

  it('builds without the opponent when the battle is already won', () => {
    scene.dispose();
    scene = make({ beaten: () => true });
    run(0.1);
    expect(scene.foeHere()).toBe(false);
  });

  it('keeps the place a right answer flies to on Bip, wherever his move takes him', async () => {
    run(0.1);
    const rest = scene.power.position.clone();
    expect(rest.x).toBeCloseTo(-2.9, 0);
    expect(rest.y).toBeGreaterThan(0.6);
    expect(scene.power.userData.size).toBeGreaterThan(0.2);
    void scene.cheer();
    run(0.3);
    expect(scene.power.position.y).toBeGreaterThan(rest.y + 0.2);
  });
});

describe('an attack and the scene between turns', () => {
  const parts: TurnParts = { foe: new T.Vector3(2.7, 1.5, -1.4), bip: new T.Vector3(-2.9, 1.3, 1.6), foeStars() {}, foeDust() {}, bipDust() {}, bipSparkles() {}, bipHops() {}, bigStars() {} };

  it('has several scenes that take turns, each far shorter than the cap', () => {
    expect(TURN_SHOWS).toBeGreaterThanOrEqual(3);
    for (let n = 0; n < TURN_SHOWS; n++) {
      expect(showLength(turnShow(n, parts)), `scene ${n}`).toBeLessThanOrEqual(1.3);
      expect(showLength(turnShow(n, parts)), `scene ${n}`).toBeLessThan(SHOW_CAP_S);
      // Reduced motion: nothing is left of it.
      expect(showLength(turnShow(n, parts), true), `calm scene ${n}`).toBe(0);
    }
    expect(turnShow(TURN_SHOWS, parts).length).toBe(turnShow(0, parts).length);
  });

  it('plays every attack to its end, and the camera is home again soon after', async () => {
    run(0.1);
    for (const move of ['zap', 'team', 'super'] as const) {
      const took = await until(scene.attack(move));
      expect(took, move).toBeGreaterThan(0.4);
      // The scene between turns plays on by itself: the next question does not wait for it.
      run(1.4);
      expect(away(), move).toBe(0);
    }
  });

  it('moves the camera for the scene between turns, and a tap sends it home at once', async () => {
    run(0.1);
    await until(scene.attack('zap'));
    run(0.2);
    expect(away()).toBe(1);
    run(0.2);
    root.dispatchEvent(new Event('pointerup', { bubbles: true }));
    run(1 / 60);
    expect(away()).toBe(0);
  });

  it('leaves the camera where it is when the device asks for less motion', async () => {
    calm = true;
    run(0.1);
    const attack = scene.attack('zap');
    let moved = 0;
    let done = false;
    void attack.then(() => (done = true));
    for (let i = 0; i < 600 && !done; i++) {
      scene.update((t += 1 / 60), 1 / 60);
      moved += away();
      await Promise.resolve();
      await Promise.resolve();
    }
    for (let i = 0; i < 90; i++) {
      scene.update((t += 1 / 60), 1 / 60);
      moved += away();
    }
    expect(done).toBe(true);
    expect(moved).toBe(0);
  });

  it('sends its shakes to the camera the frame moves', async () => {
    const shake = vi.spyOn(kit.rig, 'shake');
    run(0.1);
    await until(scene.bump(false));
    expect(shake).toHaveBeenCalled();
  });

  it('sends the beaten opponent away and lets Bip cheer', async () => {
    run(0.1);
    await until(scene.defeat());
    run(0.1);
    await until(scene.cheer());
    run(SHOW_CAP_S);
    expect(away()).toBe(0);
  });
});
