// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { CamRig, Director, SHOW_CAP_S, act, chain, cue, either, flourish, hold, pullBack, pushIn, shake, showLength, skipOnTap, swing, together, type Ending, type Step } from './director';

// Plan, piece 4 (show kit): "the unit tests cover the order and the skip", plus the
// three second cap, the calmer version and the camera coming home.

const full = { calm: () => false };
const calm = { calm: () => true };

/** A director with a log, and steps that write their start and end into it. */
function setup(opts = full) {
  const rig = new CamRig();
  rig.setHome(new T.Vector3(0, 2, 10), new T.Vector3(0, 2, 0));
  const d = new Director(rig, opts);
  const log: string[] = [];
  const mark = (name: string, dur: number, extra = false): Step => ({
    dur,
    extra,
    start: () => log.push(`${name}+`),
    end: () => log.push(`${name}-`),
  });
  /** Run frames of 0.1 s for `s` seconds. */
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s * 10); i++) d.tick(0.1);
  };
  return { rig, d, log, mark, run };
}

/** What the promise settled with, or undefined while the show is still on. */
function watch(p: Promise<Ending>): { how?: Ending } {
  const box: { how?: Ending } = {};
  void p.then((how) => (box.how = how));
  return box;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the order of a show', () => {
  it('plays steps one after another and tells the game when it has ended', async () => {
    const { d, log, mark, run } = setup();
    const over = watch(d.play([mark('a', 0.5), mark('b', 0.5), mark('c', 0.5)]));
    expect(log).toEqual(['a+']);
    run(0.6);
    expect(log).toEqual(['a+', 'a-', 'b+']);
    await Promise.resolve();
    expect(over.how).toBeUndefined();
    expect(d.playing).toBe(true);
    run(1);
    expect(log).toEqual(['a+', 'a-', 'b+', 'b-', 'c+', 'c-']);
    await Promise.resolve();
    expect(over.how).toBe('played');
    expect(d.playing).toBe(false);
  });

  it('gives a step its progress from 0 to 1, ending exactly on 1', () => {
    const { d, run } = setup();
    const seen: number[] = [];
    void d.play([act(0.4, (p) => seen.push(p))]);
    run(0.5);
    expect(seen[0]).toBe(0);
    expect(seen.at(-1)).toBe(1);
    expect([...seen].sort((x, y) => x - y)).toEqual(seen);
  });

  it('runs steps in `together` at the same time and waits for the longest', () => {
    const { d, log, mark, run } = setup();
    void d.play([together(mark('long', 1), chain(mark('x', 0.2), mark('y', 0.2))), mark('after', 0.5)]);
    expect(log).toEqual(['long+', 'x+']);
    run(0.5);
    expect(log).toEqual(['long+', 'x+', 'x-', 'y+', 'y-']);
    run(0.6);
    expect(log).toEqual(['long+', 'x+', 'x-', 'y+', 'y-', 'long-', 'after+']);
  });

  it('runs steps that take no time in the same frame, in order', () => {
    const { d, log } = setup();
    void d.play([cue(() => log.push('one')), flourish(() => log.push('two')), cue(() => log.push('three'))]);
    expect(log).toEqual(['one', 'two', 'three']);
    expect(d.playing).toBe(false);
  });

  it('ends the show before it when a new one starts', async () => {
    const { d, log, mark } = setup();
    const first = watch(d.play([mark('a', 1), mark('b', 1)]));
    void d.play([mark('c', 1)]);
    await Promise.resolve();
    expect(first.how).toBe('closed');
    expect(log).toEqual(['a+', 'a-', 'b+', 'b-', 'c+']);
  });

  it('adds up how long a show runs', () => {
    expect(showLength([hold(0.5), together(hold(1), chain(hold(0.2), hold(0.3))), shake(), pullBack(0.4)])).toBeCloseTo(1.9);
  });
});

describe('skipping a show', () => {
  it('ends at once, finishes what changes the game and drops decoration not yet begun', async () => {
    const { d, log, mark, run } = setup();
    let egg = 0;
    const over = watch(
      d.play([mark('push', 0.5, true), act(1, (p) => (egg = p)), mark('confetti', 0, true), cue(() => log.push('baby out')), mark('pull', 0.5, true)]),
    );
    run(1);
    expect(egg).toBeCloseTo(0.5);
    expect(d.skip()).toBe(true);
    expect(egg).toBe(1);
    expect(log).toEqual(['push+', 'push-', 'baby out']);
    await Promise.resolve();
    expect(over.how).toBe('skipped');
    expect(d.playing).toBe(false);
  });

  it('puts the camera home and still', () => {
    const { d, rig, run } = setup();
    void d.play([pushIn(0.5, 0.5), swing(1, 1)]);
    run(1);
    expect(rig.atHome).toBe(false);
    d.skip();
    expect(rig.atHome).toBe(true);
    expect(rig.position().toArray()).toEqual([0, 2, 10]);
    d.tick(0.1);
    expect(rig.position().toArray()).toEqual([0, 2, 10]);
  });

  it('does not count a tap in the first moments, so a double tap on the answer keeps the show', () => {
    const { d, run } = setup();
    void d.play([hold(2)]);
    run(0.2);
    expect(d.skip()).toBe(false);
    expect(d.playing).toBe(true);
    run(0.2);
    expect(d.skip()).toBe(true);
  });

  it('does nothing when no show is on', () => {
    expect(setup().d.skip()).toBe(false);
  });

  it('skips on a tap on the scene and on a key, but not on a key that belongs to a button', () => {
    const { d, run } = setup();
    const el = document.createElement('div');
    const button = document.createElement('button');
    document.body.append(el, button);
    const off = skipOnTap(el, d);
    const start = () => {
      void d.play([hold(2)]);
      run(0.5);
    };

    start();
    el.dispatchEvent(new Event('pointerup', { bubbles: true }));
    expect(d.playing).toBe(false);

    start();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(d.playing).toBe(true);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(d.playing).toBe(false);

    start();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(d.playing).toBe(false);

    off();
    start();
    el.dispatchEvent(new Event('pointerup', { bubbles: true }));
    expect(d.playing).toBe(true);
    el.remove();
    button.remove();
  });
});

describe('the cap on length', () => {
  it('is three seconds', () => {
    expect(SHOW_CAP_S).toBe(3);
  });

  it('ends a show that runs long at the cap, with the game left as the full show would leave it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { d, log, mark, run } = setup();
    const over = watch(d.play([mark('a', 2), mark('b', 2), cue(() => log.push('scored')), mark('stars', 0, true)]));
    run(2.9);
    await Promise.resolve();
    expect(over.how).toBeUndefined();
    run(0.2);
    await Promise.resolve();
    expect(over.how).toBe('capped');
    expect(log).toEqual(['a+', 'a-', 'b+', 'b-', 'scored']);
  });

  it('still ends when frames stop coming', async () => {
    vi.useFakeTimers();
    const { d, log, mark } = setup();
    const over = watch(d.play([mark('a', 1), cue(() => log.push('scored'))]));
    await vi.advanceTimersByTimeAsync(3200);
    expect(over.how).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(over.how).toBe('capped');
    expect(log).toEqual(['a+', 'a-', 'scored']);
  });

  it('leaves no clock running after a show ends', () => {
    vi.useFakeTimers();
    const { d, run } = setup();
    void d.play([hold(0.5)]);
    run(0.6);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('the calmer version for reduced motion', () => {
  const show = (log: string[]) => [
    pushIn(0.5),
    shake(),
    either(
      act(1, () => log.push('hop')),
      cue(() => log.push('appear')),
    ),
    flourish(() => log.push('confetti')),
    cue((c) => log.push(c.calm ? 'calm cheer' : 'cheer')),
    swing(0.8, 1),
    pullBack(0.5),
  ];

  it('keeps the camera still, leaves decoration out and takes the calm step', async () => {
    const { d, rig, log } = setup(calm);
    const moved = vi.spyOn(rig, 'shake');
    const over = watch(d.play(show(log)));
    expect(log).toEqual(['appear', 'calm cheer']);
    expect(rig.atHome).toBe(true);
    expect(moved).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(over.how).toBe('played');
  });

  it('plays decoration the game picked for reduced motion', () => {
    const { d, log } = setup(calm);
    void d.play([
      either(
        flourish(() => log.push('confetti')),
        flourish(() => log.push('slow sparkles')),
      ),
      either(
        flourish(() => log.push('stars')),
        null,
      ),
    ]);
    expect(log).toEqual(['slow sparkles']);
  });

  it('is shorter than the full show', () => {
    expect(showLength(show([]), true)).toBe(0);
    expect(showLength(show([]))).toBeCloseTo(2.8);
  });

  it('plays the full show when motion is not reduced', () => {
    const { d, log, run } = setup();
    void d.play(show(log));
    run(3);
    expect(log.filter((l) => l !== 'hop')).toEqual(['confetti', 'cheer']);
    expect(log).toContain('hop');
  });

  it('asks the device each time a show starts', () => {
    let reduce = false;
    const { d, log } = setup({ calm: () => reduce });
    void d.play([flourish(() => log.push('stars'))]);
    reduce = true;
    void d.play([flourish(() => log.push('stars'))]);
    expect(log).toEqual(['stars']);
  });
});

describe('the camera', () => {
  it('pushes in toward what it looks at', () => {
    const { d, rig, run } = setup();
    void d.play([pushIn(0.5, 0.5), hold(1)]);
    run(0.6);
    expect(rig.position().z).toBeCloseTo(5);
    expect(rig.target().toArray()).toEqual([0, 2, 0]);
  });

  it('turns to a spot as it pushes in', () => {
    const { d, rig, run } = setup();
    void d.play([pushIn(0.5, 0.5, new T.Vector3(3, 1, 0)), hold(1)]);
    run(0.6);
    expect(rig.target().toArray()).toEqual([3, 1, 0]);
    expect(rig.position().distanceTo(rig.target())).toBeCloseTo(5);
  });

  it('swings round at the same distance', () => {
    const { d, rig, run } = setup();
    void d.play([swing(0.5, Math.PI / 2), hold(1)]);
    run(0.6);
    const p = rig.position();
    expect(p.x).toBeCloseTo(10);
    expect(p.z).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(2);
  });

  it('never swings under the ground or over the top', () => {
    const { rig } = setup();
    rig.lift = -2;
    expect(rig.position().y).toBeGreaterThanOrEqual(2);
    rig.lift = 5;
    expect(rig.position().y).toBeLessThan(12);
    expect(Math.hypot(rig.position().x, rig.position().z)).toBeGreaterThan(1);
  });

  it('pulls back to home without a jump at the end', async () => {
    const { d, rig } = setup();
    const over = watch(d.play([pushIn(0.4, 0.6, new T.Vector3(2, 1, 0)), swing(0.4, 0.8, 0.2), pullBack(0.5)]));
    const before = new T.Vector3();
    let frames = 0;
    while (d.playing && frames++ < 200) {
      before.copy(rig.position());
      d.tick(1 / 60);
    }
    await Promise.resolve();
    expect(over.how).toBe('played');
    expect(rig.atHome).toBe(true);
    // The move is about 5 long; a jump would be a good part of that.
    expect(rig.position().distanceTo(before)).toBeLessThan(0.06);
  });

  it('follows a new home in the middle of a show, as when the screen turns', () => {
    const { d, rig, run } = setup();
    void d.play([pushIn(0.5, 0.5), hold(1)]);
    run(0.6);
    rig.setHome(new T.Vector3(0, 4, 20), new T.Vector3(0, 4, 0));
    expect(rig.position().toArray()).toEqual([0, 4, 10]);
  });

  it('shakes for a moment and then holds still', () => {
    const { d, rig, run } = setup();
    void d.play([shake(1), hold(1)]);
    run(0.1);
    expect(rig.position().distanceTo(new T.Vector3(0, 2, 10))).toBeGreaterThan(0);
    run(0.3);
    expect(rig.position().toArray()).toEqual([0, 2, 10]);
  });

  it('points a real camera', () => {
    const { rig } = setup();
    const cam = new T.PerspectiveCamera();
    rig.apply(cam);
    expect(cam.position.toArray()).toEqual([0, 2, 10]);
    expect(cam.getWorldDirection(new T.Vector3()).z).toBeCloseTo(-1);
  });
});
