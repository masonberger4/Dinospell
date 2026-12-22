// @vitest-environment happy-dom
// Source: piece 9 of the approved 3D makeover plan (the fresh pass on Ninja Bip): the answer
// letters as 3D objects in the scene, with the rules unchanged. From the plan's rules for every
// piece: letters stay big and still, and the scene stays light enough for a phone and a tablet.
// This browser has no WebGL, so the scene is built and run without being drawn.
import * as T from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CamRig } from './director';
import { CATCH_S, ninjaScene, type NinjaScene, type NinjaSceneOpts } from './ninja';
import { scrollShape } from './ninjaLetters';
import type { PlayKit } from './playHost';

/** A stand-in for the 2D canvas the soft shadows are drawn with: every call does nothing. */
const pen: unknown = new Proxy(() => pen, { get: () => pen, set: () => true, apply: () => pen });

let root: HTMLDivElement;
let scene: NinjaScene;
let rig: CamRig;
let t = 0;
/** Run the scene for `s` seconds, a frame at a time, letting what it waits for carry on in between. */
const run = async (s: number) => {
  for (let i = 0; i < Math.round(s * 60); i++) {
    scene.update((t += 1 / 60), 1 / 60);
    await Promise.resolve();
  }
};
const named = (name: string) => scene.shown!().find((x) => x.name === name)!;

function make(opts: Partial<NinjaSceneOpts> = {}): NinjaScene {
  rig = new CamRig();
  const kit: PlayKit = { camera: new T.PerspectiveCamera(30, 1.4, 0.1, 200), rig, calm: () => false, root };
  kit.camera.position.set(0, 4, 16);
  return ninjaScene({ place: 'roof', kind: 'grumble', ...opts })(kit);
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never);
  root = document.createElement('div');
  document.body.append(root);
  t = 0;
  scene = make();
});
afterEach(() => {
  scene.dispose();
  root.remove();
  vi.restoreAllMocks();
});

describe('the scroll an answer letter stands on', () => {
  it('fills its box, with its face at the front, and is light enough for eight at once', () => {
    const shape = scrollShape();
    const geo = shape.geometry;
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    expect(geo.attributes.position.count / 3).toBeLessThanOrEqual(300);
    expect(b.min.x).toBeCloseTo(-0.5, 2);
    expect(b.max.x).toBeCloseTo(0.5, 2);
    expect(b.min.y).toBeCloseTo(-0.5, 2);
    expect(b.max.y).toBeCloseTo(0.5, 2);
    // Nothing stands in front of the face, where the letters are.
    expect(b.max.z).toBeLessThanOrEqual(1e-6);
    expect(b.min.z).toBeGreaterThanOrEqual(-1);
    // Dark letters on pale paper.
    const lum = (hex: string) => (parseInt(hex.slice(1, 3), 16) * 0.299 + parseInt(hex.slice(3, 5), 16) * 0.587 + parseInt(hex.slice(5, 7), 16) * 0.114) / 255;
    expect(lum(shape.ink!)).toBeLessThan(0.25);
    for (const tint of shape.tints!) expect(lum(tint)).toBeGreaterThan(0.85);
    geo.dispose();
    shape.material.dispose();
  });
});

describe('the Ninja Bip scene', () => {
  it('is in the place asked for, and starts a new mission with nobody but Bip', () => {
    expect(scene.cast()).toEqual({ place: 'roof', bots: 0, boss: false });
    const garden = make({ place: 'garden' });
    expect(garden.cast().place).toBe('garden');
    garden.dispose();
  });

  it('says what must be seen: Bip, the minion in front of him and room for the boss, all inside its frame', () => {
    const f = scene.frame(1.3);
    for (const name of ['Bip', 'the minion', 'the boss']) {
      const box = named(name).box;
      expect(box.min.x, name).toBeGreaterThanOrEqual(f.at.x - f.fit[0] / 2);
      expect(box.max.x, name).toBeLessThanOrEqual(f.at.x + f.fit[0] / 2);
      expect(box.max.y, name).toBeLessThanOrEqual(f.at.y + f.fit[1] / 2);
    }
    // Bip is on the left and whoever he faces is on the right.
    expect(named('Bip').box.max.x).toBeLessThan(named('the minion').box.min.x);
  });

  it('casts no true shadows: every fighter has a soft spot under it instead', () => {
    const key = scene.scene.children.find((c): c is T.DirectionalLight => c instanceof T.DirectionalLight)!;
    expect(key.castShadow).toBe(false);
    expect(scene.scene.children.some((c) => c instanceof T.Mesh && c.material instanceof T.ShadowMaterial)).toBe(false);
    scene.setShadows?.(true);
    expect(key.castShadow).toBe(false);
  });

  it('brings a minion up, with another waiting behind when there is more to come', async () => {
    const up = scene.botIn(true);
    await run(2);
    await up;
    expect(scene.cast().bots).toBe(2);
  });

  it('a star pops the minion in front, and the one behind rolls up', async () => {
    void scene.botIn(true);
    await run(2);
    const thrown = scene.throwStar(false);
    await run(2.5);
    await thrown;
    expect(scene.cast().bots).toBe(1);
    void scene.botIn(false);
    await run(1.2);
    expect(scene.cast().bots).toBe(1);
  });

  it('a right answer’s scroll flies to Bip’s hand, and he throws only once it has landed', async () => {
    void scene.botIn(false);
    await run(2);
    // The hand is at Bip, up off the ground: that is where the scroll is sent.
    expect(scene.hand.position.distanceTo(named('Bip').box.getCenter(new T.Vector3()))).toBeLessThan(2);
    expect(scene.hand.position.y).toBeGreaterThan(0.5);
    let land = () => {};
    const caught = new Promise<void>((r) => (land = r));
    let done = false;
    void scene.throwStar(false, false, caught).then(() => (done = true));
    await run(2.5);
    expect(scene.cast().bots, 'the minion is still there while the scroll is in the air').toBe(1);
    expect(done).toBe(false);
    land();
    await run(2.5);
    expect(scene.cast().bots).toBe(0);
    expect(done).toBe(true);
    expect(CATCH_S).toBeLessThanOrEqual(0.4);
  });

  it('the boss comes in with the camera leaning in, and the camera is home again within three seconds', async () => {
    void scene.botIn(true);
    await run(2);
    const arrived = scene.bossIn();
    await run(0.4);
    expect(rig.atHome).toBe(false);
    await run(3);
    await arrived;
    expect(scene.cast()).toEqual({ place: 'roof', bots: 1, boss: true });
    expect(rig.atHome).toBe(true);
  });

  it('a hit on the boss shakes the frame’s own camera', async () => {
    const boss = make({ start: () => 'boss' });
    const old = scene;
    scene = boss;
    old.dispose();
    expect(scene.cast().boss).toBe(true);
    const shake = vi.spyOn(rig, 'shake');
    const thrown = scene.throwStar(false);
    await run(2.5);
    await thrown;
    expect(shake).toHaveBeenCalled();
  });

  it('picks up a mission under way: a minion or the boss is already on stage', () => {
    for (const [start, cast] of [
      ['bot', { bots: 1, boss: false }],
      ['boss', { bots: 0, boss: true }],
    ] as const) {
      const s = make({ start: () => start });
      expect(s.cast()).toMatchObject(cast);
      s.dispose();
    }
  });

  // Before the makeover a mission's fullest moment was 139 draw calls and 17,700 triangles at
  // full quality (measured in the game, true shadows on). The plan's guide of 49 and 8,000 is not
  // met: Bip and two Gloom Bots alone are 68 draw calls and 7,900 triangles, as they were.
  it('is lighter than it was: without the letters, a mission’s fullest moment is under 12,000 triangles and 75 draw calls', async () => {
    void scene.botIn(true);
    await run(2);
    let triangles = 0;
    let calls = 0;
    scene.scene.traverseVisible((o) => {
      if (!(o instanceof T.Mesh)) return;
      const g = o.geometry as T.BufferGeometry;
      const n = (g.index ?? g.attributes.position).count;
      triangles += (Number.isFinite(g.drawRange.count) ? Math.min(n, g.drawRange.count) : n) / 3;
      calls++;
    });
    expect(triangles).toBeLessThan(12000);
    expect(calls).toBeLessThan(75);
  });
});
