import * as T from 'three';
import { keyOf, PAINTS, type Worn } from '../outfits';
import { galaxySpecks, wearHat } from './wear';
import { arc, bake, ball, box, cone, cyl, disc, flat, grp, limb, mat, put, rbox, robotMats, type Mat } from './kit';

// The 3D cast: Bip and the Dino Battle opponents, built from a few big rounded
// shapes as cartoon robots with large faces.
// Every model faces -x; the scene turns it to face its foe. Opponents show
// the player their +z side, Bip (turned the other way) his -z side.

/** What an action asks of a model this frame, on top of its idle motion. */
export interface Fx {
  /** 0 closed, 1 wide open. */
  jaw: number;
  /** Walking or rolling, in cycles: legs swing, wheels turn. */
  walk: number;
  /** Arms up, 0 to 1. */
  arms: number;
  /** Extra head tilt, radians. */
  head: number;
  /** Antenna bulb glow, 0 to 1. */
  glow: number;
  /** Sitting down on the ground, 0 to 1. */
  sit: number;
  /** Waving goodbye, 0 to 1. */
  wave: number;
  /** Looking straight ahead at the foe (1) instead of out at the player (0). */
  aim: number;
}

export type Mood = 'happy' | 'think' | 'cheer' | 'talk';

/** A look on a face. Bip's screen shows the first four, opponents' eyes the last three and normal. */
export type Face = 'normal' | 'happy' | 'surprised' | 'oops' | 'hit' | 'dizzy' | 'bye';

export interface Rig {
  root: T.Group;
  /** Materials that flash white when hit. */
  flash: Mat[];
  /** Where effects come from and land, in root space. */
  mouth: T.Vector3;
  chest: T.Vector3;
  /** A point just above the head, in root space: dizzy stars circle it. */
  crown: T.Vector3;
  /** How far the nose reaches ahead of the root, in root space. */
  front: number;
  idle(t: number, fx: Fx): void;
  /** Show a look for now; null goes back to the usual one. */
  face(f: Face | null): void;
  mood?(m: Mood): void;
  /** The head, for things worn on it (Ninja Bip's headband). */
  head?: T.Group;
  /** Bip's moving parts, for attacks that pull them off or stretch them. */
  parts?: BipParts;
}

export interface BipParts {
  body: T.Group;
  head: T.Group;
  jaw: T.Group;
  antenna: T.Group;
  /** The glowing antenna bulb's material. */
  bulb: Mat;
  arms: T.Group[];
  tail: T.Group[];
  /** Eyes in head space. */
  eyes: T.Vector3[];
  /** The three back plates, in body space. */
  plates: T.Vector3[];
}

function finish(root: T.Group, scale: number): void {
  bake(root);
  root.scale.setScalar(scale);
}

type Look = 'normal' | 'hit' | 'dizzy' | 'bye';
const LOOKS: Record<Face, Look> = { normal: 'normal', happy: 'bye', surprised: 'hit', oops: 'hit', hit: 'hit', dizzy: 'dizzy', bye: 'bye' };

export interface Eyes {
  set(f: Face): void;
  /** Turn the dizzy swirls. */
  spin(t: number): void;
  look: Look;
}

/**
 * Big cartoon eyes: a dark socket at each spot (flat, facing +z of the spot)
 * with the four looks an opponent has. Brows tilt with the look.
 */
export function eyes(spots: T.Group[], r: number, iris: string, inner: string, brows: T.Object3D[] = []): Eyes {
  const ink = flat('#263238');
  const white = flat('#ffffff');
  const irisM = flat(iris);
  const innerM = flat(inner);
  const sets: Record<Look, T.Group>[] = spots.map((at) => {
    disc(at, r, ink);
    const g = { normal: grp(at, 0, 0, 0.012), hit: grp(at, 0, 0, 0.012), dizzy: grp(at, 0, 0, 0.012), bye: grp(at, 0, 0, 0.012) };
    disc(g.normal, r * 0.68, irisM);
    disc(g.normal, r * 0.38, innerM, 0, 0, 0.006);
    disc(g.normal, r * 0.18, white, -r * 0.28, r * 0.3, 0.012);
    // Squeezed shut: two bars that meet in a point.
    for (const s of [1, -1]) put(g.hit, new T.PlaneGeometry(r * 1.2, r * 0.28), white, 0, s * r * 0.26, 0).rotation.z = -s * 0.5;
    arc(g.dizzy, r * 0.62, r * 0.2, 0, Math.PI * 1.5, white);
    arc(g.dizzy, r * 0.24, r * 0.2, Math.PI, Math.PI * 2.5, white);
    arc(g.bye, r * 0.5, r * 0.26, Math.PI * 0.1, Math.PI * 0.9, white, 0, -r * 0.2, 0);
    return g;
  });
  // Brow tilt (front end down is cross) and lift for each look.
  const BROW: Record<Look, [number, number]> = { normal: [0.32, 0], hit: [-0.1, 0.08], dizzy: [-0.3, 0.04], bye: [0, 0.05] };
  const browY = brows.map((b) => b.position.y);
  const out: Eyes = {
    look: 'normal',
    set(f) {
      out.look = LOOKS[f];
      for (const g of sets) for (const k of Object.keys(g) as Look[]) g[k].visible = k === out.look;
      brows.forEach((b, i) => {
        b.rotation.z = BROW[out.look][0];
        b.position.y = browY[i] + BROW[out.look][1];
      });
    },
    spin(t) {
      if (out.look === 'dizzy') for (const g of sets) g.dizzy.rotation.z = -t * 9;
    },
  };
  out.set('normal');
  return out;
}

/** Eye spots on both sides of a head, each on the end of a short tube and facing outward. */
function sideSpots(head: T.Group, x: number, y: number, z: number, r: number, rim: Mat): T.Group[] {
  return [1, -1].map((s) => {
    cyl(head, r * 1.14, 0.3, rim, x, y, s * (z - 0.155), 18);
    const g = grp(head, x, y, s * z);
    if (s < 0) g.rotation.y = Math.PI;
    return g;
  });
}

/** A brow bar over each side eye. Kept apart so it can tilt with the look. */
function sideBrows(head: T.Group, x: number, y: number, z: number, w: number, m: Mat): T.Mesh[] {
  return [1, -1].map((s) => {
    const b = rbox(head, w, w * 0.3, w * 0.5, w * 0.12, m, x, y, s * z);
    b.name = 'keep';
    return b;
  });
}

/** A tail of `n` rounded, shrinking segments; each joint bends `bend` radians. */
function tailChain(parent: T.Object3D, x: number, y: number, n: number, len: number, size: number, m: Mat, bend: number, spike?: Mat): T.Group[] {
  let tp: T.Object3D = grp(parent, x, y, 0);
  const out: T.Group[] = [];
  for (let i = 0; i < n; i++) {
    const s = 1 - i * (0.7 / n);
    const g = grp(tp, i ? len * s : 0, 0, 0);
    g.rotation.z = bend;
    out.push(g);
    rbox(g, len * s * 1.5, size * s, size * s, size * s * 0.42, m, (len / 2) * s, 0, 0);
    if (spike && i < 3) cone(g, 0.19 * s, 0.46 * s, spike, (len / 2) * s, size * 0.5 * s + 0.12 * s, 0);
    tp = g;
  }
  return out;
}

function walkLegs(legs: T.Group[], walk: number, swing = 0.35): void {
  legs.forEach((L, i) => (L.rotation.z = Math.sin(walk * Math.PI * 2 + i * Math.PI) * swing * Math.min(1, walk * 4)));
}

// ---------------------------------------------------------------- Rusty (rex)
export function rusty(): Rig {
  const M = robotMats('#5cbf60', '#3e9e4a', '#2e6b3a', '#d7ecb0');
  const foot = mat('#24572f');
  const stripe = mat('#a9cf7a');
  const root = new T.Group();
  const body = grp(root, 0, 2.05, 0);
  rbox(body, 2.2, 1.75, 1.65, 0.78, M.plate).rotation.z = -0.18;
  rbox(body, 1.35, 1.1, 1.4, 0.5, M.belly, -0.5, -0.38, 0);
  for (const x of [-0.8, -0.45, -0.1]) box(body, 0.1, 0.06, 0.85, stripe, x, -0.94, 0);
  [
    [0.62, 0.98, -0.35],
    [0.08, 1.12, -0.1],
    [-0.46, 1.1, 0.12],
  ].forEach(([x, y, rz]) => cone(body, 0.28, 0.62, M.dark, x, y, 0, rz));
  const head = grp(body, -1.05, 0.95, 0);
  rbox(head, 1.5, 1.2, 1.4, 0.5, M.plate, -0.45, 0.15, 0);
  rbox(head, 1.1, 0.75, 1.15, 0.34, M.plate, -1.3, -0.05, 0);
  for (const z of [0.24, -0.24]) ball(head, 0.08, M.dark, -1.82, 0.14, z);
  for (const z of [0.42, -0.42]) for (const x of [-1.72, -1.45, -1.18, -0.91]) cone(head, 0.11, 0.3, M.white, x, -0.52, z, Math.PI);
  const look = eyes(sideSpots(head, -0.5, 0.38, 0.75, 0.27, M.dark), 0.27, '#ff7043', '#ffb74d', sideBrows(head, -0.55, 0.8, 0.5, 0.62, M.dark));
  const jaw = grp(head, -0.2, -0.4, 0);
  rbox(jaw, 1.6, 0.36, 1.05, 0.16, M.shade, -0.75, -0.14, 0);
  for (const z of [0.38, -0.38]) for (const x of [-1.3, -1.03, -0.76]) cone(jaw, 0.1, 0.26, M.white, x, 0.1, z);
  const arms: T.Group[] = [];
  for (const z of [0.8, -0.8]) {
    const a = grp(body, -0.95, -0.25, z);
    arms.push(a);
    limb(a, [0, 0], [-0.3, -0.3], 0.14, z > 0 ? M.plate : M.shade);
    for (const dz of [-0.08, 0.08]) cone(a, 0.06, 0.22, M.white, -0.42, -0.44, dz, 2.3);
  }
  const legs: T.Group[] = [];
  for (const z of [0.8, -0.8]) {
    const L = grp(body, 0.3, -0.3, z);
    legs.push(L);
    const m = z > 0 ? M.plate : M.shade;
    ball(L, 0.62, m, -0.05, -0.3, 0, 1, 1.15, 0.62);
    cyl(L, 0.11, 0.06, M.bolt, 0.08, -0.12, z > 0 ? 0.38 : -0.38, 10);
    limb(L, [-0.25, -0.8], [0.05, -1.3], 0.24, m);
    cyl(L, 0.25, 0.54, M.steel, -0.25, -0.8, 0, 14);
    rbox(L, 1.1, 0.4, 0.75, 0.18, foot, -0.22, -1.55, 0);
    for (const dz of [-0.24, 0, 0.24]) cone(L, 0.1, 0.28, M.white, -0.84, -1.6, dz, Math.PI / 2);
  }
  const tail = tailChain(body, 0.85, -0.1, 4, 0.6, 1.15, M.plate, 0.08, M.dark);
  finish(root, 0.95);
  let face: Face = 'normal';
  return {
    root,
    flash: [M.plate, M.shade, M.dark, M.belly, foot],
    mouth: new T.Vector3(-2.9, 2.85, 0),
    chest: new T.Vector3(-0.6, 2.2, 0),
    crown: new T.Vector3(-1.5, 4.1, 0),
    front: 3.0,
    face(f) {
      face = f ?? 'normal';
      look.set(face);
    },
    idle(t, fx) {
      const breath = Math.sin(t * 1.6);
      body.position.y = 2.05 + breath * 0.03 - fx.sit * 0.8;
      body.rotation.z = -fx.sit * 0.25;
      body.scale.set(1 - breath * 0.012, 1 + breath * 0.015, 1 - breath * 0.012);
      head.rotation.z = 0.05 + Math.sin(t * 1.1) * 0.05 + fx.head + Math.sin(t * 11) * 0.12 * fx.wave + fx.sit * 0.2;
      jaw.rotation.z = 0.06 + Math.max(0, Math.sin(t * 0.9)) * 0.08 + fx.jaw * 0.55 + (face === 'bye' ? 0.18 : 0);
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 1.3 - i * 0.35) * 0.07 + Math.sin(t * 10 - i) * 0.1 * fx.wave));
      walkLegs(legs, fx.walk);
      legs.forEach((L) => (L.rotation.z -= fx.sit * 1.25));
      arms.forEach((a, i) => (a.rotation.z = -fx.arms * 1.6 - (i ? 0 : fx.wave * (1.7 + Math.sin(t * 13) * 0.5))));
      look.spin(t);
    },
  };
}

// --------------------------------------------------------- Clank (triceratops)
export function clank(): Rig {
  const M = robotMats('#8fa8d8', '#6f88bd', '#4a5f96', '#e6eefb');
  const horn = mat('#fff3d1');
  const root = new T.Group();
  const body = grp(root, 0, 1.75, 0);
  rbox(body, 2.6, 1.5, 1.7, 0.7, M.plate);
  rbox(body, 1.9, 0.6, 1.4, 0.3, M.belly, 0, -0.55, 0);
  for (const x of [-0.7, 0, 0.7]) {
    rbox(body, 0.56, 0.24, 1.2, 0.1, M.shade, x, 0.72 - Math.abs(x) * 0.08, 0);
    for (const z of [0.84, -0.84]) ball(body, 0.1, M.bolt, x, 0.2, z);
  }
  const legs: T.Group[] = [];
  for (const [x, z] of [
    [-0.8, 0.62],
    [0.8, -0.62],
    [-0.8, -0.62],
    [0.8, 0.62],
  ]) {
    const L = grp(body, x, -0.45, z);
    legs.push(L);
    rbox(L, 0.62, 1.0, 0.58, 0.26, z > 0 ? M.plate : M.shade, 0, -0.6, 0);
    rbox(L, 0.76, 0.3, 0.68, 0.13, M.dark, -0.04, -1.15, 0);
    for (const dz of [-0.18, 0.18]) ball(L, 0.09, M.white, -0.4, -1.2, dz);
  }
  const head = grp(body, -1.4, 0.2, 0);
  rbox(head, 1.15, 1.0, 1.1, 0.4, M.plate, -0.4, 0, 0);
  rbox(head, 0.62, 0.6, 0.72, 0.26, horn, -1.05, -0.12, 0);
  // Frill: a big round shield behind the head with a stud on each tip.
  const frill = grp(head, 0.2, 0.35, 0);
  frill.rotation.z = -0.4;
  put(frill, new T.CylinderGeometry(1.1, 1.1, 0.2, 20), M.shade).rotation.z = Math.PI / 2;
  put(frill, new T.CylinderGeometry(0.8, 0.8, 0.24, 20), M.plate).rotation.z = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const a = -1.2 + (i * 2.4) / 4;
    ball(frill, 0.13, M.bolt, 0, Math.cos(a) * 1.08, Math.sin(a) * 1.08);
  }
  for (const z of [0.3, -0.3]) cone(head, 0.14, 0.85, horn, -0.8, 0.72, z, 0.9);
  cone(head, 0.13, 0.42, horn, -1.2, 0.3, 0, 0.5);
  const look = eyes(sideSpots(head, -0.55, 0.1, 0.6, 0.2, M.dark), 0.2, '#ffb21a', '#ffe08a', sideBrows(head, -0.58, 0.44, 0.44, 0.46, M.dark));
  const jaw = grp(head, -0.3, -0.42, 0);
  rbox(jaw, 0.9, 0.22, 0.7, 0.1, M.shade, -0.45, -0.06, 0);
  const tail = tailChain(body, 1.15, 0, 3, 0.45, 0.8, M.plate, -0.15);
  finish(root, 0.98);
  let face: Face = 'normal';
  return {
    root,
    flash: [M.plate, M.shade, M.dark, M.belly, horn],
    mouth: new T.Vector3(-2.6, 2.0, 0),
    chest: new T.Vector3(-0.8, 1.9, 0),
    crown: new T.Vector3(-1.9, 3.55, 0),
    front: 2.75,
    face(f) {
      face = f ?? 'normal';
      look.set(face);
    },
    idle(t, fx) {
      const breath = Math.sin(t * 1.4);
      body.position.y = 1.75 + breath * 0.025 - fx.sit * 0.8;
      body.scale.set(1 - breath * 0.012, 1 + breath * 0.015, 1 - breath * 0.012);
      head.rotation.z = Math.sin(t * 0.9) * 0.05 + fx.head + Math.sin(t * 11) * 0.14 * fx.wave - fx.sit * 0.15;
      jaw.rotation.z = Math.max(0, Math.sin(t * 0.8)) * 0.08 + fx.jaw * 0.45 + (face === 'bye' ? 0.2 : 0);
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 1.6 - i * 0.5) * 0.08 + Math.sin(t * 12 - i) * 0.25 * fx.wave));
      legs.forEach((L, i) => {
        const walk = Math.sin(fx.walk * Math.PI * 2 + (i % 2) * Math.PI) * 0.3 * Math.min(1, fx.walk * 4);
        // Sitting: front legs slide forward, back legs back.
        L.rotation.z = walk + fx.sit * (L.position.x < 0 ? -1.15 : 1.15);
      });
      legs[0].rotation.z -= fx.wave * (0.9 + Math.sin(t * 13) * 0.35);
      look.spin(t);
    },
  };
}

// ------------------------------------------------------------- Zippy (raptor)
export function zippy(): Rig {
  const M = robotMats('#ffd23f', '#e8b01e', '#ff8a3d', '#fff4c2');
  const tire = mat('#4a5a66');
  const root = new T.Group();
  const body = grp(root, 0, 1.95, 0);
  rbox(body, 1.5, 0.85, 0.8, 0.38, M.plate).rotation.z = -0.2;
  rbox(body, 0.9, 0.5, 0.66, 0.22, M.belly, -0.25, -0.24, 0).rotation.z = -0.2;
  [
    [0.4, 0.42, -0.3],
    [0.02, 0.52, -0.15],
    [-0.36, 0.56, 0],
  ].forEach(([x, y, rz]) => cone(body, 0.14, 0.36, M.dark, x, y, 0, rz));
  limb(body, [-0.55, 0.2], [-0.95, 0.8], 0.2, M.plate);
  const head = grp(body, -1.0, 0.92, 0);
  rbox(head, 0.8, 0.56, 0.62, 0.24, M.plate, -0.2, 0.05, 0);
  rbox(head, 0.6, 0.34, 0.46, 0.15, M.plate, -0.75, -0.03, 0);
  for (const [x, y] of [
    [0.08, 0.36],
    [-0.16, 0.42],
  ])
    cone(head, 0.1, 0.3, M.dark, x, y, 0, -0.6);
  for (const z of [0.16, -0.16]) for (const x of [-0.92, -0.72]) cone(head, 0.05, 0.14, M.white, x, -0.25, z, Math.PI);
  const look = eyes(sideSpots(head, -0.28, 0.12, 0.345, 0.15, M.shade), 0.15, '#2fc8ff', '#b8f0ff', sideBrows(head, -0.3, 0.37, 0.25, 0.32, M.dark));
  const jaw = grp(head, -0.1, -0.2, 0);
  rbox(jaw, 0.9, 0.16, 0.4, 0.07, M.shade, -0.45, -0.05, 0);
  const arms: T.Group[] = [];
  for (const z of [0.42, -0.42]) {
    const a = grp(body, -0.55, -0.12, z);
    arms.push(a);
    limb(a, [0, 0], [-0.25, -0.22], 0.07, z > 0 ? M.plate : M.shade);
    cone(a, 0.04, 0.16, M.white, -0.33, -0.3, 0, 2.3);
  }
  const legs: T.Group[] = [];
  const wheels: T.Group[] = [];
  for (const z of [0.46, -0.46]) {
    const L = grp(body, 0.2, -0.2, z);
    legs.push(L);
    ball(L, 0.34, z > 0 ? M.plate : M.shade, 0, -0.25, 0, 1, 1.3, 0.6);
    limb(L, [0.05, -0.6], [-0.12, -1.25], 0.1, M.shade);
    const w = grp(L, -0.12, -1.4, 0);
    wheels.push(w);
    cyl(w, 0.35, 0.22, tire, 0, 0, 0, 20);
    cyl(w, 0.2, 0.27, M.steel, 0, 0, 0, 12);
    box(w, 0.5, 0.09, 0.29, M.dark);
  }
  const tail = tailChain(body, 0.7, 0.08, 5, 0.34, 0.5, M.plate, 0.05, M.dark);
  finish(root, 1.25);
  let face: Face = 'normal';
  return {
    root,
    flash: [M.plate, M.shade, M.dark, M.belly, tire],
    mouth: new T.Vector3(-2.0, 2.85, 0),
    chest: new T.Vector3(-0.4, 2.0, 0),
    crown: new T.Vector3(-1.25, 3.65, 0),
    front: 2.1,
    face(f) {
      face = f ?? 'normal';
      look.set(face);
    },
    idle(t, fx) {
      const breath = Math.sin(t * 2.2);
      body.position.y = 1.95 + breath * 0.03 - fx.sit * 0.55;
      body.rotation.z = breath * 0.02 - fx.sit * 0.35;
      head.rotation.z = Math.sin(t * 1.7) * 0.08 + fx.head + Math.sin(t * 11) * 0.14 * fx.wave + fx.sit * 0.3;
      jaw.rotation.z = Math.max(0, Math.sin(t * 1.3)) * 0.1 + fx.jaw * 0.5 + (face === 'bye' ? 0.2 : 0);
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 2 - i * 0.4) * 0.06 + Math.sin(t * 12 - i) * 0.2 * fx.wave));
      // Wheels spin when it rolls; legs bounce a little.
      wheels.forEach((w) => (w.rotation.z = fx.walk * Math.PI * 4));
      legs.forEach((L, i) => {
        L.position.y = -0.2 + Math.abs(Math.sin(fx.walk * Math.PI * 4 + i)) * 0.05 + fx.sit * 0.55;
        L.rotation.z = -fx.sit * 0.9;
      });
      arms.forEach((a, i) => (a.rotation.z = -fx.arms * 1.6 - (i ? 0 : fx.wave * (1.8 + Math.sin(t * 13) * 0.5))));
      look.spin(t);
    },
  };
}

// ---------------------------------------------------------------------- Bip
/** Bip, the player's buddy: a small teal robot dino whose head is a screen with a glowing face. */
export function bip(worn: Worn = {}): Rig {
  const paint = PAINTS[keyOf(worn.paint, 'teal')] ?? PAINTS.teal;
  const M = robotMats(paint.plate, paint.shade, paint.dark, paint.belly);
  const stripe = mat(paint.stripe);
  const sun = mat('#ffc94d', '#ffb000', 0.15);
  const screen = mat('#0d1b24');
  const bulb = mat('#ff7a59', '#ff5a2a', 0.5);
  const tread = mat('#334c55');
  const stalk = mat('#9aa7ad');
  const glow = flat('#7cffcb');
  const glint = flat('#ffffff');
  const root = new T.Group();
  const body = grp(root, 0, 1.25, 0);
  rbox(body, 1.55, 1.3, 1.25, 0.52, M.plate);
  rbox(body, 0.4, 0.9, 1.0, 0.2, M.belly, -0.6, -0.12, 0);
  for (const y of [-0.34, -0.1]) box(body, 0.06, 0.06, 0.62, stripe, -0.785, y, 0);
  const plateAt: [number, number, number][] = [
    [0.2, 0.74, -0.2],
    [0.62, 0.48, -0.85],
    [0.84, 0.02, -1.35],
  ];
  plateAt.forEach(([x, y, rz]) => (cone(body, 0.3, 0.5, sun, x, y, 0, rz).scale.z = 0.5));
  // The head is a chunky screen: the face is drawn on its front.
  const head = grp(body, -0.3, 1.1, 0);
  rbox(head, 0.95, 0.92, 1.36, 0.26, M.plate);
  rbox(head, 0.1, 0.64, 0.92, 0.05, screen, -0.44, 0.02, 0);
  for (const z of [0.7, -0.7]) cyl(head, 0.13, 0.06, M.shade, 0.05, 0, z, 14);
  const face = grp(head, -0.497, 0.02, 0);
  face.rotation.y = -Math.PI / 2;
  const eyeBox = grp(face, 0, 0.09, 0);
  const EYE_X = 0.2;
  type Eye = 'pill' | 'arc' | 'round';
  type Mouth = 'smile' | 'open' | 'oh' | 'wavy';
  const eyeSet: Record<Eye, T.Group> = { pill: grp(eyeBox), arc: grp(eyeBox), round: grp(eyeBox) };
  const mouthSet: Record<Mouth, T.Group> = { smile: grp(face), open: grp(face), oh: grp(face), wavy: grp(face) };
  for (const x of [-EYE_X, EYE_X]) {
    put(eyeSet.pill, new T.CapsuleGeometry(0.085, 0.1, 3, 12), glow, x, 0, 0).scale.z = 0.02;
    disc(eyeSet.pill, 0.03, glint, x - 0.03, 0.07, 0.006);
    arc(eyeSet.arc, 0.1, 0.05, Math.PI * 0.08, Math.PI * 0.92, glow, x, -0.05, 0);
    disc(eyeSet.round, 0.11, glow, x, 0, 0);
    disc(eyeSet.round, 0.035, glint, x - 0.035, 0.04, 0.006);
  }
  arc(mouthSet.smile, 0.13, 0.04, Math.PI * 1.15, Math.PI * 1.85, glow, 0, -0.05, 0);
  put(mouthSet.open, new T.CircleGeometry(0.12, 18, Math.PI, Math.PI), glow, 0, -0.1, 0);
  disc(mouthSet.oh, 0.055, glow, 0, -0.17, 0);
  [-0.09, 0, 0.09].forEach((x, i) => arc(mouthSet.wavy, 0.045, 0.035, i % 2 ? Math.PI : 0, i % 2 ? Math.PI * 2 : Math.PI, glow, x, -0.17, 0));
  const jaw = grp(head, 0.15, -0.42, 0);
  rbox(jaw, 0.85, 0.2, 1.1, 0.09, M.dark, -0.42, -0.05, 0);
  // Antenna with a glowing bulb.
  const ant = grp(head, 0.15, 0.44, 0);
  limb(ant, [0, 0], [0, 0.4], 0.035, stalk);
  ball(ant, 0.13, bulb, 0, 0.5, 0);
  const arms: T.Group[] = [];
  for (const z of [0.7, -0.7]) {
    const a = grp(body, -0.35, 0.05, z);
    arms.push(a);
    limb(a, [0, 0], [-0.28, -0.3], 0.1, z < 0 ? M.plate : M.shade);
    ball(a, 0.14, M.steel, -0.33, -0.35, 0);
  }
  const legs: T.Group[] = [];
  for (const z of [0.47, -0.47]) {
    const L = grp(body, 0.05, -0.62, z);
    legs.push(L);
    rbox(L, 0.5, 0.45, 0.3, 0.12, z < 0 ? M.shade : M.dark, 0, -0.2, 0);
    rbox(L, 0.95, 0.36, 0.4, 0.17, tread, -0.02, -0.45, 0);
    for (const x of [-0.3, 0.26]) cyl(L, 0.11, 0.44, M.steel, x, -0.45, 0, 12);
  }
  const tail = tailChain(body, 0.62, -0.3, 4, 0.3, 0.46, M.plate, -0.16);
  if (paint.specks) galaxySpecks(body);
  finish(root, 1);
  const hat = worn.hat ? wearHat(head, ant, keyOf(worn.hat, '')) : null;
  const spin = hat?.getObjectByName('spin');

  let mood: Mood = 'happy';
  let override: Face | null = null;
  let aim = 0;
  const show = (e: Eye, m: Mouth) => {
    for (const k of Object.keys(eyeSet) as Eye[]) eyeSet[k].visible = k === e;
    for (const k of Object.keys(mouthSet) as Mouth[]) mouthSet[k].visible = k === m;
  };
  /** The face the screen shows this frame. */
  const draw = (t: number) => {
    const f: Face = override ?? (mood === 'cheer' ? 'happy' : 'normal');
    if (f === 'happy' || f === 'bye') return show('arc', 'open');
    if (f === 'surprised') return show('round', 'oh');
    if (f === 'oops' || f === 'hit' || f === 'dizzy') return show('pill', 'wavy');
    // Talking: the mouth opens and shuts in uneven beats.
    const open = mood === 'talk' && Math.sin(t * 19) + Math.sin(t * 31) * 0.6 > 0;
    show('pill', open ? 'open' : 'smile');
  };
  draw(0);
  return {
    root,
    flash: [M.plate, M.shade, M.dark, M.belly, tread],
    mouth: new T.Vector3(-1.4, 2.1, 0),
    chest: new T.Vector3(-0.4, 1.3, 0),
    crown: new T.Vector3(-0.3, 3.1, 0),
    front: 1.1,
    mood(m) {
      mood = m;
    },
    face(f) {
      override = f;
    },
    head,
    parts: {
      body,
      head,
      jaw,
      antenna: ant,
      bulb,
      arms,
      tail,
      eyes: [new T.Vector3(-0.5, 0.11, EYE_X), new T.Vector3(-0.5, 0.11, -EYE_X)],
      plates: plateAt.map(([x, y]) => new T.Vector3(x * 1.15, y * 1.2, 0)),
    },
    idle(t, fx) {
      draw(t);
      const cheer = mood === 'cheer';
      const think = mood === 'think' && !override;
      const breath = Math.sin(t * 2);
      body.position.y = 1.25 + (cheer ? Math.abs(Math.sin(t * 6)) * 0.12 : breath * 0.03);
      body.scale.set(1 - breath * 0.015, 1 + breath * 0.02, 1 - breath * 0.015);
      // Idle, Bip looks out at the player; in a move he looks where he is going.
      aim += (fx.aim - aim) * 0.25;
      head.rotation.y = -0.4 * (1 - aim);
      head.rotation.z = (think ? -0.12 + Math.sin(t * 0.8) * 0.04 : Math.sin(t * 1.2) * 0.04) + fx.head - fx.jaw * 0.22;
      head.rotation.x = think ? 0.14 : 0;
      // Blink now and then; the eyes wander a little, and look up to think.
      const blink = override || think ? 1 : (t + 0.4) % 3.4 < 0.14 ? 0.1 : 1;
      eyeBox.scale.y = blink;
      eyeBox.position.x = think ? 0.05 : Math.sin(t * 0.7) * 0.025;
      eyeBox.position.y = 0.09 + (think ? 0.07 : Math.sin(t * 0.9 + 1) * 0.012);
      jaw.rotation.z = fx.jaw * 0.3 + (cheer ? 0.1 : 0);
      ant.rotation.z = Math.sin(t * 3) * 0.15;
      if (spin) spin.rotation.y = t * 12;
      bulb.emissiveIntensity = 0.5 + fx.glow * 4;
      const up = Math.max(fx.arms, cheer ? 1 : 0);
      arms.forEach((a, i) => (a.rotation.z = -up * 2.2 + Math.sin(t * 8 + i) * 0.2 * up));
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 2.4 - i * 0.5) * 0.12));
      sun.emissiveIntensity = 0.15 + (Math.sin(t * 3) * 0.5 + 0.5) * 0.25;
      walkLegs(legs, fx.walk, 0.3);
    },
  };
}

// ---------------------------------------------------------------- Puff (duck-bill)
/** A mint robot duck-bill: a flat bill, a crest that puffs steam, and a waddle. */
export function puff(): Rig {
  const M = robotMats('#7fe0c0', '#58c4a2', '#2f8f78', '#e4fff4');
  const bill = mat('#ffd36b');
  const steam = mat('#ffffff');
  const root = new T.Group();
  const body = grp(root, 0, 2.1, 0);
  rbox(body, 2.1, 1.7, 1.6, 0.74, M.plate).rotation.z = -0.15;
  rbox(body, 1.3, 1.1, 1.38, 0.5, M.belly, -0.4, -0.35, 0);
  const head = grp(body, -0.95, 0.95, 0);
  rbox(head, 1.3, 1.1, 1.2, 0.46, M.plate, -0.35, 0.15, 0);
  // The flat duck bill, with two nostrils.
  rbox(head, 1.0, 0.34, 0.95, 0.15, bill, -1.25, -0.08, 0);
  for (const z of [0.2, -0.2]) ball(head, 0.06, M.dark, -1.55, 0.04, z);
  // A tall crest with three steam puffs that grow and drift up from its tip.
  rbox(head, 0.34, 0.9, 0.5, 0.15, M.dark, 0.1, 0.95, 0).rotation.z = -0.3;
  const puffs = [0, 1, 2].map(() => ball(head, 0.2, steam, 0.15, 1.5, 0));
  const look = eyes(sideSpots(head, -0.4, 0.4, 0.62, 0.26, M.dark), 0.26, '#2fa8ff', '#b8e6ff', sideBrows(head, -0.45, 0.78, 0.45, 0.58, M.dark));
  const jaw = grp(head, -0.6, -0.3, 0);
  rbox(jaw, 0.9, 0.2, 0.8, 0.08, bill, -0.6, -0.02, 0);
  const arms: T.Group[] = [];
  for (const z of [0.78, -0.78]) {
    const a = grp(body, -0.8, -0.3, z);
    arms.push(a);
    limb(a, [0, 0], [-0.25, -0.4], 0.13, z > 0 ? M.plate : M.shade);
  }
  const legs: T.Group[] = [];
  for (const z of [0.6, -0.6]) {
    const L = grp(body, 0.2, -0.4, z);
    legs.push(L);
    const m = z > 0 ? M.plate : M.shade;
    ball(L, 0.55, m, -0.05, -0.25, 0, 1, 1.1, 0.65);
    limb(L, [-0.1, -0.7], [-0.05, -1.25], 0.22, m);
    rbox(L, 1.0, 0.3, 0.7, 0.14, bill, -0.3, -1.5, 0);
  }
  const tail = tailChain(body, 0.95, -0.1, 3, 0.55, 0.95, M.plate, 0.1);
  finish(root, 0.98);
  let face: Face = 'normal';
  return {
    root,
    flash: [M.plate, M.shade, M.dark, M.belly, bill],
    mouth: new T.Vector3(-2.7, 2.85, 0),
    chest: new T.Vector3(-0.6, 2.2, 0),
    crown: new T.Vector3(-1.4, 4.4, 0),
    front: 2.8,
    face(f) {
      face = f ?? 'normal';
      look.set(face);
    },
    idle(t, fx) {
      const breath = Math.sin(t * 1.7);
      body.position.y = 2.1 + breath * 0.03 - fx.sit * 0.8;
      body.rotation.z = Math.sin(t * 2.4) * 0.025 * (1 + fx.walk * 3) - fx.sit * 0.25;
      head.rotation.z = Math.sin(t * 1.2) * 0.05 + fx.head + Math.sin(t * 11) * 0.12 * fx.wave + fx.sit * 0.2;
      jaw.rotation.z = Math.max(0, Math.sin(t * 0.9)) * 0.08 + fx.jaw * 0.5 + (face === 'bye' ? 0.18 : 0);
      puffs.forEach((p, i) => {
        const k = (t * 0.5 + i / 3) % 1;
        p.position.y = 1.4 + k * 1.1;
        p.position.x = 0.15 + k * 0.3;
        p.scale.setScalar(0.4 + Math.sin(k * Math.PI) * 0.9);
      });
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 1.5 - i * 0.4) * 0.09 + Math.sin(t * 10 - i) * 0.12 * fx.wave));
      walkLegs(legs, fx.walk);
      legs.forEach((L) => (L.rotation.z -= fx.sit * 1.25));
      arms.forEach((a, i) => (a.rotation.z = -fx.arms * 1.6 - (i ? 0 : fx.wave * (1.7 + Math.sin(t * 13) * 0.5))));
      look.spin(t);
    },
  };
}

// ------------------------------------------------------------ Glimmer (long-neck)
/** A lilac robot long-neck on four legs, with crystals that glimmer on its back and flanks. */
export function glimmer(): Rig {
  const M = robotMats('#c3a4f2', '#a283d8', '#6a4cab', '#f3eaff');
  const gem = mat('#8ff3ff', '#5fe3ff', 0.9);
  const root = new T.Group();
  const body = grp(root, 0, 1.8, 0);
  rbox(body, 2.4, 1.3, 1.5, 0.6, M.plate);
  rbox(body, 1.7, 0.5, 1.3, 0.25, M.belly, 0, -0.5, 0);
  // Crystal spots down the back and on each flank.
  const gems: T.Mesh[] = [];
  for (const [x, y, z] of [
    [-0.7, 0.72, 0],
    [0, 0.8, 0],
    [0.7, 0.72, 0],
    [-0.4, 0.1, 0.77],
    [0.5, 0.2, 0.77],
    [-0.4, 0.1, -0.77],
    [0.5, 0.2, -0.77],
  ])
    gems.push(cone(body, 0.16, 0.42, gem, x, y, z, 0, z > 0 ? Math.PI / 2 : z < 0 ? -Math.PI / 2 : 0));
  const legs: T.Group[] = [];
  for (const [x, z] of [
    [-0.75, 0.58],
    [0.75, -0.58],
    [-0.75, -0.58],
    [0.75, 0.58],
  ]) {
    const L = grp(body, x, -0.45, z);
    legs.push(L);
    rbox(L, 0.55, 1.0, 0.5, 0.22, z > 0 ? M.plate : M.shade, 0, -0.55, 0);
    rbox(L, 0.7, 0.28, 0.62, 0.12, M.dark, -0.04, -1.1, 0);
  }
  // The long neck: four leaning segments, the head on the last.
  const neck: T.Group[] = [];
  let np: T.Object3D = grp(body, -1.0, 0.4, 0);
  for (let i = 0; i < 4; i++) {
    const g = grp(np, i ? -0.2 : 0, i ? 0.55 : 0, 0);
    g.rotation.z = i ? -0.08 : 0.45;
    rbox(g, 0.62 - i * 0.05, 0.85, 0.6 - i * 0.05, 0.22, i % 2 ? M.shade : M.plate, 0, 0.3, 0);
    neck.push(g);
    np = g;
  }
  const head = grp(np, -0.15, 0.85, 0);
  rbox(head, 1.0, 0.8, 0.9, 0.34, M.plate, -0.25, 0, 0);
  rbox(head, 0.6, 0.5, 0.7, 0.2, M.plate, -0.8, -0.1, 0);
  ball(head, 0.07, M.dark, -1.1, 0, 0.14);
  ball(head, 0.07, M.dark, -1.1, 0, -0.14);
  cone(head, 0.12, 0.4, gem, 0.1, 0.55, 0, -0.2);
  const look = eyes(sideSpots(head, -0.35, 0.15, 0.46, 0.19, M.dark), 0.19, '#b04dff', '#e6b8ff', sideBrows(head, -0.38, 0.45, 0.33, 0.4, M.dark));
  const jaw = grp(head, -0.2, -0.3, 0);
  rbox(jaw, 0.7, 0.16, 0.55, 0.07, M.shade, -0.35, -0.04, 0);
  const tail = tailChain(body, 1.1, 0, 4, 0.5, 0.7, M.plate, -0.1);
  finish(root, 0.9);
  let face: Face = 'normal';
  return {
    root,
    flash: [M.plate, M.shade, M.dark, M.belly],
    mouth: new T.Vector3(-3.1, 5.1, 0),
    chest: new T.Vector3(-0.8, 2.0, 0),
    crown: new T.Vector3(-2.2, 6.2, 0),
    front: 3.1,
    face(f) {
      face = f ?? 'normal';
      look.set(face);
    },
    idle(t, fx) {
      const breath = Math.sin(t * 1.3);
      body.position.y = 1.8 + breath * 0.025 - fx.sit * 0.7;
      neck.forEach((g, i) => {
        g.rotation.z = (i ? -0.08 : 0.45) + Math.sin(t * 0.9 - i * 0.5) * 0.04 + fx.head * 0.35 - (i ? 0 : fx.sit * 0.3);
      });
      head.rotation.z = Math.sin(t * 1.1) * 0.05 + fx.head * 0.4 + Math.sin(t * 11) * 0.14 * fx.wave + fx.sit * 0.2;
      jaw.rotation.z = Math.max(0, Math.sin(t * 0.8)) * 0.08 + fx.jaw * 0.45 + (face === 'bye' ? 0.2 : 0);
      gem.emissiveIntensity = 0.7 + Math.sin(t * 3.2) * 0.35;
      gems.forEach((g, i) => g.scale.setScalar(1 + Math.sin(t * 3.2 + i * 1.1) * 0.12));
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 1.4 - i * 0.5) * 0.08 + Math.sin(t * 12 - i) * 0.22 * fx.wave));
      legs.forEach((L, i) => {
        const walk = Math.sin(fx.walk * Math.PI * 2 + (i % 2) * Math.PI) * 0.28 * Math.min(1, fx.walk * 4);
        L.rotation.z = walk + fx.sit * (L.position.x < 0 ? -1.1 : 1.1);
      });
      legs[0].rotation.z -= fx.wave * (0.9 + Math.sin(t * 13) * 0.35);
      look.spin(t);
    },
  };
}

// ----------------------------------------------------- Big Boss Boomer (spinosaurus)
/** A giant robot spinosaurus, 1.6 times Rusty's size, with a loudspeaker sail. Grumpy and silly, never scary. */
export function boomer(): Rig {
  const M = robotMats('#f08a4b', '#d46a2d', '#7a3a1c', '#ffe2c4');
  const sail = mat('#ffb04d');
  const speaker = mat('#2d2f3a');
  const root = new T.Group();
  const body = grp(root, 0, 2.05, 0);
  rbox(body, 2.2, 1.75, 1.65, 0.78, M.plate).rotation.z = -0.18;
  rbox(body, 1.35, 1.1, 1.4, 0.5, M.belly, -0.5, -0.38, 0);
  // The sail: a tall fan on the back with two loudspeaker cones.
  const fan = grp(body, 0, 0.95, 0);
  rbox(fan, 1.9, 1.5, 0.16, 0.06, sail, 0, 0.7, 0).rotation.z = -0.15;
  const cones: T.Mesh[] = [];
  for (const [x, y, r] of [
    [-0.35, 0.95, 0.5],
    [0.4, 0.75, 0.4],
  ]) {
    for (const z of [0.1, -0.1]) {
      const c = cyl(fan, r, 0.08, speaker, x, y, z, 20);
      ball(fan, r * 0.4, M.bolt, x, y, z * 1.3);
      if (z > 0) cones.push(c);
    }
  }
  const head = grp(body, -1.05, 0.9, 0);
  rbox(head, 1.3, 1.05, 1.1, 0.42, M.plate, -0.4, 0.1, 0);
  // A long, narrow snout.
  rbox(head, 1.5, 0.55, 0.7, 0.2, M.plate, -1.45, -0.1, 0);
  for (const z of [0.18, -0.18]) ball(head, 0.07, M.dark, -2.15, 0.08, z);
  for (const z of [0.3, -0.3]) for (const x of [-2.0, -1.7, -1.4, -1.1]) cone(head, 0.08, 0.26, M.white, x, -0.45, z, Math.PI);
  const look = eyes(sideSpots(head, -0.5, 0.35, 0.57, 0.24, M.dark), 0.24, '#ffd23f', '#fff1a8', sideBrows(head, -0.55, 0.72, 0.4, 0.56, M.dark));
  const jaw = grp(head, -0.2, -0.4, 0);
  rbox(jaw, 1.7, 0.3, 0.6, 0.12, M.shade, -0.9, -0.1, 0);
  for (const z of [0.24, -0.24]) for (const x of [-1.5, -1.2, -0.9]) cone(jaw, 0.07, 0.22, M.white, x, 0.1, z);
  const arms: T.Group[] = [];
  for (const z of [0.8, -0.8]) {
    const a = grp(body, -0.95, -0.25, z);
    arms.push(a);
    limb(a, [0, 0], [-0.3, -0.3], 0.14, z > 0 ? M.plate : M.shade);
    for (const dz of [-0.08, 0.08]) cone(a, 0.06, 0.22, M.white, -0.42, -0.44, dz, 2.3);
  }
  const legs: T.Group[] = [];
  for (const z of [0.8, -0.8]) {
    const L = grp(body, 0.3, -0.3, z);
    legs.push(L);
    const m = z > 0 ? M.plate : M.shade;
    ball(L, 0.62, m, -0.05, -0.3, 0, 1, 1.15, 0.62);
    limb(L, [-0.25, -0.8], [0.05, -1.3], 0.24, m);
    cyl(L, 0.25, 0.54, M.steel, -0.25, -0.8, 0, 14);
    rbox(L, 1.1, 0.4, 0.75, 0.18, M.dark, -0.22, -1.55, 0);
    for (const dz of [-0.24, 0, 0.24]) cone(L, 0.1, 0.28, M.white, -0.84, -1.6, dz, Math.PI / 2);
  }
  const tail = tailChain(body, 0.85, -0.1, 4, 0.6, 1.15, M.plate, 0.08, sail);
  finish(root, 1.52);
  let face: Face = 'normal';
  return {
    root,
    flash: [M.plate, M.shade, M.dark, M.belly, sail],
    mouth: new T.Vector3(-4.6, 4.5, 0),
    chest: new T.Vector3(-1.0, 3.5, 0),
    crown: new T.Vector3(-2.4, 6.5, 0),
    front: 4.8,
    face(f) {
      face = f ?? 'normal';
      look.set(face);
    },
    idle(t, fx) {
      const breath = Math.sin(t * 1.5);
      body.position.y = 2.05 + breath * 0.03 - fx.sit * 0.8;
      body.rotation.z = -fx.sit * 0.25;
      body.scale.set(1 - breath * 0.012, 1 + breath * 0.015, 1 - breath * 0.012);
      head.rotation.z = 0.05 + Math.sin(t * 1.0) * 0.05 + fx.head + Math.sin(t * 11) * 0.12 * fx.wave + fx.sit * 0.2;
      jaw.rotation.z = 0.06 + Math.max(0, Math.sin(t * 0.8)) * 0.08 + fx.jaw * 0.6 + (face === 'bye' ? 0.18 : 0);
      // The speakers thump with the breath.
      cones.forEach((c, i) => c.scale.setScalar(1 + Math.max(0, Math.sin(t * 3 + i)) * 0.08));
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 1.2 - i * 0.35) * 0.07 + Math.sin(t * 10 - i) * 0.1 * fx.wave));
      walkLegs(legs, fx.walk);
      legs.forEach((L) => (L.rotation.z -= fx.sit * 1.25));
      arms.forEach((a, i) => (a.rotation.z = -fx.arms * 1.6 - (i ? 0 : fx.wave * (1.7 + Math.sin(t * 13) * 0.5))));
      look.spin(t);
    },
  };
}

// ------------------------------------------------------------ Tumbles (training bot)
/** Tumbles, the level check's training bot: a round roly-poly practice robot with a target on its tummy, which rocks and never falls over. */
export function tumbles(): Rig {
  const M = robotMats('#f2a83b', '#d98a24', '#8a5520', '#fff1d0');
  const red = mat('#e4573d');
  const bulb = mat('#7cffcb', '#38e0a0', 0.5);
  const root = new T.Group();
  // It rocks about the ground, so everything hangs from one group at y 0.
  const rock = grp(root);
  ball(rock, 1.45, M.plate, 0, 1.45, 0);
  ball(rock, 1.3, M.dark, 0, 1.12, 0, 1.08, 0.86, 1.08);
  const head = grp(rock, -0.05, 2.95, 0);
  rbox(head, 1.5, 1.05, 1.4, 0.45, M.plate);
  limb(head, [0, 0.5], [0.05, 0.95], 0.05, M.dark);
  ball(head, 0.16, bulb, 0.05, 1.05, 0);
  // The target faces the player and the foe.
  for (const [r, m, out] of [
    [0.72, M.belly, 0],
    [0.48, red, 0.05],
    [0.22, M.belly, 0.1],
  ] as const) {
    const t = grp(rock, 0, 1.6, 0);
    t.rotation.y = -0.75;
    ball(t, r, m, 0, 0, 1.38 + out, 1, 1, 0.16);
  }
  const look = eyes(sideSpots(head, -0.32, 0.08, 0.72, 0.26, M.dark), 0.26, '#3aa0ff', '#b8f0ff', sideBrows(head, -0.34, 0.46, 0.48, 0.5, M.dark));
  const arms: T.Group[] = [];
  for (const z of [1.35, -1.35]) {
    const a = grp(rock, -0.1, 2.0, z);
    arms.push(a);
    limb(a, [0, 0], [-0.45, -0.4], 0.13, M.shade);
    ball(a, 0.28, red, -0.55, -0.48, 0);
  }
  finish(root, 1.1);
  return {
    root,
    flash: [M.plate, M.shade, M.dark, M.belly, red],
    mouth: new T.Vector3(-0.9, 3.1, 0),
    chest: new T.Vector3(-1.2, 1.75, 0),
    crown: new T.Vector3(0, 4.3, 0),
    front: 1.7,
    face(f) {
      look.set(f ?? 'normal');
    },
    idle(t, fx) {
      rock.rotation.z = Math.sin(t * 1.9) * 0.07 + Math.sin(fx.walk * Math.PI * 4) * 0.12 - fx.sit * 0.35;
      rock.rotation.x = Math.sin(t * 1.3) * 0.04;
      head.rotation.z = Math.sin(t * 1.5) * 0.06 + fx.head + Math.sin(t * 11) * 0.12 * fx.wave;
      bulb.emissiveIntensity = 0.5 + fx.glow * 1.5;
      arms.forEach((a, i) => (a.rotation.z = Math.sin(t * 2 + i) * 0.08 - fx.arms * 1.6 - (i ? 0 : fx.wave * (1.8 + Math.sin(t * 13) * 0.5))));
      look.spin(t);
    },
  };
}

export const MODELS = { tumbler: tumbles, rex: rusty, triceratops: clank, raptor: zippy, duckbill: puff, longneck: glimmer, spino: boomer };
