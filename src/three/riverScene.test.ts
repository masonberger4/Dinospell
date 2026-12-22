// @vitest-environment happy-dom
// Source: piece 4 of the approved lava river plan: one rock for each letter, a letter on each rock,
// a volcano that grows with each river, and a picture no heavier to draw than the Dino Battle arena.
import * as T from 'three';
import { describe, expect, it } from 'vitest';
import type { Rock } from '../lava/river';
import { makePlace } from './places';
import { MOST_ROCKS, ROCK_TOP, RiverRocks, rockSpot } from './riverRocks';
import { riverFrame } from './riverScene';
import { HALF, LAVA_Y, RIVER_CLEAR, SHORE_Z, VOLCANO_AT, VOLCANO_PLACE, onLand, riverEdges, riverRows, sheet } from './volcanoPlace';

const rock = (state: Rock['state'], letter: string | null = null): Rock => ({ state, letter, lit: false });
const make = () => new RiverRocks({ font: 'sans-serif', label: (l) => l, calm: () => true });
const run = (r: RiverRocks, s: number) => {
  for (let t = 0; t < s; t += 0.05) r.update(t, 0.05, null);
};
/** How high rock `i`'s top really is. */
const height = (r: RiverRocks, i: number) => r.face(i)!.parent!.position.y;

describe('the river', () => {
  it('leaves both banks, the shore and the volcano on land, and the crossing in the lava', () => {
    for (const x of [-HALF - 0.65, HALF + 0.65]) expect(onLand(x, 0, 0.3)).toBe(true);
    expect(onLand(0, 0)).toBe(false);
    expect(onLand(0, SHORE_Z + 1, 0.5)).toBe(true);
    expect(onLand(VOLCANO_AT.x, VOLCANO_AT.z, 2.8)).toBe(true);
    for (const z of riverRows()) {
      const [l, r] = riverEdges(z);
      expect(r - l).toBeGreaterThan(1);
    }
  });

  it('keeps its scenery out of the lava and away from the letters, as light as any other place', () => {
    const place = makePlace(new T.Scene(), VOLCANO_PLACE, { clear: RIVER_CLEAR, detail: 0 });
    for (const s of place.spots) {
      expect(onLand(s.x, s.z), `something stands in the lava at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`).toBe(true);
      expect(s.z).toBeLessThan(SHORE_Z);
    }
    expect(place.cost().calls).toBeLessThanOrEqual(6);
    expect(place.cost().triangles).toBeLessThanOrEqual(3700);
    place.setDetail(2);
    expect(place.cost().triangles).toBeLessThanOrEqual(2000);
  });

  it('faces its sheets the way it is asked', () => {
    const up = sheet([[0, 0, 0], [1, 0, 0]], [[0, 0, 1], [1, 0, 1]], new T.Vector3(0, 1, 0));
    const down = sheet([[0, 0, 0], [1, 0, 0]], [[0, 0, 1], [1, 0, 1]], new T.Vector3(0, -1, 0));
    expect(up.getAttribute('normal').getY(0)).toBeCloseTo(1);
    expect(down.getAttribute('normal').getY(0)).toBeCloseTo(-1);
  });
});

describe('the picture', () => {
  it.each([0.8, 1.26, 1.5, 2.4, 3.4])('shows both banks at a scene %s times as wide as tall', (wide) => {
    const f = riverFrame(wide);
    const tall = Math.max(f.fit[1], f.fit[0] / wide);
    expect((tall * wide) / 2).toBeGreaterThan(HALF + 1.2);
    expect(f.at.y - tall / 2).toBeLessThan(LAVA_Y);
    // Bip on a rock is a little over 3 units up, his hop and the hearts over that.
    expect(f.at.y + tall / 2).toBeGreaterThan(3.3);
  });
});

describe('the rocks', () => {
  it.each([1, 2, 3, 4, 5, 6, MOST_ROCKS])('%s rocks fit across the river side by side', (n) => {
    let edge = -HALF;
    for (let i = 0; i < n; i++) {
      const { x, w } = rockSpot(i, n);
      expect(x - w / 2).toBeGreaterThanOrEqual(edge);
      edge = x + w / 2;
    }
    expect(edge).toBeLessThanOrEqual(HALF);
  });

  it('rise one at a time, and are up at once where Bip already stands after a break', () => {
    const r = make();
    r.set(0, [rock('up', 'p'), rock('next'), rock('hidden')]);
    expect(height(r, 0)).toBeCloseTo(ROCK_TOP);
    expect(height(r, 1)).toBeLessThan(LAVA_Y);
    run(r, 1);
    expect(height(r, 1)).toBeCloseTo(ROCK_TOP);
    expect(r.top(1, new T.Vector3()).y).toBeCloseTo(ROCK_TOP);
  });

  it('go down with the wrong letter the way Bip rides them, and rise again from the bottom', () => {
    const r = make();
    r.set(0, [rock('next')]);
    run(r, 1);
    r.set(0, [rock('sinking', 'g')]);
    r.update(0, 0.05, { at: 1, tilt: 0.2, drop: 0.4 });
    expect(height(r, 0)).toBeCloseTo(ROCK_TOP - 0.4);
    // Where his feet go never sinks: he adds that himself.
    expect(r.top(0, new T.Vector3()).y).toBeCloseTo(ROCK_TOP);
    r.set(0, [rock('hidden')]);
    r.update(0, 0.05, null);
    expect(height(r, 0)).toBeLessThan(LAVA_Y);
    r.set(0, [rock('next')]);
    expect(height(r, 0)).toBeLessThan(LAVA_Y);
    run(r, 1);
    expect(height(r, 0)).toBeCloseTo(ROCK_TOP);
  });

  it('start over from under the lava with each new river', () => {
    const r = make();
    r.set(0, [rock('up', 'a'), rock('up', 't')]);
    r.set(1, [rock('hidden'), rock('hidden')]);
    expect(height(r, 0)).toBeLessThan(LAVA_Y);
  });
});
