import * as T from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { bambooBot, bonk, chomp, lanternBot, poofBot, spinnerBot, stego, swoop } from './ninjaCast';
import type { Rig } from './models';

const size = (r: Rig) => new T.Box3().setFromObject(r.root).getSize(new T.Vector3());
/** Draw calls and triangles once each group's same-material pieces are merged. */
const cost = (r: Rig) => {
  let calls = 0;
  let triangles = 0;
  r.root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    calls++;
    const g = o.geometry as T.BufferGeometry;
    triangles += (g.index ?? g.attributes.position).count / 3;
  });
  return { calls, triangles };
};

// Asked for: the 3D models stay no bigger than Captain Grumble or a Gloom Bot,
// so the automatic quality steps still keep a Fire tablet smooth.
describe('Ninja Bip cast', () => {
  let g: Rig;
  let gloom: Rig;
  beforeAll(async () => {
    // The stage module reads the saved quality level and sets a window stats object when it loads.
    vi.stubGlobal('window', {});
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    const n = await import('./ninja');
    g = n.grumble();
    gloom = n.gloomBot();
  });
  for (const [name, make] of [
    ['Sneaky Stego', stego],
    ['Swoop', swoop],
    ['Master Chomp', chomp],
    ['Bonk', bonk],
  ] as const) {
    it(`${name} is no taller than Captain Grumble and no costlier to draw`, () => {
      const b = make();
      expect(size(b).y).toBeLessThanOrEqual(size(g).y);
      expect(cost(b).calls).toBeLessThanOrEqual(cost(g).calls);
      expect(cost(b).triangles).toBeLessThanOrEqual(cost(g).triangles);
    });
  }
  for (const [name, make] of [
    ['Spinner Bot', spinnerBot],
    ['Lantern Bot', lanternBot],
    ['Poof Bot', poofBot],
    ['Bamboo Bot', bambooBot],
  ] as const) {
    it(`${name} is no taller than a Gloom Bot and no costlier to draw`, () => {
      const m = make();
      expect(size(m).y).toBeLessThanOrEqual(size(gloom).y);
      expect(cost(m).calls).toBeLessThanOrEqual(cost(gloom).calls);
      expect(cost(m).triangles).toBeLessThanOrEqual(cost(gloom).triangles);
    });
  }
});
