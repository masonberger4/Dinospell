// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as T from 'three';

// Plan: "Lowest quality step caps trail at 24 shapes" (Bip outfits, trails).
async function shapesAfterBurst(quality: string, n: number) {
  localStorage.setItem('dinospell-3d-quality', quality);
  vi.resetModules();
  const { makeTrail } = await import('./trail');
  const scene = new T.Scene();
  const trail = makeTrail(scene, new T.PerspectiveCamera(), 'trail:rainbow')!;
  trail.burst(new T.Vector3(), n);
  trail.update(0.01);
  const mesh = scene.children[0] as T.InstancedMesh;
  // Camera is unrotated, so the matrix's first element is the shape's scale.
  let alive = 0;
  for (let i = 0; i < mesh.count; i++) if (mesh.instanceMatrix.array[i * 16] > 0) alive++;
  return alive;
}

describe('trail shape cap', () => {
  beforeEach(() => localStorage.clear());

  it('keeps 24 shapes at the lowest quality step when 40 are burst', async () => {
    expect(await shapesAfterBurst('2', 40)).toBe(24);
  });

  it('keeps all 40 at the best quality step', async () => {
    expect(await shapesAfterBurst('0', 40)).toBe(40);
  });
});
