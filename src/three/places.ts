import * as T from 'three';
import { flat, prop } from './kit';
import { Build, CLOUD_SPAN, Motes, dotTexture, glowTexture, showTiers, skyTexture, trianglesOf, type Clear, type MoteSpec, type Spot, type Tier } from './scenery';

// The places kit: ready-made places a game can ask for by name. Each one gives
// a sky, the ground, far hills, scenery around an empty middle, haze, glowing
// things, drifting lights, and the colors of its light.
//
//   const place = makePlace(scene, 'meadow');
//   // every frame:
//   place.update(dt, camera);
//   // when the game ends:
//   place.dispose();
//
// The game puts its own things in the middle, which the place keeps empty. A
// whole place is five or six draw calls. It follows the 3D stage's quality
// step by itself: small scenery goes first, so a slow tablet keeps its speed.

export type PlaceId = 'meadow' | 'beach' | 'snow' | 'canyon' | 'cave';
export const PLACES: readonly PlaceId[] = ['meadow', 'beach', 'snow', 'canyon', 'cave'];

/** How much scenery is drawn: 0 everything, 1 without the small things, 2 only the big shapes. */
export type Detail = 0 | 1 | 2;

/** The colors of a place. A game can read them to match its own things. */
export interface PlaceLook {
  /** Sky colors from the top (0) to the bottom (1) of the view. */
  sky: [number, string][];
  /** Haze: its color, then how far behind the middle it starts and where it is thickest. */
  haze: [string, number, number];
  /** The ground where the game is played. */
  ground: string;
  /** The even light: color and strength. */
  ambient: [string, number];
  /** The light that shades and casts shadows: color, strength and where it shines from. */
  key: [string, number, [number, number, number]];
}

export interface PlaceOpts {
  /** The part of the ground to keep empty. Give only the sides that differ from the usual. */
  clear?: Partial<Clear>;
  /** A different number moves the small scenery around. */
  seed?: number;
  /** Fix the amount of scenery. Left out, the place follows the 3D stage's quality step. */
  detail?: Detail;
  /** Hold the clouds and drifting lights still. Left out, this follows the device's reduced-motion setting. */
  still?: boolean;
}

/** A place one game makes for itself, from the same pieces and at the same cost as the ready-made ones. */
export interface OwnPlace {
  id: string;
  look: PlaceLook;
  /** Lay out the ground and the scenery; what it returns are the drifting lights. */
  build: (b: Build) => MoteSpec | null;
}

export interface Place {
  /** One of PLACES, or a game's own. */
  readonly id: string;
  readonly look: PlaceLook;
  readonly clear: Clear;
  /** Everything the place added to the scene. */
  readonly group: T.Group;
  /** Where its scenery stands, so a game or a test can check what is in the way. */
  readonly spots: readonly Spot[];
  readonly detail: Detail;
  /** Fix the amount of scenery, or pass 'auto' to follow the 3D stage again. */
  setDetail(d: Detail | 'auto'): void;
  /** What the place costs to draw now. */
  cost(): { calls: number; triangles: number };
  /** Call every frame with the seconds since the last one and the camera in use. */
  update(dt: number, camera: T.PerspectiveCamera): void;
  dispose(): void;
}

/** The middle a place keeps empty unless the game asks for another size. It holds Bip, a prop and a row of letters. */
export const CLEAR: Clear = { x: 4.4, back: -2.4, front: 6.4 };

export const LOOKS: Record<PlaceId, PlaceLook> = {
  meadow: {
    sky: [
      [0, '#62b8ee'],
      [0.55, '#c3e9fb'],
      [1, '#ecfaee'],
    ],
    haze: ['#c9ecf6', 6, 80],
    ground: '#98e078',
    ambient: ['#ffffff', 0.6],
    key: ['#ffffff', 0.4, [-5, 9, 6]],
  },
  beach: {
    sky: [
      [0, '#3ea8ee'],
      [0.55, '#a3dfff'],
      [1, '#fff3d6'],
    ],
    haze: ['#cdeefc', 8, 95],
    ground: '#f8e7b2',
    ambient: ['#fffaf0', 0.62],
    key: ['#fff4dc', 0.4, [-6, 9, 5]],
  },
  snow: {
    sky: [
      [0, '#86b7e6'],
      [0.55, '#cde4f7'],
      [1, '#f6fbff'],
    ],
    haze: ['#d3e6f8', 6, 80],
    ground: '#f5faff',
    ambient: ['#f2f7ff', 0.62],
    key: ['#ffffff', 0.38, [-5, 9, 6]],
  },
  canyon: {
    sky: [
      [0, '#6c7fd8'],
      [0.5, '#ffb07c'],
      [1, '#ffe7ab'],
    ],
    haze: ['#ffd7a4', 4, 48],
    ground: '#eab07e',
    ambient: ['#fff1e4', 0.6],
    key: ['#ffdcb4', 0.42, [6, 7.5, 6]],
  },
  cave: {
    sky: [
      [0, '#14123c'],
      [0.6, '#262360'],
      [1, '#37347c'],
    ],
    haze: ['#252260', 5, 42],
    ground: '#6c66aa',
    ambient: ['#dcdaff', 0.62],
    key: ['#f1edff', 0.38, [-4, 9, 6]],
  },
};

type Recipe = (b: Build) => MoteSpec | null;
type Row = [number, number, number];
type Area = [number, number, number, number];

/**
 * Where small things are scattered, with how many of each kind: most behind the middle, where
 * every screen shape sees them, then the strip in front of it, then far out to each side.
 */
function fields(b: Build): [Area, number][] {
  const { x, back, front } = b.clear;
  return [
    [[-x - 2.5, x + 2.5, back - 7, back], 9],
    [[-x, x, front + 0.3, front + 6], 8],
    [[-x - 7, -x, back, front], 3],
    [[x, x + 7, back, front], 3],
  ];
}

function meadow(b: Build): MoteSpec {
  const leaves: [string, string, string] = ['#4fb062', '#63c26d', '#3f9d52'];
  const fern: [string, string] = ['#3f9d52', '#67c15a'];
  const grass: [string, string] = ['#5fbf55', '#79d267'];
  const bark = '#8a5a34';
  const stone = '#a9b4b8';
  const { back, front } = b.clear;
  b.ground('#98e078', '#7ccc64');
  b.pool('#a8ea8a');
  b.patch(0, ...b.back(-7.5, 3.6), 5.5, 2.1, '#86d463', 0.15);
  b.patch(0, ...b.back(8.5, 6), 6.5, 2.3, '#86d463', -0.1);
  b.patch(0, ...b.back(0.5, 10.5), 8, 2.4, '#80cf5f');
  b.patch(1, ...b.side(-1, 5, 2.5), 4, 2, '#a4e684', 0.3);
  b.patch(1, ...b.side(1, 5.5, 3.5), 4.5, 2.1, '#a4e684', -0.2);
  b.patch(1, 0.5, front + 4.5, 5.5, 1.8, '#88d566');
  b.hill(-13, -17, 10, 3.4, '#6cc35e');
  b.hill(5, -22, 13, 3, '#59b257');
  b.hill(18, -16, 9, 3.2, '#7bcf66');
  b.hill(-4, -14.5, 6, 1.9, '#7bcf66');
  b.ridge(-30, -31, 15, 5.5, '#5fb074');
  b.ridge(30, -33, 16, 6.5, '#58a872');
  b.ridge(-3, -38, 17, 3.4, '#66b47c');
  b.ridge(-56, -35, 16, 6, '#5fb074');
  b.ridge(57, -36, 17, 7, '#58a872');
  b.clouds('#ffffff', 8.5, -42);
  b.glow.add(0, -9, 8, -46, 5.5, 5.5, '#fff2b0', { disc: true });
  b.glow.add(0, -9, 8, -46.5, 24, 24, '#ffe9a0', { power: 0.45 });
  b.glow.add(0, 0, 1.5, -26, 110, 7, '#f2fff0', { power: 0.14 });
  for (const [x, d, s] of [[-3.8, 6.4, 1.1], [4.1, 7.6, 1.2], [-8.8, 4.8, 1], [9.2, 5.4, 1.05]] as Row[]) b.tree(0, ...b.back(x, d), s, leaves, bark);
  for (const [x, d, s] of [[0.6, 12, 0.95], [-13.8, 8.5, 1.15], [14.2, 7.2, 1.1]] as Row[]) b.farTree(1, ...b.back(x, d), s, leaves, bark);
  b.boulder(0, ...b.back(-5.4, 1.4), 1.15, stone);
  b.rock(0, ...b.back(5, 2.2), 1.4, stone);
  b.rock(1, ...b.back(1.3, 3.8), 0.8, stone);
  b.rock(1, ...b.side(-1, 1.3, 0.6), 0.7, stone);
  b.rock(1, ...b.side(1, 1.6, 2.2), 0.55, stone);
  b.rock(1, ...b.side(1, 3.2, -0.6), 0.9, stone);
  for (const [x, d, s] of [[-2.6, 1, 1.2], [2.9, 1.3, 1.3], [-7, 2.6, 1.4], [7.2, 3, 1.3], [-0.4, 5.2, 1.1]] as Row[]) b.fern(1, ...b.back(x, d), s, fern);
  for (const [side, d, z, s] of [[-1, 0.8, 2.6, 1], [1, 0.7, 0.2, 1.15], [-1, 2.6, -1, 1.2], [1, 2.4, 3.6, 0.9]]) b.fern(1, ...b.side(side, d, z), s, fern);
  for (const [x, d, s] of [[-1.6, 3.2, 1.1], [3.3, 4.4, 1.25], [-10.5, 2, 1.2]] as Row[]) b.bush(1, ...b.back(x, d), s, ['#4fb062', '#63c26d']);
  b.mushroom(1, ...b.back(0.5, 0.9), 1, '#5ff2d6');
  b.mushroom(1, ...b.back(0, 1.4), 0.65, '#5ff2d6');
  b.mushroom(1, ...b.back(-4, 3), 0.9, '#ff9ad5');
  b.mushroom(1, ...b.back(3.9, 0.8), 0.8, '#ffe066');
  b.mushroom(1, ...b.side(1, 0.9, 1.6), 0.9, '#ff9ad5');
  b.mushroom(1, ...b.side(-1, 0.7, -0.2), 0.75, '#ffe066');
  const petals = ['#ff8fa3', '#ffd34d', '#ffffff', '#c59bff'];
  for (const [area, n] of fields(b)) {
    b.scatter(n, area, 0.25, (x, z, i) => b.flower(2, x, z, b.rand(0.9, 1.3), petals[i % 4], '#3f9d52'));
    b.scatter(n + 1, area, 0.2, (x, z) => b.tuft(2, x, z, b.rand(0.8, 1.4), grass));
    b.scatter(n / 3, area, 0.3, (x, z) => b.pebble(2, x, z, b.rand(0.12, 0.22), stone));
  }
  return { n: 24, box: [-9.5, 9.5, 0.5, 4.6, back - 8, front], colors: ['#fff6b0', '#fff6b0', '#b8ffe8'], size: 0.24, kind: 'float' };
}

function beach(b: Build): MoteSpec {
  const sand = '#f4e0a3';
  const stone = '#b9b2a8';
  const green = '#4fb559';
  const bark = '#b98952';
  const reed: [string, string] = ['#9fcf6a', '#c5dd7c'];
  const { back, front } = b.clear;
  const shore = back - 8;
  b.ground('#f9e9b6', '#eed594');
  b.pool('#fdf1c8');
  b.sea(shore, '#62d2e2', '#2f9cd8', '#e4cc92');
  b.patch(0, ...b.back(-6.5, 3), 5, 1.8, '#f0d898', 0.1);
  b.patch(0, ...b.back(7, 4.2), 5.5, 1.7, '#f0d898', -0.12);
  b.patch(1, ...b.side(-1, 5, 2.5), 4, 1.9, '#fbeec2', 0.3);
  b.patch(1, ...b.side(1, 5.5, 3.5), 4.5, 2, '#fbeec2', -0.2);
  b.patch(1, 0.5, front + 4.5, 5.5, 1.8, '#f1da9c');
  b.hill(-17, shore - 20, 9, 3.4, '#7ccf7a');
  b.hill(21, shore - 25, 12, 4.6, '#6cc38a');
  b.hill(1, shore - 28, 6, 2.2, '#86d488');
  b.ridge(-42, shore - 27, 14, 5, '#8fd0a8');
  b.ridge(50, shore - 28, 16, 6, '#8fd0a8');
  b.clouds('#ffffff', 8.5, -44);
  b.glow.add(0, 8, 8.5, -48, 6, 6, '#fff6c9', { disc: true });
  b.glow.add(0, 8, 8.5, -48.5, 30, 30, '#ffe9a0', { power: 0.5 });
  b.glow.add(0, 0, 0.6, shore - 30, 120, 4, '#ffffff', { power: 0.12 });
  for (const [x, d, s, lean] of [[-4.6, 2.6, 1.15, 0.22], [5.2, 3.6, 1.2, -0.18], [-9.5, 4.2, 1, -0.12], [10.5, 2.4, 1.1, 0.2]]) b.palm(0, ...b.back(x, d), s, lean, green, bark);
  for (const [x, d, s, lean] of [[-14.5, 3, 1.1, 0.16], [15.5, 4.5, 1.15, -0.2]]) b.palm(1, ...b.back(x, d), s, lean, green, bark);
  b.boulder(0, ...b.back(2, 6.6), 1.1, stone);
  b.rock(0, ...b.back(-7.4, 6.9), 0.9, stone);
  b.rock(1, ...b.back(-2, 7.6), 0.6, stone);
  b.rock(1, ...b.side(1, 1.8, 1.8), 0.6, stone);
  b.rock(1, ...b.side(-1, 2.8, -0.4), 0.8, stone);
  b.mound(1, ...b.back(-8, 2.5), 2.4, 0.6, sand);
  b.mound(1, ...b.back(8.5, 2.9), 2.8, 0.7, sand);
  b.mound(1, ...b.side(-1, 4.2, 2), 2.2, 0.55, sand);
  b.mound(1, ...b.side(1, 4.6, 0.4), 2.5, 0.6, sand);
  b.castle(1, ...b.back(2.6, 1.3), 1, '#ecd08a', '#ff7b6b');
  b.ball(1, ...b.back(-2.7, 1.5), 0.55, '#ff7b6b');
  b.pearl(1, ...b.back(0.2, 0.9), 1, '#ffb3c7', '#fff3d6');
  b.pearl(1, ...b.back(-5.6, 0.8), 0.85, '#c9b3ff', '#e6fbff');
  b.pearl(1, ...b.side(1, 0.8, 1.2), 0.9, '#ffb3c7', '#fff3d6');
  b.pearl(1, ...b.side(-1, 0.9, 2.4), 0.8, '#9fe6d8', '#e6fbff');
  for (const [x, d, s] of [[-3.8, 2.9, 1.6], [4.3, 3.9, 1.7], [9.6, 2.8, 1.5], [-8.6, 4.4, 1.5], [6.2, 0.7, 1.3], [-6.6, 1, 1.3]] as Row[]) {
    b.tuft(1, ...b.back(x, d), s, reed);
    b.tuft(1, ...b.back(x + 0.25, d + 0.2), s * 0.8, reed);
  }
  const shells = ['#ffd0dc', '#ffffff', '#d9c8ff', '#ffe2b0'];
  for (const [area, n] of fields(b)) {
    b.scatter(n * 0.7, area, 0.3, (x, z, i) => b.pebble(2, x, z, b.rand(0.1, 0.18), shells[i % 4]));
    b.scatter(n / 3, area, 0.4, (x, z, i) => b.starfish(2, x, z, b.rand(0.28, 0.42), i % 2 ? '#ff8fa3' : '#ffb84d'));
    b.scatter(n * 0.6, area, 0.25, (x, z) => b.tuft(2, x, z, b.rand(0.9, 1.4), reed));
    b.scatter(n / 3, area, 0.3, (x, z) => b.pebble(2, x, z, b.rand(0.12, 0.24), stone));
  }
  return { n: 30, box: [-24, 24, 0.05, 0.05, shore - 24, shore - 1.2], colors: ['#ffffff', '#fff6c8'], size: 0.34, kind: 'glint' };
}

function snow(b: Build): MoteSpec {
  const white = '#ffffff';
  const drift = '#e3eef9';
  const green = '#3f8f6b';
  const bark = '#7a5230';
  const stone = '#8fa3b5';
  const dry: [string, string] = ['#c9b68a', '#e0cfa0'];
  const { back, front } = b.clear;
  b.ground('#f7fbff', '#cfe2f3');
  b.pool(white);
  b.patch(0, ...b.back(-7, 3.4), 5.5, 2, '#d8e9f8', 0.12);
  b.patch(0, ...b.back(8, 5.6), 6, 2.2, '#d8e9f8', -0.1);
  b.patch(0, ...b.back(0.5, 10), 8, 2.4, '#cde1f3');
  // A frozen pond off to the left.
  b.patch(1, ...b.side(-1, 4.4, 1.2), 3.4, 1.7, '#bfe3f7', 0.1);
  b.patch(1, ...b.side(-1, 4.1, 1.05), 2.2, 0.9, '#d9f1fd', 0.1);
  b.patch(1, ...b.side(1, 5.5, 3.5), 4.5, 2, '#e6f2fb', -0.2);
  b.hill(-13, -17, 10, 3.6, '#bcd6ee', white);
  b.hill(5, -22, 13, 3.2, '#abc9e6', '#eef6fd');
  b.hill(18, -16, 9, 3.3, '#c6dcf0', white);
  b.hill(-4, -14.5, 6, 2, '#cfe2f3', white);
  b.mountain(-25, -36, 13, 8.5, '#8fafd4', white);
  b.mountain(4, -40, 11, 4.2, '#84a7d0', white);
  b.mountain(31, -35, 12, 7.5, '#97b5d8', white);
  b.mountain(-50, -37, 15, 9.5, '#93b3d6', white);
  b.mountain(54, -38, 16, 11, '#9fbbd8', white);
  b.clouds(white, 8.5, -44);
  b.glow.add(0, -8, 8, -47, 5, 5, '#fffbe6', { disc: true });
  b.glow.add(0, -8, 8, -47.5, 24, 24, '#fff3c8', { power: 0.4 });
  b.glow.add(0, 0, 1.5, -27, 110, 7, '#ffffff', { power: 0.12 });
  for (const [x, d, s] of [[-3.6, 5, 1.25], [4.2, 6.4, 1.15], [-7.2, 3.2, 1], [8, 3.8, 0.95], [0.8, 9.5, 1.05], [-11.5, 6.5, 1.3], [12.5, 6, 1.2]] as Row[]) b.pine(0, ...b.back(x, d), s, green, bark, white);
  for (const [x, d, s] of [[-15.5, 4, 1.1], [16, 8, 1.25], [-6, 10, 1], [6.8, 11, 1.1], [-18, 10, 1.2]] as Row[]) b.pine(1, ...b.back(x, d), s, green, bark, white);
  b.boulder(0, ...b.back(-5.4, 1.3), 1, stone, white);
  b.rock(0, ...b.back(5.6, 1.8), 1.2, stone, white);
  b.rock(1, ...b.side(1, 1.5, 1.2), 0.75, stone, white);
  b.rock(1, ...b.side(-1, 1.4, -0.6), 0.6, stone, white);
  b.snowman(1, ...b.back(-0.4, 2.4), 1.1);
  for (const [x, d, w] of [[-9.5, 2.7, 2.6], [9.6, 2.5, 2.4], [2.6, 4.6, 2.2], [3.4, 8.2, 2.8]] as Row[]) b.mound(1, ...b.back(x, d), w, w * 0.26, drift);
  b.mound(1, ...b.side(1, 4, 0.4), 2.4, 0.6, drift);
  b.mound(1, ...b.side(-1, 3.2, 4), 2, 0.5, drift);
  b.crystals(1, ...b.back(-1.5, 1.5), 0.9, '#7fdcff');
  b.crystals(1, ...b.back(6.9, 3.2), 0.8, '#7fdcff');
  b.crystals(1, ...b.side(-1, 0.8, 0.5), 0.8, '#a99bff');
  b.crystals(1, ...b.side(1, 0.9, 2.8), 0.7, '#7fdcff');
  b.bush(1, ...b.back(-3, 3), 1.1, ['#3f8f6b', '#4fa57c'], '#e0475f');
  b.bush(1, ...b.back(7.2, 5.4), 1.2, ['#3f8f6b', '#4fa57c'], '#e0475f');
  for (const [area, n] of fields(b)) {
    b.scatter(n * 0.7, area, 0.3, (x, z) => b.pebble(2, x, z, b.rand(0.16, 0.3), b.r() > 0.5 ? white : drift));
    b.scatter(n * 0.7, area, 0.25, (x, z) => b.tuft(2, x, z, b.rand(0.8, 1.3), dry));
    b.scatter(n / 3, area, 0.3, (x, z) => b.pebble(2, x, z, b.rand(0.12, 0.22), stone));
  }
  return { n: 46, box: [-12, 12, 0.3, 9, back - 12, front], colors: [white], size: 0.17, kind: 'fall', solid: true };
}

function canyon(b: Build): MoteSpec {
  const rock: [string, string, string] = ['#c46a4a', '#d67f55', '#e39a68'];
  const stone = '#c07050';
  const green = '#5aa86a';
  const dry: [string, string] = ['#d9c070', '#c8a85a'];
  const { back, front } = b.clear;
  b.ground('#eab07e', '#d48e62');
  b.pool('#f4c494');
  b.patch(0, ...b.back(-7.5, 3.6), 5.5, 2.1, '#de9f6e', 0.15);
  b.patch(0, ...b.back(8.5, 6), 6.5, 2.3, '#de9f6e', -0.1);
  b.patch(0, ...b.back(0.5, 10.5), 8, 2.4, '#d89464');
  b.patch(1, ...b.side(-1, 5, 2.5), 4, 2, '#f2bf90', 0.3);
  b.patch(1, ...b.side(1, 5.5, 3.5), 4.5, 2.1, '#f2bf90', -0.2);
  b.patch(1, 0.5, front + 4.5, 5.5, 1.8, '#de9f6e');
  b.mesa(-23, -34, 12, 9, '#c8755c', '#b4624e');
  b.mesa(8, -38, 15, 11.5, '#c0705e', '#aa5e50');
  b.mesa(33, -33, 11, 7.5, '#cf7d60', '#b96a52');
  b.mesa(-50, -36, 14, 8.5, '#c0705e', '#aa5e50');
  b.mesa(56, -37, 15, 10, '#c8755c', '#b4624e');
  b.hill(-14, -19, 9, 2.6, '#d98c62');
  b.hill(15, -18, 10, 2.9, '#d28258');
  b.clouds('#ffd9c8', 8.5, -44);
  b.glow.add(0, 11, 6, -48, 8, 8, '#fff0b8', { disc: true });
  b.glow.add(0, 11, 6, -48.5, 36, 36, '#ffb060', { power: 0.55 });
  b.glow.add(0, 0, 2, -27, 120, 9, '#ffd9a0', { power: 0.2 });
  for (const [x, d, w, tall] of [[-7.6, 9, 3.2, 6.5], [8.6, 10.5, 3.6, 7.5], [0.6, 15, 2.8, 5.5]]) b.butte(0, ...b.back(x, d), w, tall, rock);
  for (const [x, d, w, tall] of [[-15.5, 7, 2.6, 5], [16.5, 6.5, 2.4, 4.6]]) b.butte(1, ...b.back(x, d), w, tall, rock);
  b.boulder(0, ...b.back(-5.3, 1.5), 1.2, stone);
  b.rock(0, ...b.back(5, 2.3), 1.4, stone);
  b.rock(1, ...b.back(1.4, 4), 0.8, stone);
  b.rock(1, ...b.side(-1, 1.3, 0.6), 0.7, stone);
  b.rock(1, ...b.side(1, 1.6, 2.2), 0.55, stone);
  b.rock(1, ...b.side(1, 3.2, -0.6), 0.9, stone);
  b.cactus(1, ...b.back(-2.9, 3.4), 1, green, '#ff8fa3');
  b.cactus(1, ...b.back(3.5, 4.8), 1.15, green, '#ffd34d');
  b.cactus(1, ...b.back(-9.6, 3), 0.9, green, '#ff8fa3');
  b.cactus(1, ...b.side(1, 2.2, 1), 0.85, green, '#ffd34d');
  for (const [x, d, s] of [[-1.4, 5.6, 1], [7.4, 3.2, 1.15], [-7.2, 5, 1.1], [11, 2.4, 1.2]] as Row[]) b.bush(1, ...b.back(x, d), s, ['#b9b45a', '#d0c870']);
  b.crystals(1, ...b.back(0.8, 1.2), 0.85, '#ffc93f');
  b.crystals(1, ...b.back(-4.3, 3.3), 0.75, '#ff9d4d');
  b.crystals(1, ...b.side(-1, 0.9, 0.6), 0.7, '#ff9d4d');
  b.crystals(1, ...b.side(1, 0.8, -0.6), 0.65, '#ffc93f');
  for (const [area, n] of fields(b)) {
    b.scatter(n * 0.7, area, 0.3, (x, z) => b.pebble(2, x, z, b.rand(0.12, 0.26), b.r() > 0.5 ? stone : rock[2]));
    b.scatter(n * 0.8, area, 0.25, (x, z) => b.tuft(2, x, z, b.rand(0.8, 1.4), dry));
    b.scatter(n / 3, area, 0.25, (x, z, i) => b.flower(2, x, z, b.rand(0.8, 1.1), i % 2 ? '#ff8fa3' : '#ffd34d', '#8fae5a'));
  }
  b.scatter(3, [-7, 7, back - 6, back - 0.6], 0.7, (x, z) => b.bone(2, x, z, b.rand(0.8, 1.1), b.rand(-0.6, 0.6)));
  return { n: 22, box: [-9.5, 9.5, 0.4, 4.4, back - 8, front], colors: ['#ffe9b0', '#ffd08a'], size: 0.2, kind: 'float' };
}

function cave(b: Build): MoteSpec {
  const stone = '#7d77b8';
  const dark = '#6660a2';
  const { back, front } = b.clear;
  const roof = 17;
  b.ground('#6c66aa', '#48437e');
  b.pool('#7d78bd');
  b.patch(0, ...b.back(-7.5, 3.6), 5.5, 2.1, '#5e5899', 0.15);
  b.patch(0, ...b.back(8.5, 6), 6.5, 2.3, '#5e5899', -0.1);
  b.patch(0, ...b.back(0.5, 10.5), 8, 2.4, '#565091');
  b.patch(1, ...b.side(-1, 5, 2.5), 4, 2, '#7772b6', 0.3);
  b.patch(1, ...b.side(1, 5.5, 3.5), 4.5, 2.1, '#7772b6', -0.2);
  b.patch(1, 0.5, front + 4.5, 5.5, 1.8, '#5e5899');
  // The back wall of the cave, in three layers.
  b.ridge(0, -36, 44, 30, '#2a2663', '#3a3680');
  b.ridge(-22, -27, 17, 15, '#332f70', '#48438e');
  b.ridge(20, -29, 19, 17, '#302c6c', '#444088');
  b.hill(-13, -16, 8, 4.6, '#443f86', '#5d58a6');
  b.hill(14, -15, 7.5, 3.8, '#4a458c', '#625dac');
  // Light falling in from holes in the roof.
  b.glow.add(0, -4, 9, -19, 8, 30, '#bfe8ff', { power: 0.3 });
  b.glow.add(0, 9, 9, -23, 10, 32, '#d8ccff', { power: 0.25 });
  b.glow.add(1, 1, 6, -12, 5, 22, '#bfe8ff', { power: 0.16 });
  for (const [x, d, w, tall] of [[-4.4, 4.2, 0.9, 3.6], [-5.5, 3.6, 0.6, 2.2], [4.8, 5.2, 1, 4.2], [5.9, 4.4, 0.55, 1.9], [-9.5, 6, 1.1, 4.8], [10, 6.5, 1.2, 5.2], [0.4, 9.5, 0.9, 3.4]]) b.spike(0, ...b.back(x, d), w, tall, stone);
  for (const [side, d, z, w, tall] of [[-1, 1.7, 0.8, 0.5, 1.6], [1, 1.9, -0.4, 0.6, 2], [-1, 3.6, 3, 0.7, 2.4], [1, 3.8, 2.6, 0.6, 1.8]]) b.spike(1, ...b.side(side, d, z), w, tall, stone);
  // Rock hanging from the roof: [across, behind, how low the tip comes, width].
  const hanging = [[-2.4, 5, 5, 0.8], [2.9, 7, 4.6, 0.9], [0.3, 10, 5.4, 1], [-6.6, 4, 3.3, 1], [7.2, 4.5, 3, 1.1], [-10.5, 7, 2.9, 1.2], [11.5, 6.5, 2.7, 1.2], [5.2, 11, 4.8, 0.9], [-4.8, 12, 4.4, 0.9]];
  hanging.forEach(([x, d, tip, w], i) => b.spike(i < 5 ? 0 : 1, ...b.back(x, d), w, roof - tip, dark, roof));
  b.boulder(0, ...b.back(-6.6, 1.5), 1.1, stone);
  b.rock(0, ...b.back(6.6, 2), 1.3, stone);
  b.rock(1, ...b.back(1.3, 4.2), 0.8, stone);
  b.rock(1, ...b.side(1, 3.2, -0.6), 0.9, stone);
  b.crystals(0, ...b.back(-1.4, 1.4), 1.1, '#5ff2d6');
  b.crystals(0, ...b.back(2.5, 2.4), 0.95, '#ff9ad5');
  b.crystals(1, ...b.back(-3.6, 3.6), 0.8, '#ffe066');
  b.crystals(1, ...b.back(5.2, 0.9), 0.75, '#b79bff');
  b.crystals(1, ...b.side(-1, 0.8, 0.8), 0.85, '#ff9ad5');
  b.crystals(1, ...b.side(1, 0.9, 1.8), 0.8, '#5ff2d6');
  b.crystals(1, ...b.back(-8.6, 3), 1, '#b79bff');
  b.crystals(1, ...b.back(9, 3.4), 1, '#ffe066');
  b.mushroom(1, ...b.back(0.6, 0.8), 0.9, '#5ff2d6');
  b.mushroom(1, ...b.back(0.1, 1.2), 0.6, '#5ff2d6');
  b.mushroom(1, ...b.back(4.2, 3.2), 0.85, '#ffe066');
  b.mushroom(1, ...b.side(-1, 1.4, 2.6), 0.8, '#b79bff');
  for (const [area, n] of fields(b)) {
    b.scatter(n * 0.7, area, 0.3, (x, z) => b.pebble(2, x, z, b.rand(0.12, 0.28), b.r() > 0.5 ? stone : '#8f89c8'));
    b.scatter(n * 0.45, area, 0.35, (x, z) => b.spike(2, x, z, b.rand(0.14, 0.22), b.rand(0.35, 0.7), stone));
    b.scatter(n / 3, area, 0.3, (x, z, i) => b.mushroom(2, x, z, b.rand(0.35, 0.5), ['#5ff2d6', '#ff9ad5', '#ffe066'][i % 3]));
  }
  return { n: 26, box: [-9.5, 9.5, 0.4, 5, back - 8, front], colors: ['#8ff5e0', '#ffe9a0', '#d0b8ff'], size: 0.22, kind: 'float' };
}

const RECIPES: Record<PlaceId, Recipe> = { meadow, beach, snow, canyon, cave };

/**
 * The quality step the 3D stage is on: 0 is full. The stage publishes its numbers on the page
 * for tests to read; reading the step from there saves every game from passing it along.
 */
function stageDetail(): Detail {
  const level = (globalThis as { __dino3d?: { level?: number } }).__dino3d?.level ?? 0;
  return Math.min(2, Math.max(0, Math.floor(level))) as Detail;
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Build a place into a scene: its sky, haze and scenery, and the colors of the scene's lights.
 * The scene should come from `baseScene()`, whose two lights the place recolors.
 */
export function makePlace(scene: T.Scene, which: PlaceId | OwnPlace, opts: PlaceOpts = {}): Place {
  const own = typeof which === 'string' ? { id: which, look: LOOKS[which], build: RECIPES[which] } : which;
  const { id, look } = own;
  const clear: Clear = { ...CLEAR, ...opts.clear };
  const b = new Build(clear, look.ground, opts.seed ?? 7);
  const moteSpec = own.build(b);

  const group = new T.Group();
  group.name = `place:${id}`;
  const glowMap = glowTexture();
  const dotMap = dotTexture();
  const lit = prop('#ffffff');
  lit.vertexColors = true;
  const meshes: T.Mesh[] = [b.flat.mesh(flat('#ffffff', { vertexColors: true })), b.lit.mesh(lit)];
  let clouds: T.Mesh | null = null;
  if (!b.sky.empty) {
    clouds = b.sky.mesh(flat('#ffffff', { vertexColors: true, fog: false }));
    meshes.push(clouds);
  }
  if (!b.glow.empty) {
    meshes.push(b.glow.mesh(flat('#ffffff', { vertexColors: true, map: glowMap, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending })));
  }
  const motes = moteSpec ? new Motes(moteSpec, b.r, (x, z) => b.free(x, z, 0.6), dotMap) : null;
  group.add(...meshes);
  if (motes) group.add(motes.points);
  scene.add(group);

  const sky = skyTexture(look.sky);
  const fog = new T.Fog(look.haze[0], 10 + look.haze[1], 10 + look.haze[2]);
  scene.background = sky;
  scene.fog = fog;
  const ambient = scene.children.find((c): c is T.AmbientLight => c instanceof T.AmbientLight);
  const key = scene.children.find((c): c is T.DirectionalLight => c instanceof T.DirectionalLight);
  if (ambient) {
    ambient.color.set(look.ambient[0]);
    ambient.intensity = look.ambient[1] * Math.PI;
  }
  if (key) {
    key.color.set(look.key[0]);
    key.intensity = look.key[1] * Math.PI;
    key.position.set(...look.key[2]);
  }

  const still = opts.still ?? reducedMotion();
  let auto = opts.detail === undefined;
  let detail: Detail = opts.detail ?? stageDetail();
  let t = 0;
  const apply = (d: Detail) => {
    detail = d;
    const last = (2 - d) as Tier;
    for (const m of meshes) showTiers(m, last);
    if (motes) showTiers(motes.points, last);
  };
  apply(detail);

  return {
    id,
    look,
    clear,
    group,
    spots: b.spots,
    get detail() {
      return detail;
    },
    setDetail(d) {
      auto = d === 'auto';
      apply(d === 'auto' ? stageDetail() : d);
    },
    cost() {
      // The sky itself is one call of two triangles.
      let calls = 1;
      let triangles = 2;
      for (const m of meshes) {
        if (!m.visible) continue;
        calls++;
        triangles += trianglesOf(m);
      }
      if (motes?.points.visible) calls++;
      return { calls, triangles };
    },
    update(dt, camera) {
      if (auto && stageDetail() !== detail) apply(stageDetail());
      // Haze is measured from the middle, so the game's own things stay clear however far back the camera stands.
      const reach = camera.position.length();
      fog.near = reach + look.haze[1];
      fog.far = reach + look.haze[2];
      if (!still) t += dt;
      if (clouds) clouds.position.x = ((t * 0.16 + CLOUD_SPAN / 2) % CLOUD_SPAN) - CLOUD_SPAN / 2;
      if (motes?.points.visible) motes.update(t, camera);
    },
    dispose() {
      group.removeFromParent();
      for (const m of meshes) {
        m.geometry.dispose();
        (m.material as T.Material).dispose();
      }
      if (motes) {
        motes.points.geometry.dispose();
        motes.points.material.dispose();
      }
      glowMap.dispose();
      dotMap.dispose();
      sky.dispose();
      if (scene.background === sky) scene.background = null;
      if (scene.fog === fog) scene.fog = null;
    },
  };
}
