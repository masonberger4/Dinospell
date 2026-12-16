import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake, ball, box, cone, cyl, ease, grp, mat, robotMats, seg, clamp01 } from './kit';
import { bip, type Mood, type Rig } from './models';
import { mount, type View } from './stage';
import { Actor, baseScene, blob, disposeScene, shadows } from './views';

// Ninja Bip: Bip in a headband throws ninja stars at Gloom Bots, goofy little
// grumpy robots on one wheel, until Captain Grumble flies in on his hover tub.
// Gentle on purpose: bots pop into springs and bolts, Grumble is grumpy, not
// scary. All original characters.

export type NinjaPlace = 'roof' | 'bamboo';

// -------------------------------------------------------------- Gloom Bot
interface Roller extends Rig {
  /** Extra wheel turns while it rolls between spots. */
  roll: { v: number };
}

/** A Gloom Bot: a round slate robot on one wheel, one grumpy eye and a little rain cloud. */
function gloomBot(): Roller {
  const M = robotMats('#7a80bd', '#2e3150', '#ffd23f');
  const cloud = mat('#a7adc2', 0.1, 0.8);
  const root = new T.Group();
  const wheel = grp(root, 0, 0.3, 0);
  cyl(wheel, 0.3, 0.26, M.dark, 0, 0, 0, 18);
  cyl(wheel, 0.13, 0.3, M.chrome, 0, 0, 0, 10);
  box(wheel, 0.5, 0.06, 0.28, M.chrome, 0, 0, 0);
  const body = grp(root, 0, 0.98, 0);
  for (const z of [0.2, -0.2]) seg(root, [0, 0.3], [0, 0.7], 0.08, 0.06, M.dark, z);
  ball(body, 0.5, M.plate, 0, 0, 0, 1, 0.92, 1);
  const band = new T.Mesh(new T.TorusGeometry(0.5, 0.05, 6, 28), M.dark);
  band.rotation.x = Math.PI / 2;
  band.position.y = -0.12;
  body.add(band);
  // One big eye on the front with a grumpy V brow.
  const rim = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 0.1, 20), M.dark);
  rim.rotation.z = Math.PI / 2;
  rim.position.set(-0.45, 0.06, 0);
  const eye = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 0.1, 18), M.eye);
  eye.rotation.z = Math.PI / 2;
  eye.position.set(-0.5, 0.06, 0);
  body.add(rim, eye);
  for (const s of [1, -1]) {
    const brow = box(body, 0.08, 0.07, 0.22, M.chrome, -0.48, 0.32, s * 0.1);
    brow.rotation.x = s * 0.45;
  }
  const arms: T.Group[] = [];
  for (const z of [0.52, -0.52]) {
    const a = grp(body, 0, -0.05, z);
    arms.push(a);
    seg(a, [0, 0], [-0.22, -0.22], 0.1, 0.1, M.plate);
    ball(a, 0.08, M.chrome, -0.24, -0.24, 0);
  }
  // A spring on top with a small gloomy cloud.
  const spring = grp(body, 0, 0.45, 0);
  box(spring, 0.04, 0.3, 0.04, M.chrome, 0, 0.15, 0);
  const puff = grp(spring, 0, 0.42, 0);
  ball(puff, 0.15, cloud, -0.16, 0, 0);
  ball(puff, 0.2, cloud, 0, 0.06, 0);
  ball(puff, 0.15, cloud, 0.17, 0, 0);
  bake(root);
  root.scale.setScalar(0.95);
  const roll = { v: 0 };
  return {
    root,
    flash: [M.plate],
    mouth: new T.Vector3(-0.5, 1.0, 0),
    chest: new T.Vector3(-0.2, 1.0, 0),
    roll,
    idle(t, fx) {
      const turns = fx.walk + roll.v;
      wheel.rotation.z = turns * Math.PI * 2;
      body.position.y = 0.98 + Math.sin(t * 3.1) * 0.04 + Math.abs(Math.sin(turns * Math.PI * 3)) * 0.05 * Math.min(1, turns);
      body.rotation.z = Math.sin(t * 1.7) * 0.05 + fx.head;
      spring.rotation.z = Math.sin(t * 4) * 0.2;
      puff.position.y = 0.42 + Math.sin(t * 2.3) * 0.05;
      arms.forEach((a, i) => (a.rotation.z = Math.sin(t * 5 + i * 2) * 0.25 - fx.arms * 1.8 - fx.jaw * 0.6));
    },
  };
}

// -------------------------------------------------------- Captain Grumble
/** Captain Grumble: a grumpy round robot in a captain's hat, riding a hover tub. */
function grumble(): Rig {
  const P = robotMats('#8152c4', '#33224d', '#ffcc33');
  const gold = mat('#e2b545', 0.9, 0.3);
  const silver = mat('#b9bcc8', 0.8, 0.28);
  const navy = mat('#1f2a55', 0.3, 0.5);
  const tache = mat('#3a3a44', 0.4, 0.6);
  const jet = mat('#003333', 0, 1, '#4ff3ff', 1.6);
  const root = new T.Group();
  const hover = grp(root, 0, 0.6, 0);
  const tub = grp(hover, 0, 0.45, 0);
  const shell = new T.Mesh(new T.CylinderGeometry(1.1, 0.8, 0.75, 28), P.plate);
  tub.add(shell);
  const lip = new T.Mesh(new T.TorusGeometry(1.1, 0.08, 8, 36), gold);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.38;
  tub.add(lip);
  const belt = new T.Mesh(new T.CylinderGeometry(0.97, 0.94, 0.12, 28), P.dark);
  belt.position.y = 0.02;
  tub.add(belt);
  ball(tub, 0.14, gold, -1.0, 0.05, 0);
  const glow = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, 0.06, 20), jet);
  glow.position.y = -0.4;
  glow.name = 'keep';
  tub.add(glow);
  for (const a of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
    cone(tub, 0.16, 0.3, P.dark, Math.cos(a) * 0.6, -0.48, Math.sin(a) * 0.6, Math.PI, 0, 10);
  }
  const torso = grp(tub, 0.05, 0.75, 0);
  ball(torso, 0.55, P.dark, 0, 0, 0, 1, 1.05, 1);
  for (const y of [0.15, -0.1]) ball(torso, 0.07, gold, -0.52, y, 0);
  const head = grp(torso, -0.05, 0.78, 0);
  ball(head, 0.5, silver, 0, 0, 0);
  for (const s of [1, -1]) {
    box(head, 0.06, 0.1, 0.12, P.eye, -0.46, 0.08, s * 0.17);
    const brow = box(head, 0.07, 0.06, 0.22, tache, -0.46, 0.22, s * 0.16);
    brow.rotation.x = -s * 0.4;
  }
  // A big metal mustache that wiggles when he talks.
  const mouth = grp(head, -0.46, -0.14, 0);
  for (const s of [1, -1]) {
    const m = box(mouth, 0.1, 0.1, 0.34, tache, 0, -0.04, s * 0.17);
    m.rotation.x = s * 0.45;
  }
  // Captain's hat with a gold band, a brim and a star.
  const hat = grp(head, 0, 0.42, 0);
  const crown = new T.Mesh(new T.CylinderGeometry(0.46, 0.4, 0.32, 24), navy);
  crown.position.y = 0.12;
  const brim = new T.Mesh(new T.CylinderGeometry(0.44, 0.44, 0.05, 24), navy);
  brim.scale.set(1.25, 1, 1);
  brim.position.set(-0.15, -0.04, 0);
  const hband = new T.Mesh(new T.CylinderGeometry(0.42, 0.41, 0.08, 24), gold);
  hband.position.y = 0.02;
  hat.add(crown, brim, hband);
  cone(hat, 0.1, 0.05, gold, -0.44, 0.15, 0, Math.PI / 2, 0, 5);
  const arms: T.Group[] = [];
  for (const z of [0.58, -0.58]) {
    const a = grp(torso, 0, 0.1, z);
    arms.push(a);
    seg(a, [0, 0], [-0.3, -0.2], 0.16, 0.16, P.plate);
    seg(a, [-0.3, -0.2], [-0.55, 0.05], 0.14, 0.14, P.plate);
    ball(a, 0.15, silver, -0.6, 0.1, 0);
  }
  bake(root);
  root.scale.setScalar(0.95);
  return {
    root,
    flash: [P.plate, silver],
    mouth: new T.Vector3(-0.6, 2.4, 0),
    chest: new T.Vector3(-0.5, 1.9, 0),
    head,
    idle(t, fx) {
      hover.position.y = 0.6 + Math.sin(t * 2) * 0.12;
      hover.rotation.z = Math.sin(t * 1.3) * 0.05 + fx.head;
      jet.emissiveIntensity = 1.2 + Math.sin(t * 9) * 0.4;
      glow.scale.setScalar(1 + Math.sin(t * 9) * 0.06);
      const talk = Math.max(fx.jaw, 0);
      mouth.rotation.z = Math.sin(t * 16) * 0.18 * talk;
      head.rotation.z = Math.sin(t * 1.1) * 0.05 + talk * 0.08;
      // One fist shakes, grumpily. Both go up to cheer.
      arms[0].rotation.z = -fx.arms * 1.8 + Math.sin(t * 10) * 0.12 * (1 - fx.arms);
      arms[1].rotation.z = -fx.arms * 1.8 + Math.sin(t * 8) * 0.06 * fx.arms;
      hat.rotation.z = Math.sin(t * 2.2) * 0.04;
    },
  };
}

// ------------------------------------------------------------ the scenes
function gradient(stops: [number, string][]): T.Texture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  for (const [at, col] of stops) grad.addColorStop(at, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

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
function roofScene(scene: T.Scene, key: T.DirectionalLight) {
  scene.background = gradient([
    [0, '#3b2c6b'],
    [0.5, '#c86b85'],
    [1, '#ffc58a'],
  ]);
  scene.fog = new T.Fog('#e0957f', 24, 70);
  key.color.set('#ffd6aa');
  const sun = new T.Mesh(new T.CircleGeometry(4, 32), new T.MeshBasicMaterial({ color: '#ffe8b0', fog: false }));
  sun.position.set(-12, 7, -50);
  scene.add(sun);
  // Far towers: stacked boxes with wide roofs, as dark shapes in the haze.
  const far = new T.MeshStandardMaterial({ color: '#5a3d6e', roughness: 1 });
  const towerParts: T.Mesh[] = [];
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
      towerParts.push(b, r);
    }
  }
  scene.add(merged(towerParts, far));
  // The roof they stand on: a slab with rows of round tiles and a ridge.
  const slabMat = new T.MeshStandardMaterial({ color: '#4c4566', roughness: 0.8 });
  const slab = new T.Mesh(new T.BoxGeometry(44, 0.5, 10), slabMat);
  slab.position.set(0, -0.25, -1);
  slab.receiveShadow = true;
  scene.add(slab);
  const tileMat = new T.MeshStandardMaterial({ color: '#6c5f8f', metalness: 0.2, roughness: 0.55 });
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
  const roof = merged(tiles, tileMat);
  roof.receiveShadow = true;
  scene.add(roof);
  // Paper lanterns along the ridge, glowing warm.
  const lampMat = new T.MeshStandardMaterial({ color: '#ff6a3d', emissive: '#ff5a2a', emissiveIntensity: 1.1, roughness: 0.6 });
  const postMat = new T.MeshStandardMaterial({ color: '#2a2233', roughness: 0.7 });
  const lamps: T.Mesh[] = [];
  const posts: T.Mesh[] = [];
  for (const x of [-11, -5.5, 5.5, 11]) {
    const l = new T.Mesh(new T.SphereGeometry(0.42, 16, 10));
    l.scale.y = 1.25;
    l.position.set(x, 2.6, -6);
    lamps.push(l);
    const p = new T.Mesh(new T.BoxGeometry(0.12, 3.4, 0.12));
    p.position.set(x, 1.6, -6.4);
    const arm = new T.Mesh(new T.BoxGeometry(0.12, 0.12, 0.5));
    arm.position.set(x, 3.25, -6.2);
    posts.push(p, arm);
  }
  scene.add(merged(lamps, lampMat), merged(posts, postMat));
}

/** A bamboo forest in the morning. */
function bambooScene(scene: T.Scene) {
  scene.background = gradient([
    [0, '#8fd3c2'],
    [0.6, '#d9f3e3'],
    [1, '#f4fbe9'],
  ]);
  scene.fog = new T.Fog('#dff3e6', 16, 55);
  const ground = new T.Mesh(new T.CircleGeometry(60, 48), new T.MeshStandardMaterial({ color: '#86b86d', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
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
  const stalk = new T.InstancedMesh(
    new T.CylinderGeometry(0.17, 0.2, H, 8),
    new T.MeshStandardMaterial({ color: '#5f9b45', roughness: 0.6 }),
    spots.length,
  );
  const rings = new T.InstancedMesh(
    new T.CylinderGeometry(0.23, 0.23, 0.09, 6, 1, true),
    new T.MeshStandardMaterial({ color: '#c3d98a', roughness: 0.6 }),
    spots.length * 6,
  );
  const leaves = new T.InstancedMesh(
    new T.ConeGeometry(0.25, 1.6, 4),
    new T.MeshStandardMaterial({ color: '#4f8f3a', roughness: 0.8 }),
    spots.length * 4,
  );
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
  stalk.castShadow = false;
  scene.add(stalk, rings, leaves);
  // A few round stones.
  const stoneMat = new T.MeshStandardMaterial({ color: '#9aa39a', roughness: 0.9 });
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
  scene.add(merged(stones, stoneMat));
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
  /** Captain Grumble is beaten and flies away. */
  grumbleAway(): Promise<void>;
  cheer(): Promise<void>;
  setShield(on: boolean): void;
  unmount(): void;
}

interface Effect {
  start: number;
  dur: number;
  obj: T.Object3D;
  step(p: number): void;
}

const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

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

/**
 * The Ninja Bip stage. `start` says who is already on stage: nobody (a new
 * mission), a Gloom Bot, or Captain Grumble (coming back after a bonus sound).
 */
export function showNinja(el: HTMLElement, place: NinjaPlace, start: 'none' | 'bot' | 'boss'): NinjaHandle {
  const { scene, key, floor } = baseScene();
  if (place === 'roof') roofScene(scene, key);
  else bambooScene(scene);
  floor.position.y = 0.01;

  const BIP_AT = new T.Vector3(-3.1, 0, 1.2);
  const FRONT = new T.Vector3(0.9, 0, 0.2);
  const BACK = new T.Vector3(4.4, 0, -1.3);
  const BOSS_AT = new T.Vector3(1.6, 0, -0.2);

  // Ninja Bip: Bip with a red headband, its two tails flying behind.
  const bipRig = bip();
  bipRig.root.scale.setScalar(0.9);
  const tails: T.Group[] = [];
  if (bipRig.head) {
    const red = new T.MeshStandardMaterial({ color: '#e23b3b', roughness: 0.6 });
    const band = new T.Mesh(new T.TorusGeometry(1, 0.07, 8, 32), red);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.72, 0.52, 1.4);
    band.position.set(-0.32, 0.4, 0);
    const knot = new T.Mesh(new T.SphereGeometry(0.1, 10, 8), red);
    knot.position.set(0.4, 0.4, 0);
    bipRig.head.add(band, knot);
    for (const s of [1, -1]) {
      const g = grp(bipRig.head, 0.42, 0.4, s * 0.06);
      const tail = new T.Mesh(new T.BoxGeometry(0.55, 0.12, 0.03), red);
      tail.position.x = 0.27;
      g.add(tail);
      g.rotation.z = -0.5 - s * 0.15;
      tails.push(g);
    }
  }
  scene.add(bipRig.root);
  const B = new Actor(bipRig, BIP_AT, Math.PI - 0.35, 1);
  const blobs = [blob(2.4)];
  blobs[0].position.set(BIP_AT.x, 0.03, BIP_AT.z);
  scene.add(blobs[0]);

  // Shield bubble, as in Dino Battle.
  const shield = new T.Mesh(
    new T.SphereGeometry(1.6, 24, 16),
    new T.MeshStandardMaterial({ color: '#7cffcb', emissive: '#2fffc0', emissiveIntensity: 0.5, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  shield.position.set(BIP_AT.x, 1.2, BIP_AT.z);
  shield.visible = false;
  scene.add(shield);

  interface Bot {
    rig: Roller;
    actor: Actor;
    at: T.Vector3;
    shadow: T.Mesh;
  }
  const newBot = (at: T.Vector3): Bot => {
    const rig = gloomBot();
    const pos = at.clone();
    const actor = new Actor(rig, pos, 0.5, -1);
    const shadow = blob(1.6);
    scene.add(rig.root, shadow);
    blobs.push(shadow);
    shadows(key, floor, blobs, floor.visible);
    return { rig, actor, at: pos, shadow };
  };
  const dropBot = (b: Bot) => {
    scene.remove(b.rig.root, b.shadow);
    blobs.splice(blobs.indexOf(b.shadow), 1);
    disposeScene(b.rig.root as unknown as T.Scene);
    b.shadow.geometry.dispose();
  };
  let front: Bot | null = null;
  let back: Bot | null = null;

  const bossRig = grumble();
  const boss = new Actor(bossRig, BOSS_AT.clone(), 0.45, -1);
  const bossShadow = blob(2.8);
  bossShadow.position.set(BOSS_AT.x, 0.03, BOSS_AT.z);
  scene.add(bossRig.root, bossShadow);
  blobs.push(bossShadow);
  boss.gone = start !== 'boss';
  bossShadow.visible = false;

  if (start === 'bot') front = newBot(FRONT);

  const camera = new T.PerspectiveCamera(36, 2, 0.1, 140);
  const look = new T.Vector3(0, 1.7, 0);

  let now = 0;
  const effects: Effect[] = [];
  const fx = (dur: number, obj: T.Object3D, step: (p: number) => void) => {
    scene.add(obj);
    effects.push({ start: now, dur, obj, step });
  };
  /** Slide a bot from where it is to a new spot, wheel turning. */
  const rollTo = (b: Bot, to: T.Vector3, dur: number) =>
    new Promise<void>((resolve) => {
      const from = b.at.clone();
      const holder = new T.Object3D();
      fx(dur, holder, (p) => {
        const k = ease(p);
        b.at.lerpVectors(from, to, k);
        b.rig.roll.v = k * from.distanceTo(to) * 0.6;
        if (p >= 1) {
          b.rig.roll.v = 0;
          resolve();
        }
      });
    });

  const glowMat = (color: string, opacity = 0.9) =>
    new T.MeshBasicMaterial({ color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false });

  const sparks = (at: T.Vector3, color: string, n = 16, speed = 4) => {
    const g = new T.Group();
    const m = glowMat(color, 1);
    const geo = new T.BoxGeometry(0.1, 0.1, 0.1);
    const vel: T.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      g.add(new T.Mesh(geo, m));
      vel.push(new T.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random())));
    }
    g.position.copy(at);
    fx(0.7, g, (p) => {
      const tt = p * 0.7;
      g.children.forEach((c, i) => {
        c.position.copy(vel[i]).multiplyScalar(tt).add(new T.Vector3(0, -4.9 * tt * tt, 0));
        c.scale.setScalar(1 - p);
      });
      m.opacity = 1 - p;
    });
  };

  /** A Gloom Bot pops into springs, bolts and plates that bounce on the ground. */
  const pop = (b: Bot) => {
    const at = b.actor.point(b.rig.chest);
    dropBot(b);
    const g = new T.Group();
    const steel = new T.MeshStandardMaterial({ color: '#d8dce0', metalness: 1, roughness: 0.25 });
    const plate = new T.MeshStandardMaterial({ color: '#7a80bd', metalness: 0.35, roughness: 0.35 });
    const gloom = new T.MeshStandardMaterial({ color: '#a7adc2', roughness: 0.8, transparent: true });
    const coil = Array.from({ length: 33 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2 * 4;
      return new T.Vector3(Math.cos(a) * 0.1, (i / 32) * 0.4 - 0.2, Math.sin(a) * 0.1);
    });
    const helix = new T.TubeGeometry(new T.CatmullRomCurve3(coil), 48, 0.022, 5);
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
    add(new T.CylinderGeometry(0.07, 0.07, 0.14, 6), steel, 5);
    add(new T.BoxGeometry(0.34, 0.05, 0.26), plate, 4);
    add(new T.CircleGeometry(0.14, 16), new T.MeshBasicMaterial({ color: '#ffd23f', side: T.DoubleSide }), 1);
    add(new T.SphereGeometry(0.17, 10, 8), gloom, 3);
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
    sparks(at, '#ffe27a', 14, 4);
  };

  /** A spinning star from Bip's hand to a target. */
  const star = (to: () => T.Vector3, team: boolean) =>
    new Promise<void>((resolve) => {
      const m = new T.Mesh(
        starGeometry(),
        new T.MeshStandardMaterial({
          color: team ? '#ffd84d' : '#e8edf2',
          metalness: 1,
          roughness: 0.2,
          emissive: team ? '#ffb000' : '#7fdcff',
          emissiveIntensity: 0.35,
        }),
      );
      m.scale.setScalar(team ? 0.45 : 0.6);
      const from = B.point(new T.Vector3(-0.85, 1.05, 0.72));
      const trail = new T.Mesh(new T.RingGeometry(0.5, 0.62, 24), glowMat(team ? '#ffd84d' : '#9ff5ff', 0.5));
      m.add(trail);
      const D = 0.42;
      fx(D, m, (p) => {
        const tgt = to();
        m.position.lerpVectors(from, tgt, p);
        m.position.y += Math.sin(Math.PI * p) * 0.5;
        m.rotation.z = -p * Math.PI * 7;
        (trail.material as T.MeshBasicMaterial).opacity = 0.5 * (1 - p);
        if (p >= 1) resolve();
      });
    });

  const view: View = {
    scene,
    camera,
    update(t) {
      now = t;
      B.update(t);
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
      shield.scale.setScalar(1 + Math.sin(t * 3) * 0.03);
      for (let i = effects.length - 1; i >= 0; i--) {
        const e = effects[i];
        const p = clamp01((t - e.start) / e.dur);
        e.step(p);
        if (p >= 1) {
          scene.remove(e.obj);
          e.obj.traverse((o) => {
            if (o instanceof T.Mesh) {
              o.geometry.dispose();
              (o.material as T.Material).dispose();
            }
          });
          effects.splice(i, 1);
        }
      }
    },
    resize(w, h) {
      camera.aspect = w / h;
      const halfW = 6.6;
      const tanH = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      const dist = Math.max(10, halfW / tanH);
      camera.position.set(0, 1.9 + dist * 0.14, dist);
      camera.lookAt(look);
      camera.updateProjectionMatrix();
    },
    setShadows: (on) => shadows(key, floor, blobs, on),
    dispose() {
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
      await wait(0.12);
      await star(target, team);
      if (!boss.gone) {
        sparks(boss.point(bossRig.chest), team ? '#ffd84d' : '#9ff5ff', 16);
        boss.play('hurt');
      } else if (front) {
        pop(front);
        front = null;
      }
      await p;
      await wait(0.25);
    },
    async bump(shieldUp) {
      const who = !boss.gone ? boss : front?.actor;
      if (!who) return;
      who.play('lunge');
      await wait(0.32);
      if (shieldUp) {
        sparks(new T.Vector3(BIP_AT.x + 1.2, 1.3, BIP_AT.z), '#7cffcb', 10, 2.5);
        await wait(0.45);
      } else {
        await B.play('wobble');
      }
    },
    async grumbleIn() {
      // Any Gloom Bot still waiting rolls off: the captain is here.
      if (back) {
        const b = back;
        back = null;
        dropBot(b);
      }
      bossShadow.visible = true;
      await boss.play('enter');
    },
    async grumbleCheer() {
      await boss.play('cheer');
    },
    async grumbleAway() {
      sparks(boss.point(bossRig.chest), '#ffe27a', 24, 5);
      await boss.play('defeat');
    },
    async cheer() {
      await B.play('cheer');
    },
    setShield(on) {
      shield.visible = on;
    },
    unmount: off,
  };
}
