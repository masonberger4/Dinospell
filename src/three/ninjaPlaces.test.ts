// Source: piece 9 of the approved 3D makeover plan (the fresh pass on Ninja Bip): richer scenery
// on the rooftops and in the bamboo forest, and one more place. From the plan's rules for every
// piece: a scene no heavier than the Dino Battle arena, smooth on a phone and a Fire tablet, so
// each place keeps to the places kit's own budget and drops its small scenery first.
import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { NINJA_CLEAR, NINJA_PLACE_IDS, NINJA_PLACES_3D } from './ninjaPlaces';
import { makePlace } from './places';

const make = (id: (typeof NINJA_PLACE_IDS)[number], clear = {}) => makePlace(new T.Scene(), NINJA_PLACES_3D[id], { clear: { ...NINJA_CLEAR, ...clear }, detail: 0 });

describe("Ninja Bip's places", () => {
  it('are the rooftops, the bamboo forest, the castle and one more: the garden', () => {
    expect(NINJA_PLACE_IDS).toEqual(['roof', 'bamboo', 'castle', 'garden']);
    for (const id of NINJA_PLACE_IDS) expect(NINJA_PLACES_3D[id].id).toBe(id);
  });

  it.each(NINJA_PLACE_IDS)('%s costs few draw calls and stays light', (id) => {
    const cost = make(id).cost();
    // The sky, the ground and far shapes, the shaded scenery, the clouds, the glows and the drifting lights.
    expect(cost.calls).toBeLessThanOrEqual(6);
    expect(cost.triangles).toBeLessThanOrEqual(3700);
  });

  it.each(NINJA_PLACE_IDS)('%s draws less at each quality step, small scenery first', (id) => {
    const place = make(id);
    const full = place.cost().triangles;
    place.setDetail(1);
    const noSmall = place.cost().triangles;
    place.setDetail(2);
    const bare = place.cost().triangles;
    expect(noSmall).toBeLessThan(full);
    expect(bare).toBeLessThan(noSmall);
    expect(bare).toBeLessThanOrEqual(2000);
    // The big shapes are still there at the lowest step.
    expect(bare).toBeGreaterThan(300);
  });

  // The fighters stand in the middle and the answer letters in front of them, all the way to
  // the viewer; on a phone held sideways the letters stand out to the right as well.
  it.each(NINJA_PLACE_IDS)('%s keeps the fighters’ ground and the letters’ ground empty', (id) => {
    for (const clear of [{}, { x: 15.5 }]) {
      const place = make(id, clear);
      const c = place.clear;
      expect(c.front).toBeGreaterThanOrEqual(40);
      expect(place.spots.length).toBeGreaterThan(20);
      for (const s of place.spots) {
        const out = Math.abs(s.x) - s.r >= c.x - 1e-9 || s.z + s.r <= c.back + 1e-9;
        expect(out, `${id}: something ${s.r.toFixed(2)} wide stands at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`).toBe(true);
      }
    }
  });

  it.each(NINJA_PLACE_IDS)('%s lights the fighters in plain white, so they keep their own colors', (id) => {
    const look = NINJA_PLACES_3D[id].look;
    expect(look.ambient[0]).toBe('#ffffff');
    expect(look.key[0]).toBe('#ffffff');
    // The sky changes color in the top quarter of the view: the rest is behind the ground and the answers.
    expect(look.sky.filter(([at]) => at <= 0.25).length).toBeGreaterThanOrEqual(3);
  });

  it('looks the same every time', () => {
    const spots = () => JSON.stringify(make('garden').spots);
    expect(spots()).toBe(spots());
  });
});
