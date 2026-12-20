import * as T from 'three';
import { ball, bake, box, cone, grp, limb, mat, put, rbox, robotMats } from './kit';
import { eyes, type Face, type Rig } from './models';

// The ninja robot dinosaurs of Ninja Bip: four bosses and their minions, drawn
// from the same few big rounded parts as Captain Grumble and the Gloom Bots.
// Every model faces -x. No boss has more parts than Captain Grumble and no
// minion more than a Gloom Bot, so the automatic quality steps still keep a
// tablet smooth. All original characters.

/** An eye spot on the front of a head: a short dark tube with the eye on its end. */
export function goggle(head: T.Group, x: number, y: number, z: number, r: number, m: T.Material): T.Group {
  put(head, new T.CylinderGeometry(r * 1.12, r * 1.12, 0.2, 18), m, x + 0.1, y, z).rotation.z = Math.PI / 2;
  const g = grp(head, x - 0.005, y, z);
  g.rotation.y = -Math.PI / 2;
  return g;
}

/** A minion: it rolls, floats or hops by `roll` (extra travel cycles) and its own idle. */
export interface Minion extends Rig {
  roll: { v: number };
}

const NAVY = '#2b3566';
const YELLOW = '#ffd23f';

/** A flat star with `n` points in the xy plane, extruded `depth` along z, with an optional center hole. */
function starPlate(points: number, r: number, inner: number, depth: number, hole = 0): T.BufferGeometry {
  const s = new T.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  if (hole) {
    const h = new T.Path();
    h.absarc(0, 0, hole, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Two little V brows over an eye, pointing grumpily at the middle. */
function brows(p: T.Object3D, x: number, y: number, z: number, m: T.Material, w = 0.3): void {
  for (const s of [1, -1]) rbox(p, 0.1, 0.08, w, 0.035, m, x, y, z + s * w * 0.45).rotation.x = s * 0.45;
}

/** A coil of wire from y = 0 up to y = h: a pogo spring. */
function coil(h: number, r: number, turns: number): T.BufferGeometry {
  const pts = Array.from({ length: turns * 8 + 1 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return new T.Vector3(Math.cos(a) * r, (i / (turns * 8)) * h, Math.sin(a) * r);
  });
  return new T.TubeGeometry(new T.CatmullRomCurve3(pts), turns * 10, 0.05, 5);
}

/** Legs swing front to back with the travel cycles of a walk. */
function swing(legs: T.Group[], walk: number, amount = 0.5): void {
  legs.forEach((l, i) => (l.rotation.z = Math.sin(walk * Math.PI * 2 + (i % 2 ? Math.PI : 0)) * amount * Math.min(1, walk)));
}

// ------------------------------------------------------------ Spinner Bot
/** A Spinner Bot: a red four-point star on one point, a silver hub with one yellow eye. It spins about its hub as it rolls. */
export function spinnerBot(): Minion {
  const M = robotMats('#e5484d', '#c23339', '#7a1f27', '#ffe3b8');
  const root = new T.Group();
  const R = 0.9;
  const hub = grp(root, 0, R + 0.02, 0);
  const star = grp(hub, 0, 0, 0);
  // The star's flat faces look along x: the way the bot faces.
  put(star, starPlate(4, R, 0.36, 0.2), M.plate).rotation.y = Math.PI / 2;
  put(star, starPlate(4, R, 0.36, 0.06), M.shade, 0, 0, 0).rotation.y = Math.PI / 2;
  const cap = put(star, new T.CylinderGeometry(0.3, 0.3, 0.3, 18), M.steel, 0, 0, 0);
  cap.rotation.z = Math.PI / 2;
  const look = eyes([goggle(hub, -0.2, 0, 0, 0.2, M.dark)], 0.2, YELLOW, '#fff2b0');
  brows(hub, -0.3, 0.32, 0, M.dark, 0.26);
  bake(root);
  root.scale.setScalar(0.95);
  const roll = { v: 0 };
  return {
    root,
    flash: [M.plate, M.shade, M.dark, M.steel],
    mouth: new T.Vector3(-0.3, 0.8, 0),
    chest: new T.Vector3(-0.2, 0.8, 0),
    crown: new T.Vector3(0, 1.8, 0),
    front: 0.5,
    roll,
    face: (f: Face | null) => look.set(f ?? 'normal'),
    idle(t, fx) {
      const turns = fx.walk + roll.v;
      star.rotation.x = turns * Math.PI * 2 * 1.5 + Math.sin(t * 2) * 0.12;
      hub.position.y = R + 0.02 + Math.abs(Math.sin(turns * Math.PI * 3)) * 0.08 * Math.min(1, turns) + Math.sin(t * 3.4) * 0.03;
      hub.rotation.z = Math.sin(t * 1.7) * 0.04 + fx.head;
    },
  };
}

// ------------------------------------------------------------ Lantern Bot
/** A Lantern Bot: a red paper lantern with gold caps and a tassel, one yellow eye. It floats and bobs. */
export function lanternBot(): Minion {
  const M = robotMats('#e5484d', '#c23339', '#7a1f27', '#ffe3b8');
  const gold = mat(YELLOW);
  const glowM = mat('#e5484d', '#ff6a4f', 0.25);
  const root = new T.Group();
  const bob = grp(root, 0, 1.0, 0);
  ball(bob, 0.62, glowM, 0, 0, 0, 1, 1.1, 1);
  for (const y of [0.22, -0.28]) {
    const r = put(bob, new T.TorusGeometry(0.6 - Math.abs(y) * 0.12, 0.04, 5, 18), M.shade, 0, y, 0);
    r.rotation.x = Math.PI / 2;
  }
  put(bob, new T.CylinderGeometry(0.34, 0.42, 0.16, 16), gold, 0, 0.7, 0);
  put(bob, new T.CylinderGeometry(0.42, 0.34, 0.16, 16), gold, 0, -0.7, 0);
  limb(bob, [0, 0.74], [0, 0.98], 0.03, gold);
  ball(bob, 0.07, gold, 0, 1.02, 0);
  const tassel = grp(bob, 0, -0.78, 0);
  limb(tassel, [0, 0], [0, -0.28], 0.04, gold);
  ball(tassel, 0.1, gold, 0, -0.34, 0);
  for (const z of [-0.07, 0, 0.07]) limb(tassel, [0, -0.38], [0, -0.58], 0.025, gold, z);
  const look = eyes([goggle(bob, -0.6, 0.05, 0, 0.22, M.dark)], 0.22, YELLOW, '#fff2b0');
  brows(bob, -0.57, 0.37, 0, M.dark);
  bake(root);
  root.scale.setScalar(0.85);
  const roll = { v: 0 };
  return {
    root,
    flash: [M.shade, M.dark, gold],
    mouth: new T.Vector3(-0.6, 1.0, 0),
    chest: new T.Vector3(-0.2, 1.0, 0),
    crown: new T.Vector3(0, 2.2, 0),
    front: 0.7,
    roll,
    face: (f: Face | null) => look.set(f ?? 'normal'),
    idle(t, fx) {
      const travel = fx.walk + roll.v;
      bob.position.y = 1.0 + Math.sin(t * 2.4) * 0.12 + Math.abs(Math.sin(travel * Math.PI * 2)) * 0.1 * Math.min(1, travel);
      bob.rotation.z = Math.sin(t * 1.6) * 0.07 + Math.sin(travel * Math.PI * 2) * 0.1 * Math.min(1, travel) + fx.head;
      tassel.rotation.z = Math.sin(t * 3 + 1) * 0.35;
      glowM.emissiveIntensity = 0.25 + Math.sin(t * 5) * 0.12;
    },
  };
}

// --------------------------------------------------------------- Poof Bot
/** A Poof Bot: a white smoke-bomb ball with a navy band, a fizzing fuse, one yellow eye, hopping on two navy feet. */
export function poofBot(): Minion {
  const M = robotMats('#f4f6fb', '#cfd5e6', NAVY, '#ffffff');
  const spark = mat('#ff9a3c', '#ffd23f', 0.8);
  const fuse = mat('#6b5a4a');
  const root = new T.Group();
  const feet: T.Group[] = [];
  for (const z of [0.26, -0.26]) {
    const f = grp(root, 0, 0.18, z);
    feet.push(f);
    ball(f, 0.2, M.dark, -0.04, 0, 0, 1.3, 0.7, 1);
  }
  const body = grp(root, 0, 0.95, 0);
  ball(body, 0.7, M.plate, 0, 0, 0);
  const band = put(body, new T.TorusGeometry(0.66, 0.1, 7, 26), M.dark, 0, 0.3, 0);
  band.rotation.x = Math.PI / 2;
  limb(body, [0.1, 0.68], [0.2, 0.9], 0.04, fuse);
  limb(body, [0.2, 0.9], [0.4, 1.05], 0.04, fuse);
  const flame = grp(body, 0.44, 1.1, 0);
  put(flame, new T.ConeGeometry(0.1, 0.22, 6), spark, 0, 0.06, 0);
  const look = eyes([goggle(body, -0.66, -0.08, 0, 0.22, M.dark)], 0.22, YELLOW, '#fff2b0');
  brows(body, -0.62, 0.22, 0, M.dark);
  bake(root);
  root.scale.setScalar(0.95);
  const roll = { v: 0 };
  return {
    root,
    flash: [M.plate, M.shade, M.dark],
    mouth: new T.Vector3(-0.6, 0.9, 0),
    chest: new T.Vector3(-0.2, 0.95, 0),
    crown: new T.Vector3(0, 2.1, 0),
    front: 0.7,
    roll,
    face: (f: Face | null) => look.set(f ?? 'normal'),
    idle(t, fx) {
      const hop = Math.abs(Math.sin((fx.walk + roll.v) * Math.PI * 2));
      const k = Math.min(1, fx.walk + roll.v);
      body.position.y = 0.95 + Math.sin(t * 3) * 0.03 + hop * 0.35 * k;
      body.scale.set(1 + (1 - hop) * 0.06 * k, 1 - (1 - hop) * 0.08 * k, 1 + (1 - hop) * 0.06 * k);
      body.rotation.z = Math.sin(t * 1.8) * 0.05 + fx.head;
      feet.forEach((f, i) => (f.position.y = 0.18 + hop * 0.3 * k + Math.sin(t * 4 + i) * 0.01));
      flame.scale.setScalar(0.8 + Math.abs(Math.sin(t * 22)) * 0.5);
      flame.rotation.z = Math.sin(t * 17) * 0.4;
    },
  };
}

// -------------------------------------------------------------- Bamboo Bot
/** A Bamboo Bot: a green bamboo segment with two leaves and one yellow eye, bouncing on a pogo spring. */
export function bambooBot(): Minion {
  const M = robotMats('#5fbf45', '#4aa534', '#2c6e2a', '#d7ea8f');
  const steel = mat('#d8dce0');
  const root = new T.Group();
  const spring = grp(root, 0, 0.08, 0);
  put(spring, coil(0.62, 0.17, 3), steel);
  put(spring, new T.CylinderGeometry(0.3, 0.3, 0.08, 14), M.dark, 0, 0, 0);
  const body = grp(root, 0, 0.7, 0);
  put(body, new T.CylinderGeometry(0.42, 0.46, 1.1, 14), M.plate, 0, 0.55, 0);
  for (const y of [0.05, 1.05]) put(body, new T.CylinderGeometry(0.5, 0.5, 0.11, 14), M.belly, 0, y, 0);
  put(body, new T.CylinderGeometry(0.2, 0.34, 0.1, 12), M.shade, 0, 1.12, 0);
  for (const s of [1, -1]) {
    const leaf = put(body, new T.ConeGeometry(0.17, 0.75, 4), M.shade, 0.05, 1.4, s * 0.28);
    leaf.rotation.set(s * 0.9, 0, -s * 0.2);
    leaf.scale.set(0.6, 1, 1.6);
  }
  const look = eyes([goggle(body, -0.44, 0.58, 0, 0.2, M.dark)], 0.2, YELLOW, '#fff2b0');
  brows(body, -0.4, 0.88, 0, M.dark, 0.26);
  bake(root);
  root.scale.setScalar(0.9);
  const roll = { v: 0 };
  return {
    root,
    flash: [M.plate, M.shade, M.dark, M.belly],
    mouth: new T.Vector3(-0.45, 1.3, 0),
    chest: new T.Vector3(-0.2, 1.3, 0),
    crown: new T.Vector3(0, 2.3, 0),
    front: 0.6,
    roll,
    face: (f: Face | null) => look.set(f ?? 'normal'),
    idle(t, fx) {
      const travel = fx.walk + roll.v;
      const k = Math.min(1, travel);
      // Down on the spring (squashed) then up (stretched), a pogo bounce.
      const bounce = Math.abs(Math.sin(travel * Math.PI * 2));
      const idleBounce = (Math.sin(t * 4) + 1) / 2;
      const up = k ? bounce : idleBounce * 0.08;
      spring.scale.y = 1.15 - up * 0.45;
      body.position.y = 0.08 + 0.62 * spring.scale.y + up * 0.25 * k;
      body.rotation.z = Math.sin(t * 1.9) * 0.05 + fx.head;
    },
  };
}

// ------------------------------------------------------------ the bosses
/** The pieces every dinosaur boss shares for its idle. */
interface Dino extends Rig {
  head: T.Group;
}

function dinoRig(root: T.Group, scale: number, r: Omit<Dino, 'root'>): Dino {
  bake(root);
  root.scale.setScalar(scale);
  return { root, ...r };
}

/** A gold four-point ninja star with a hole, in the xy plane (facing z). */
const goldStar = (r: number) => starPlate(4, r, 0.34, 0.1, r * 0.16);

/** A navy ninja mask: a band round a head's eyes with two knot tails behind. */
function mask(head: T.Group, w: number, h: number, d: number, x: number, y: number, m: T.Material): T.Group[] {
  rbox(head, w, h, d, 0.05, m, x, y, 0);
  ball(head, 0.1, m, x + w / 2 + 0.02, y, 0);
  return [1, -1].map((s) => {
    const g = grp(head, x + w / 2 + 0.05, y, s * 0.08);
    g.rotation.z = -0.3 - s * 0.2;
    rbox(g, 0.5, 0.1, 0.04, 0.015, m, 0.25, 0, 0);
    return g;
  });
}

// -------------------------------------------------------------- Sneaky Stego
/** Sneaky Stego: an orange stegosaurus with four gold ninja-star back plates, silver tail spikes and a navy mask. */
export function stego(): Dino {
  const M = robotMats('#ff9a3c', '#e57a22', '#c96118', '#ffe3b8');
  const gold = mat(YELLOW);
  const silver = mat('#e3e7f0');
  const navy = mat(NAVY);
  const root = new T.Group();
  const body = grp(root, 0, 1.1, 0);
  ball(body, 1, M.plate, 0, 0, 0, 1.3, 0.8, 0.82);
  ball(body, 0.95, M.belly, -0.05, -0.2, 0, 1.2, 0.5, 0.78);
  for (const [x, r, lean] of [
    [-0.65, 0.5, 0.2],
    [-0.22, 0.68, 0.05],
    [0.26, 0.68, -0.05],
    [0.7, 0.5, -0.2],
  ] as [number, number, number][])
    put(body, goldStar(r), gold, x, 0.55 + r * 0.45, 0).rotation.set(0, -0.7, lean);
  const legs: T.Group[] = [];
  for (const [x, z, m] of [
    [-0.7, 0.5, M.shade],
    [0.7, 0.5, M.shade],
    [-0.7, -0.5, M.dark],
    [0.7, -0.5, M.dark],
  ] as [number, number, T.Material][]) {
    const l = grp(body, x, -0.4, z);
    legs.push(l);
    limb(l, [0, 0], [0, -0.5], 0.2, m);
    box(l, 0.5, 0.16, 0.36, m, -0.06, -0.72, 0);
  }
  const tail = grp(body, 1.2, 0.05, 0);
  limb(tail, [0, 0], [0.6, 0.2], 0.28, M.plate);
  limb(tail, [0.6, 0.2], [1.05, 0.55], 0.18, M.plate);
  for (const [x, y, z] of [
    [0.8, 0.42, 0.14],
    [0.95, 0.6, -0.14],
    [1.1, 0.7, 0.1],
  ])
    cone(tail, 0.08, 0.34, silver, x, y, z, 0.3);
  const head = grp(body, -1.35, 0.1, 0);
  ball(head, 0.56, M.plate, 0, 0, 0, 1.2, 0.95, 1);
  ball(head, 0.44, M.belly, -0.12, -0.2, 0, 1.2, 0.5, 0.9);
  const maskTails = mask(head, 0.36, 0.34, 1.0, -0.36, 0.12, navy);
  const look = eyes([1, -1].map((s) => goggle(head, -0.64, 0.12, s * 0.28, 0.14, M.dark)), 0.14, YELLOW, '#fff2b0');
  brows(head, -0.6, 0.34, 0.28, navy, 0.2);
  brows(head, -0.6, 0.34, -0.28, navy, 0.2);
  return dinoRig(root, 0.88, {
    flash: [M.plate, M.shade, M.dark, M.belly, gold, navy],
    mouth: new T.Vector3(-1.9, 1.15, 0),
    chest: new T.Vector3(-0.6, 1.3, 0),
    crown: new T.Vector3(-0.2, 3.1, 0),
    front: 2.0,
    head,
    face: (f) => look.set(f ?? 'normal'),
    idle(t, fx) {
      const hop = fx.sit;
      body.position.y = 1.1 + Math.sin(t * 1.8) * 0.03 - hop * 0.5;
      head.rotation.z = Math.sin(t * 1.2) * 0.05 + fx.head + fx.jaw * 0.2 - hop * 0.15 + Math.sin(t * 11) * 0.08 * fx.wave;
      tail.rotation.y = Math.sin(t * 1.5) * 0.15 + Math.sin(t * 10) * 0.2 * fx.wave;
      tail.rotation.z = Math.sin(t * 1.1) * 0.05 - fx.arms * 0.2;
      maskTails.forEach((g, i) => (g.rotation.y = Math.sin(t * 6 + i * 1.3) * 0.35));
      swing(legs, fx.walk, 0.5);
      // A front leg waves goodbye.
      legs[0].rotation.z += -fx.wave * (1.2 + Math.sin(t * 13) * 0.4) - fx.arms * 0.6;
      body.scale.y = 1 - fx.jaw * 0.04;
    },
  });
}

// ------------------------------------------------------------------- Swoop
/** Swoop: a pink pterodactyl on cream kite wings with a red band and purple struts, an orange beak and a navy mask. */
export function swoop(): Dino {
  const M = robotMats('#ec5fa3', '#c9438a', '#8f2b66', '#ffe3ef');
  const cream = mat('#fff4e0');
  const red = mat('#e5484d');
  const purple = mat('#6b3f8f');
  const orange = mat('#ff9a3c');
  const navy = mat(NAVY);
  const silver = mat('#e3e7f0');
  const root = new T.Group();
  const hover = grp(root, 0, 1.2, 0);
  ball(hover, 0.62, M.plate, 0.05, 0, 0, 1.0, 1.15, 0.9);
  ball(hover, 0.5, M.belly, -0.12, -0.12, 0, 0.8, 0.9, 0.8);
  const tail = grp(hover, 0.55, -0.1, 0);
  cone(tail, 0.14, 0.7, M.shade, 0.3, -0.05, 0, -Math.PI / 2);
  for (const s of [1, -1]) {
    limb(hover, [0, -0.55], [-0.05, -1.1], 0.07, orange, s * 0.22);
    ball(hover, 0.1, orange, -0.12, -1.17, s * 0.22, 1.5, 0.6, 1);
  }
  put(hover, plainStar(0.2), silver, -0.35, -1.12, 0).rotation.y = Math.PI / 2;
  // A long neck and the head with its crest and beak.
  limb(hover, [-0.25, 0.4], [-0.55, 0.85], 0.16, M.plate);
  const head = grp(hover, -0.62, 1.0, 0);
  ball(head, 0.42, M.plate, 0, 0, 0, 1.1, 0.95, 0.95);
  cone(head, 0.16, 0.8, M.shade, 0.5, 0.18, 0, Math.PI / 2 + 0.35);
  const beak = grp(head, -0.3, -0.04, 0);
  cone(beak, 0.2, 0.95, orange, -0.5, 0, 0, Math.PI / 2);
  const maskTails = mask(head, 0.2, 0.3, 0.9, -0.08, 0.12, navy);
  const look = eyes([1, -1].map((s) => goggle(head, -0.4, 0.14, s * 0.24, 0.13, M.dark)), 0.13, YELLOW, '#fff2b0');
  brows(head, -0.36, 0.33, 0.24, navy, 0.18);
  brows(head, -0.36, 0.33, -0.24, navy, 0.18);
  // Kite wings: a leading spar, a cream sail with a red band and purple struts.
  const wings: T.Group[] = [];
  for (const s of [1, -1]) {
    const w = grp(hover, 0.1, 0.25, s * 0.45);
    wings.push(w);
    put(w, kite(s), cream, 0, 0, 0);
    put(w, kiteBand(s), red, 0, 0, 0);
    strut(w, [-0.35, 0.1 * s], [0.1, 1.9 * s], 0.05, purple);
    strut(w, [-0.35, 0.1 * s], [0.7, 1.0 * s], 0.04, purple);
    strut(w, [0.1, 1.9 * s], [0.7, 1.0 * s], 0.04, purple);
  }
  return dinoRig(root, 0.95, {
    flash: [M.plate, M.shade, M.dark, M.belly, cream, red, orange],
    mouth: new T.Vector3(-1.6, 2.1, 0),
    chest: new T.Vector3(-0.3, 1.2, 0),
    crown: new T.Vector3(-0.4, 3.0, 0),
    front: 1.6,
    head,
    face: (f) => look.set(f ?? 'normal'),
    idle(t, fx) {
      const flap = 0.28 + fx.arms * 0.5;
      // Sitting: it settles on the ground and folds its wings up.
      hover.position.y = 1.2 + Math.sin(t * 2) * 0.12 * (1 - fx.sit) - fx.sit * 1.0;
      hover.rotation.z = Math.sin(t * 1.3) * 0.05 * (1 - fx.sit) + fx.head;
      // Banked toward the player, so both kite wings show their sails.
      hover.rotation.x = 0.45 * (1 - fx.sit);
      wings.forEach((w, i) => {
        const s = i ? -1 : 1;
        w.rotation.x = -s * (0.1 - fx.sit * 0.1 + Math.sin(t * 7 + fx.walk * 6) * flap * (1 - fx.sit) - fx.wave * Math.sin(t * 13) * 0.3);
      });
      head.rotation.z = Math.sin(t * 1.1) * 0.05 + fx.jaw * 0.2 + Math.sin(t * 11) * 0.1 * fx.wave;
      beak.rotation.z = fx.jaw * 0.2;
      tail.rotation.z = Math.sin(t * 2.6) * 0.15;
      maskTails.forEach((g, i) => (g.rotation.y = Math.sin(t * 6 + i * 1.3) * 0.35));
    },
  });
}

/** A kite sail in the xz plane for the wing of side `s` (+1 or -1 along z). */
function kite(s: number): T.BufferGeometry {
  return sail([
    [-0.35, 0.1],
    [0.1, 1.9],
    [0.7, 1.0],
    [0.95, 0.1],
  ], s, 0.04);
}

/** The red band across a kite sail. */
function kiteBand(s: number): T.BufferGeometry {
  return sail([
    [-0.08, 0.7],
    [-0.07, 1.0],
    [0.62, 0.95],
    [0.67, 0.7],
  ], s, 0.12);
}

/** A flat sail from (x, span) points, lying in the xz plane, span running along `s` z. */
function sail(pts: [number, number][], s: number, thick: number, centered = false): T.BufferGeometry {
  const sh = new T.Shape();
  const list = s > 0 ? pts : [...pts].reverse().map(([x, z]) => [x, -z] as [number, number]);
  list.forEach(([x, z], i) => (i ? sh.lineTo(x, z) : sh.moveTo(x, z)));
  const g = new T.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
  g.rotateX(Math.PI / 2);
  g.translate(0, centered ? thick / 2 : thick / 2, 0);
  return g;
}

/** A strut: a thin bar in the wing's plane from (x, z) to (x, z). */
function strut(w: T.Group, a: [number, number], b: [number, number], r: number, m: T.Material): void {
  const dir = new T.Vector3(b[0] - a[0], 0, b[1] - a[1]);
  const bar = put(w, new T.CylinderGeometry(r, r, dir.length(), 5), m, (a[0] + b[0]) / 2, 0.05, (a[1] + b[1]) / 2);
  bar.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
}

const plainStar = (r: number) => starPlate(4, r, 0.34, 0.06);

// ------------------------------------------------------------ Master Chomp
/** Master Chomp: a T. rex in a dark ninja suit, eye slit and red headband, four big square teeth, tiny arms with a tiny star. */
export function chomp(): Dino {
  const M = robotMats('#434b70', '#30365a', '#23283f', '#5d6690');
  const red = mat('#e5484d');
  const slit = mat('#e9ecf5');
  const white = mat('#ffffff');
  const silver = mat('#e3e7f0');
  const root = new T.Group();
  const body = grp(root, 0.1, 1.95, 0);
  ball(body, 0.78, M.plate, 0, 0, 0, 0.95, 1.2, 0.95);
  rbox(body, 1.5, 0.2, 1.3, 0.09, red, 0.0, -0.1, 0).scale.set(0.82, 1, 0.82);
  for (const s of [1, -1]) box(body, 0.65, 0.12, 0.06, red, 0.85, -0.3, s * 0.12).rotation.z = -0.5 + s * 0.15;
  const legs: T.Group[] = [];
  for (const z of [0.38, -0.38]) {
    const l = grp(body, 0.05, -0.75, z);
    legs.push(l);
    const lm = z > 0 ? M.plate : M.shade;
    limb(l, [0, 0], [0, -0.7], 0.27, lm);
    box(l, 0.8, 0.22, 0.46, lm, -0.18, -1.0, 0);
  }
  const tail = grp(body, 0.55, -0.1, 0);
  limb(tail, [0, 0], [0.55, -0.2], 0.4, M.plate);
  limb(tail, [0.55, -0.2], [1.1, -0.5], 0.24, M.shade);
  const head = grp(body, -0.55, 0.95, 0);
  rbox(head, 1.3, 0.7, 0.95, 0.28, M.plate, -0.05, 0, 0);
  rbox(head, 1.34, 0.17, 0.99, 0.07, slit, -0.05, 0.04, 0);
  rbox(head, 1.35, 0.14, 1.0, 0.05, red, -0.05, 0.3, 0);
  ball(head, 0.1, red, 0.64, 0.3, 0);
  const bandTails = [1, -1].map((s) => {
    const g = grp(head, 0.68, 0.3, s * 0.07);
    g.rotation.z = -0.4 - s * 0.15;
    rbox(g, 0.7, 0.12, 0.04, 0.015, red, 0.35, 0, 0);
    return g;
  });
  const look = eyes([1, -1].map((s) => goggle(head, -0.7, 0.04, s * 0.26, 0.15, M.dark)), 0.15, YELLOW, '#fff2b0');
  brows(head, -0.66, 0.2, 0.26, M.dark, 0.17);
  brows(head, -0.66, 0.2, -0.26, M.dark, 0.17);
  const jaw = grp(head, 0.35, -0.3, 0);
  rbox(jaw, 1.15, 0.24, 0.85, 0.1, M.shade, -0.5, -0.02, 0);
  for (const z of [-0.3, -0.1, 0.1, 0.3]) box(jaw, 0.14, 0.17, 0.15, white, -1.0, 0.16, z);
  const arms: T.Group[] = [];
  for (const z of [0.6, -0.6]) {
    const a = grp(body, -0.5, 0.25, z * 0.9);
    arms.push(a);
    limb(a, [0, 0], [-0.22, -0.18], 0.07, M.plate);
    ball(a, 0.08, M.plate, -0.25, -0.2, 0);
  }
  put(arms[0], plainStar(0.15), silver, -0.32, -0.2, 0);
  return dinoRig(root, 0.85, {
    flash: [M.plate, M.shade, M.dark, red, slit, white],
    mouth: new T.Vector3(-1.5, 2.9, 0),
    chest: new T.Vector3(-0.5, 2.2, 0),
    crown: new T.Vector3(-0.5, 3.75, 0),
    front: 1.7,
    head,
    face: (f) => look.set(f ?? 'normal'),
    idle(t, fx) {
      const breath = Math.sin(t * 1.6);
      body.position.y = 1.95 + breath * 0.03 - fx.sit * 0.9;
      body.rotation.z = -fx.sit * 0.25;
      head.rotation.z = Math.sin(t * 1.1) * 0.05 + fx.head + fx.sit * 0.2 + Math.sin(t * 11) * 0.1 * fx.wave;
      jaw.rotation.z = 0.05 + Math.max(0, Math.sin(t * 0.9)) * 0.06 + fx.jaw * 0.5;
      tail.rotation.y = Math.sin(t * 1.3) * 0.1 + Math.sin(t * 10) * 0.15 * fx.wave;
      bandTails.forEach((g, i) => (g.rotation.y = Math.sin(t * 7 + i * 1.3) * 0.35));
      swing(legs, fx.walk, 0.45);
      legs.forEach((l) => (l.rotation.z -= fx.sit * 1.1));
      arms.forEach((a, i) => (a.rotation.z = -fx.arms * 1.5 - (i ? 0 : fx.wave * (1.7 + Math.sin(t * 13) * 0.5))));
    },
  });
}

// -------------------------------------------------------------------- Bonk
/** Bonk: a red ankylosaurus with cream armor studs, a navy mask and a drum on the end of his tail. */
export function bonk(): Dino {
  const M = robotMats('#e5484d', '#c23339', '#8c2128', '#ffe3b8');
  const brown = mat('#b8743a');
  const gold = mat(YELLOW);
  const navy = mat(NAVY);
  const root = new T.Group();
  const body = grp(root, 0, 0.95, 0);
  ball(body, 1, M.plate, 0, 0, 0, 1.25, 0.72, 0.9);
  ball(body, 0.9, M.belly, -0.05, -0.2, 0, 1.2, 0.45, 0.8);
  for (const [x, z] of [
    [-0.7, 0.32],
    [-0.7, -0.32],
    [-0.2, 0.5],
    [-0.2, -0.5],
    [0.3, 0.45],
    [0.3, -0.45],
    [-0.25, 0],
    [0.4, 0],
  ])
    cone(body, 0.12, 0.3, M.belly, x, 0.6 - Math.abs(z) * 0.3, z, 0, z * 0.5);
  const legs: T.Group[] = [];
  for (const [x, z, m] of [
    [-0.7, 0.5, M.shade],
    [0.7, 0.5, M.shade],
    [-0.7, -0.5, M.dark],
    [0.7, -0.5, M.dark],
  ] as [number, number, T.Material][]) {
    const l = grp(body, x, -0.4, z);
    legs.push(l);
    limb(l, [0, 0], [0, -0.4], 0.22, m);
    box(l, 0.52, 0.16, 0.38, m, -0.06, -0.6, 0);
  }
  const tail = grp(body, 1.2, 0, 0);
  limb(tail, [0, 0], [0.6, 0.15], 0.28, M.plate);
  limb(tail, [0.6, 0.15], [1.0, 0.45], 0.2, M.shade);
  const drum = grp(tail, 1.2, 0.6, 0);
  put(drum, new T.CylinderGeometry(0.52, 0.52, 0.62, 14), brown, 0, 0, 0).rotation.x = Math.PI / 2;
  for (const z of [0.32, -0.32]) put(drum, new T.TorusGeometry(0.52, 0.06, 5, 16), gold, 0, 0, z);
  put(drum, new T.CylinderGeometry(0.4, 0.4, 0.66, 14), mat('#e0a35c'), 0, 0, 0).rotation.x = Math.PI / 2;
  const head = grp(body, -1.3, 0.05, 0);
  ball(head, 0.45, M.plate, 0, 0, 0, 1.15, 0.9, 1.05);
  ball(head, 0.34, M.belly, -0.12, -0.15, 0, 1.1, 0.5, 0.9);
  const maskTails = mask(head, 0.2, 0.32, 0.96, -0.1, 0.1, navy);
  for (const s of [1, -1]) cone(head, 0.1, 0.3, M.belly, 0.05, 0.4, s * 0.3, 0, s * 0.4);
  const look = eyes([1, -1].map((s) => goggle(head, -0.55, 0.1, s * 0.26, 0.13, M.dark)), 0.13, YELLOW, '#fff2b0');
  brows(head, -0.51, 0.3, 0.26, navy, 0.18);
  brows(head, -0.51, 0.3, -0.26, navy, 0.18);
  return dinoRig(root, 0.9, {
    flash: [M.plate, M.shade, M.dark, M.belly, brown, gold, navy],
    mouth: new T.Vector3(-1.7, 1.0, 0),
    chest: new T.Vector3(-0.5, 1.2, 0),
    crown: new T.Vector3(-0.2, 2.5, 0),
    front: 1.8,
    head,
    face: (f) => look.set(f ?? 'normal'),
    idle(t, fx) {
      body.position.y = 0.95 + Math.sin(t * 1.8) * 0.03 - fx.sit * 0.4;
      head.rotation.z = Math.sin(t * 1.2) * 0.05 + fx.head + fx.jaw * 0.2 + Math.sin(t * 11) * 0.08 * fx.wave;
      // The drum swings: a slow sway, and a quick bonk when he cheers.
      tail.rotation.y = Math.sin(t * 1.5) * 0.15 + Math.sin(t * 12) * 0.25 * Math.max(fx.wave, fx.arms);
      drum.rotation.z = Math.sin(t * 2.2) * 0.1;
      maskTails.forEach((g, i) => (g.rotation.y = Math.sin(t * 6 + i * 1.3) * 0.35));
      swing(legs, fx.walk, 0.5);
      legs[0].rotation.z += -fx.wave * (1.2 + Math.sin(t * 13) * 0.4) - fx.arms * 0.6;
    },
  });
}
