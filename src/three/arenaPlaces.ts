import * as T from 'three';
import type { DinoPlace } from '../battle/dinoBattle';
import type { OwnPlace, PlaceId } from './places';
import type { Clear } from './scenery';

// Where Dino Battle is fought. The grass, beach and snow arenas are the places kit's meadow,
// beach and snow. Big Boss Boomer's crater is laid out here with the kit's own pieces, so it
// costs the same five or six draw calls: a dusk sky, a glowing lava pool behind the fight, a
// wall of pointed rock around it and a far volcano.

const DISC = new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2);

export const CRATER_PLACE: OwnPlace = {
  id: 'crater',
  look: {
    sky: [
      [0, '#5d4a8a'],
      [0.5, '#e8845a'],
      [1, '#ffd08a'],
    ],
    haze: ['#f0a070', 6, 62],
    ground: '#a06e54',
    ambient: ['#fff0e6', 0.62],
    key: ['#ffe0c0', 0.4, [-5, 9, 6]],
  },
  build(b) {
    const wall = '#6a4234';
    const stone = '#7c5040';
    const dark = '#8a5a46';
    const { back, front } = b.clear;
    b.ground('#a06e54', '#6e4638');
    b.pool('#b38064');
    b.patch(0, ...b.back(-8.5, 2.6), 5, 1.9, dark, 0.15);
    b.patch(0, ...b.back(9, 3), 5.5, 2, dark, -0.1);
    b.patch(1, ...b.side(-1, 5, 2.5), 4, 2, '#ad7a5e', 0.3);
    b.patch(1, ...b.side(1, 5.5, 3.5), 4.5, 2.1, '#ad7a5e', -0.2);
    b.patch(1, 0.5, front + 4.5, 5.5, 1.8, dark);

    // The lava pool behind the fight: a hot rim, a bright middle, and its light on the air and the ground.
    const [lx, lz] = b.back(-0.5, 8.5);
    b.patch(0, lx, lz, 8.4, 3.4, '#ff7a2b');
    b.flat.add(0, DISC, '#ffd23f', { x: lx, y: -0.02, z: lz, s: [5.2, 1, 2] });
    b.flat.add(1, DISC, '#fff3b0', { x: lx + 0.6, y: -0.012, z: lz + 0.1, s: [2.2, 1, 0.8] });
    b.glow.add(0, lx, 1.4, lz - 0.2, 21, 5.5, '#ff8a2a', { power: 0.5 });
    b.glow.add(0, lx, 0.03, lz + 3.6, 22, 7, '#ff9040', { lie: true, power: 0.22 });

    // Far away: a volcano with a glowing top, and dark flat-topped rock to each side.
    b.mountain(15, -42, 19, 13, '#5a3d52', '#ff8a3a');
    b.glow.add(0, 15, 13.5, -42.5, 13, 13, '#ffb060', { power: 0.6 });
    b.mesa(-25, -36, 13, 9, '#6a4250', '#5a3646');
    b.mesa(38, -35, 12, 7.5, '#70465a', '#5e384a');
    b.mesa(-52, -37, 14, 8.5, '#6a4250', '#5a3646');
    b.ridge(-6, -44, 20, 5, '#7a4c5c');
    b.clouds('#a58c9c', 9, -46);
    b.glow.add(0, 0, 2, -28, 120, 9, '#ffb070', { power: 0.22 });

    // The crater's wall: pointed rocks behind the pool and round to each side.
    for (const [x, d, w, tall] of [
      [-10.5, 10.5, 2.6, 6.5],
      [-6.6, 12.4, 2.2, 5],
      [-2.2, 13.2, 2.8, 7.2],
      [2.6, 13, 2.3, 5.4],
      [6.8, 12, 2.9, 7.6],
      [11, 10, 2.4, 5.6],
    ])
      b.spike(0, ...b.back(x, d), w, tall, wall);
    for (const [x, d, w, tall] of [
      [-14.5, 7.4, 2.2, 5],
      [15, 7, 2.5, 5.8],
      [-12.6, 4.2, 1.5, 3.2],
      [13.2, 3.8, 1.6, 3.4],
    ])
      b.spike(1, ...b.back(x, d), w, tall, wall);
    for (const [side, d, z, w, tall] of [
      [-1, 2.4, -2, 1.3, 3],
      [1, 2.8, -2.6, 1.4, 3.4],
      [-1, 4.4, 1.4, 1.1, 2.2],
      [1, 4.8, 1, 1.2, 2.5],
    ])
      b.spike(1, ...b.side(side, d, z), w, tall, wall);
    b.boulder(0, ...b.back(-6.2, 1.5), 1.2, stone);
    b.rock(0, ...b.back(6.4, 2), 1.4, stone);
    b.rock(1, ...b.back(2, 3.6), 0.8, stone);
    b.rock(1, ...b.side(-1, 1.3, 0.6), 0.7, stone);
    b.rock(1, ...b.side(1, 1.6, 2.2), 0.6, stone);
    b.crystals(0, ...b.back(-3.2, 1.6), 1, '#ffc93f');
    b.crystals(0, ...b.back(3.6, 1.2), 0.9, '#ff9d4d');
    b.crystals(1, ...b.back(-9, 2.6), 0.9, '#ff9d4d');
    b.crystals(1, ...b.back(9.4, 2.8), 0.95, '#ffc93f');
    b.crystals(1, ...b.side(-1, 0.9, 0.4), 0.7, '#ffc93f');
    b.crystals(1, ...b.side(1, 0.9, -0.8), 0.7, '#ff9d4d');
    const fields: [[number, number, number, number], number][] = [
      [[-b.clear.x - 2.5, b.clear.x + 2.5, back - 5, back], 8],
      [[-b.clear.x, b.clear.x, front + 0.3, front + 6], 7],
    ];
    for (const [area, n] of fields) {
      b.scatter(n, area, 0.3, (x, z) => b.pebble(2, x, z, b.rand(0.12, 0.28), b.r() > 0.5 ? stone : dark));
      b.scatter(n * 0.5, area, 0.35, (x, z) => b.spike(2, x, z, b.rand(0.14, 0.22), b.rand(0.35, 0.7), wall));
    }
    b.scatter(3, [-7, 7, back - 4, back - 0.6], 0.7, (x, z) => b.bone(2, x, z, b.rand(0.8, 1.1), b.rand(-0.6, 0.6)));
    // Embers drifting over the pool, behind the fight.
    return { n: 22, box: [-10, 10, 0.3, 5, back - 11, back + 0.5], colors: ['#ffd070', '#ff9a40'], size: 0.2, kind: 'float' };
  },
};

/** The place each arena is fought in. */
export const ARENA_PLACES: Record<DinoPlace, PlaceId | OwnPlace> = { grass: 'meadow', beach: 'beach', snow: 'snow', crater: CRATER_PLACE };

/**
 * The ground an arena keeps empty: both fighters, the room Bip's attacks need, and where the
 * answer letters stand. That is in front of the fight, all the way to the camera, or to its
 * right as well on a phone held sideways.
 */
export function arenaClear(sideways: boolean, big: boolean): Clear {
  const k = big ? 1.3 : 1;
  return { x: (sideways ? 17 : 8.4) * k, back: -5.6 * k, front: 19 * k };
}
