// Source: piece 7 of the approved 3D makeover plan: Fossil dig is in one of several places.
import { describe, expect, it, vi } from 'vitest';

describe('the place of a Fossil dig', () => {
  it('starts anywhere, moves on with each new dig, and comes back to the start', async () => {
    vi.resetModules();
    const { DIG_PLACES, digPlace } = await import('./digPlaces');
    expect(DIG_PLACES.length).toBeGreaterThanOrEqual(4);
    const first = digPlace(true, () => 0.5);
    expect(DIG_PLACES).toContain(first);
    const seen = [first];
    for (let i = 1; i < DIG_PLACES.length; i++) seen.push(digPlace(true));
    expect(new Set(seen).size).toBe(DIG_PLACES.length);
    expect(digPlace(true)).toBe(first);
  });

  it('keeps its place when a dig is picked up again, as after a bonus sound', async () => {
    vi.resetModules();
    const { digPlace } = await import('./digPlaces');
    const place = digPlace(true, () => 0.99);
    expect(digPlace(false)).toBe(place);
    expect(digPlace(false)).toBe(place);
    expect(digPlace(true)).not.toBe(place);
  });
});
