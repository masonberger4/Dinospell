// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as T from 'three';

// Plan, piece 4 (show kit): star bursts, sparkles, confetti and dust that any scene can fire,
// light enough for a tablet and calmer when the device asks for reduced motion.

async function kit(quality = '0', calm = false) {
  localStorage.setItem('dinospell-3d-quality', quality);
  vi.resetModules();
  const { makeShow } = await import('./show');
  const { makeBursts, BURST_MAX } = await import('./bursts');
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera();
  const show = makeShow(scene, cam);
  const bursts = makeBursts(show, cam, { calm: () => calm });
  const mesh = () => scene.children[0] as T.InstancedMesh;
  return { scene, show, bursts, mesh, BURST_MAX };
}

const at = new T.Vector3(1, 1, 0);
const NAMES = ['stars', 'sparkles', 'confetti', 'dust'] as const;

describe('bursts', () => {
  beforeEach(() => localStorage.clear());

  it.each(NAMES)('%s is one mesh in the scene, gone when it has played', async (name) => {
    const { scene, show, bursts } = await kit();
    let over = false;
    void bursts[name](at).then(() => (over = true));
    expect(scene.children).toHaveLength(1);
    expect(scene.children[0]).toBeInstanceOf(T.InstancedMesh);
    show.tick(0.5);
    expect(scene.children).toHaveLength(1);
    show.tick(2);
    expect(scene.children).toHaveLength(0);
    await Promise.resolve();
    expect(over).toBe(true);
  });

  it.each(NAMES)('%s draws every bit somewhere real on every frame', async (name) => {
    const { show, bursts, mesh } = await kit();
    void bursts[name](at);
    const m = mesh();
    for (let i = 0; i < 12; i++) {
      show.tick(0.05);
      expect(Array.from(m.instanceMatrix.array).every(Number.isFinite)).toBe(true);
    }
  });

  it('halves the bits at the lowest quality step', async () => {
    const best = await kit('0');
    void best.bursts.confetti(at, { n: 40 });
    expect(best.mesh().count).toBe(40);
    const low = await kit('2');
    void low.bursts.confetti(at, { n: 40 });
    expect(low.mesh().count).toBe(20);
  });

  it('halves the bits again for reduced motion', async () => {
    const { bursts, mesh } = await kit('0', true);
    void bursts.stars(at, { n: 12 });
    expect(mesh().count).toBe(6);
  });

  it('never draws more than the most a burst may have', async () => {
    const { bursts, mesh, BURST_MAX } = await kit();
    void bursts.dust(at, { n: 500 });
    expect(mesh().count).toBe(BURST_MAX);
  });

  it('turns confetti into a few sparkles for reduced motion', async () => {
    const full = await kit('0');
    void full.bursts.confetti(at);
    expect(full.mesh().geometry).toBeInstanceOf(T.PlaneGeometry);
    const calm = await kit('0', true);
    void calm.bursts.confetti(at);
    expect(calm.mesh().geometry).toBeInstanceOf(T.ShapeGeometry);
    expect(calm.mesh().count).toBeLessThanOrEqual(8);
  });

  it('keeps confetti above the ground', async () => {
    const { show, bursts, mesh } = await kit();
    void bursts.confetti(at);
    const m = mesh();
    for (let i = 0; i < 30; i++) {
      show.tick(0.05);
      for (let b = 0; b < m.count; b++) expect(m.instanceMatrix.array[b * 16 + 13]).toBeGreaterThan(0);
    }
  });

  it('rains the battle confetti, or sparkles for reduced motion', async () => {
    const full = await kit('0');
    full.bursts.rain(at);
    expect(full.mesh().geometry).toBeInstanceOf(T.PlaneGeometry);
    const calm = await kit('0', true);
    calm.bursts.rain(at);
    expect(calm.mesh().geometry).toBeInstanceOf(T.ShapeGeometry);
  });

  it('takes one color or a list', async () => {
    const { bursts, mesh } = await kit();
    void bursts.dust(at, { n: 4, color: '#ff0000' });
    const c = new T.Color();
    mesh().getColorAt(3, c);
    expect(c.getHexString()).toBe('ff0000');
  });
});
