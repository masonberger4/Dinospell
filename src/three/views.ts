import * as T from 'three';
import { flat } from './kit';
import { ease } from './look';
import { bip, MODELS, type Mood } from './models';
import { mount, type View } from './stage';
import { MOVES, type Kit } from './moves';
import { Actor, baseScene, blob, bump, disposeScene, gradient, makeShow, shadows, shieldBubble, type Action } from './show';
import type { AttackId } from '../battle/attacks';
import { BANDS, keyOf, type Worn } from '../outfits';
import { HAT_TOP, headband } from './wear';
import { makeTrail } from './trail';
export { webglOk } from './stage';
export type { Action } from './show';

// The 3D scenes: Bip on his own (home, lessons, shop) and the battle arena.

// ------------------------------------------------------------------ Bip alone
export interface BipHandle {
  setMood(m: Mood): void;
  play(a: Action): Promise<void>;
  unmount(): void;
}

/** `band` shows Ninja Bip's headband too, for the shop to show a headband just tapped. */
export function showBip(el: HTMLElement, mood: Mood, worn: Worn = {}, band = false): BipHandle {
  const { scene, floor } = baseScene();
  floor.visible = false;
  const rig = bip(worn);
  scene.add(rig.root);
  const tails = band ? headband(rig.head!, BANDS[keyOf(worn.band, 'red')] ?? BANDS.red) : [];
  // A drawn shadow, kept small enough to sit whole inside the view; a cast
  // one falls to the side and gets cut off at the view's edge.
  const b = blob(2.7);
  scene.add(b);
  const actor = new Actor(rig, new T.Vector3(0, 0, 0), Math.PI - 0.95, new T.Vector3(1, 0, 0));
  rig.mood!(mood);
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 100);
  const trail = makeTrail(scene, camera, worn.trail);
  const burstChest = () => trail?.burst(rig.root.localToWorld(rig.chest.clone()), 8);
  // Buying changes what Bip wears and his mood together, so the screen builds a new Bip already
  // cheering; its burst waits for the first frame, when his body has been placed.
  let burstNext = mood === 'cheer';
  // A hat and the bulb on it reach higher than his head: step back and look up.
  const lift = Math.max(0, (HAT_TOP[keyOf(worn.hat, '')] ?? 0) - 0.8);
  camera.position.set(0.15, 2.35 + lift * 0.4, 7.2 + lift * 2.3);
  camera.lookAt(0.05, 1.64 + lift * 0.5, 0);
  let now = 0;
  const view: View = {
    scene,
    camera,
    update(_t, dt) {
      now += dt;
      actor.update(now);
      tails.forEach((g, i) => (g.rotation.y = Math.sin(now * 7 + i * 1.3) * 0.35));
      if (burstNext) {
        burstNext = false;
        burstChest();
      }
      trail?.update(dt);
    },
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    setShadows() {},
    dispose() {
      trail?.dispose();
      actor.stop();
      disposeScene(scene);
    },
  };
  const off = mount(el, view);
  return {
    setMood(m) {
      rig.mood!(m);
      // Cheering after a purchase shows off the bought trail.
      if (m === 'cheer') burstChest();
    },
    play: (a) => actor.play(a),
    unmount: off,
  };
}

// ---------------------------------------------------------------- the arena
export type Kind = keyof typeof MODELS;
/** An attack from the list, the small white team attack after a shown answer, or the gold super move. */
export type Move = AttackId | 'team' | 'super';

export interface ArenaHandle {
  setMood(m: Mood): void;
  intro(): Promise<void>;
  attack(move: Move): Promise<void>;
  /** The opponent bumps Bip. With the shield up, the bump bounces off. */
  bump(shield: boolean): Promise<void>;
  /** The beaten opponent gets dizzy, sits, waves and hops away. */
  defeat(): Promise<void>;
  /** Bip jumps and flips under falling confetti. */
  cheer(): Promise<void>;
  setShield(on: boolean): void;
  unmount(): void;
}

/** A few white puffs in one mesh. */
function cloud(x: number, y: number, z: number, s: number, m: T.Material): T.Group {
  const g = new T.Group();
  for (const [dx, dy, r] of [
    [-1.1, 0, 0.8],
    [0, 0.3, 1.1],
    [1.2, 0, 0.75],
  ]) {
    const puff = new T.Mesh(new T.SphereGeometry(r, 12, 8), m);
    puff.position.set(dx, dy, 0);
    puff.scale.y = 0.7;
    g.add(puff);
  }
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  return g;
}

export function showArena(el: HTMLElement, kind: Kind, entered: boolean, worn: Worn = {}): ArenaHandle {
  const { scene, key, floor } = baseScene();
  scene.background = gradient([
    [0, '#5ec2f2'],
    [0.6, '#bfeaff'],
    [1, '#eafaff'],
  ]);
  scene.fog = new T.Fog('#d8f3ff', 38, 110);
  // Grass, a darker band up front, round hills and clouds.
  const ground = new T.Mesh(new T.CircleGeometry(70, 48), flat('#8fd16a'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  const band = new T.Mesh(new T.PlaneGeometry(140, 30), flat('#7cc45a'));
  band.rotation.x = -Math.PI / 2;
  band.position.set(0, 0, 19.2);
  scene.add(ground, band);
  const hillMat = flat('#4fb35a');
  for (const [x, z, r] of [
    [-16, -30, 7],
    [-3, -34, 9],
    [12, -29, 6],
    [24, -36, 10],
    [-30, -35, 9],
  ]) {
    const h = new T.Mesh(new T.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
    h.position.set(x, -0.5, z);
    h.scale.y = 0.5;
    scene.add(h);
  }
  const white = flat('#ffffff', { fog: false });
  const clouds = [cloud(-13, 12.5, -34, 1.7, white), cloud(3, 15, -38, 2.1, white), cloud(17, 11.5, -32, 1.5, white)];
  scene.add(...clouds);
  // A sandy battle pad with an orange ring under each fighter.
  const padMat = flat('#f3e3b8');
  const ringMat = flat('#ffb84d');
  const BIP_AT = new T.Vector3(-2.9, 0, 1.6);
  const OPP_AT = new T.Vector3(2.7, 0, -1.4);
  for (const [at, r] of [
    [BIP_AT, 1.9],
    [OPP_AT, 2.7],
  ] as const) {
    const pad = new T.Mesh(new T.CylinderGeometry(r, r, 0.1, 40), padMat);
    pad.position.set(at.x, 0.04, at.z);
    const ring = new T.Mesh(new T.TorusGeometry(r, 0.13, 8, 48), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.z = 0.5;
    ring.position.set(at.x, 0.09, at.z);
    scene.add(pad, ring);
  }
  floor.position.y = 0.1;

  const bipRig = bip(worn);
  bipRig.root.scale.setScalar(0.9);
  const oppRig = MODELS[kind]();
  scene.add(bipRig.root, oppRig.root);
  const blobs = [blob(2.6), blob(4.6)];
  scene.add(...blobs);
  const toFoe = OPP_AT.clone().sub(BIP_AT).setY(0).normalize();
  const B = new Actor(bipRig, BIP_AT, Math.PI - 0.45, toFoe);
  const O = new Actor(oppRig, OPP_AT, 0.55, toFoe.clone().negate());
  if (!entered) O.gone = true;

  const camera = new T.PerspectiveCamera(36, 2, 0.1, 140);
  const camHome = new T.Vector3();
  const look = new T.Vector3(0, 1.5, 0);
  const show = makeShow(scene, camera);
  const shield = shieldBubble(scene, BIP_AT, camera);
  const { fx, glowMat, sparks, wait } = show;
  const trail = makeTrail(scene, camera, worn.trail);
  // The trail follows Bip's moving parts while an attack plays.
  let attacking = false;
  const follow = [() => bipRig.parts!.body, () => bipRig.parts!.head, () => bipRig.parts!.arms[0], () => bipRig.parts!.jaw, () => bipRig.parts!.tail[bipRig.parts!.tail.length - 1]];
  let followAt = 0;
  const here = new T.Vector3();

  /** A beam from a to b: a white core inside a band of color. */
  const beam = (a: T.Vector3, b: T.Vector3, color: string, width: number, dur: number) => {
    const len = a.distanceTo(b);
    const m = new T.Mesh(new T.CylinderGeometry(width, width, len, 12, 1, true), glowMat(color, 0.75));
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.add(new T.Mesh(new T.CylinderGeometry(width * 0.45, width * 0.45, len, 8), flat('#ffffff')));
    for (const end of [1, -1]) {
      const cap = new T.Mesh(new T.SphereGeometry(width * 1.5, 12, 8), glowMat(color, 0.75));
      cap.position.y = (end * len) / 2;
      m.add(cap);
    }
    fx(dur, m, (p) => {
      // Snaps on at full width, then thins out.
      const k = p < 0.2 ? 1.25 - p : Math.max(0.05, 1 - (p - 0.2) / 0.8);
      m.scale.set(k, 1, k);
    });
    return m;
  };

  /** A ring of energy that grows and fades, flying from a to b. */
  const ring = (a: T.Vector3, b: T.Vector3, color: string, dur: number) => {
    const m = new T.Mesh(new T.TorusGeometry(0.4, 0.11, 8, 28), glowMat(color));
    m.lookAt(b.clone().sub(a));
    fx(dur, m, (p) => {
      m.position.lerpVectors(a, b, ease(p));
      m.scale.setScalar(1 + p * 2.2);
      (m.material as T.MeshBasicMaterial).opacity = 0.9 * (1 - p * p);
    });
  };

  /** A flat ring on the ground around a point: Tail Spin's whoosh. */
  const swirl = (at: T.Vector3, color: string) => {
    const m = new T.Mesh(new T.TorusGeometry(1.1, 0.09, 6, 40), glowMat(color, 0.85));
    m.rotation.x = Math.PI / 2;
    fx(0.9, m, (p) => {
      m.position.set(at.x, 0.8 + p * 0.6, at.z);
      m.scale.setScalar(1 + p);
      (m.material as T.MeshBasicMaterial).opacity = 0.85 * (1 - p);
    });
  };

  const view: View = {
    scene,
    camera,
    update(_t, dt) {
      const t = show.tick(dt);
      B.update(t);
      O.update(t);
      shield.update(t);
      if (trail) {
        if (attacking) {
          follow[followAt++ % follow.length]().getWorldPosition(here);
          trail.follow(here, dt * follow.length);
        }
        trail.update(dt);
      }
      blobs[0].position.set(bipRig.root.position.x, 0.12, bipRig.root.position.z);
      blobs[1].position.set(oppRig.root.position.x, 0.12, oppRig.root.position.z);
      blobs[1].visible = blobs[0].visible && oppRig.root.visible;
      clouds.forEach((c, i) => (c.position.x += dt * (0.12 + i * 0.05)));
      camera.position.copy(show.camera(camHome));
    },
    resize(w, h) {
      camera.aspect = w / h;
      // Keep both fighters in view on a narrow screen.
      const halfW = 6.6;
      const tanH = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      const dist = Math.max(10, halfW / tanH);
      camHome.set(0, 2.2 + dist * 0.2, dist);
      camera.position.copy(camHome);
      camera.lookAt(look);
      camera.updateProjectionMatrix();
    },
    setShadows: (on) => shadows(key, floor, blobs, on),
    dispose() {
      show.end();
      trail?.dispose();
      B.stop();
      O.stop();
      disposeScene(scene);
      (scene.background as T.Texture).dispose();
    },
  };
  const off = mount(el, view);

  const oppChest = () => O.point(oppRig.chest);
  const gap = OPP_AT.distanceTo(BIP_AT);
  const kit: Kit = {
    scene,
    B,
    O,
    bip: bipRig.parts!,
    toFoe,
    gap,
    fx,
    glowMat,
    beam,
    ring,
    sparks,
    swirl,
    mouth: () => B.point(bipRig.mouth),
    chest: oppChest,
    wait,
    hit: (color, n = 20, at) => {
      trail?.burst(at ?? oppChest(), 10);
      show.hit(O, color, n / 20, at);
    },
    tap(color, at) {
      trail?.burst(at ?? oppChest(), 3);
      sparks(at ?? oppChest(), color, 6, 2.5);
      O.tap();
    },
  };

  return {
    setMood: (m) => bipRig.mood!(m),
    async intro() {
      await O.play('enter');
      show.shake(0.5);
    },
    async attack(move) {
      attacking = true;
      try {
        await MOVES[move](kit);
      } finally {
        attacking = false;
      }
      await wait(0.35);
    },
    bump: (shieldUp) => bump(show, O, B, shield, shieldUp),
    async defeat() {
      show.dizzy(O, 1.3);
      await O.play('defeat');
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
