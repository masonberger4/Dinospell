import * as T from 'three';
import type { OwnPlace, PlaceLook } from './places';
import { SHAPES, mix, type Build, type Clear, type MoteSpec, type Tier } from './scenery';

// The places Ninja Bip is played in: rooftops at sunset, a bamboo forest in the morning, a
// castle courtyard under the moon and a blossom garden. Each is laid out with the places kit
// (places.ts), so a whole place is the kit's five or six draw calls and follows the quality
// step by itself: small scenery goes first.
//
// The fighters stand in the middle, which stays empty, and the answer letters stand on the
// ground in front of them, all the way to the viewer. So the scenery is behind the middle and
// out to its sides, and the ground runs on to the front.

export type NinjaPlace = 'roof' | 'bamboo' | 'castle' | 'garden';
export const NINJA_PLACE_IDS: readonly NinjaPlace[] = ['roof', 'bamboo', 'castle', 'garden'];

/** What a place keeps empty: the fighters' ground, and everything in front of it for the letters. */
export const NINJA_CLEAR: Clear = { x: 6.6, back: -2.6, front: 45 };

/**
 * The sky is only the top of the picture: the picture runs on behind the answers, and the
 * camera looks a little down. So a sky's colors change in the top quarter of the view.
 */
const sky = (top: string, mid: string, low: string): [number, string][] => [
  [0, top],
  [0.12, mid],
  [0.25, low],
  [1, low],
];

/** The even white light the fighters are drawn in everywhere, so they keep their own colors. */
const LIGHT: Pick<PlaceLook, 'ambient' | 'key'> = { ambient: ['#ffffff', 0.6], key: ['#ffffff', 0.4, [-5, 9, 6]] };

// ------------------------------------------------------------------ shapes
/** Flat faces: each one gets a shade of its own. */
function facet(g: T.BufferGeometry): T.BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g;
  if (f !== g) g.dispose();
  f.computeVertexNormals();
  return f;
}

/** The shapes these places add to the kit's own. All stand on y = 0 and are one unit tall. */
function makeParts() {
  return {
    /** A box one unit each way. */
    box: new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    /** A roof: four flat sides up to a point, over a base one unit square. */
    roof: facet(new T.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.5, 0)),
    /** A round post or drum with a flat top. */
    drum: new T.CylinderGeometry(1, 1, 1, 8, 1, false).translate(0, 0.5, 0),
    /** A row of roof tiles: half a pipe lying along x, one unit long, its round side up. */
    tiles: new T.CylinderGeometry(1, 1, 1, 6, 1, true, 0, Math.PI).rotateZ(Math.PI / 2),
  };
}
type Parts = ReturnType<typeof makeParts>;

/** Build a place with the extra shapes at hand, and let them go afterwards. */
function withParts(lay: (b: Build, P: Parts) => MoteSpec | null): (b: Build) => MoteSpec | null {
  return (b) => {
    const P = makeParts();
    try {
      return lay(b, P);
    } finally {
      Object.values(P).forEach((g) => g.dispose());
    }
  };
}

const lie = { rx: -Math.PI / 2 };

/** Something of the place's own stands here: nothing small is dropped on it. */
const stand = (b: Build, tier: Tier, x: number, z: number, r: number) => void b.spots.push({ x, z, r, tier });

/** A lit window, or any small flat mark, facing the viewer. `x`, `y` is the middle of its bottom edge. */
const pane = (b: Build, tier: Tier, x: number, y: number, z: number, w: number, h: number, color: string) => b.flat.add(tier, SHAPES().strip, color, { x, y, z, s: [w / 2, h, 1] });

/** A paper lantern that gives off light: a round body with a dark cap above and below. */
function lantern(b: Build, P: Parts, tier: Tier, x: number, y: number, z: number, s: number, color: string, cap: string): void {
  b.flat.add(tier, SHAPES().ballB, color, { x, y, z, s: [0.42 * s, 0.52 * s, 0.42 * s], top: mix(color, '#fff3c0', 0.55) });
  for (const dy of [0.46, -0.58]) b.lit.add(tier, P.drum, cap, { x, y: y + dy * s, z, s: [0.2 * s, 0.12 * s, 0.2 * s] });
}

/** A stone garden lantern: a foot, a post, a box of light and a cap. */
function stoneLantern(b: Build, P: Parts, tier: Tier, x: number, z: number, s: number, stone: string, power = 1): void {
  const dark = mix(stone, '#30364a', 0.25);
  b.lit.add(tier, P.drum, dark, { x, z, s: [0.42 * s, 0.16 * s, 0.42 * s] });
  b.lit.add(tier, P.drum, stone, { x, y: 0.16 * s, z, s: [0.16 * s, 0.75 * s, 0.16 * s] });
  b.lit.add(tier, P.box, stone, { x, y: 0.9 * s, z, s: [0.62 * s, 0.1 * s, 0.62 * s] });
  b.flat.add(tier, P.box, '#ffe9a8', { x, y: 1.0 * s, z, s: [0.44 * s, 0.4 * s, 0.44 * s], top: '#fff8dc' });
  b.lit.add(tier, P.roof, dark, { x, y: 1.4 * s, z, s: [0.95 * s, 0.4 * s, 0.95 * s], top: stone });
  b.light(tier, x, 1.2 * s, z, 2.2 * s * power, '#ffdf8a');
  b.shade(tier, x, z, 0.8 * s);
  stand(b, tier, x, z, 0.5 * s);
}

/** A potted plant: a round pot with a small round bush in it. */
function pot(b: Build, P: Parts, tier: Tier, x: number, z: number, s: number, clay: string, leaves: [string, string]): void {
  b.lit.add(tier, P.drum, clay, { x, z, s: [0.4 * s, 0.5 * s, 0.4 * s] });
  b.lit.add(tier, P.drum, mix(clay, '#ffffff', 0.2), { x, y: 0.44 * s, z, s: [0.46 * s, 0.1 * s, 0.46 * s] });
  b.lit.add(tier, SHAPES().ballB, leaves[0], { x, y: 0.95 * s, z, s: [0.62 * s, 0.5 * s, 0.62 * s], top: mix(leaves[0], '#fffbd0', 0.2) });
  b.lit.add(tier, SHAPES().ballC, leaves[1], { x: x + 0.3 * s, y: 1.25 * s, z: z + 0.1 * s, s: 0.36 * s });
  b.shade(tier, x, z, 0.8 * s);
  stand(b, tier, x, z, 0.5 * s);
}

// ------------------------------------------------------------------- roof
/** A far tower of stacked floors, each with a wide roof: only a hazy shape, so it is not shaded. */
function tower(b: Build, P: Parts, x: number, z: number, floors: number, wall: string, roof: string): void {
  for (let i = 0; i < floors; i++) {
    const w = 3.2 - i * 0.45;
    b.flat.add(0, P.box, wall, { x, y: 0.1 + i * 2.2, z, s: [w, 1.8, w], top: mix(wall, '#ffffff', 0.14) });
    b.flat.add(0, P.roof, roof, { x, y: 1.85 + i * 2.2, z, s: [w * 1.45, 0.9, w * 1.45], top: mix(roof, '#ffd9c0', 0.3) });
    // A lit window on every floor but the top one.
    if (i < floors - 1) pane(b, 1, x + (i % 2 ? 0.45 : -0.45), 0.6 + i * 2.2, z + w / 2 + 0.05, 0.5, 0.75, '#ffe9a0');
  }
}

/** A lower roof nearby, seen over the ridge: walls, a wide hipped roof and a lit window or two. */
function house(b: Build, P: Parts, tier: Tier, x: number, z: number, w: number, h: number, d: number, wall: string, roof: string, lights: number[] = []): void {
  b.lit.add(tier, P.box, wall, { x, z, s: [w, h, d] });
  b.lit.add(tier, P.roof, roof, { x, y: h, z, s: [w * 1.25, Math.min(w, d) * 0.42, d * 1.3], top: mix(roof, '#ffd9c0', 0.25) });
  for (const dx of lights) {
    pane(b, 1, x + dx, h * 0.38, z + d / 2 + 0.03, 0.62, h * 0.34, '#ffe08a');
    b.glow.add(1, x + dx, h * 0.55, z + d / 2 + 0.1, 2, 2, '#ffc061', { power: 0.35 });
  }
  stand(b, tier, x, z, Math.max(w, d) * 0.7);
}

/** A cat asleep on the ridge. */
function cat(b: Build, x: number, y: number, z: number, s: number, fur: string): void {
  const S = SHAPES();
  const dark = mix(fur, '#3a2a4a', 0.3);
  b.lit.add(1, S.ballB, fur, { x, y: y + 0.2 * s, z, s: [0.46 * s, 0.24 * s, 0.3 * s] });
  b.lit.add(1, S.ballC, fur, { x: x - 0.42 * s, y: y + 0.22 * s, z: z + 0.08 * s, s: 0.2 * s });
  for (const dz of [-0.08, 0.2]) b.lit.add(1, S.leaf, dark, { x: x - 0.44 * s, y: y + 0.36 * s, z: z + dz * s, s: [0.07 * s, 0.16 * s, 0.07 * s] });
  b.lit.add(1, S.ballC, dark, { x: x + 0.44 * s, y: y + 0.1 * s, z: z + 0.16 * s, s: [0.2 * s, 0.07 * s, 0.09 * s] });
}

const ROOF: OwnPlace = {
  id: 'roof',
  look: { sky: sky('#8a6fd6', '#ff9f9a', '#ffe2a0'), haze: ['#ffc7a6', 13, 74], ground: '#8473cf', ...LIGHT },
  build: withParts((b, P) => {
    const S = SHAPES();
    const cx = b.clear.x;
    const RIDGE = -6;
    b.ground('#8473cf', '#7867c4');
    // The roof they stand on: rows of round tiles from the ridge to the viewer.
    for (let z = RIDGE + 0.6, i = 0; z < 15; z += 1.05, i++) b.lit.add(z > 6 ? 1 : 0, P.tiles, i % 2 ? '#a797ee' : '#a090e8', { z, s: [70, 0.16, 0.2] });
    // Behind the ridge the roof ends: evening mist, with the town's roofs standing out of it.
    b.flat.add(0, S.strip, '#f6b9a4', { ...lie, y: -0.03, z: RIDGE - 0.2, s: [90, 80, 1], top: '#ffc7a6' });
    b.lit.add(0, P.box, '#6f5cc0', { y: -0.2, z: RIDGE, s: [70, 0.75, 0.5] });
    b.lit.add(0, P.tiles, '#b9aaf5', { y: 0.55, z: RIDGE, s: [70, 0.2, 0.3] });

    // The setting sun and its light on the mist.
    b.glow.add(0, -12, 7, -52, 13, 13, '#fff3c4', { disc: true });
    b.glow.add(0, -12, 0.6, -40, 34, 3.2, '#ffe2a0', { power: 0.3 });
    b.clouds('#ffd2c4', 10.5, -48);
    b.ridge(-30, -58, 22, 5.5, '#c99ad6');
    b.ridge(6, -62, 26, 4.4, '#d3a6d9');
    b.ridge(36, -58, 20, 6, '#c99ad6');
    for (const [x, z, n] of [
      [-22, -40, 4],
      [-8, -46, 3],
      [9, -42, 5],
      [26, -48, 3],
      [-36, -50, 3],
      [38, -44, 4],
    ])
      tower(b, P, x, z, n, '#b58ad6', '#8f63c2');

    // The town's nearer roofs, lower than this one.
    house(b, P, 0, -13, -13, 6.5, 1.5, 4.5, '#b9a2e6', '#7d5fc0', [-1.4, 1.3]);
    house(b, P, 0, 12, -15, 7.5, 2.1, 5, '#c3aaea', '#8a66c8', [-1.8, 0.2, 2]);
    house(b, P, 1, -3.5, -24, 6, 1.6, 4, '#b79fe2', '#7d5fc0', [0.9]);
    house(b, P, 1, -27, -20, 7, 2.4, 5, '#b9a2e6', '#8a66c8', [-1.5, 1.5]);
    house(b, P, 1, 27, -22, 7, 3, 5, '#c3aaea', '#7d5fc0', [0]);

    // Paper lanterns on posts along the ridge, glowing warm. None stands behind Bip's antenna
    // bulb: on a narrow screen one shows in the gap between him and the minion.
    const posts = [-12.5, -6.2, -1, 5.6, 11.5];
    for (const x of posts) {
      b.lit.add(0, P.box, '#6a55a8', { x, z: RIDGE - 0.4, s: [0.14, 3.4, 0.14] });
      b.lit.add(0, P.box, '#6a55a8', { x, y: 3.2, z: RIDGE - 0.15, s: [0.14, 0.14, 0.6] });
      lantern(b, P, 0, x, 2.6, RIDGE, 1, '#ff8f4d', '#5a3f8f');
      b.light(0, x, 2.6, RIDGE, 3, '#ff9a4d');
    }
    // Strings of little lanterns from post to post, sagging in the middle.
    const tints = ['#ffd34d', '#ff8fa3', '#9ff5ff', '#ffb36b'];
    for (let p = 0; p + 1 < posts.length; p++) {
      const [x0, x1] = [posts[p], posts[p + 1]];
      const n = Math.max(3, Math.round((x1 - x0) / 1.5));
      for (let i = 1; i < n; i++) {
        const k = i / n;
        b.flat.add(1, S.ballC, tints[(i + p) % 4], { x: x0 + (x1 - x0) * k, y: 3.3 - Math.sin(Math.PI * k) * (0.5 + (x1 - x0) * 0.05), z: RIDGE - 0.4, s: [0.13, 0.17, 0.13] });
      }
    }
    cat(b, 3.3, 0.72, RIDGE, 1.25, '#f0e6ff');

    // Out at the roof's edges: potted plants and a water tub.
    const green: [string, string] = ['#58b98a', '#7fd0a0'];
    for (const [side, d, z, s] of [
      [-1, 1.3, -3.6, 1.2],
      [1, 1.6, -4.2, 1.35],
      [-1, 3.4, 0.4, 1.1],
      [1, 4.2, -1.2, 1.2],
    ])
      pot(b, P, 1, side * (cx + d), z, s, '#c9785a', green);
    b.lit.add(1, P.drum, '#8f6cc0', { x: cx + 3.2, z: -4.6, s: [0.6, 0.9, 0.6] });
    b.flat.add(1, S.disc, '#9ff5ff', { x: cx + 3.2, y: 0.92, z: -4.6, s: 0.5 });
    stand(b, 1, cx + 3.2, -4.6, 0.7);
    b.scatter(8, [-16, 16, -5, -3], 0.3, (x, z, i) => b.pebble(2, x, z, b.rand(0.1, 0.16), i % 2 ? '#bdaef5' : '#6f5cc0'));
    b.scatter(6, [-18, 18, -4.6, 3], 0.4, (x, z) => b.tuft(2, x, z, b.rand(0.8, 1.2), ['#7fd0a0', '#58b98a']));
    // Sparks of lantern light drifting over the ridge.
    return { n: 18, box: [-15, 15, 0.8, 5, -12, -3.4], colors: ['#ffd070', '#ffb36b', '#fff0b8'], size: 0.17, kind: 'float' };
  }),
};

// ----------------------------------------------------------------- bamboo
/** One bamboo stalk: a tall stem with pale rings, leaning a little, and sprays of leaves near its top. */
function bamboo(b: Build, tier: Tier, x: number, z: number, tall: number, r: number, stem: string, rings: number, leaves: number): void {
  const S = SHAPES();
  const lean = b.rand(-0.035, 0.035);
  const tilt = b.rand(-0.03, 0.03);
  const at = (y: number): [number, number] => [x - Math.sin(lean) * y, z + Math.sin(tilt) * y];
  b.lit.add(tier, S.trunk, stem, { x, y: -0.3, z, rz: lean, rx: tilt, s: [r, tall + 0.3, r], top: mix(stem, '#f3f7a8', 0.3) });
  for (let k = 0; k < rings; k++) {
    const y = 1.6 + k * 3.1;
    const [rx, rz] = at(y);
    b.lit.add(tier === 0 ? 1 : 2, S.trunk, '#d7ea8f', { x: rx, y, z: rz, rz: lean, rx: tilt, s: [r * 1.3, 0.12, r * 1.3] });
  }
  for (let k = 0; k < leaves; k++) {
    const y = tall * (0.42 + 0.5 * (k / Math.max(1, leaves - 1))) + b.rand(-0.4, 0.4);
    const [lx, lz] = at(y);
    const side = k % 2 ? 1 : -1;
    b.lit.add(tier === 0 ? 1 : 2, S.leaf, k % 3 ? '#4fae3e' : '#6cc24a', { x: lx, y, z: lz, ry: b.rand(-0.5, 0.5), rz: side * b.rand(1.25, 1.9), s: [0.22, b.rand(1.3, 1.9), 0.07] });
  }
  b.shade(tier, x, z, r * 4);
  stand(b, tier, x, z, r * 2);
}

const BAMBOO: OwnPlace = {
  id: 'bamboo',
  look: { sky: sky('#7fd6f2', '#c9f2e6', '#f1fbe0'), haze: ['#e3f7e2', 5, 46], ground: '#9bd97a', ...LIGHT },
  build: withParts((b, P) => {
    const cx = b.clear.x;
    b.ground('#9bd97a', '#86cc6c');
    b.pool('#aee48a');
    b.patch(0, -9, -6, 5, 2.2, '#8dcf6e', 0.3);
    b.patch(0, 10, -8, 6, 2.4, '#a9e086', -0.2);
    b.patch(1, 3, 7, 7, 1.8, '#a9e086');
    b.patch(1, -8, 4, 4.5, 1.5, '#8dcf6e', 0.2);
    // Stepping stones wandering off into the forest.
    for (const [x, z, r] of [
      [-2.2, -3.6, 0.62],
      [-0.9, -5.1, 0.55],
      [0.7, -6.4, 0.6],
      [1.6, -8.2, 0.5],
      [1.1, -10, 0.52],
      [-0.4, -11.8, 0.46],
    ])
      b.patch(1, x, z, r, r * 0.72, '#cfd8d0', x);
    b.ridge(-24, -56, 22, 4.6, '#a9dcb0');
    b.ridge(20, -58, 26, 5.4, '#b5e3ba');
    b.clouds('#ffffff', 11, -48);
    // Morning sun coming down between the stalks.
    for (const [x, z, w] of [
      [-6.5, -12, 2.6],
      [3.5, -15, 3.2],
      [11, -10, 2.2],
    ])
      b.glow.add(1, x, 6.5, z, w, 15, '#fff7c2', { power: 0.09 });
    b.glow.add(0, 7, 8.5, -50, 6, 6, '#fffbe0', { disc: true, power: 0.6 });

    // Thick stalks close by at both sides, then the forest behind: thinner and paler the farther away.
    for (const [side, d, z] of [
      [-1, 2.9, 1],
      [-1, 4.4, -1.5],
      [1, 3.4, 0.5],
      [1, 5.4, -2],
      [-1, 1.2, -3.4],
      [1, 1.6, -4.2],
    ])
      bamboo(b, 0, side * (cx + d), z, 16, 0.24, '#6cc24a', 4, 5);
    let near = 0;
    for (let i = 0, tries = 0; i < 38 && tries < 400; tries++) {
      const x = b.rand(-27, 27);
      const z = b.rand(-30, -3.6);
      // The middle stays open behind the fighters, so they stand out against the pale haze.
      if (Math.abs(x) < 7 && z > -9.5) continue;
      if (!b.free(x, z, 0.6) || b.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.1)) continue;
      const far = z < -14;
      if (!far && ++near > 16) continue;
      bamboo(b, far ? 1 : 0, x, z, far ? 14 : 16, far ? 0.19 : 0.22, far ? '#84cd6a' : '#6cc24a', far ? 0 : 3, far ? 3 : 4);
      i++;
    }
    stoneLantern(b, P, 0, -8.6, -4.4, 1.15, '#c9d2cb', 0.7);
    for (const [x, z, s] of [
      [-(cx + 0.7), 2.5, 0.6],
      [cx + 0.6, 2, 0.45],
      [5.4, -3.6, 0.8],
      [-5.2, -3.5, 0.7],
      [12.5, -6, 0.9],
    ])
      b.rock(1, x, z, s, '#c9d2cb', '#8fd070');
    const fern: [string, string] = ['#3f9d52', '#67c15a'];
    for (const [x, z, s] of [
      [-7.4, -3.4, 1.1],
      [4.2, -4.6, 1],
      [8.6, -3.5, 1.2],
      [-11.5, -5.6, 1.2],
      [-3.4, -7.4, 0.9],
    ])
      b.fern(1, x, z, s, fern);
    const petals = ['#ffffff', '#ffd1e3', '#fff3a8'];
    b.scatter(10, [-15, 15, -9, -2.8], 0.3, (x, z, i) => b.flower(2, x, z, b.rand(1, 1.5), petals[i % 3], '#3f9d52'));
    b.scatter(10, [-17, 17, -9, 3], 0.25, (x, z) => b.tuft(2, x, z, b.rand(0.9, 1.5), ['#5fae48', '#79c85a']));
    b.scatter(6, [-14, 14, -8, -3], 0.3, (x, z) => b.pebble(2, x, z, b.rand(0.12, 0.2), '#dfe6e0'));
    // Leaves drifting down.
    return { n: 22, box: [-16, 16, 0.5, 9, -14, -3.4], colors: ['#8fd36a', '#c9e88a', '#f3f0a0'], size: 0.2, kind: 'fall', solid: true };
  }),
};

// ----------------------------------------------------------------- castle
/** A torch on a post: a flame that gives off light. */
function torch(b: Build, P: Parts, x: number, z: number): void {
  const S = SHAPES();
  b.lit.add(0, P.box, '#4a3f66', { x, z, s: [0.2, 2.8, 0.2] });
  b.lit.add(0, P.drum, '#3a3050', { x, y: 2.7, z, s: [0.3, 0.2, 0.3] });
  b.flat.add(0, S.cone, '#ff9a3d', { x, y: 2.85, z, s: [0.34, 1.05, 0.34], top: '#ffe27a' });
  b.flat.add(1, S.cone, '#ffe27a', { x, y: 2.85, z: z + 0.05, s: [0.17, 0.6, 0.17], top: '#fff8d0' });
  b.light(0, x, 3.3, z, 3.4, '#ffb347');
  b.shade(1, x, z, 0.6);
  stand(b, 0, x, z, 0.4);
}

const CASTLE: OwnPlace = {
  id: 'castle',
  look: { sky: sky('#1d1f5a', '#4a4a9c', '#9b8fd6'), haze: ['#6a62b8', 13, 74], ground: '#8a86b4', ...LIGHT },
  build: withParts((b, P) => {
    const S = SHAPES();
    const cx = b.clear.x;
    const WALL = -24;
    b.ground('#8a86b4', '#7672a6');
    // Rows of paving, all the way to the viewer, and a star set into the courtyard floor.
    for (let i = 0; i < 16; i++) {
      const z = -8 + i * 1.6 + (i % 2) * 0.2;
      b.flat.add(z > 6 ? 1 : 0, S.strip, '#6f6b9c', { ...lie, y: -0.025, z: z + 0.06, s: [45, 0.12, 1] });
    }
    b.flat.add(1, S.star, '#a5a2cc', { x: 0.6, y: -0.022, z: -0.2, s: 2.6 });

    // The moon, its ring of light and the stars.
    b.glow.add(0, -7, 8, -54, 8, 8, '#fff8dc', { disc: true });
    b.glow.add(0, -7, 8, -54.2, 18, 18, '#d9d4ff', { power: 0.3 });
    for (let i = 0; i < 34; i++) {
      const s = b.rand(0.5, 1.1);
      b.glow.add(i % 3 ? 1 : 0, b.rand(-46, 46), b.rand(6.5, 26), -56, s, s, '#ffffff', { disc: true, power: 0.9 });
    }
    b.clouds('#5f5aa8', 12, -50);
    b.ridge(-28, -60, 24, 5, '#4f4a94', '#6a62b8');
    b.ridge(26, -62, 28, 5.6, '#4f4a94', '#6a62b8');

    // The wall behind the fighters, with battlements, towers and their lit windows.
    b.lit.add(0, P.box, '#6b66a8', { z: WALL, s: [90, 5, 1.6] });
    for (let x = -44; x <= 44; x += 2.4) b.lit.add(Math.abs(x) > 22 ? 1 : 0, P.box, '#6b66a8', { x, y: 5, z: WALL, s: [1.2, 1.1, 1.6] });
    for (const [x, h, flag] of [
      [-20, 5.5, '#ff8fa3'],
      [-2, 7, '#ffd34d'],
      [14, 6, '#9ff5ff'],
      [28, 5, '#ff8fa3'],
      [-36, 5, '#ffd34d'],
    ] as [number, number, string][]) {
      b.lit.add(0, P.drum, '#736eb2', { x, z: WALL, s: [1.85, h, 1.85], top: '#817cc0' });
      b.lit.add(0, S.cone, '#b0486a', { x, y: h, z: WALL, s: [2.4, 3, 2.4], top: '#d0688a' });
      pane(b, 1, x, h * 0.5, WALL + 1.9, 0.6, 1.1, '#ffe08a');
      b.glow.add(1, x, h * 0.5 + 0.5, WALL + 2, 2.6, 2.6, '#ffc061', { power: 0.4 });
      // A flag on the top.
      b.lit.add(1, P.box, '#4a3f66', { x, y: h + 3, z: WALL, s: [0.08, 1.3, 0.08] });
      b.flat.add(1, S.peak, flag, { x: x + 0.45, y: h + 3.75, z: WALL, rz: -Math.PI / 2, s: [0.28, 0.9, 1] });
    }
    // The gate, shut for the night, and banners on the wall.
    pane(b, 0, 6.5, 0, WALL + 0.85, 3.2, 3.2, '#4a4580');
    b.flat.add(0, S.fan, '#4a4580', { x: 6.5, y: 3.2, z: WALL + 0.85, s: [1.6, 1.1, 1] });
    for (const [x, c] of [
      [-11, '#ff8fa3'],
      [-6.5, '#9ff5ff'],
      [20.5, '#ffd34d'],
      [-27, '#9ff5ff'],
    ] as [number, string][]) {
      pane(b, 1, x, 1.9, WALL + 0.86, 1.1, 2.3, c);
      b.flat.add(1, S.peak, c, { x, y: 1.9, z: WALL + 0.86, rz: Math.PI, s: [0.55, 0.6, 1] });
    }

    // Torches on posts, glowing warm; the left pair stands wide of Bip.
    for (const x of [-12, -8, 6, 11]) torch(b, P, x, -9);
    // Round hedges at the foot of the wall, and barrels and crates out at the sides.
    const hedge: [string, string] = ['#3f8f6a', '#56a87c'];
    for (const [x, z, s] of [
      [-15.5, -20.5, 2],
      [-7, -21, 1.7],
      [1.5, -20.5, 2.1],
      [11, -21, 1.8],
      [19.5, -20.5, 2.2],
      [-10.4, -11.5, 1.3],
      [9, -12.5, 1.4],
    ])
      b.bush(z > -15 ? 1 : 0, x, z, s, hedge);
    for (const [side, d, z, s] of [
      [-1, 1.4, -4.6, 1],
      [-1, 2.9, -4, 0.8],
      [1, 2.2, -5.2, 1],
    ]) {
      const x = side * (cx + d);
      b.lit.add(1, P.drum, '#9a6a4c', { x, z, s: [0.55 * s, 1.1 * s, 0.55 * s], top: '#b98660' });
      for (const y of [0.25, 0.8]) b.lit.add(2, P.drum, '#5a4a70', { x, y: y * s, z, s: [0.58 * s, 0.08 * s, 0.58 * s] });
      b.shade(1, x, z, 0.9 * s);
      stand(b, 1, x, z, 0.6 * s);
    }
    for (const [x, z, s, turn] of [
      [cx + 3.9, -4.3, 1.1, 0.3],
      [cx + 4.2, -4.1, 0.7, -0.2],
      [-(cx + 4.6), -3.2, 0.9, 0.5],
    ]) {
      const up = s === 0.7 ? 1.1 : 0;
      b.lit.add(1, P.box, '#b98660', { x, y: up, z, ry: turn, s });
      b.shade(1, x, z, s);
      stand(b, 1, x, z, s * 0.7);
    }
    pot(b, P, 1, -(cx + 0.9), -3.4, 1.1, '#77719f', ['#56a87c', '#7fd0a0']);
    pot(b, P, 1, cx + 0.8, -3.6, 1.2, '#77719f', ['#56a87c', '#7fd0a0']);
    b.scatter(8, [-16, 16, -8, -3], 0.3, (x, z, i) => b.pebble(2, x, z, b.rand(0.1, 0.18), i % 2 ? '#a5a2cc' : '#6f6b9c'));
    b.scatter(8, [-18, 18, -19, -3.2], 0.4, (x, z) => b.tuft(2, x, z, b.rand(0.8, 1.3), ['#56a87c', '#3f8f6a']));
    // Fireflies in the courtyard.
    return { n: 20, box: [-16, 16, 0.6, 4.6, -18, -3.4], colors: ['#f6ff9a', '#bdf7a0', '#ffe27a'], size: 0.16, kind: 'float' };
  }),
};

// ----------------------------------------------------------------- garden
/** A red bridge arching over the pond, with a rail on each side. */
function bridge(b: Build, P: Parts, x: number, z: number, long: number, rise: number): void {
  const N = 7;
  for (let i = 0; i < N; i++) {
    const k = (i + 0.5) / N - 0.5;
    const y = rise * (1 - (2 * k) ** 2);
    const slope = Math.atan((-8 * rise * k) / long);
    b.lit.add(0, P.box, '#d9534f', { x: x + k * long, y: y - 0.1, z, rz: slope, s: [long / N + 0.12, 0.16, 1.5], top: '#ee7a6c' });
    for (const dz of [-0.75, 0.75]) {
      if (i % 2 === 0) b.lit.add(1, P.box, '#b23b3b', { x: x + k * long, y, z: z + dz, s: [0.12, 0.7, 0.12] });
      b.lit.add(1, P.box, '#b23b3b', { x: x + k * long, y: y + 0.62, z: z + dz, rz: slope, s: [long / N + 0.1, 0.1, 0.1] });
    }
  }
  stand(b, 0, x, z, long / 2);
}

/** A small tea house: a floor on posts, pale walls with a lit window, and a wide roof. */
function teaHouse(b: Build, P: Parts, x: number, z: number, s: number): void {
  b.lit.add(0, P.box, '#9a6a4c', { x, z, s: [4.4 * s, 0.4 * s, 3.4 * s] });
  b.lit.add(0, P.box, '#fff3dc', { x, y: 0.4 * s, z, s: [3.6 * s, 1.9 * s, 2.6 * s], top: '#ffffff' });
  for (const dx of [-1.95, 1.95]) b.lit.add(1, P.box, '#7a4b3a', { x: x + dx * s, y: 0.4 * s, z: z + 1.45 * s, s: [0.16 * s, 1.9 * s, 0.16 * s] });
  b.lit.add(0, P.roof, '#c0504d', { x, y: 2.3 * s, z, s: [5.6 * s, 1.5 * s, 4.6 * s], top: '#e58a7a' });
  pane(b, 1, x - 0.7 * s, 0.9 * s, z + 1.32 * s, 0.9 * s, 1 * s, '#ffe9a8');
  pane(b, 1, x + 0.85 * s, 0.4 * s, z + 1.32 * s, 0.8 * s, 1.5 * s, '#b98660');
  b.shade(0, x, z + 0.4, 3.2 * s);
  stand(b, 0, x, z, 2.8 * s);
}

const GARDEN: OwnPlace = {
  id: 'garden',
  look: { sky: sky('#7cc4f5', '#cfeaff', '#ffe9f2'), haze: ['#ffe6ee', 8, 70], ground: '#a6dc86', ...LIGHT },
  build: withParts((b, P) => {
    const S = SHAPES();
    const cx = b.clear.x;
    b.ground('#a6dc86', '#93d07a');
    b.pool('#b6e596');
    b.patch(0, -10, -5.5, 5, 2, '#98d47c', 0.2);
    b.patch(1, 2, 8, 8, 1.8, '#b6e596');
    b.patch(1, -9, 4.5, 4, 1.4, '#98d47c', -0.2);
    // A gravel path across the garden, behind the fighters, and stepping stones off it.
    b.flat.add(0, S.strip, '#efe3c8', { ...lie, y: -0.028, z: -3.5, s: [45, 1.5, 1] });
    for (const [x, z, r] of [
      [-3.4, -6.2, 0.6],
      [-4.6, -7.9, 0.55],
      [-5.2, -9.8, 0.58],
      [-5.6, -11.6, 0.5],
    ])
      b.patch(1, x, z, r, r * 0.72, '#d6dcd6', x);

    b.mountain(9, -62, 21, 9.5, '#9db9e6', '#ffffff');
    b.ridge(-30, -58, 24, 4.6, '#a6d9b4');
    b.ridge(34, -60, 22, 4.2, '#b2e0bd');
    b.hill(-21, -30, 13, 3.2, '#8fd08a');
    b.hill(20, -34, 15, 3, '#9ad892');
    b.clouds('#ffffff', 11.5, -50);
    b.glow.add(0, -14, 10, -54, 9, 9, '#fffbe0', { disc: true, power: 0.85 });

    // The pond and its red bridge, lily pads and all.
    const [px, pz] = [9.2, -10.5];
    b.patch(0, px, pz, 7.4, 3.5, '#dff3c2');
    b.flat.add(0, S.disc, '#7fd3f2', { x: px, y: -0.026, z: pz, s: [6.9, 1, 3.1] });
    b.flat.add(1, S.disc, '#a8e6fb', { x: px - 1.6, y: -0.022, z: pz - 0.5, s: [3.2, 1, 1] });
    bridge(b, P, px - 0.4, pz, 8.2, 1.3);
    for (const [dx, dz, r] of [
      [-4.6, 1.5, 0.46],
      [-3, 2.2, 0.38],
      [3.6, 1.7, 0.42],
      [4.9, 0.4, 0.36],
      [1.5, 2.5, 0.34],
    ]) {
      b.flat.add(1, S.spot, '#58b56a', { x: px + dx, y: -0.018, z: pz + dz, s: [r, 1, r * 0.7] });
      if (r > 0.4) b.lit.add(2, S.chip, '#ff9fc0', { x: px + dx, y: 0.1, z: pz + dz, s: [0.16, 0.12, 0.16], top: '#fff3a8' });
    }

    // Blossom trees, a tea house, and stone lanterns along the path.
    const pink: [string, string, string] = ['#ffb7d0', '#ffc9dc', '#ff9fc0'];
    const bark = '#7a4b3a';
    b.tree(0, -(cx + 2.6), -5.6, 1.15, pink, bark);
    b.tree(0, cx + 3.4, -4.6, 1.05, pink, bark);
    b.tree(0, -3.2, -14.5, 1.25, pink, bark);
    for (const [x, z, s] of [
      [18.5, -13, 1.3],
      [-22, -18, 1.2],
      [3, -24, 1.3],
      [26, -22, 1.25],
    ])
      b.farTree(1, x, z, s, pink, bark);
    teaHouse(b, P, -10, -17, 1.05);
    stoneLantern(b, P, 0, -7.2, -4.8, 1.1, '#cfd6d2', 0.5);
    stoneLantern(b, P, 1, 4.4, -5, 1, '#cfd6d2', 0.5);

    const azalea: [string, string] = ['#58b56a', '#7ccc80'];
    for (const [x, z, s] of [
      [-4.6, -4.8, 1.1],
      [7.6, -5.4, 1.2],
      [-13.5, -8, 1.4],
      [14, -6.4, 1.2],
      [1.2, -8.6, 1.1],
    ])
      b.bush(1, x, z, s, azalea, Math.abs(x) < 8 ? '#ff7aa8' : undefined);
    for (const [x, z, s] of [
      [-(cx + 0.7), 2.4, 0.55],
      [cx + 0.6, 1.6, 0.5],
      [2.6, -5.6, 0.6],
    ])
      b.rock(1, x, z, s, '#cfd6d2', x > 0 ? '#8fd070' : undefined);
    const petals = ['#ff9fc0', '#ffffff', '#ffd34d', '#c59bff'];
    b.scatter(10, [-16, 16, -9, -4.6], 0.3, (x, z, i) => b.flower(2, x, z, b.rand(1, 1.5), petals[i % 4], '#3f9d52'));
    b.scatter(12, [-18, 18, -9, 3], 0.25, (x, z) => b.tuft(2, x, z, b.rand(0.9, 1.4), ['#5fae48', '#79c85a']));
    // Fallen petals on the grass, and more drifting down.
    b.scatter(9, [-16, 16, -8, -2.8], 0.2, (x, z, i) => b.flat.add(2, S.spot, pink[i % 3], { x, y: -0.015, z, s: [0.1, 1, 0.07] }));
    return { n: 26, box: [-16, 16, 0.4, 8, -14, -3.4], colors: ['#ffb7d0', '#ffd3e2', '#ffffff'], size: 0.2, kind: 'fall', solid: true };
  }),
};

export const NINJA_PLACES_3D: Record<NinjaPlace, OwnPlace> = { roof: ROOF, bamboo: BAMBOO, castle: CASTLE, garden: GARDEN };
