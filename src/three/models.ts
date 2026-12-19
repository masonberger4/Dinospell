import * as T from 'three';
import { bake, ball, box, cone, cyl, grp, mat, robotMats, seg, type Mat } from './kit';

// The 3D cast: Bip and the Dino Battle opponents, built from simple shapes in
// the armored-robot style Mase approved (Rusty look test, 2026-12-15).
// Every model faces -x; the scene turns it to face its foe.

/** What an action asks of a model this frame, on top of its idle motion. */
export interface Fx {
  /** 0 closed, 1 wide open. */
  jaw: number;
  /** Walking or rolling, in cycles: legs swing, wheels turn. */
  walk: number;
  /** Bip's arms up, 0 to 1. */
  arms: number;
  /** Extra head tilt, radians. */
  head: number;
  /** Antenna bulb glow, 0 to 1. */
  glow: number;
}

export type Mood = 'happy' | 'think' | 'cheer' | 'talk';

export interface Rig {
  root: T.Group;
  /** Materials that flash when hit. */
  flash: Mat[];
  /** Where effects come from and land, in root space. */
  mouth: T.Vector3;
  chest: T.Vector3;
  idle(t: number, fx: Fx): void;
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
  /** Eyes in head space, one per side. */
  eyes: T.Vector3[];
  /** The three back plates, in body space. */
  plates: T.Vector3[];
}

function finish(root: T.Group, scale: number): void {
  bake(root);
  root.scale.setScalar(scale);
}

// ---------------------------------------------------------------- Rusty (rex)
export function rusty(): Rig {
  const M = robotMats('#3f8f4a', '#1c1d20', '#ff2a1a');
  const root = new T.Group();
  const body = grp(root, 0, 2.45, 0);
  box(body, 2.5, 0.9, 0.95, M.dark, -0.1, -0.05, 0);
  const torso: [number, number, number][] = [
    [0.95, 1.0, 1.0],
    [0.55, 1.15, 1.15],
    [0.15, 1.25, 1.2],
    [-0.25, 1.2, 1.15],
    [-0.65, 1.1, 1.05],
    [-1.05, 0.95, 0.95],
  ];
  torso.forEach(([x, h, w], i) => {
    box(body, 0.36, h, w, M.plate, x, -i * 0.03, 0);
    box(body, 0.3, 0.12, w * 0.7, M.dark, x, h / 2 - i * 0.03 + 0.02, 0);
    cone(body, 0.13, 0.38, M.dark, x, h / 2 - i * 0.03 + 0.25, 0);
  });
  box(body, 1.2, 0.25, 1.0, M.dark, -0.3, -0.62, 0);
  [-0.6, -0.2, 0.2].forEach((x) => box(body, 0.06, 0.18, 1.02, M.chrome, x, -0.62, 0));
  const neck = grp(body, -1.2, 0.15, 0);
  neck.rotation.z = -0.55;
  for (const [x, h, w] of [
    [-0.25, 0.8, 0.8],
    [-0.6, 0.72, 0.72],
    [-0.95, 0.66, 0.66],
  ]) {
    box(neck, 0.32, h, w, M.plate, x, 0, 0);
    box(neck, 0.4, h * 0.8, w * 0.85, M.dark, x + 0.05, 0, 0);
  }
  const head = grp(neck, -1.25, 0.05, 0);
  box(head, 1.25, 0.72, 0.82, M.dark, -0.45, 0.12, 0);
  [-0.1, -0.45, -0.8].forEach((x) => box(head, 0.32, 0.14, 0.74, M.plate, x, 0.53, 0));
  box(head, 0.7, 0.46, 0.62, M.dark, -1.3, 0.02, 0);
  box(head, 0.5, 0.1, 0.56, M.plate, -1.25, 0.3, 0);
  [0.415, -0.415].forEach((z) => box(head, 0.22, 0.14, 0.04, M.eye, -0.78, 0.3, z));
  [0.42, -0.42].forEach((z) => box(head, 0.36, 0.22, 0.03, M.plate, -0.3, 0.05, z));
  for (let i = 0; i < 6; i++) for (const z of [0.27, -0.27]) cone(head, 0.055, 0.2, M.tooth, -1.6 + i * 0.17, -0.3, z, Math.PI, 0, 6);
  const jaw = grp(head, -0.1, -0.2, 0);
  box(jaw, 1.45, 0.24, 0.6, M.dark, -0.75, -0.12, 0);
  box(jaw, 1.2, 0.06, 0.62, M.plate, -0.7, -0.26, 0);
  for (let i = 0; i < 6; i++) for (const z of [0.24, -0.24]) cone(jaw, 0.05, 0.18, M.tooth, -1.45 + i * 0.17, -0.3 + 0.2, z, 0, 0, 6);
  for (const z of [0.5, -0.5]) {
    const a = grp(body, -1.05, -0.35, z);
    seg(a, [0, 0], [-0.25, -0.35], 0.2, 0.2, M.plate);
    cyl(a, 0.1, 0.24, M.chrome, -0.25, -0.35, 0);
    seg(a, [-0.25, -0.35], [-0.6, -0.42], 0.16, 0.16, M.dark);
    for (const dz of [-0.06, 0.06]) cone(a, 0.04, 0.22, M.dark, -0.75, -0.47, dz, Math.PI / 2 + 0.5);
  }
  const legs: T.Group[] = [];
  for (const z of [0.68, -0.68]) {
    const L = grp(body, 0.4, -0.25, z);
    legs.push(L);
    const th = ball(L, 0.5, M.plate, -0.12, -0.45, 0, 1.05, 1.25, 0.62);
    th.rotation.z = 0.3;
    box(L, 0.5, 0.5, 0.06, M.dark, -0.12, -0.4, z > 0 ? 0.33 : -0.33);
    cyl(L, 0.22, 0.45, M.dark, -0.32, -0.98, 0);
    cyl(L, 0.13, 0.5, M.chrome, -0.32, -0.98, 0);
    seg(L, [-0.32, -0.98], [0.22, -1.72], 0.36, 0.34, M.plate);
    seg(L, [-0.32, -0.98], [0.22, -1.72], 0.2, 0.4, M.dark);
    seg(L, [-0.1, -0.5], [0.05, -1.45], 0.06, 0.06, M.chrome, z > 0 ? 0.24 : -0.24);
    cyl(L, 0.16, 0.42, M.chrome, 0.22, -1.72, 0);
    seg(L, [0.22, -1.72], [0.02, -2.25], 0.2, 0.26, M.dark);
    box(L, 0.5, 0.16, 0.42, M.dark, -0.15, -2.3, 0);
    for (const dz of [-0.15, 0, 0.15]) cone(L, 0.07, 0.42, M.dark, -0.55, -2.33, dz, Math.PI / 2 + 0.25, 0, 6);
    cone(L, 0.06, 0.25, M.dark, 0.12, -2.33, 0, -Math.PI / 2 - 0.4, 0, 6);
  }
  const tail = tailChain(body, 1.2, 0.05, 12, 0.36, 0.95, M, 0.035);
  finish(root, 0.85);
  return {
    root,
    flash: [M.plate],
    mouth: new T.Vector3(-3.1, 3.4, 0),
    chest: new T.Vector3(-0.6, 2.6, 0),
    idle(t, fx) {
      body.position.y = 2.45 + Math.sin(t * 1.6) * 0.03;
      head.rotation.z = 0.6 + Math.sin(t * 1.1) * 0.06 + fx.head;
      jaw.rotation.z = 0.1 + Math.max(0, Math.sin(t * 0.9)) * 0.12 + fx.jaw * 0.5;
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 1.3 - i * 0.35) * 0.05));
      walkLegs(legs, fx.walk);
    },
  };
}

function walkLegs(legs: T.Group[], walk: number): void {
  legs.forEach((L, i) => (L.rotation.z = Math.sin(walk * Math.PI * 2 + i * Math.PI) * 0.35 * Math.min(1, walk * 4)));
}

/** A plated tail of `n` shrinking segments; each joint bends `bend` radians. */
function tailChain(
  parent: T.Object3D,
  x: number,
  y: number,
  n: number,
  len: number,
  size: number,
  M: ReturnType<typeof robotMats>,
  bend: number,
  spikes = true,
): T.Group[] {
  let tp: T.Object3D = grp(parent, x, y, 0);
  const out: T.Group[] = [];
  for (let i = 0; i < n; i++) {
    const s = 1 - i * (0.85 / n);
    const g = grp(tp, i ? len * 1.1 * s + 0.02 : 0, 0, 0);
    g.rotation.z = bend;
    out.push(g);
    box(g, len * s + 0.02, size * s, size * s, M.plate, (len / 2) * s, 0, 0);
    box(g, len * 1.15 * s, size * 0.8 * s, size * 0.85 * s, M.dark, (len / 2) * s, 0, 0);
    if (spikes) cone(g, 0.11 * s, 0.34 * s, M.dark, (len / 2) * s, size * 0.5 * s + 0.15 * s, 0);
    tp = g;
  }
  return out;
}

// --------------------------------------------------------- Clank (triceratops)
export function clank(): Rig {
  const M = robotMats('#8d959c', '#2a2d31', '#ffb21a');
  const bolt = mat('#e7c35a', 0.9, 0.3);
  const root = new T.Group();
  const body = grp(root, 0, 1.75, 0);
  box(body, 2.7, 1.0, 1.3, M.dark, 0, 0, 0);
  const plates: [number, number, number][] = [
    [-1.05, 1.15, 1.45],
    [-0.6, 1.35, 1.6],
    [-0.15, 1.45, 1.65],
    [0.3, 1.4, 1.6],
    [0.75, 1.25, 1.5],
    [1.15, 1.05, 1.35],
  ];
  plates.forEach(([x, h, w]) => {
    box(body, 0.4, h, w, M.plate, x, 0.1, 0);
    box(body, 0.32, 0.1, w * 0.6, M.dark, x, 0.1 + h / 2 + 0.03, 0);
    cyl(body, 0.06, w + 0.04, bolt, x, -0.2, 0, 6);
  });
  box(body, 1.8, 0.2, 1.2, M.dark, 0, -0.6, 0);
  const legs: T.Group[] = [];
  for (const [x, z] of [
    [-0.85, 0.62],
    [0.85, -0.62],
    [-0.85, -0.62],
    [0.85, 0.62],
  ]) {
    const L = grp(body, x, -0.3, z);
    legs.push(L);
    box(L, 0.6, 0.75, 0.5, M.plate, 0, -0.35, 0);
    cyl(L, 0.2, 0.56, M.chrome, 0, -0.78, 0);
    box(L, 0.42, 0.62, 0.42, M.dark, 0, -1.08, 0);
    box(L, 0.62, 0.18, 0.56, M.dark, -0.06, -1.39, 0);
    for (const dz of [-0.17, 0, 0.17]) cone(L, 0.07, 0.24, M.chrome, -0.4, -1.39, dz, Math.PI / 2, 0, 6);
  }
  const head = grp(body, -1.45, 0.15, 0);
  box(head, 1.0, 0.75, 0.85, M.dark, -0.35, 0, 0);
  box(head, 0.8, 0.12, 0.8, M.plate, -0.35, 0.42, 0);
  [0.43, -0.43].forEach((z) => box(head, 0.5, 0.4, 0.04, M.plate, -0.3, -0.05, z));
  [0.45, -0.45].forEach((z) => box(head, 0.2, 0.12, 0.04, M.eye, -0.55, 0.18, z));
  cone(head, 0.3, 0.6, M.plate, -1.1, -0.08, 0, Math.PI / 2, 0, 4);
  // Frill: a fan of armor plates with a bolt on each tip.
  const frill = grp(head, 0.15, 0.25, 0);
  frill.rotation.z = -0.45;
  for (let i = 0; i < 7; i++) {
    const a = -1.25 + (i * 2.5) / 6;
    const p = box(frill, 0.12, 1.05, 0.42, i % 2 ? M.dark : M.plate, 0, Math.cos(a) * 0.65, Math.sin(a) * 0.65);
    p.rotation.x = -a;
    const b = cyl(frill, 0.07, 0.16, bolt, 0, Math.cos(a) * 1.2, Math.sin(a) * 1.2, 6);
    b.rotation.set(0, 0, Math.PI / 2);
  }
  // Horns with bolts at the base and the middle.
  for (const z of [0.25, -0.25]) {
    cone(head, 0.1, 1.0, M.chrome, -0.85, 0.72, z, 1.0, 0, 8);
    cyl(head, 0.13, 0.08, bolt, -0.55, 0.52, z, 6).rotation.set(0, 0, 1.0);
    cyl(head, 0.09, 0.06, bolt, -0.8, 0.68, z, 6).rotation.set(0, 0, 1.0);
  }
  cone(head, 0.08, 0.45, M.chrome, -1.08, 0.3, 0, 0.6, 0, 8);
  const jaw = grp(head, -0.15, -0.32, 0);
  box(jaw, 1.0, 0.18, 0.6, M.dark, -0.45, -0.06, 0);
  const tail = tailChain(body, 1.35, 0.1, 6, 0.32, 0.7, M, -0.12, false);
  finish(root, 0.98);
  return {
    root,
    flash: [M.plate],
    mouth: new T.Vector3(-2.6, 2.0, 0),
    chest: new T.Vector3(-0.8, 1.9, 0),
    idle(t, fx) {
      body.position.y = 1.75 + Math.sin(t * 1.4) * 0.025;
      head.rotation.z = Math.sin(t * 0.9) * 0.05 + fx.head;
      jaw.rotation.z = Math.max(0, Math.sin(t * 0.8)) * 0.08 + fx.jaw * 0.45;
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 1.6 - i * 0.5) * 0.08));
      legs.forEach((L, i) => (L.rotation.z = Math.sin(fx.walk * Math.PI * 2 + (i % 2) * Math.PI) * 0.3 * Math.min(1, fx.walk * 4)));
    },
  };
}

// ------------------------------------------------------------- Zippy (raptor)
export function zippy(): Rig {
  const M = robotMats('#e8b923', '#23262b', '#2fc8ff');
  const tire = mat('#1a1a1c', 0.1, 0.8);
  const root = new T.Group();
  const body = grp(root, 0, 1.95, 0);
  box(body, 1.7, 0.55, 0.6, M.dark, 0, 0, 0);
  [
    [-0.6, 0.62, 0.66],
    [-0.25, 0.72, 0.72],
    [0.1, 0.72, 0.72],
    [0.45, 0.62, 0.66],
  ].forEach(([x, h, w]) => {
    box(body, 0.3, h, w, M.plate, x, 0.04, 0);
    cone(body, 0.08, 0.28, M.dark, x, h / 2 + 0.16, 0);
  });
  const neck = grp(body, -0.8, 0.15, 0);
  neck.rotation.z = -0.8;
  box(neck, 0.5, 0.36, 0.4, M.plate, -0.2, 0, 0);
  box(neck, 0.5, 0.3, 0.44, M.dark, -0.55, 0, 0);
  const head = grp(neck, -0.85, 0.05, 0);
  head.rotation.z = 0.85;
  box(head, 0.85, 0.4, 0.46, M.dark, -0.3, 0.05, 0);
  box(head, 0.55, 0.08, 0.4, M.plate, -0.3, 0.29, 0);
  for (let i = 0; i < 3; i++) cone(head, 0.06, 0.26, M.plate, -0.1 + i * 0.15, 0.4, 0, 0.5, 0, 4);
  box(head, 0.55, 0.26, 0.36, M.dark, -0.92, -0.02, 0);
  [0.24, -0.24].forEach((z) => box(head, 0.18, 0.1, 0.03, M.eye, -0.5, 0.14, z));
  for (let i = 0; i < 5; i++) for (const z of [0.15, -0.15]) cone(head, 0.035, 0.12, M.tooth, -1.12 + i * 0.12, -0.18, z, Math.PI, 0, 6);
  const jaw = grp(head, -0.2, -0.17, 0);
  box(jaw, 1.0, 0.12, 0.32, M.dark, -0.5, -0.04, 0);
  for (const z of [0.28, -0.28]) {
    const a = grp(body, -0.65, -0.15, z);
    seg(a, [0, 0], [-0.2, -0.3], 0.12, 0.12, M.plate);
    seg(a, [-0.2, -0.3], [-0.45, -0.3], 0.1, 0.1, M.dark);
    cone(a, 0.035, 0.18, M.chrome, -0.55, -0.35, 0, Math.PI / 2 + 0.6);
  }
  const legs: T.Group[] = [];
  const wheels: T.Mesh[] = [];
  for (const z of [0.36, -0.36]) {
    const L = grp(body, 0.25, -0.15, z);
    legs.push(L);
    ball(L, 0.38, M.plate, 0, -0.3, 0, 1, 1.3, 0.55).rotation.z = -0.3;
    cyl(L, 0.12, 0.3, M.chrome, 0.15, -0.7, 0);
    seg(L, [0.15, -0.7], [-0.15, -1.25], 0.18, 0.2, M.dark);
    seg(L, [0.12, -0.75], [-0.1, -1.15], 0.05, 0.05, M.chrome, z > 0 ? 0.12 : -0.12);
    cone(L, 0.05, 0.3, M.chrome, -0.32, -1.1, 0, Math.PI / 2 + 0.9, 0, 6); // sickle claw
    const w = grp(L, -0.15, -1.6, 0);
    const tyre = cyl(w, 0.35, 0.2, tire, 0, 0, 0, 20);
    tyre.name = 'keep';
    const hub = cyl(w, 0.2, 0.24, M.chrome, 0, 0, 0, 6);
    hub.name = 'keep';
    wheels.push(tyre, hub);
  }
  const tail = tailChain(body, 0.85, 0.05, 9, 0.32, 0.5, M, 0.03);
  cone(tail[tail.length - 1], 0.06, 0.3, M.chrome, 0.35, 0, 0, -Math.PI / 2, 0, 6);
  finish(root, 1.25);
  return {
    root,
    flash: [M.plate],
    mouth: new T.Vector3(-2.0, 3.0, 0),
    chest: new T.Vector3(-0.4, 2.0, 0),
    idle(t, fx) {
      body.position.y = 1.95 + Math.sin(t * 2.2) * 0.03;
      body.rotation.z = Math.sin(t * 2.2) * 0.02;
      head.rotation.z = 0.85 + Math.sin(t * 1.7) * 0.08 + fx.head;
      jaw.rotation.z = Math.max(0, Math.sin(t * 1.3)) * 0.1 + fx.jaw * 0.5;
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 2 - i * 0.4) * 0.06));
      // Wheels spin when it rolls; legs bounce a little.
      wheels.forEach((w) => (w.rotation.y = -fx.walk * Math.PI * 4));
      legs.forEach((L, i) => (L.position.y = -0.15 + Math.abs(Math.sin(fx.walk * Math.PI * 4 + i)) * 0.05));
    },
  };
}

// ---------------------------------------------------------------------- Bip
/** Bip, the player's buddy: a small teal armored robot dino with a visor face. */
export function bip(): Rig {
  const M = robotMats('#2bb5b5', '#1c4f57', '#7cffcb');
  const belly = mat('#bff3ec', 0.1, 0.45);
  const sun = mat('#ffc94d', 0.3, 0.35, '#ffb000', 0.25);
  const visor = mat('#0d1b24', 0.3, 0.08);
  const bulb = mat('#ff7a59', 0.2, 0.4, '#ff5a2a', 1.2);
  const tread = mat('#334c55', 0.5, 0.5);
  const root = new T.Group();
  const body = grp(root, 0, 1.25, 0);
  ball(body, 0.8, M.plate, 0, 0, 0, 1.15, 1, 0.9);
  ball(body, 0.6, belly, -0.42, -0.14, 0, 0.78, 0.92, 0.9);
  for (const y of [-0.38, -0.12, 0.14]) box(body, 0.05, 0.05, 0.7, M.dark, -0.92 + Math.abs(y) * 0.3, y, 0);
  [
    [0.32, 0.88],
    [-0.04, 0.95],
    [-0.4, 0.86],
  ].forEach(([x, y]) => {
    const c = cone(body, 0.32, 0.62, sun, x, y + 0.08, 0, 0, 0, 4);
    c.scale.set(1, 1, 0.45);
  });
  for (const z of [0.72, -0.72]) {
    box(body, 0.9, 0.18, 0.06, M.dark, 0.1, 0.1, z * 0.92);
    ball(body, 0.07, mat('#ff7a59', 0.2, 0.4), -0.58, -0.05, z * 0.6);
  }
  // Head with a visor on each side, eyes for each mood.
  const head = grp(body, -0.55, 0.85, 0);
  ball(head, 0.62, M.plate, -0.3, 0.05, 0, 1.35, 0.92, 0.98);
  for (const x of [-0.65, -0.3, 0.05]) box(head, 0.3, 0.1, 0.5, M.dark, x, 0.58 - Math.abs(x + 0.3) * 0.2, 0);
  const moods: Record<Mood, T.Group[]> = { happy: [], think: [], cheer: [], talk: [] };
  for (const s of [1, -1]) {
    const v = box(head, 0.82, 0.5, 0.06, visor, -0.5, 0.12, s * 0.6);
    v.name = 'keep';
    const happy = grp(head, -0.5, 0.12, s * 0.635);
    for (const x of [-0.2, 0.12]) box(happy, 0.13, 0.22, 0.02, M.eye, x, 0, 0);
    const think = grp(head, -0.5, 0.12, s * 0.635);
    for (const x of [-0.2, 0.12]) box(think, 0.16, 0.06, 0.02, M.eye, x, -0.02, 0);
    const cheer = grp(head, -0.5, 0.12, s * 0.635);
    for (const x of [-0.2, 0.12]) {
      const arc = new T.Mesh(new T.TorusGeometry(0.08, 0.025, 6, 12, Math.PI), M.eye);
      arc.position.set(x, -0.04, 0);
      cheer.add(arc);
    }
    moods.happy.push(happy);
    moods.talk.push(happy);
    moods.think.push(think);
    moods.cheer.push(cheer);
  }
  const jaw = grp(head, -0.55, -0.36, 0);
  ball(jaw, 0.4, M.dark, -0.2, 0, 0, 1.2, 0.32, 1.2);
  box(jaw, 0.42, 0.05, 0.8, M.chrome, -0.25, -0.1, 0);
  // Antenna with a glowing bulb.
  const ant = grp(head, -0.1, 0.62, 0);
  box(ant, 0.05, 0.45, 0.05, M.chrome, 0, 0.22, 0);
  ball(ant, 0.11, bulb, 0, 0.5, 0);
  const arms: T.Group[] = [];
  for (const z of [0.7, -0.7]) {
    const a = grp(body, -0.45, 0.05, z);
    arms.push(a);
    seg(a, [0, 0], [-0.3, -0.3], 0.16, 0.16, M.plate);
    ball(a, 0.1, M.chrome, -0.32, -0.32, 0);
  }
  const legs: T.Group[] = [];
  for (const z of [0.42, -0.42]) {
    const L = grp(body, 0.05, -0.55, z);
    legs.push(L);
    box(L, 0.45, 0.5, 0.34, M.plate, 0, -0.15, 0);
    box(L, 0.72, 0.24, 0.42, tread, -0.05, -0.48, 0);
    for (const x of [-0.35, 0.25]) cyl(L, 0.12, 0.44, M.chrome, x, -0.48, 0, 12);
  }
  const tail = tailChain(body, 0.75, -0.25, 5, 0.3, 0.42, M, -0.15, false);
  finish(root, 1);
  let mood: Mood = 'happy';
  const showMood = (m: Mood) => {
    mood = m;
    for (const k of Object.keys(moods) as Mood[]) for (const g of moods[k]) g.visible = false;
    for (const g of moods[m]) g.visible = true;
  };
  showMood('happy');
  return {
    root,
    flash: [M.plate],
    mouth: new T.Vector3(-1.4, 2.0, 0),
    chest: new T.Vector3(-0.4, 1.3, 0),
    mood: showMood,
    head,
    parts: {
      body,
      head,
      jaw,
      antenna: ant,
      bulb,
      arms,
      tail,
      eyes: [new T.Vector3(-0.55, 0.12, 0.66), new T.Vector3(-0.55, 0.12, -0.66)],
      plates: [new T.Vector3(0.32, 1.1, 0), new T.Vector3(-0.04, 1.17, 0), new T.Vector3(-0.4, 1.08, 0)],
    },
    idle(t, fx) {
      const bob = mood === 'cheer' ? Math.abs(Math.sin(t * 6)) * 0.12 : Math.sin(t * 2) * 0.03;
      body.position.y = 1.25 + bob;
      head.rotation.z = (mood === 'think' ? -0.18 + Math.sin(t * 0.8) * 0.04 : Math.sin(t * 1.2) * 0.04) + fx.head;
      head.rotation.x = mood === 'think' ? 0.12 : 0;
      const talk = mood === 'talk' ? Math.max(0, Math.sin(t * 14)) * 0.35 : 0;
      jaw.rotation.z = talk + fx.jaw * 0.45 + (mood === 'cheer' ? 0.2 : 0);
      ant.rotation.z = Math.sin(t * 3) * 0.15;
      bulb.emissiveIntensity = 1.2 + fx.glow * 4;
      const up = Math.max(fx.arms, mood === 'cheer' ? 1 : 0);
      arms.forEach((a, i) => (a.rotation.z = -up * 2.2 + Math.sin(t * 8 + i) * 0.2 * up));
      tail.forEach((g, i) => (g.rotation.y = Math.sin(t * 2.4 - i * 0.5) * 0.12));
      sun.emissiveIntensity = 0.25 + (Math.sin(t * 3) * 0.5 + 0.5) * 0.5;
      legs.forEach((L, i) => (L.rotation.z = Math.sin(fx.walk * Math.PI * 2 + i * Math.PI) * 0.4 * Math.min(1, fx.walk * 4)));
    },
  };
}

export const MODELS = { rex: rusty, triceratops: clank, raptor: zippy };
