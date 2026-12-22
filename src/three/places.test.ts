import * as T from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { CLEAR, LOOKS, PLACES, makePlace, type Detail } from './places';
import { Batch, SHAPES, rng, showTiers, trianglesOf } from './scenery';
import { baseScene } from './show';

const stage = globalThis as { __dino3d?: { level: number } };
const camera = () => {
  const c = new T.PerspectiveCamera(30, 1, 0.1, 200);
  c.position.set(0, 3, 9);
  return c;
};

afterEach(() => {
  delete stage.__dino3d;
});

describe('places', () => {
  it('offers at least four places, with the three the owner saw and one more', () => {
    expect(PLACES.length).toBeGreaterThanOrEqual(4);
    for (const id of ['meadow', 'beach', 'snow']) expect(PLACES).toContain(id);
  });

  it.each(PLACES)('%s costs few draw calls and stays light', (id) => {
    const place = makePlace(new T.Scene(), id, { detail: 0 });
    const cost = place.cost();
    // The sky, the ground and far hills, the shaded scenery, the clouds, the glows and the drifting lights.
    expect(cost.calls).toBeLessThanOrEqual(6);
    expect(cost.triangles).toBeLessThanOrEqual(3700);
    expect(place.group.children.length).toBe(cost.calls - 1);
  });

  it.each(PLACES)('%s draws less at each quality step, small scenery first', (id) => {
    const place = makePlace(new T.Scene(), id, { detail: 0 });
    const full = place.cost();
    place.setDetail(1);
    const noSmall = place.cost();
    place.setDetail(2);
    const bare = place.cost();
    expect(noSmall.triangles).toBeLessThan(full.triangles);
    expect(bare.triangles).toBeLessThan(noSmall.triangles);
    expect(bare.calls).toBeLessThan(full.calls);
    expect(bare.triangles).toBeLessThanOrEqual(2000);
    // The big shapes are still there at the lowest step.
    expect(bare.triangles).toBeGreaterThan(500);
    expect(place.spots.some((s) => s.tier === 2)).toBe(true);
    expect(place.spots.some((s) => s.tier === 0)).toBe(true);
  });

  it.each(PLACES)('%s keeps the middle empty', (id) => {
    for (const clear of [{}, { x: 6.5, back: -4, front: 8 }, { x: 3, back: -1.5, front: 2 }]) {
      const place = makePlace(new T.Scene(), id, { clear });
      const c = place.clear;
      expect(place.spots.length).toBeGreaterThan(30);
      for (const s of place.spots) {
        const out = Math.abs(s.x) - s.r >= c.x - 1e-9 || s.z + s.r <= c.back + 1e-9 || s.z - s.r >= c.front - 1e-9;
        expect(out, `${id}: something ${s.r.toFixed(2)} wide stands at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`).toBe(true);
      }
    }
  });

  it('uses the usual middle unless told otherwise', () => {
    expect(makePlace(new T.Scene(), 'meadow').clear).toEqual(CLEAR);
    expect(makePlace(new T.Scene(), 'meadow', { clear: { x: 6 } }).clear).toEqual({ ...CLEAR, x: 6 });
  });

  it('looks the same for the same seed and different for another', () => {
    const spots = (seed?: number) => JSON.stringify(makePlace(new T.Scene(), 'meadow', { seed }).spots);
    expect(spots()).toBe(spots());
    expect(spots(3)).toBe(spots(3));
    expect(spots(3)).not.toBe(spots(4));
  });

  it('sets the sky, the haze and the colors of the lights, and takes them away again', () => {
    const { scene, key } = baseScene();
    const ambient = scene.children.find((c) => c instanceof T.AmbientLight) as T.AmbientLight;
    const place = makePlace(scene, 'canyon');
    const look = LOOKS.canyon;
    expect(scene.background).toBeInstanceOf(T.Texture);
    expect(scene.fog).toBeInstanceOf(T.Fog);
    expect('#' + key.color.getHexString()).toBe(look.key[0]);
    expect(key.intensity).toBeCloseTo(look.key[1] * Math.PI);
    expect(key.position.toArray()).toEqual(look.key[2]);
    expect('#' + ambient.color.getHexString()).toBe(look.ambient[0]);
    expect(scene.children).toContain(place.group);
    place.dispose();
    expect(scene.children).not.toContain(place.group);
    expect(scene.background).toBeNull();
    expect(scene.fog).toBeNull();
  });

  it('starts the haze behind the middle however far back the camera stands', () => {
    const scene = new T.Scene();
    const place = makePlace(scene, 'meadow');
    const fog = scene.fog as T.Fog;
    for (const far of [9, 25]) {
      const c = camera();
      c.position.set(0, 0, far);
      place.update(0.016, c);
      expect(fog.near).toBeCloseTo(far + place.look.haze[1]);
      expect(fog.far).toBeCloseTo(far + place.look.haze[2]);
    }
  });

  it('follows the quality step of the 3D stage, unless the amount of scenery is fixed', () => {
    const place = makePlace(new T.Scene(), 'snow');
    expect(place.detail).toBe(0);
    const steps: Detail[] = [1, 2, 0];
    for (const level of steps) {
      stage.__dino3d = { level };
      place.update(0.016, camera());
      expect(place.detail).toBe(level);
    }
    place.setDetail(1);
    stage.__dino3d = { level: 2 };
    place.update(0.016, camera());
    expect(place.detail).toBe(1);
    place.setDetail('auto');
    expect(place.detail).toBe(2);
  });

  it('moves the drifting lights and the clouds, and holds them when asked to keep still', () => {
    const moved = (still: boolean) => {
      const place = makePlace(new T.Scene(), 'meadow', { still, detail: 0 });
      const lights = place.group.children.find((c) => c instanceof T.Points) as T.Points;
      const at = () => Array.from(lights.geometry.getAttribute('position').array as Float32Array).join();
      place.update(0, camera());
      const before = at();
      place.update(1.5, camera());
      return before !== at();
    };
    expect(moved(false)).toBe(true);
    expect(moved(true)).toBe(false);
  });
});

describe('packing scenery', () => {
  it('writes many pieces into one mesh, and draws fewer tiers on request', () => {
    const b = new Batch();
    const S = SHAPES();
    b.add(0, S.rock, '#ff0000', { x: 2 });
    b.add(1, S.rock, '#00ff00', { y: 1, s: 2 });
    b.add(2, S.blade, '#0000ff');
    const mesh = b.mesh(new T.MeshBasicMaterial({ vertexColors: true }));
    expect(trianglesOf(mesh)).toBe(36 + 36 + 3);
    showTiers(mesh, 1);
    expect(trianglesOf(mesh)).toBe(72);
    showTiers(mesh, 0);
    expect(trianglesOf(mesh)).toBe(36);
    // The first piece was moved 2 to the right and is red on every corner.
    const pos = mesh.geometry.getAttribute('position');
    const col = mesh.geometry.getAttribute('color');
    let mid = 0;
    for (let i = 0; i < S.rock.getAttribute('position').count; i++) {
      mid += pos.getX(i);
      expect([col.getX(i), col.getY(i), col.getZ(i)]).toEqual([1, 0, 0]);
    }
    expect(mid / S.rock.getAttribute('position').count).toBeCloseTo(2);
  });

  it('fades a piece to a second color at its top', () => {
    const b = new Batch();
    b.add(0, SHAPES().trunk, '#000000', { top: '#ffffff' });
    const g = b.mesh(new T.MeshBasicMaterial()).geometry;
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    for (let i = 0; i < pos.count; i++) expect(col.getX(i)).toBeCloseTo(pos.getY(i));
  });

  it('gives repeatable random numbers between 0 and 1', () => {
    const [a, b] = [rng(5), rng(5)];
    for (let i = 0; i < 50; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
    }
  });
});
