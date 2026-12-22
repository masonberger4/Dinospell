// Source: piece 6 of the approved 3D makeover plan: Letter train runs through one of several
// places.
import { describe, expect, it, vi } from 'vitest';

describe('the place of a Letter train round', () => {
  it('starts anywhere, moves on with each new round, and comes back to the start', async () => {
    vi.resetModules();
    const { TRAIN_PLACES, trainPlace } = await import('./places');
    expect(TRAIN_PLACES.length).toBeGreaterThanOrEqual(4);
    const first = trainPlace(true, () => 0.5);
    expect(TRAIN_PLACES).toContain(first);
    const seen = [first];
    for (let i = 1; i < TRAIN_PLACES.length; i++) seen.push(trainPlace(true));
    expect(new Set(seen).size).toBe(TRAIN_PLACES.length);
    expect(trainPlace(true)).toBe(first);
  });

  it('keeps its place when a round is picked up again, as after a bonus sound', async () => {
    vi.resetModules();
    const { trainPlace } = await import('./places');
    const place = trainPlace(true, () => 0.99);
    expect(trainPlace(false)).toBe(place);
    expect(trainPlace(false)).toBe(place);
    expect(trainPlace(true)).not.toBe(place);
  });

  it('gives two letters and a letter team a longer car than one letter', async () => {
    const { crateWide } = await import('./places');
    expect(crateWide('s')).toBe(1);
    expect(crateWide('s')).toBeLessThan(crateWide('sh'));
    expect(crateWide('sh')).toBeLessThan(crateWide('ing'));
    expect(crateWide('a-e')).toBe(crateWide('ing'));
  });
});
