// @vitest-environment happy-dom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { ACT_MS, farBank, OFF, volcanoFoot, type Act } from '../lava/river';
import { makeBursts } from './bursts';
import { facing, makeRiverBip, sinking, type RiverPose } from './riverBip';
import { makeShow } from './show';

// Lava river plan, piece 5: every act ends where the screen says it does, inside its
// time, and a fall goes under the lava and comes back out.

const N = 3;
const LAVA = -0.55;
const spot = (at: number) => new T.Vector3(at * 2, at >= 1 && at <= N ? 0.35 : 0, 0);

beforeAll(() => {
  // The spot shadow paints its picture on a canvas, which happy-dom does not draw.
  const paint = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(paint as never);
});

function setup(calm = false) {
  const scene = new T.Scene();
  const show = makeShow(scene, new T.PerspectiveCamera());
  const bip = makeRiverBip({ scene, show, bursts: makeBursts(show, new T.PerspectiveCamera(), { calm: () => calm }), spot, lava: LAVA, calm: () => calm });
  let props: RiverPose = { river: 0, at: 0, act: 'stand', mood: 'happy', won: false, rocks: { length: N } };
  const root = bip.actor.rig.root;
  const set = (more: Partial<RiverPose>) => bip.set((props = { ...props, ...more }));
  const run = (s: number, each?: () => void) => {
    const n = Math.max(1, Math.round(s * 60));
    for (let i = 0; i < n; i++) {
      bip.update(show.tick(s / n));
      each?.();
    }
  };
  /** One act for its whole time, as the screen times it. */
  const act = (name: Exclude<Act, 'stand'>, at: number, each?: () => void) => {
    set({ act: name, at });
    run(ACT_MS[name] / 1000, each);
  };
  set({});
  run(0.1);
  return { scene, bip, root, set, run, act };
}

const near = (a: T.Vector3, b: T.Vector3) => expect(a.distanceTo(b)).toBeLessThan(0.02);

describe.each([false, true])('the moves (calm: %s)', (calm) => {
  it('runs in, hops, super jumps and runs to the volcano, ending on each spot in time', () => {
    const { root, set, act, run } = setup(calm);
    set({ at: OFF, act: 'stand', river: 1 });
    run(0.05);
    near(root.position, spot(OFF));
    const legs: [Exclude<Act, 'stand'>, number][] = [['run', 0], ['hop', 1], ['hop', 2], ['super', 3], ['hop', farBank(N)], ['run', volcanoFoot(N)]];
    for (const [name, at] of legs) {
      let top = -9;
      act(name, at, () => (top = Math.max(top, root.position.y)));
      near(root.position, spot(at));
      if (name === 'super') expect(top).toBeGreaterThan(1.2);
      set({ act: 'stand' });
      run(0.4);
      near(root.position, spot(at));
    }
  });

  it('goes under with the wrong rock and lands back on his last one', () => {
    const { bip, root, set, act, run } = setup(calm);
    set({ at: 1, river: 1 });
    run(0.1);
    act('hop', 2);
    expect(bip.ride).toBeNull();
    let drop = 0;
    act('sink', 2, () => {
      const ride = bip.ride!;
      expect(ride.at).toBe(2);
      expect(ride.drop).toBeGreaterThanOrEqual(drop);
      drop = ride.drop;
      // His feet stay on the rock.
      expect(root.position.y).toBeCloseTo(spot(2).y - drop, 1);
    });
    expect(spot(2).y - drop).toBeLessThan(LAVA);
    expect(root.visible).toBe(true);
    act('under', 2);
    expect(root.visible).toBe(false);
    act('back', 1);
    expect(root.visible).toBe(true);
    expect(bip.ride).toBeNull();
    near(root.position, spot(1));
  });
});

describe('when things go differently', () => {
  it('comes back to the bank when the river starts over', () => {
    const { root, set, act, run } = setup();
    set({ at: 2, river: 1 });
    run(0.1);
    for (const [name, at] of [['hop', 3], ['sink', 3], ['under', 3]] as const) act(name, at);
    set({ act: 'back', at: 0 });
    run(0.05);
    expect(root.position.x).toBeCloseTo(spot(3).x, 0);
    run(ACT_MS.back / 1000);
    near(root.position, spot(0));
  });

  it('slides on from an act a slow tablet cut short, without a jump', () => {
    const { root, set, run } = setup();
    set({ act: 'hop', at: 1 });
    run((ACT_MS.hop / 1000) * 0.85);
    const was = root.position.clone();
    set({ act: 'stand' });
    run(1 / 60);
    expect(root.position.distanceTo(was)).toBeLessThan(0.15);
    run(0.3);
    near(root.position, spot(1));
  });

  it('is simply there when a new river starts', () => {
    const { root, set, run } = setup();
    set({ at: farBank(N) });
    run(0.2);
    set({ river: 1, at: OFF });
    run(1 / 60);
    near(root.position, spot(OFF));
  });

  it('does not start an act again when only his mood changes', () => {
    const { root, set, run } = setup();
    set({ act: 'hop', at: 1 });
    run(ACT_MS.hop / 1000);
    set({ mood: 'cheer' });
    run(0.05);
    near(root.position, spot(1));
  });

  it('leaves nothing behind', () => {
    const { scene, bip, run } = setup();
    run(2);
    bip.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

describe('the pieces', () => {
  it('turns his face toward the viewer', () => {
    // The model faces -x, so a turn of pi looks along +x and pi/2 at the viewer.
    const right = facing(new T.Vector3(1, 0, 0), true);
    expect(right).toBeGreaterThan(Math.PI / 2);
    expect(right).toBeLessThan(Math.PI);
    expect(facing(new T.Vector3(0, 0, 1), true)).toBeCloseTo(Math.PI / 2);
  });

  it('starts and ends the wobble level', () => {
    expect(sinking(0, 1, 1, false).tilt).toBeCloseTo(0);
    expect(sinking(1, 1, 1, false).tilt).toBeCloseTo(0);
    expect(sinking(0, 1, 1, false).drop).toBe(0);
  });
});
