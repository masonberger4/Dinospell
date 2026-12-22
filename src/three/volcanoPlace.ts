import * as T from 'three';
import type { OwnPlace } from './places';
import { mix, type Build } from './scenery';

// The place Lava river is played in: a lava river winding down from far hills, a grassy bank
// on each side and a shore in front, where the answer letters stand. The land's top is y = 0
// and the lava runs below it. It is laid out with the places kit, so all of it is the kit's
// five or six draw calls. The lava itself, the rocks and the volcano move, so they are
// riverScene.ts's.

/** The height of the lava's surface. */
export const LAVA_Y = -0.55;
/** Half the river's width where Bip crosses it. */
export const HALF = 3.2;
/** Where the front shore starts. */
export const SHORE_Z = 3;
/** Where the volcano stands, in front of the far hills. */
export const VOLCANO_AT = new T.Vector3(5, 0, -9.5);

/** How far back the river runs. */
const END_Z = -62;
/** The corners where the banks meet the shore are this round. */
const CORNER = 1.3;

/** The river's two edges at a depth: straight where Bip crosses, winding away behind. */
export function riverEdges(z: number): [number, number] {
  const back = Math.max(0, -3 - z);
  const mid = (-0.4 * back * back) / (back + 3) + 3 * Math.sin(back * 0.16) * Math.min(1, back / 20);
  const half = HALF - 0.9 * T.MathUtils.smoothstep(back, 0, 8);
  const wobble = 0.1 * Math.sin(z * 1.9) + 0.06 * Math.sin(z * 4.3 + 1);
  const into = Math.max(0, z - (SHORE_Z - CORNER));
  const round = CORNER - Math.sqrt(Math.max(0, CORNER * CORNER - into * into));
  return [mid - half + wobble + round, mid + half + wobble * 0.8 - round];
}

/** Depths to sample the river at: close together near the front, wider far away. */
export function riverRows(): number[] {
  const rows: number[] = [];
  for (let i = 0; i <= 6; i++) rows.push(SHORE_Z - CORNER * (1 - Math.cos((i / 6) * (Math.PI / 2))));
  for (let z = 1.2; z > -9; z -= 0.6) rows.push(z);
  for (let z = -9; z > END_Z; z -= 3) rows.push(z);
  rows.push(END_Z);
  return rows;
}

type P3 = [number, number, number];

/** A sheet between two lines of points, seen from the side that `facing` points to. */
export function sheet(a: P3[], b: P3[], facing: T.Vector3): T.BufferGeometry {
  const pos: number[] = [];
  const [u, v, w] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const tri = (p: P3, q: P3, r: P3) => {
    u.set(...p);
    const n = v.set(...q).sub(u).cross(w.set(...r).sub(u));
    if (n.lengthSq() < 1e-12) return;
    if (n.dot(facing) >= 0) pos.push(...p, ...q, ...r);
    else pos.push(...p, ...r, ...q);
  };
  for (let i = 0; i + 1 < a.length; i++) {
    tri(a[i], b[i], a[i + 1]);
    tri(a[i + 1], b[i], b[i + 1]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

const UP = new T.Vector3(0, 1, 0);

function land(b: Build): void {
  const grass = '#93d46c';
  const trim = '#6db550';
  const rows = riverRows();
  const add = (geo: T.BufferGeometry, color: string, top?: string) => {
    b.flat.add(0, geo, color, { top });
    geo.dispose();
  };
  for (const side of [0, 1]) {
    const out = side ? 1 : -1;
    const edge = (dx: number, y: number) => rows.map((z): P3 => [riverEdges(z)[side] + out * dx, y, z]);
    add(sheet(edge(0, 0), rows.map((z): P3 => [out * 70, 0, z]), UP), grass);
    // The bank's side, lit by the lava at its foot.
    add(sheet(edge(0, 0), edge(0, LAVA_Y - 0.1), new T.Vector3(-out, 0, 0)), '#e06a2c', '#80563c');
  }
  // The shore in front runs on under the answer letters.
  add(sheet([[-70, 0, SHORE_Z], [70, 0, SHORE_Z]], [[-70, 0, 45], [70, 0, 45]], UP), grass);
  // A darker line of grass all the way round: down one bank, along the shore and up the other.
  const line = [...rows.map((z): P3 => [riverEdges(z)[0], 0.012, z]).reverse(), ...rows.map((z): P3 => [riverEdges(z)[1], 0.012, z])];
  const outer = line.map(([x, y, z], i): P3 => {
    const [a, c] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const long = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1;
    return [x - ((c[2] - a[2]) / long) * 0.24, y, z + ((c[0] - a[0]) / long) * 0.24];
  });
  add(sheet(line, outer, UP), trim);
}

/** True where something `r` wide would stand on land, not in the river. */
export function onLand(x: number, z: number, r = 0): boolean {
  if (z >= SHORE_Z + r) return true;
  const [left, right] = riverEdges(z);
  return x + r < left || x - r > right;
}

export const VOLCANO_PLACE: OwnPlace = {
  id: 'volcano',
  look: {
    sky: [
      [0, '#6fc6f5'],
      [0.3, '#ffe3b8'],
      [1, '#ffe3b8'],
    ],
    haze: ['#ffe0b4', 8, 80],
    ground: '#93d46c',
    ambient: ['#fff6ea', 0.62],
    key: ['#ffffff', 0.4, [-5, 9, 6]],
  },
  build(b) {
    const leaves: [string, string, string] = ['#4fb062', '#63c26d', '#3f9d52'];
    const fern: [string, string] = ['#3f9d52', '#67c15a'];
    const grass: [string, string] = ['#5fae48', '#79c85a'];
    const bark = '#8a5a34';
    const stone = '#a79a94';
    land(b);
    // Flat patches of another green, so the land is not one color.
    b.flat.add(0, PATCH, mix('#93d46c', '#ffffff', 0.18), { x: -7, y: 0.005, z: -1, s: [2.6, 1, 1.5] });
    b.flat.add(0, PATCH, mix('#93d46c', '#ffffff', 0.18), { x: 7.4, y: 0.005, z: 0.6, s: [2.8, 1, 1.5] });
    b.flat.add(0, PATCH, '#84c95f', { x: 1.5, y: 0.005, z: 6.4, s: [6, 1, 1.3] });
    b.hill(-17, -24, 10, 3.4, '#7cc465');
    b.hill(14, -26, 12, 3, '#6fb95e');
    b.ridge(-30, -44, 16, 6, '#c79a78');
    b.ridge(4, -50, 18, 4.2, '#d0a582');
    b.ridge(32, -44, 17, 6.6, '#c79a78');
    b.clouds('#ffffff', 8, -46);
    b.glow.add(0, -8, 8, -48, 5, 5, '#fff2b0', { disc: true });
    // Warm light over the lava, near and far.
    b.glow.add(0, 0, LAVA_Y + 0.25, -2.2, 8.4, 1.8, '#ff8a2a', { power: 0.45 });
    b.glow.add(0, -4, 0.2, -20, 16, 2.4, '#ff9040', { power: 0.18 });
    for (const [x, z, s] of [[-8.4, -6.5, 1], [-12.5, -9, 1.15]]) b.tree(0, x, z, s, leaves, bark);
    for (const [x, z, s] of [[-16.5, -13, 1.1], [17.5, -15, 1.1]]) b.farTree(1, x, z, s, leaves, bark);
    b.rock(0, -5.9, -3.2, 0.8, stone);
    b.rock(1, 7.4, -7, 0.7, stone);
    b.rock(1, -10.2, -1.4, 0.75, stone);
    for (const [x, z, s] of [[-7.2, -3.1, 1.1], [11, -9.5, 1.2], [-11.5, -4.4, 1.2]]) b.bush(1, x, z, s, ['#4fb062', '#63c26d'], '#ff7a59');
    for (const [x, z, s] of [[-5, -4.8, 1], [6.1, -4.9, 0.9], [-9, -2.4, 1.1]]) b.fern(1, x, z, s, fern);
    const petals = ['#ff8fa3', '#ffd34d', '#ffffff', '#c59bff'];
    for (const area of [[-13, -4.9, -8, 0.6], [4.9, 13, -8, -3.4]] as [number, number, number, number][]) {
      b.scatter(8, area, 0.25, (x, z, i) => onLand(x, z, 0.3) && b.flower(2, x, z, b.rand(0.9, 1.3), petals[i % 4], '#3f9d52'));
      b.scatter(10, area, 0.2, (x, z) => onLand(x, z, 0.3) && b.tuft(2, x, z, b.rand(0.8, 1.4), grass));
    }
    // Embers over the river, behind the crossing.
    return { n: 18, box: [-6, 6, 0.2, 3.4, -11, -3], colors: ['#ffd070', '#ff9a40'], size: 0.17, kind: 'float' };
  },
};

const PATCH = new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2);

/** What stays empty: the crossing and both banks beside it, and all of the shore, where the letters stand. */
export const RIVER_CLEAR = { x: 4.9, back: -3, front: 45 };
