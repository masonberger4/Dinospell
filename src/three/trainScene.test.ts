// @vitest-environment happy-dom
// Source: piece 6 of the approved 3D makeover plan (Letter train in 3D): a 3D engine and
// flatcars on a track through one of several places; a right crate lands on its car; when the
// word is done the train steams away as the show. Every show ends within about three seconds,
// a tap skips it, and a skipped show still leaves the game as the full one would.
import * as T from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CamRig, SHOW_CAP_S } from './director';
import type { PlayKit } from './playHost';
import { TRAIN_SIZES, trainScene, type TrainScene } from './trainScene';

/** A stand-in for the 2D canvas the soft shadows are drawn with: every call does nothing. */
const pen: unknown = new Proxy(() => pen, { get: () => pen, set: () => true, apply: () => pen });

let root: HTMLDivElement;
let scene: TrainScene;
let calm = false;
let t = 0;
/** Run the scene for `s` seconds, a frame at a time. */
const run = (s: number) => {
  for (let i = 0; i < Math.round(s * 60); i++) scene.update((t += 1 / 60), 1 / 60);
};
const named = (name: string) => scene.shown!().find((x) => x.name === name);
const car = { wide: 1 };
const five = [car, car, car, { wide: 1, group: 0 }, { wide: 1, group: 0 }];
const x = (i: number) => scene.slot(i).getWorldPosition(new T.Vector3()).x;

function make(place?: 'snow'): TrainScene {
  const kit: PlayKit = { camera: new T.PerspectiveCamera(30, 1.4, 0.1, 200), rig: new CamRig(), calm: () => calm, root };
  kit.camera.position.set(0, 4, 12);
  return trainScene({ place })(kit);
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

describe('the train scene', () => {
  it('shows Bip and his engine, and a car for each piece of the word behind them', () => {
    expect(named('the cars')).toBeUndefined();
    scene.newTrain(five);
    run(1.2);
    expect(named('Bip')).toBeDefined();
    const engine = named('the engine')!.box;
    const cars = named('the cars')!.box;
    // The engine is at the front, on the left, and the cars follow in word order.
    expect(engine.max.x).toBeLessThan(cars.min.x);
    const xs = five.map((_, i) => x(i));
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(new Set(five.map((_, i) => scene.slot(i).userData.size)).size).toBe(1);
    // The whole train fits the length the picture is framed for.
    expect(cars.max.x - engine.min.x).toBeLessThanOrEqual(TRAIN_SIZES.train + 1e-6);
    expect(scene.frame(1.4).fit[0]).toBeGreaterThan(TRAIN_SIZES.train);
  });

  it('makes a short word\'s crates bigger than a long word\'s, and never taller than the tallest', () => {
    scene.newTrain([car, car, car]);
    const short = scene.slot(0).userData.size as number;
    scene.newTrain(five);
    const long = scene.slot(0).userData.size as number;
    expect(short).toBeGreaterThan(long);
    expect(short).toBeLessThanOrEqual(TRAIN_SIZES.size);
    scene.newTrain([{ wide: 1.5 }]);
    expect(scene.slot(0).userData.size).toBeLessThanOrEqual(TRAIN_SIZES.size);
  });

  it('gives a letter team a longer car, with room for its wider crate', () => {
    scene.newTrain([car, { wide: 1.5 }, car]);
    const [one, team] = [scene.slot(0).userData, scene.slot(1).userData];
    expect(team.room).toBeCloseTo(one.room * 1.5, 5);
    // The cars do not overlap: each starts after the one before it ends.
    expect(x(1) - team.room / 2).toBeGreaterThan(x(0) + one.room / 2);
    expect(x(2) - one.room / 2).toBeGreaterThan(x(1) + team.room / 2);
  });

  it('rolls a new train in from the right and stops it in the middle', () => {
    scene.newTrain(five);
    expect(scene.look().at).toBeGreaterThan(5);
    run(0.3);
    const rolling = scene.look().at;
    expect(rolling).toBeGreaterThan(0);
    expect(rolling).toBeLessThan(TRAIN_SIZES.from);
    run(1);
    expect(scene.look().at).toBe(0);
    // Stopped, it is centered: the plow in front of the engine counts as part of it.
    const [engine, cars] = [named('the engine')!.box, named('the cars')!.box];
    expect(Math.abs(engine.min.x + cars.max.x)).toBeLessThan(0.3);
  });

  it('carries a crate\'s landing place along with its car', () => {
    scene.newTrain([car, car, car]);
    run(1.2);
    const at = x(1);
    void scene.leave();
    run(1);
    expect(x(1)).toBeLessThan(at - 1);
  });

  it('lifts the car whose sound is being read out, and sets it down again', () => {
    scene.newTrain(five);
    const y = scene.slot(2).position.y;
    scene.setLit(2);
    run(0.5);
    expect(scene.slot(2).position.y).toBeGreaterThan(y + 0.15);
    expect(scene.slot(1).position.y).toBeCloseTo(y, 5);
    expect(scene.look().lit).toBe(2);
    scene.setLit(-1);
    run(0.5);
    expect(scene.slot(2).position.y).toBeCloseTo(y, 2);
  });

  it('dips a car as its crate lands, then lets it settle', () => {
    scene.newTrain(five);
    run(1.2);
    const y = scene.slot(0).position.y;
    scene.landed(0);
    run(0.1);
    expect(scene.slot(0).position.y).toBeLessThan(y - 0.01);
    run(0.5);
    expect(scene.slot(0).position.y).toBeCloseTo(y, 5);
  });

  it('puffs steam while it waits', () => {
    scene.newTrain(five);
    run(3);
    expect(scene.look().puffs).toBeGreaterThan(0);
  });

  it('pulls away to the left in under two seconds, and is gone when the show ends', async () => {
    scene.newTrain(five);
    scene.setFilled(5);
    run(1.2);
    let ended = '';
    void scene.leave().then((how) => (ended = how));
    run(0.9);
    expect(scene.look().gone).toBe(false);
    expect(scene.look().at).toBeLessThan(-0.5);
    // The whole show is under two seconds, well inside the cap.
    run(1.1);
    await Promise.resolve();
    expect(ended).toBe('played');
    expect(SHOW_CAP_S).toBeGreaterThan(2);
    expect(scene.look()).toMatchObject({ gone: true, at: -TRAIN_SIZES.away });
    expect(scene.shown!().map((s) => s.name)).toContain('the engine');
  });

  it('leaves the same picture when the show is skipped by a tap', async () => {
    scene.newTrain(five);
    run(1.2);
    let ended = '';
    void scene.leave().then((how) => (ended = how));
    run(0.5);
    root.dispatchEvent(new Event('pointerup'));
    await Promise.resolve();
    expect(ended).toBe('skipped');
    expect(scene.look()).toMatchObject({ gone: true, at: -TRAIN_SIZES.away });
  });

  it('brings the next train in whole, even if the last one was still leaving', () => {
    scene.newTrain(five);
    scene.setGold(true);
    run(1.2);
    void scene.leave();
    run(0.4);
    scene.newTrain([car, car]);
    expect(scene.look()).toMatchObject({ cars: 2, filled: 0, lit: -1, gold: false, gone: false });
    // Nothing of the old show moves the new train.
    run(2.5);
    expect(scene.look()).toMatchObject({ gone: false, at: 0 });
  });

  it('turns gold for a super train, and the next train is not gold', () => {
    scene.newTrain([car, car, car]);
    scene.setGold(true);
    expect(scene.look().gold).toBe(true);
    scene.newTrain([car]);
    expect(scene.look().gold).toBe(false);
  });

  it('brings the engine alone to the last stop', () => {
    scene.newTrain(five);
    run(1.2);
    void scene.leave();
    run(SHOW_CAP_S);
    scene.station();
    run(1.2);
    expect(scene.look()).toMatchObject({ cars: 0, gone: false, at: 0 });
    expect(named('the cars')).toBeUndefined();
    expect(named('Bip')).toBeDefined();
  });

  it('plays a calmer, shorter show when the device asks for less motion', async () => {
    calm = true;
    scene.newTrain(five);
    // No roll in: the train is at its stop at once, and it makes no steam.
    expect(scene.look().at).toBe(0);
    run(2);
    expect(scene.look().puffs).toBe(0);
    let ended = '';
    void scene.leave().then((how) => (ended = how));
    run(1.2);
    await Promise.resolve();
    expect(ended).toBe('played');
    expect(scene.look().gone).toBe(true);
  });

  it('runs through any of the places', () => {
    const snow = make('snow');
    snow.newTrain(five);
    for (let i = 0; i < 30; i++) snow.update(i / 60, 1 / 60);
    expect(snow.shown!().length).toBe(3);
    snow.dispose();
  });
});
