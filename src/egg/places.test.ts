// Source: piece 5 of the approved 3D makeover plan: Egg hatch is in one of several places,
// picked each round.
import { describe, expect, it, vi } from 'vitest';

describe('the place of an Egg hatch round', () => {
  it('starts anywhere, moves on with each new round, and comes back to the start', async () => {
    vi.resetModules();
    const { EGG_PLACES, roundPlace } = await import('./places');
    expect(EGG_PLACES.length).toBeGreaterThanOrEqual(4);
    const first = roundPlace(true, () => 0.5);
    expect(EGG_PLACES).toContain(first);
    const seen = [first];
    for (let i = 1; i < EGG_PLACES.length; i++) seen.push(roundPlace(true));
    expect(new Set(seen).size).toBe(EGG_PLACES.length);
    expect(roundPlace(true)).toBe(first);
  });

  it('keeps its place when a round is picked up again, as after a bonus sound', async () => {
    vi.resetModules();
    const { roundPlace } = await import('./places');
    const place = roundPlace(true, () => 0.99);
    expect(roundPlace(false)).toBe(place);
    expect(roundPlace(false)).toBe(place);
    expect(roundPlace(true)).not.toBe(place);
  });

  it('gives a letter team a wider egg in the word row than one letter', async () => {
    const { eggWide } = await import('./places');
    expect(eggWide('s')).toBeLessThan(eggWide('sh'));
    expect(eggWide('sh')).toBeLessThan(eggWide('ing'));
    expect(eggWide('a-e')).toBe(eggWide('ing'));
  });
});
