import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { bumpLagMs, LOOK, SceneClock, spring, squash } from './look';
import { rusty } from './models';

// Intent: the cartoon look and livelier hits approved on the graphics plan,
// with the settings picked on its preview: no outlines, toon shading, bounce
// 50 %, pace 1.0, a 90 ms hit pause, and screen shake, hit flash and star
// bursts on.

describe('the cartoon look', () => {
  it('uses the settings picked on the preview', () => {
    expect(LOOK).toEqual({
      outline: 'none',
      outlinePxPer750: 0,
      shading: 'toon',
      bouncePct: 50,
      paceX: 1,
      hitPauseMs: 90,
      screenShake: true,
      hitFlash: true,
      starBursts: true,
    });
  });

  it("paints Rusty in the preview's greens, shaded in steps, with no metal", () => {
    const colors = new Set<string>();
    const kinds = new Set<string>();
    rusty().root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const m = o.material as T.MeshToonMaterial | T.MeshBasicMaterial;
      kinds.add(m.type);
      colors.add('#' + m.color.getHexString());
    });
    for (const c of ['#5cbf60', '#3e9e4a', '#2e6b3a', '#d7ecb0']) expect(colors).toContain(c);
    // The armor it replaces was near black.
    expect(colors).not.toContain('#1c1d20');
    expect([...kinds].sort()).toEqual(['MeshBasicMaterial', 'MeshToonMaterial']);
  });
});

describe('hit timing', () => {
  it('holds the whole scene still for the hit pause, then carries on', () => {
    const clock = new SceneClock(1);
    expect(clock.tick(0.05)).toBeCloseTo(0.05, 9);
    clock.pause(90);
    // 50 of the 90 ms pass: nothing moves.
    expect(clock.tick(0.05)).toBeCloseTo(0.05, 9);
    // The last 40 ms of the pause, then 10 ms of motion.
    expect(clock.tick(0.05)).toBeCloseTo(0.06, 9);
    expect(clock.tick(0.05)).toBeCloseTo(0.11, 9);
  });

  it('speeds every move up with the pace setting', () => {
    expect(new SceneClock(2).tick(0.1)).toBeCloseTo(0.2, 9);
  });

  it('springs back past the rest pose only when bounce is on', () => {
    for (const b of [0, 0.5, 1]) {
      expect(spring(0, b)).toBeCloseTo(0, 9);
      expect(spring(1, b)).toBeCloseTo(1, 9);
    }
    // No bounce: 1 - 0.4^3, still short of rest.
    expect(spring(0.6, 0)).toBeCloseTo(0.936, 6);
    // Bounce 50 %: 1 - 0.4^3 * cos(0.66 pi), a little past rest.
    expect(spring(0.6, 0.5)).toBeCloseTo(1.03083, 4);
  });

  it('squashes wider and shorter by the bounce setting', () => {
    const half = squash(0.3, 0.5);
    expect(half.wide).toBeCloseTo(1.12, 9);
    expect(half.tall).toBeCloseTo(0.85, 9);
    expect(squash(0.3, 0)).toEqual({ wide: 1, tall: 1 });
  });

  it("pops Bip's heart when the bump lands: after the 0.22 s wind-up and 0.15 s lunge", () => {
    expect(bumpLagMs()).toBeCloseTo(370, 6);
  });
});
