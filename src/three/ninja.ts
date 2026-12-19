import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake, ball, box, cone, cyl, flat, grp, limb, mat, prop, put, rbox, robotMats } from './kit';
import { ease } from './look';
import { bip, eyes, type Face, type Mood, type Rig } from './models';
import { mount, type View } from './stage';
import { Actor, baseScene, blob, bump, disposeScene, gradient, makeShow, shadows, shieldBubble, starGeo } from './show';

// Ninja Bip: Bip in a headband throws ninja stars at Gloom Bots, goofy little
// grumpy robots on one wheel, until Captain Grumble flies in on his hover tub.
// Gentle on purpose: bots pop into springs and bolts, Grumble is grumpy, not
// scary. All original characters.

export type NinjaPlace = 'roof' | 'bamboo';

/** An eye spot on the front of a head: a short dark tube with the eye on its end. */
function goggle(head: T.Group, x: number, y: number, z: number, r: number, m: T.Material): T.Group {
  put(head, new T.CylinderGeometry(r * 1.12, r * 1.12, 0.2, 18), m, x + 0.1, y, z).rotation.z = Math.PI / 2;
  const g = grp(head, x - 0.005, y, z);
  g.rotation.y = -Math.PI / 2;
  return g;
}

// -------------------------------------------------------------- Gloom Bot
interface Roller extends Rig {
  /** Extra wheel turns while it rolls between spots. */
  roll: { v: number };
}

// Deep blue with a gray rain cloud, on purpose: the rooftop is lavender and the
// bamboo is light green, and with outlines off only color and lightness set a
// bot apart from them. A light periwinkle bot vanishes into the lavender roof.
const GLOOM = { plate: '#4a57c9', shade: '#3a46a8', dark: '#252c6e', cloud: '#8b95b5', tire: '#2e3440' };

/** A Gloom Bot: a round blue robot on one wheel, one big grumpy eye and a little rain cloud. */
function gloomBot(): Roller {
  const M = robotMats(GLOOM.plate, GLOOM.shade, GLOOM.dark, GLOOM.cloud);
  const tire = mat(GLOOM.tire);
  const root = new T.Group();
  const wheel = grp(root, 0, 0.32, 0);
  cyl(wheel, 0.32, 0.28, tire, 0, 0, 0, 18);
  cyl(wheel, 0.15, 0.33, M.steel, 0, 0, 0, 10);
  box(wheel, 0.5, 0.08, 0.35, M.dark);
  for (const z of [0.21, -0.21]) limb(root, [0, 0.32], [0, 0.7], 0.05, M.shade, z);
  const body = grp(root, 0, 1.0, 0);
  ball(body, 0.56, M.plate, 0, 0, 0, 1, 0.95, 1);
  const band = put(body, new T.TorusGeometry(0.54, 0.06, 6, 24), M.dark, 0, -0.16, 0);
  band.rotation.x = Math.PI / 2;
  // One big eye on the front with a grumpy V brow, light so it shows on the deep blue.
  const look = eyes([goggle(body, -0.58, 0.08, 0, 0.24, M.dark)], 0.24, '#ffd23f', '#fff2b0');
  for (const s of [1, -1]) rbox(body, 0.1, 0.08, 0.3, 0.035, M.steel, -0.57, 0.4, s * 0.13).rotation.x = s * 0.45;
  const arms: T.Group[] = [];
  for (const z of [0.58, -0.58]) {
    const a = grp(body, 0, -0.05, z);
    arms.push(a);
    limb(a, [0, 0], [-0.22, -0.22], 0.07, M.shade);
    ball(a, 0.11, M.steel, -0.25, -0.25, 0);
  }
  // A spring on top with a small gloomy cloud.
  const spring = grp(body, 0, 0.5, 0);
  limb(spring, [0, 0], [0, 0.28], 0.03, M.steel);
  const puff = grp(spring, 0, 0.44, 0);
  ball(puff, 0.17, M.belly, -0.18, 0, 0);
  ball(puff, 0.23, M.belly, 0, 0.07, 0);
  ball(puff, 0.17, M.belly, 0.19, 0, 0);
  bake(root);
  root.scale.setScalar(0.95);
  const roll = { v: 0 };
  return {
    root,
    flash: [M.plate, M.shade, M.dark, tire],
    mouth: new T.Vector3(-0.5, 1.0, 0),
    chest: new T.Vector3(-0.2, 1.0, 0),
    crown: new T.Vector3(0, 2.1, 0),
    front: 0.7,
    roll,
    face: (f: Face | null) => look.set(f ?? 'normal'),
    idle(t, fx) {
      const turns = fx.walk + roll.v;
      wheel.rotation.z = turns * Math.PI * 2;
      body.position.y = 1.0 + Math.sin(t * 3.1) * 0.04 + Math.abs(Math.sin(turns * Math.PI * 3)) * 0.05 * Math.min(1, turns);
      body.rotation.z = Math.sin(t * 1.7) * 0.05 + fx.head;
      spring.rotation.z = Math.sin(t * 4) * 0.2;
      puff.position.y = 0.44 + Math.sin(t * 2.3) * 0.05;
      arms.forEach((a, i) => (a.rotation.z = Math.sin(t * 5 + i * 2) * 0.25 - fx.arms * 1.8 - fx.jaw * 0.6));
      look.spin(t);
    },
  };
}

// -------------------------------------------------------- Captain Grumble
/** Captain Grumble: a grumpy round robot in a captain's hat, riding a hover tub. */
function grumble(): Rig {
  const P = robotMats('#9b6be0', '#7f52c4', '#5a3a96', '#e6dcf7');
  const gold = mat('#ffc94d');
  const silver = mat('#e3e7f0');
  const navy = mat('#3558c9');
  const tache = mat('#6b6f85');
  const jet = mat('#7cf6ff', '#4ff3ff', 0.6);
  const root = new T.Group();
  const hover = grp(root, 0, 0.6, 0);
  const tub = grp(hover, 0, 0.45, 0);
  put(tub, new T.CylinderGeometry(1.1, 0.8, 0.75, 24), P.plate);
  put(tub, new T.TorusGeometry(1.1, 0.1, 8, 32), gold, 0, 0.38, 0).rotation.x = Math.PI / 2;
  put(tub, new T.CylinderGeometry(0.985, 0.93, 0.14, 24), P.shade, 0, 0.02, 0);
  ball(tub, 0.16, gold, -1.0, 0.05, 0);
  const glow = put(tub, new T.CylinderGeometry(0.55, 0.55, 0.06, 20), jet, 0, -0.4, 0);
  glow.name = 'keep';
  for (const a of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) cone(tub, 0.18, 0.3, P.dark, Math.cos(a) * 0.6, -0.48, Math.sin(a) * 0.6, Math.PI);
  const torso = grp(tub, 0.05, 0.75, 0);
  ball(torso, 0.58, P.shade, 0, 0, 0, 1, 1.05, 1);
  for (const y of [0.15, -0.1]) ball(torso, 0.08, gold, -0.55, y, 0);
  const head = grp(torso, -0.05, 0.8, 0);
  ball(head, 0.52, silver, 0, 0, 0);
  const look = eyes(
    [1, -1].map((s) => goggle(head, -0.53, 0.08, s * 0.2, 0.14, P.dark)),
    0.14,
    '#ffcc33',
    '#fff2b0',
  );
  for (const s of [1, -1]) rbox(head, 0.09, 0.07, 0.26, 0.03, tache, -0.5, 0.3, s * 0.19).rotation.x = -s * 0.4;
  // A big silver mustache that wiggles when he talks.
  const mouth = grp(head, -0.5, -0.16, 0);
  for (const s of [1, -1]) rbox(mouth, 0.13, 0.13, 0.38, 0.055, tache, 0, -0.04, s * 0.18).rotation.x = s * 0.45;
  // Captain's hat with a gold band, a brim and a star.
  const hat = grp(head, 0, 0.44, 0);
  put(hat, new T.CylinderGeometry(0.48, 0.42, 0.32, 24), navy, 0, 0.12, 0);
  put(hat, new T.CylinderGeometry(0.46, 0.46, 0.06, 24), navy, -0.15, -0.04, 0).scale.set(1.25, 1, 1);
  put(hat, new T.CylinderGeometry(0.44, 0.43, 0.09, 24), gold, 0, 0.02, 0);
  put(hat, starGeo(5, 0.13, 0.45), flat('#ffe066'), -0.47, 0.16, 0).rotation.y = -Math.PI / 2;
  const arms: T.Group[] = [];
  for (const z of [0.62, -0.62]) {
    const a = grp(torso, 0, 0.1, z);
    arms.push(a);
    limb(a, [0, 0], [-0.3, -0.2], 0.1, P.plate);
    limb(a, [-0.3, -0.2], [-0.55, 0.05], 0.09, P.plate);
    ball(a, 0.17, silver, -0.6, 0.1, 0);
  }
  bake(root);
  root.scale.setScalar(0.95);
  return {
    root,
    flash: [P.plate, P.shade, P.dark, silver, navy],
    mouth: new T.Vector3(-0.6, 2.4, 0),
    chest: new T.Vector3(-0.5, 1.9, 0),
    crown: new T.Vector3(-0.05, 3.55, 0),
    front: 1.15,
    head,
    face: (f) => look.set(f ?? 'normal'),
    idle(t, fx) {
      // Sitting: the tub settles on the ground and its jet dims.
      hover.position.y = 0.6 + Math.sin(t * 2) * 0.12 * (1 - fx.sit) - fx.sit * 0.5;
      hover.rotation.z = Math.sin(t * 1.3) * 0.05 * (1 - fx.sit) + fx.head;
      jet.emissiveIntensity = (0.6 + Math.sin(t * 9) * 0.25) * (1 - fx.sit);
      glow.scale.setScalar(1 + Math.sin(t * 9) * 0.06);
      const talk = Math.max(fx.jaw, 0);
      mouth.rotation.z = Math.sin(t * 16) * 0.18 * talk;
      head.rotation.z = Math.sin(t * 1.1) * 0.05 + talk * 0.08 + Math.sin(t * 11) * 0.1 * fx.wave;
      // One fist shakes, grumpily. Both go up to cheer; one waves goodbye.
      arms[0].rotation.z = -fx.arms * 1.8 + Math.sin(t * 10) * 0.12 * (1 - fx.arms) * (1 - fx.wave) - fx.wave * (1.9 + Math.sin(t * 13) * 0.4);
      arms[1].rotation.z = -fx.arms * 1.8 + Math.sin(t * 8) * 0.06 * fx.arms;
      hat.rotation.z = Math.sin(t * 2.2) * 0.04;
      look.spin(t);
    },
  };
}

// ------------------------------------------------------------ the scenes
/** Merge a list of placed meshes of one material into one mesh: one draw call. */
function merged(parts: T.Mesh[], m: T.Material): T.Mesh {
  const geos = parts.map((p) => {
    p.updateMatrix();
    return p.geometry.clone().applyMatrix4(p.matrix);
  });
  parts.forEach((p) => p.geometry.dispose());
  const one = new T.Mesh(mergeGeometries(geos, false)!, m);
  geos.forEach((g) => g.dispose());
  return one;
}

/** Rooftops at sunset: tiled roof, paper lanterns and far-off towers. */
function roofScene(scene: T.Scene) {
  scene.background = gradient([
    [0, '#8a6fd6'],
    [0.5, '#ff9f9a'],
    [1, '#ffe2a0'],
  ]);
  scene.fog = new T.Fog('#ffc7a6', 30, 90);
  const sun = new T.Mesh(new T.CircleGeometry(4, 32), flat('#fff3c4', { fog: false }));
  sun.position.set(-12, 7, -50);
  scene.add(sun);
  // Far towers: stacked boxes with wide roofs.
  const towerParts: T.Mesh[] = [];
  const roofParts: T.Mesh[] = [];
  for (const [x, z, n] of [
    [-22, -40, 4],
    [-8, -46, 3],
    [9, -42, 5],
    [26, -48, 3],
  ]) {
    for (let i = 0; i < n; i++) {
      const w = 3.2 - i * 0.45;
      const b = new T.Mesh(new T.BoxGeometry(w, 1.8, w));
      b.position.set(x, 1 + i * 2.2, z);
      const r = new T.Mesh(new T.ConeGeometry(w * 0.95, 0.9, 4));
      r.rotation.y = Math.PI / 4;
      r.position.set(x, 2.3 + i * 2.2, z);
      towerParts.push(b);
      roofParts.push(r);
    }
  }
  scene.add(merged(towerParts, flat('#b58ad6')), merged(roofParts, flat('#8f63c2')));
  // The roof they stand on: a slab with rows of round tiles and a ridge.
  const slab = new T.Mesh(new T.BoxGeometry(44, 0.5, 10), flat('#8473cf'));
  slab.position.set(0, -0.25, -1);
  scene.add(slab);
  const tiles: T.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const t = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 44, 8, 1, false, 0, Math.PI));
    t.rotation.set(0, 0, Math.PI / 2);
    t.position.set(0, 0, -5.4 + i * 1.05);
    tiles.push(t);
  }
  const ridge = new T.Mesh(new T.BoxGeometry(44, 0.6, 0.5));
  ridge.position.set(0, 0.2, -6);
  tiles.push(ridge);
  scene.add(merged(tiles, prop('#a797ee')));
  // Paper lanterns along the ridge, glowing warm. The left pair stands wide of
  // Bip so no lantern sits behind his antenna bulb.
  const lamps: T.Mesh[] = [];
  const posts: T.Mesh[] = [];
  for (const x of [-12, -7.6, 5.5, 11]) {
    const l = new T.Mesh(new T.SphereGeometry(0.42, 16, 10));
    l.scale.y = 1.25;
    l.position.set(x, 2.6, -6);
    lamps.push(l);
    const p = new T.Mesh(new T.BoxGeometry(0.14, 3.4, 0.14));
    p.position.set(x, 1.6, -6.4);
    const arm = new T.Mesh(new T.BoxGeometry(0.14, 0.14, 0.5));
    arm.position.set(x, 3.25, -6.2);
    posts.push(p, arm);
  }
  scene.add(merged(lamps, flat('#ff8f4d')), merged(posts, flat('#6a55a8')));
}

/** A bamboo forest in the morning. */
function bambooScene(scene: T.Scene) {
  scene.background = gradient([
    [0, '#7fd6f2'],
    [0.6, '#c9f2e6'],
    [1, '#f1fbe0'],
  ]);
  scene.fog = new T.Fog('#e3f7e2', 20, 62);
  const ground = new T.Mesh(new T.CircleGeometry(60, 48), flat('#9bd97a'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  scene.add(ground);
  // Stalks and their rings, drawn as instances: two draw calls for the forest.
  const spots: [number, number][] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (spots.length < 46) {
    const x = (rnd() - 0.5) * 50;
    const z = -4 - rnd() * 26;
    // Leave the middle clear behind the fighters.
    if (Math.abs(x) < 7 && z > -9) continue;
    spots.push([x, z]);
  }
  for (const [x, z] of [
    [-9.5, 1],
    [-11, -1.5],
    [10, 0.5],
    [12, -2],
  ])
    spots.push([x, z]);
  const H = 16;
  const stalk = new T.InstancedMesh(new T.CylinderGeometry(0.2, 0.24, H, 8), prop('#6cc24a'), spots.length);
  const rings = new T.InstancedMesh(new T.CylinderGeometry(0.28, 0.28, 0.11, 6, 1, true), flat('#d7ea8f'), spots.length * 6);
  const leaves = new T.InstancedMesh(new T.ConeGeometry(0.25, 1.6, 4), flat('#4fae3e'), spots.length * 4);
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const e = new T.Euler();
  let r = 0;
  let lf = 0;
  spots.forEach(([x, z], i) => {
    const lean = (rnd() - 0.5) * 0.08;
    q.setFromEuler(e.set(lean, 0, lean));
    m.compose(new T.Vector3(x, H / 2 - 0.5, z), q, new T.Vector3(1, 1, 1));
    stalk.setMatrixAt(i, m);
    for (let k = 0; k < 6; k++) {
      m.compose(new T.Vector3(x + lean * (1.6 + k * 2.4), 1.6 + k * 2.4, z - lean * (1.6 + k * 2.4)), q, new T.Vector3(1, 1, 1));
      rings.setMatrixAt(r++, m);
    }
    for (let k = 0; k < 4; k++) {
      const y = 6 + k * 2.2 + rnd();
      const side = k % 2 ? 1 : -1;
      q.setFromEuler(e.set(rnd() * 0.6, rnd() * Math.PI, side * 1.1));
      m.compose(new T.Vector3(x + side * 0.7, y, z), q, new T.Vector3(1, 1, 0.35));
      leaves.setMatrixAt(lf++, m);
    }
  });
  scene.add(stalk, rings, leaves);
  // A few round stones.
  const stones: T.Mesh[] = [];
  for (const [x, z, s] of [
    [-6.5, 2.5, 0.6],
    [6.8, 2, 0.45],
    [5.4, -3.5, 0.8],
    [-7.5, -3, 0.7],
  ]) {
    const st = new T.Mesh(new T.SphereGeometry(s, 12, 8));
    st.scale.y = 0.6;
    st.position.set(x, s * 0.25, z);
    stones.push(st);
  }
  scene.add(merged(stones, prop('#c9d2cb')));
}

// --------------------------------------------------------------- the show
export interface NinjaHandle {
  setMood(m: Mood): void;
  /** The next Gloom Bot rolls up. With `more`, another one waits behind it. */
  botIn(more: boolean): Promise<void>;
  /** Bip throws a star at the bot or Captain Grumble. `team` = the answer was shown: a small gold star. */
  throwStar(team: boolean): Promise<void>;
  /** A wrong tap: a bump on Bip. With the shield up, it bounces off. */
  bump(shield: boolean): Promise<void>;
  grumbleIn(): Promise<void>;
  /** Captain Grumble won this round: he bounces and cheers. */
  grumbleCheer(): Promise<void>;
  /** Captain Grumble is beaten: dizzy, he sets the tub down, waves and hops away. */
  grumbleAway(): Promise<void>;
  cheer(): Promise<void>;
  setShield(on: boolean): void;
  unmount(): void;
}

/** The 4-point ninja star, flat in the xy plane. */
function starGeometry(): T.BufferGeometry {
  const s = new T.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 ? 0.22 : 0.6;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const hole = new T.Path();
  hole.absarc(0, 0, 0.09, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const g = new T.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -0.03);
  return g;
}

/** Ninja Bip's red headband: a band around his screen head, with a knot and two tails behind. */
function headband(head: T.Group): T.Group[] {
  const red = mat('#e23b3b');
  const loop = (w: number, d: number, r: number, into: T.Shape | T.Path) => {
    into.moveTo(-w / 2 + r, -d / 2);
    into.lineTo(w / 2 - r, -d / 2);
    into.absarc(w / 2 - r, -d / 2 + r, r, -Math.PI / 2, 0, false);
    into.lineTo(w / 2, d / 2 - r);
    into.absarc(w / 2 - r, d / 2 - r, r, 0, Math.PI / 2, false);
    into.lineTo(-w / 2 + r, d / 2);
    into.absarc(-w / 2 + r, d / 2 - r, r, Math.PI / 2, Math.PI, false);
    into.lineTo(-w / 2, -d / 2 + r);
    into.absarc(-w / 2 + r, -d / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  };
  const ring = new T.Shape();
  loop(1.05, 1.46, 0.3, ring);
  const hole = new T.Path();
  loop(0.9, 1.3, 0.24, hole);
  ring.holes.push(hole);
  const band = put(head, new T.ExtrudeGeometry(ring, { depth: 0.15, bevelEnabled: false, curveSegments: 5 }), red, 0, 0.31, 0);
  band.rotation.x = -Math.PI / 2;
  ball(head, 0.12, red, 0.56, 0.38, 0);
  return [1, -1].map((s) => {
    const g = grp(head, 0.58, 0.38, s * 0.06);
    rbox(g, 0.6, 0.14, 0.04, 0.018, red, 0.3, 0, 0);
    g.rotation.z = -0.5 - s * 0.15;
    return g;
  });
}

/**
 * The Ninja Bip stage. `start` says who is already on stage: nobody (a new
 * mission), a Gloom Bot, or Captain Grumble (coming back after a bonus sound).
 */
export function showNinja(el: HTMLElement, place: NinjaPlace, start: 'none' | 'bot' | 'boss'): NinjaHandle {
  const { scene, key, floor } = baseScene();
  if (place === 'roof') roofScene(scene);
  else bambooScene(scene);
  floor.position.y = 0.01;

  const BIP_AT = new T.Vector3(-3.1, 0, 1.2);
  const FRONT = new T.Vector3(0.9, 0, 0.2);
  const BACK = new T.Vector3(4.4, 0, -1.3);
  const BOSS_AT = new T.Vector3(1.6, 0, -0.2);
  const toFoe = FRONT.clone().sub(BIP_AT).setY(0).normalize();
  const toBip = toFoe.clone().negate();

  const bipRig = bip();
  bipRig.root.scale.setScalar(0.9);
  const tails = headband(bipRig.head!);
  scene.add(bipRig.root);
  const B = new Actor(bipRig, BIP_AT, Math.PI - 0.35, toFoe);
  const blobs = [blob(2.6)];
  scene.add(blobs[0]);

  const camera = new T.PerspectiveCamera(36, 2, 0.1, 140);
  const camHome = new T.Vector3();
  const look = new T.Vector3(0, 1.7, 0);
  const show = makeShow(scene, camera);
  const shield = shieldBubble(scene, BIP_AT, camera);
  const { fx, sparks, wait } = show;

  interface Bot {
    rig: Roller;
    actor: Actor;
    at: T.Vector3;
    shadow: T.Mesh;
  }
  // Bots and the captain stand half turned to the player, so their faces show.
  const newBot = (at: T.Vector3): Bot => {
    const rig = gloomBot();
    const pos = at.clone();
    const actor = new Actor(rig, pos, 0.95, toBip);
    const shadow = blob(1.7);
    scene.add(rig.root, shadow);
    blobs.push(shadow);
    shadows(key, floor, blobs, floor.visible);
    return { rig, actor, at: pos, shadow };
  };
  const dropBot = (b: Bot) => {
    b.actor.stop();
    scene.remove(b.rig.root, b.shadow);
    blobs.splice(blobs.indexOf(b.shadow), 1);
    disposeScene(b.rig.root);
    b.shadow.geometry.dispose();
  };
  let front: Bot | null = null;
  let back: Bot | null = null;

  const bossRig = grumble();
  const boss = new Actor(bossRig, BOSS_AT.clone(), 0.95, toBip);
  const bossShadow = blob(2.8);
  scene.add(bossRig.root, bossShadow);
  blobs.push(bossShadow);
  boss.gone = start !== 'boss';

  if (start === 'bot') front = newBot(FRONT);

  /** Slide a bot from where it is to a new spot, wheel turning. */
  const rollTo = (b: Bot, to: T.Vector3, dur: number) => {
    const from = b.at.clone();
    return fx(dur, new T.Object3D(), (p) => {
      const k = ease(p);
      b.at.lerpVectors(from, to, k);
      b.rig.roll.v = p < 1 ? k * from.distanceTo(to) * 0.6 : 0;
    });
  };

  /** A Gloom Bot pops into springs, bolts and plates that bounce on the ground. */
  const pop = (b: Bot) => {
    const at = b.actor.point(b.rig.chest);
    dropBot(b);
    const g = new T.Group();
    const steel = mat('#d8dce0');
    const plate = mat(GLOOM.plate);
    const gloom = flat(GLOOM.cloud, { transparent: true });
    const coil = Array.from({ length: 33 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2 * 4;
      return new T.Vector3(Math.cos(a) * 0.12, (i / 32) * 0.44 - 0.22, Math.sin(a) * 0.12);
    });
    const helix = new T.TubeGeometry(new T.CatmullRomCurve3(coil), 48, 0.035, 5);
    const parts: { m: T.Mesh; v: T.Vector3; spin: T.Vector3 }[] = [];
    const add = (geo: T.BufferGeometry, m: T.Material, n: number) => {
      for (let i = 0; i < n; i++) {
        const mesh = new T.Mesh(geo, m);
        g.add(mesh);
        const v = new T.Vector3((Math.random() - 0.5) * 5, 3 + Math.random() * 3, (Math.random() - 0.5) * 3);
        parts.push({ m: mesh, v, spin: new T.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12) });
      }
    };
    add(helix, steel, 3);
    add(new T.CylinderGeometry(0.09, 0.09, 0.16, 6), steel, 5);
    add(new T.BoxGeometry(0.38, 0.07, 0.3), plate, 4);
    add(new T.CircleGeometry(0.16, 16), flat('#ffd23f', { side: T.DoubleSide }), 1);
    add(new T.SphereGeometry(0.19, 10, 8), gloom, 3);
    g.position.copy(at);
    const ground = -at.y + 0.06;
    const D = 1.6;
    fx(D, g, (p) => {
      const t = p * D;
      for (const pt of parts) {
        // A drop and one bounce, then lie still and fade.
        let y = pt.v.y * t - 6 * t * t;
        if (y < ground) y = ground + Math.abs(Math.sin(t * 6)) * 0.25 * (1 - p);
        pt.m.position.set(pt.v.x * t * 0.6, y, pt.v.z * t * 0.6);
        pt.m.rotation.set(pt.spin.x * t, pt.spin.y * t, pt.spin.z * t);
        pt.m.scale.setScalar(p > 0.75 ? 1 - (p - 0.75) * 4 : 1);
      }
      gloom.opacity = 1 - p;
    });
    sparks(at, '#ffe27a', 12, 4);
  };

  /** A spinning star from Bip's hand to a target. */
  const star = (to: () => T.Vector3, team: boolean) => {
    const m = new T.Mesh(starGeometry(), mat(team ? '#ffd84d' : '#eef3f8'));
    m.scale.setScalar(team ? 0.5 : 0.7);
    const from = B.point(new T.Vector3(-0.7, 1.0, -0.75));
    const trail = new T.Mesh(new T.RingGeometry(0.5, 0.66, 24), show.glowMat(team ? '#ffd84d' : '#9ff5ff', 0.6));
    m.add(trail);
    return fx(0.38, m, (p) => {
      m.position.lerpVectors(from, to(), p);
      m.position.y += Math.sin(Math.PI * p) * 0.5;
      m.rotation.z = -p * Math.PI * 7;
      (trail.material as T.MeshBasicMaterial).opacity = 0.6 * (1 - p);
    });
  };

  const view: View = {
    scene,
    camera,
    update(_t, dt) {
      const t = show.tick(dt);
      B.update(t);
      blobs[0].position.set(bipRig.root.position.x, 0.03, bipRig.root.position.z);
      for (const b of [front, back]) {
        if (!b) continue;
        b.actor.update(t);
        b.shadow.position.set(b.rig.root.position.x, 0.03, b.rig.root.position.z);
        b.shadow.visible = !floor.visible && b.rig.root.visible;
      }
      boss.update(t);
      bossShadow.position.set(bossRig.root.position.x, 0.03, bossRig.root.position.z);
      bossShadow.visible = !floor.visible && bossRig.root.visible;
      tails.forEach((g, i) => (g.rotation.y = Math.sin(t * 7 + i * 1.3) * 0.35));
      shield.update(t);
      camera.position.copy(show.camera(camHome));
    },
    resize(w, h) {
      camera.aspect = w / h;
      const halfW = 6.6;
      const tanH = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      const dist = Math.max(10, halfW / tanH);
      camHome.set(0, 1.9 + dist * 0.14, dist);
      camera.position.copy(camHome);
      camera.lookAt(look);
      camera.updateProjectionMatrix();
    },
    setShadows: (on) => shadows(key, floor, blobs, on),
    dispose() {
      show.end();
      for (const a of [B, boss, front?.actor, back?.actor]) a?.stop();
      disposeScene(scene);
      (scene.background as T.Texture).dispose();
    },
  };
  const off = mount(el, view);

  const target = () => (boss.gone ? (front ? front.actor.point(front.rig.chest) : FRONT.clone().setY(1)) : boss.point(bossRig.chest));

  return {
    setMood: (m) => bipRig.mood!(m),
    async botIn(more) {
      if (back) {
        front = back;
        back = null;
        await rollTo(front, FRONT, 0.9);
      } else if (!front) {
        front = newBot(FRONT);
        await front.actor.play('enter');
      }
      if (more && !back) {
        back = newBot(BACK);
        back.actor.play('enter');
      }
    },
    async throwStar(team) {
      const p = B.play('zap');
      await wait(0.18);
      await star(target, team);
      if (!boss.gone) {
        show.hit(boss, team ? '#ffd84d' : '#9ff5ff', team ? 0.5 : 1);
      } else if (front) {
        // The bot flashes for the hit pause, then pops.
        const b = front;
        front = null;
        show.pow(b.actor.point(b.rig.chest), '#ffe066', team ? 0.7 : 1);
        b.actor.hold = 'hit';
        b.actor.flash();
        show.pause();
        show.shake(0.4);
        b.actor.update(show.clock.t);
        wait(0.02).then(() => pop(b));
      }
      await p;
      await wait(0.25);
    },
    async bump(shieldUp) {
      const who = !boss.gone ? boss : front?.actor;
      if (who) await bump(show, who, B, shield, shieldUp);
    },
    async grumbleIn() {
      // Any Gloom Bot still waiting rolls off: the captain is here.
      if (back) {
        const b = back;
        back = null;
        dropBot(b);
      }
      await boss.play('enter');
    },
    async grumbleCheer() {
      await boss.play('hops');
    },
    async grumbleAway() {
      show.dizzy(boss, 1.3);
      await boss.play('defeat');
    },
    async cheer() {
      show.confetti(new T.Vector3(0, 0, 0));
      await B.play('cheer');
    },
    setShield(on) {
      shield.mesh.visible = on;
    },
    unmount: off,
  };
}
