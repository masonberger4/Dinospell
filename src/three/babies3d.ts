import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BABY_PALETTES, parseBaby, type BabyPalette, type Kind } from '../egg/babies';
import { mat } from './kit';

// Egg hatch's babies in 3D: the same 8 kinds in the same 3 colors as the flat drawings
// (src/components/Babies.tsx), built from balls and cones. A baby faces +z, stands on y = 0
// and is about one unit tall. Each is one mesh shaded by its own vertex colors, so it costs
// one draw call, and it moves as one piece: the scene that shows it does the hopping.

const INK = '#2b2d42';
const WHITE = '#ffffff';
const BEAK = '#ffd8a8';

type V3 = [number, number, number];

/** Collects a baby's pieces, each already in place and colored. */
class Pieces {
  private geos: T.BufferGeometry[] = [];
  private m = new T.Matrix4();
  private q = new T.Quaternion();
  private e = new T.Euler();
  private c = new T.Color();

  add(geo: T.BufferGeometry, color: string, at: V3, scale: V3 | number = 1, turn: V3 = [0, 0, 0]): this {
    const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
    this.m.compose(new T.Vector3(...at), this.q.setFromEuler(this.e.set(...turn)), new T.Vector3(...s));
    geo.applyMatrix4(this.m);
    this.c.set(color);
    const n = geo.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([this.c.r, this.c.g, this.c.b], i * 3);
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    this.geos.push(geo);
    return this;
  }

  /** A ball, stretched by `r` along each axis. */
  ball(color: string, at: V3, r: V3 | number, turn?: V3, fine = false): this {
    return this.add(new T.SphereGeometry(1, fine ? 12 : 8, fine ? 8 : 5), color, at, r, turn);
  }

  /** A cone `h` long and `r` wide at its foot, whose point starts out straight up. */
  cone(color: string, at: V3, r: number, h: number, turn?: V3, flatten = 1): this {
    return this.add(new T.ConeGeometry(r, h, 6), color, at, [1, 1, flatten], turn);
  }

  /** Two eyes, looking ahead. */
  eyes(x: number, y: number, z: number, r = 0.085): this {
    for (const side of [-1, 1]) {
      this.ball(WHITE, [side * x, y, z], r);
      this.ball(INK, [side * x * 0.96, y, z + r * 0.72], r * 0.52);
    }
    return this;
  }

  /** Two feet, or four. */
  feet(color: string, x: number, z: number, four = false): this {
    for (const side of [-1, 1]) {
      this.ball(color, [side * x, 0.07, z], [0.12, 0.08, 0.15]);
      if (four) this.ball(color, [side * x, 0.07, z - 0.32], [0.12, 0.08, 0.13]);
    }
    return this;
  }

  merge(): T.BufferGeometry {
    const one = mergeGeometries(this.geos, false)!;
    this.geos.forEach((g) => g.dispose());
    this.geos = [];
    return one;
  }
}

/** A tail: a cone from the back of the body, pointing back and a little down, or up. */
const tail = (p: Pieces, c: BabyPalette, up = false) => p.cone(c.main, [0, up ? 0.5 : 0.26, -0.42], 0.14, 0.44, [up ? -0.9 : -1.9, 0, 0]);

const KINDS: Record<Kind, (p: Pieces, c: BabyPalette) => void> = {
  trex(p, c) {
    p.ball(c.main, [0, 0.42, 0], [0.36, 0.34, 0.4], undefined, true).ball(c.light, [0, 0.38, 0.13], [0.26, 0.25, 0.3]);
    tail(p, c);
    p.feet(c.main, 0.17, 0.1);
    // A big head with a square jaw, two teeth and two tiny arms.
    p.ball(c.main, [0, 0.9, 0.12], [0.37, 0.33, 0.38], undefined, true).ball(c.main, [0, 0.8, 0.4], [0.25, 0.16, 0.2]);
    for (const x of [-0.1, 0.1]) p.cone(WHITE, [x, 0.68, 0.52], 0.035, 0.09, [Math.PI, 0, 0]);
    for (const x of [-0.31, 0.31]) p.ball(c.main, [x, 0.5, 0.26], [0.055, 0.055, 0.12]);
    p.eyes(0.15, 0.98, 0.4, 0.09);
  },
  longneck(p, c) {
    p.ball(c.main, [0, 0.4, -0.04], [0.38, 0.32, 0.42], undefined, true).ball(c.light, [0, 0.36, 0.1], [0.27, 0.23, 0.3]);
    tail(p, c);
    p.feet(c.main, 0.2, 0.16, true);
    // A long neck and a small head.
    p.add(new T.CylinderGeometry(0.11, 0.15, 0.72, 8), c.main, [0, 0.92, 0.2], 1, [0.16, 0, 0]);
    p.ball(c.dark, [0, 0.84, 0.19], [0.14, 0.03, 0.14]);
    p.ball(c.main, [0, 1.32, 0.3], [0.2, 0.16, 0.24], undefined, true);
    p.eyes(0.1, 1.36, 0.46, 0.07);
  },
  triceratops(p, c) {
    p.ball(c.main, [0, 0.42, -0.04], [0.38, 0.34, 0.42], undefined, true).ball(c.light, [0, 0.38, 0.1], [0.27, 0.25, 0.3]);
    tail(p, c);
    p.feet(c.main, 0.19, 0.12, true);
    // The frill stands behind the head, darker with a pale middle; three horns in front.
    p.ball(c.dark, [0, 0.98, -0.02], [0.5, 0.46, 0.09], [-0.2, 0, 0], true).ball(c.light, [0, 0.99, 0.02], [0.36, 0.33, 0.08], [-0.2, 0, 0]);
    p.ball(c.main, [0, 0.82, 0.2], [0.31, 0.28, 0.32], undefined, true);
    for (const x of [-0.14, 0.14]) p.cone(WHITE, [x, 1.13, 0.34], 0.05, 0.26, [0.5, 0, 0]);
    p.cone(WHITE, [0, 0.8, 0.54], 0.05, 0.14, [1.0, 0, 0]);
    p.eyes(0.15, 0.9, 0.44, 0.075);
  },
  stegosaurus(p, c) {
    p.ball(c.main, [0, 0.42, -0.08], [0.38, 0.35, 0.46], undefined, true).ball(c.light, [0, 0.36, 0.08], [0.27, 0.24, 0.3]);
    tail(p, c);
    for (const x of [-0.07, 0.07]) p.cone(c.dark, [x, 0.28, -0.6], 0.03, 0.14, [-1.2, 0, x * 6]);
    p.feet(c.main, 0.19, 0.1, true);
    // Plates along the back, and a small low head.
    const plates: V3[] = [
      [0.9, 0.02, 0.32],
      [0.92, -0.2, 0.36],
      [0.8, -0.42, 0.28],
    ];
    for (const [y, z, h] of plates) p.cone(c.dark, [0, y, z], 0.17, h, [-0.2 + z * 0.9, 0, 0], 0.3);
    p.ball(c.main, [0, 0.6, 0.38], [0.25, 0.22, 0.26], undefined, true);
    p.eyes(0.12, 0.67, 0.58, 0.07);
  },
  raptor(p, c) {
    p.ball(c.main, [0, 0.44, 0], [0.31, 0.34, 0.35], undefined, true).ball(c.light, [0, 0.4, 0.12], [0.22, 0.25, 0.26]);
    tail(p, c, true);
    p.feet(c.main, 0.15, 0.1);
    // A narrow head with a long snout, a feather crest and two little arms.
    p.ball(c.main, [0, 0.9, 0.1], [0.29, 0.27, 0.3], undefined, true).ball(c.main, [0, 0.82, 0.38], [0.16, 0.12, 0.22]);
    for (const [x, lean] of [[-0.09, 0.3], [0, 0], [0.09, -0.3]]) p.cone(c.dark, [x, 1.2, -0.04], 0.06, 0.24, [-0.5, 0, lean], 0.5);
    for (const x of [-0.27, 0.27]) p.ball(c.main, [x, 0.52, 0.24], [0.05, 0.05, 0.12]);
    p.eyes(0.13, 0.96, 0.34, 0.085);
  },
  ankylosaurus(p, c) {
    p.ball(c.main, [0, 0.32, -0.04], [0.44, 0.28, 0.46], undefined, true).ball(c.light, [0, 0.27, 0.12], [0.3, 0.2, 0.32]);
    p.feet(c.main, 0.24, 0.14, true);
    // A dark shell with pale bumps, and a club on the end of the tail.
    p.ball(c.dark, [0, 0.44, -0.1], [0.43, 0.27, 0.44], undefined, true);
    const bumps: V3[] = [
      [0, 0.72, -0.08],
      [-0.22, 0.64, -0.02],
      [0.22, 0.64, -0.02],
      [-0.14, 0.62, -0.32],
      [0.14, 0.62, -0.32],
    ];
    for (const [x, y, z] of bumps) p.cone(c.light, [x, y, z], 0.06, 0.13, [0, 0, -x * 1.6]);
    p.add(new T.CylinderGeometry(0.05, 0.07, 0.34, 6), c.main, [0.32, 0.26, -0.4], 1, [1.2, 0, -0.9]);
    p.ball(c.dark, [0.46, 0.3, -0.46], 0.11);
    p.ball(c.main, [0, 0.5, 0.4], [0.25, 0.21, 0.24], undefined, true);
    p.eyes(0.12, 0.56, 0.59, 0.07);
  },
  pterodactyl(p, c) {
    p.ball(c.main, [0, 0.44, 0], [0.26, 0.33, 0.26], undefined, true).ball(c.light, [0, 0.4, 0.1], [0.17, 0.23, 0.19]);
    p.feet(c.main, 0.12, 0.1);
    // Wings held up and out, a crest behind the head and a pale beak.
    for (const side of [-1, 1]) {
      p.cone(c.main, [side * 0.5, 0.92, -0.06], 0.26, 0.74, [0, 0, side * -1.0], 0.16);
      p.cone(c.dark, [side * 0.38, 0.74, -0.08], 0.16, 0.44, [0, 0, side * -1.5], 0.16);
    }
    p.ball(c.main, [0, 0.9, 0.1], [0.27, 0.25, 0.27], undefined, true);
    p.cone(c.dark, [0, 1.12, -0.16], 0.1, 0.34, [-1.0, 0, 0], 0.6);
    p.cone(BEAK, [0, 0.84, 0.5], 0.1, 0.36, [Math.PI / 2, 0, 0], 0.9);
    p.eyes(0.13, 0.95, 0.31, 0.075);
  },
  duckbill(p, c) {
    p.ball(c.main, [0, 0.42, 0], [0.35, 0.35, 0.39], undefined, true).ball(c.light, [0, 0.38, 0.12], [0.25, 0.26, 0.29]);
    tail(p, c);
    p.feet(c.main, 0.16, 0.1);
    // A rounded head, a flat pale bill and a crest that sweeps back.
    p.ball(c.main, [0, 0.9, 0.1], [0.29, 0.28, 0.29], undefined, true);
    p.ball(c.light, [0, 0.8, 0.4], [0.22, 0.085, 0.2]);
    p.ball(c.dark, [0, 1.14, -0.06], [0.08, 0.2, 0.22], [-0.5, 0, 0]);
    p.eyes(0.13, 0.96, 0.33, 0.075);
  },
};

/** How high each kind's eyes are, so a scene can show a baby looking over the edge of its shell. */
export const BABY_EYES: Record<Kind, number> = {
  trex: 0.98,
  longneck: 1.36,
  triceratops: 0.9,
  stegosaurus: 0.67,
  raptor: 0.96,
  ankylosaurus: 0.56,
  pterodactyl: 0.95,
  duckbill: 0.96,
};

/** A baby's shape, for anything that wants to check it without a material. */
export function babyGeometry(id: string): T.BufferGeometry {
  const { kind, color } = parseBaby(id);
  const p = new Pieces();
  (KINDS[kind] ?? KINDS.trex)(p, BABY_PALETTES[color] ?? BABY_PALETTES.teal);
  return p.merge();
}

/** One baby by id ("trex-teal"). Dispose its geometry and material when it goes. */
export function babyMesh(id: string): T.Mesh<T.BufferGeometry, T.MeshToonMaterial> {
  const m = mat(WHITE);
  m.vertexColors = true;
  const mesh = new T.Mesh(babyGeometry(id), m);
  mesh.castShadow = true;
  return mesh;
}
