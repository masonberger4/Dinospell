import * as T from 'three';
import { makeBursts } from './bursts';
import { Director, hold, pullBack, pushIn } from './director';
import { bake, ball, box, cone, cyl, flat, grp, limb, mat, put, rbox, robotMats } from './kit';
import { backOut, ease, out3 as out, span } from './look';
import { bip, eyes, type Face, type Mood, type Rig } from './models';
import type { NinjaBossKind } from '../battle/ninjaBosses';
import { bambooBot, bonk, chomp, goggle, lanternBot, poofBot, spinnerBot, stego, swoop, type Minion } from './ninjaCast';
import { scrollShape } from './ninjaLetters';
import { NINJA_CLEAR, NINJA_PLACES_3D, type NinjaPlace } from './ninjaPlaces';
import { makePlace } from './places';
import type { PlayKit, PlayScene } from './playHost';
import { BANDS, keyOf, type Worn } from '../outfits';
import { makeTrail } from './trail';
import { headband } from './wear';
import { Actor, baseScene, blob, bump, disposeScene, makeShow, shieldBubble, starGeo } from './show';

// Ninja Bip: Bip in a headband throws ninja stars at a boss's minions, goofy
// little grumpy robots (Gloom Bots on one wheel; ninjaCast.ts has the others),
// until the boss comes in: Captain Grumble flies in on his hover tub, the ninja
// robot dinosaurs arrive in a puff of smoke (Swoop glides down).
// Gentle on purpose: bots pop into harmless bits, bosses are grumpy, not
// scary. All original characters.
//
// The scene runs in the game frame's 3D picture (playHost.ts): the place is one of
// ninjaPlaces.ts, and the answer letters are paper scrolls standing in front of the fighters.
// A right answer's scroll flies to Bip's hand, and the star he throws comes from it.

export type { NinjaPlace } from './ninjaPlaces';

// -------------------------------------------------------------- Gloom Bot
// Deep blue with a gray rain cloud, on purpose: the rooftop is lavender and the
// bamboo is light green, and with outlines off only color and lightness set a
// bot apart from them. A light periwinkle bot vanishes into the lavender roof.
const GLOOM = { plate: '#4a57c9', shade: '#3a46a8', dark: '#252c6e', cloud: '#8b95b5', tire: '#2e3440' };

/** A Gloom Bot: a round blue robot on one wheel, one big grumpy eye and a little rain cloud. */
export function gloomBot(): Minion {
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
export function grumble(): Rig {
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

const MINIONS: Record<NinjaBossKind, () => Minion> = {
  grumble: gloomBot,
  stego: spinnerBot,
  swoop: lanternBot,
  chomp: poofBot,
  bonk: bambooBot,
};
const BOSSES: Record<NinjaBossKind, () => Rig> = { grumble, stego, swoop, chomp, bonk };

// --------------------------------------------------------------- the show
/** What the page asks the scene to do. */
export interface NinjaActs {
  setMood(m: Mood): void;
  /** The next minion comes up. With `more`, another one waits behind it. */
  botIn(more: boolean): Promise<void>;
  /**
   * Bip throws a star at the minion or the boss. `team` = the answer was shown: a small white
   * star. `big` = a super star: gold, twice the size, with a sparkle trail. `caught` is the
   * answer's scroll on its way to his hand: he throws when it lands.
   */
  throwStar(team: boolean, big?: boolean, caught?: Promise<void>): Promise<void>;
  /** A wrong tap: a bump on Bip. With the shield up, it bounces off. */
  bump(shield: boolean): Promise<void>;
  /** The boss comes in: Captain Grumble flies in, the others appear in a puff of smoke (Swoop glides down). */
  bossIn(): Promise<void>;
  /** The boss won this round: it bounces and cheers. */
  bossCheer(): Promise<void>;
  /** The boss is beaten: dizzy, it waves, then goes (Captain Grumble hops away, the others vanish in a puff of smoke). */
  bossAway(): Promise<void>;
  cheer(): Promise<void>;
  setShield(on: boolean): void;
}

export interface NinjaScene extends PlayScene, NinjaActs {
  /** Bip's throwing hand, followed as he moves: where a right answer's scroll flies. */
  readonly hand: T.Object3D;
  /** Who is on stage now, for the tests. */
  cast(): { place: string; bots: number; boss: boolean };
}

export interface NinjaSceneOpts {
  place: NinjaPlace;
  /** The mission's boss. */
  kind: NinjaBossKind;
  worn?: Worn;
  /**
   * Who is already on stage when the scene is made: nobody (a new mission), a minion, or the
   * boss (coming back after a bonus sound). Asked then, not before.
   */
  start?: () => 'none' | 'bot' | 'boss';
}

/** How long a right answer's scroll takes to reach Bip's hand, in seconds. */
export const CATCH_S = 0.3;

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

/** Where everyone stands. */
const BIP_AT = new T.Vector3(-3.1, 0, 1.2);
const FRONT = new T.Vector3(0.9, 0, 0.2);
const BACK = new T.Vector3(4.4, 0, -1.3);
const BOSS_AT = new T.Vector3(1.6, 0, -0.2);
/** Bip's throwing hand, from where he stands. */
const HAND = new T.Vector3(-0.7, 1.0, -0.75);

/**
 * The Ninja Bip scene for a mission, for the play host: `useStage3D(() => ...ninjaScene(opts))`.
 */
export const ninjaScene = (opts: NinjaSceneOpts) => (kit: PlayKit): NinjaScene => build(kit, opts);

function build(kit: PlayKit, opts: NinjaSceneOpts): NinjaScene {
  const { kind, worn = {} } = opts;
  const start = opts.start?.() ?? 'none';
  const { scene, key, floor } = baseScene();
  // Everyone's shadow is a soft spot. Drawing the fighters a second time for true shadows
  // would cost as much as the rest of the scene together.
  key.castShadow = false;
  scene.remove(floor);
  floor.geometry.dispose();
  (floor.material as T.Material).dispose();
  // On a phone held sideways the answers stand to the right of the fighters: keep that ground empty too.
  const sideways = typeof matchMedia === 'function' && matchMedia('(orientation: landscape) and (max-height: 540px)').matches;
  const place = makePlace(scene, NINJA_PLACES_3D[opts.place], { clear: { ...NINJA_CLEAR, ...(sideways ? { x: 15.5 } : {}) } });
  const camera = kit.camera;

  const toFoe = FRONT.clone().sub(BIP_AT).setY(0).normalize();
  const toBip = toFoe.clone().negate();

  const bipRig = bip(worn);
  bipRig.root.scale.setScalar(0.9);
  const tails = headband(bipRig.head!, BANDS[keyOf(worn.band, 'red')] ?? BANDS.red);
  scene.add(bipRig.root);
  const B = new Actor(bipRig, BIP_AT, Math.PI - 0.35, toFoe);
  const bipShadow = blob(2.6);
  scene.add(bipShadow);
  const hand = new T.Object3D();
  hand.position.copy(BIP_AT).add(new T.Vector3(0.6, 1.3, 0));
  scene.add(hand);

  const show = makeShow(scene, camera, kit.rig);
  const director = new Director(kit.rig, { calm: kit.calm });
  const bursts = makeBursts(show, camera, { calm: kit.calm });
  const shield = shieldBubble(scene, BIP_AT, camera);
  const { fx, sparks, wait } = show;
  const trail = makeTrail(scene, camera, worn.trail);
  const flying = new T.Vector3();
  let flyingOn = false;
  let over = false;

  interface Bot {
    rig: Minion;
    actor: Actor;
    at: T.Vector3;
    shadow: T.Mesh;
  }
  // Bots and the captain stand half turned to the player, so their faces show.
  const newBot = (at: T.Vector3): Bot => {
    const rig = MINIONS[kind]();
    const pos = at.clone();
    const actor = new Actor(rig, pos, 0.95, toBip);
    const shadow = blob(1.7);
    scene.add(rig.root, shadow);
    return { rig, actor, at: pos, shadow };
  };
  const dropBot = (b: Bot) => {
    b.actor.stop();
    scene.remove(b.rig.root, b.shadow);
    disposeScene(b.rig.root);
    b.shadow.geometry.dispose();
  };
  let front: Bot | null = null;
  let back: Bot | null = null;

  const bossRig = BOSSES[kind]();
  const boss = new Actor(bossRig, BOSS_AT.clone(), 0.95, toBip);
  const bossShadow = blob(kind === 'stego' || kind === 'bonk' ? 3.6 : 2.8);
  scene.add(bossRig.root, bossShadow);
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

  /** A round puff of smoke at `at` that swells and thins out: a boss arriving or leaving. */
  const puff = (at: T.Vector3, size = 1, tint = '#f4f6fb') => {
    const g = new T.Group();
    const m = flat(tint, { transparent: true, depthWrite: false });
    const balls = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2;
      const c = new T.Mesh(new T.SphereGeometry(0.42, 10, 7), m);
      g.add(c);
      return { c, a, up: 0.3 + (i % 3) * 0.35 };
    });
    g.position.copy(at);
    return fx(0.8, g, (p) => {
      for (const b of balls) {
        const d = size * 1.1 * out(p);
        b.c.position.set(Math.cos(b.a) * d, b.up * size * (0.4 + p), Math.sin(b.a) * d * 0.6);
        b.c.scale.setScalar(size * (0.5 + p * 0.9));
      }
      m.opacity = 0.95 * (1 - p * p);
    });
  };

  /** A minion pops into bits of its own: springs and bolts, stars, paper, smoke or bamboo rings. */
  const pop = (b: Bot) => {
    const at = b.actor.point(b.rig.chest);
    dropBot(b);
    const g = new T.Group();
    const parts: { m: T.Mesh; v: T.Vector3; spin: T.Vector3; float: boolean }[] = [];
    const add = (geo: T.BufferGeometry, m: T.Material, n: number, float = false) => {
      for (let i = 0; i < n; i++) {
        const mesh = new T.Mesh(geo, m);
        g.add(mesh);
        const v = new T.Vector3((Math.random() - 0.5) * 5, 3 + Math.random() * 3, (Math.random() - 0.5) * 3);
        if (float) v.set((Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.2, (Math.random() - 0.5) * 1.6);
        parts.push({ m: mesh, v, spin: new T.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12), float });
      }
    };
    const both = { side: T.DoubleSide };
    // The material that thins out as the bits settle.
    let fade: T.MeshBasicMaterial | null = null;
    let spark = '#ffe27a';
    if (kind === 'stego') {
      add(starGeo(5, 0.2, 0.45), flat('#e5484d', both), 6);
      add(starGeo(5, 0.16, 0.45), flat('#ffd23f', both), 6);
      add(starGeo(5, 0.14, 0.45), flat('#e3e7f0', both), 3);
    } else if (kind === 'swoop') {
      add(new T.PlaneGeometry(0.3, 0.22), flat('#e5484d', both), 8);
      add(new T.PlaneGeometry(0.22, 0.16), flat('#fff4e0', both), 5);
      add(new T.CylinderGeometry(0.06, 0.06, 0.18, 6), mat('#ffd23f'), 3);
      spark = '#ff9f66';
    } else if (kind === 'chomp') {
      fade = flat('#f4f6fb', { transparent: true, depthWrite: false });
      add(new T.SphereGeometry(0.3, 10, 7), fade, 9, true);
      spark = '#ffffff';
    } else if (kind === 'bonk') {
      const ring = new T.TorusGeometry(0.22, 0.07, 6, 14);
      add(ring, mat('#d7ea8f'), 4);
      add(ring, mat('#5fbf45'), 3);
      add(new T.ConeGeometry(0.14, 0.6, 4), mat('#4aa534'), 2);
      add(new T.BoxGeometry(0.1, 0.1, 0.1), mat('#ffd23f'), 3);
      spark = '#d7ea8f';
    } else {
      const steel = mat('#d8dce0');
      const plate = mat(GLOOM.plate);
      fade = flat(GLOOM.cloud, { transparent: true });
      const coil = Array.from({ length: 33 }, (_, i) => {
        const a = (i / 32) * Math.PI * 2 * 4;
        return new T.Vector3(Math.cos(a) * 0.12, (i / 32) * 0.44 - 0.22, Math.sin(a) * 0.12);
      });
      const helix = new T.TubeGeometry(new T.CatmullRomCurve3(coil), 48, 0.035, 5);
      add(helix, steel, 3);
      add(new T.CylinderGeometry(0.09, 0.09, 0.16, 6), steel, 5);
      add(new T.BoxGeometry(0.38, 0.07, 0.3), plate, 4);
      add(new T.CircleGeometry(0.16, 16), flat('#ffd23f', { side: T.DoubleSide }), 1);
      add(new T.SphereGeometry(0.19, 10, 8), fade, 3);
    }
    g.position.copy(at);
    const ground = -at.y + 0.06;
    const D = kind === 'chomp' ? 1.0 : 1.6;
    fx(D, g, (p) => {
      const t = p * D;
      for (const pt of parts) {
        if (pt.float) {
          // Smoke drifts out and up and swells as it thins.
          pt.m.position.set(pt.v.x * t * 0.9, pt.v.y * t * 0.8, pt.v.z * t * 0.9);
          pt.m.scale.setScalar(0.5 + p * 1.1);
          continue;
        }
        // A drop and one bounce, then lie still and fade.
        let y = pt.v.y * t - 6 * t * t;
        if (y < ground) y = ground + Math.abs(Math.sin(t * 6)) * 0.25 * (1 - p);
        pt.m.position.set(pt.v.x * t * 0.6, y, pt.v.z * t * 0.6);
        pt.m.rotation.set(pt.spin.x * t, pt.spin.y * t, pt.spin.z * t);
        pt.m.scale.setScalar(p > 0.75 ? 1 - (p - 0.75) * 4 : 1);
      }
      if (fade) fade.opacity = 1 - p;
    });
    sparks(at, spark, 12, 4);
  };

  /** A spinning star from Bip's hand to a target. */
  const star = (to: () => T.Vector3, team: boolean, big: boolean) => {
    const m = new T.Mesh(starGeometry(), mat(big ? '#ffc94d' : '#eef3f8'));
    m.scale.setScalar(big ? 1.4 : team ? 0.5 : 0.7);
    const from = B.point(HAND.clone());
    // With a bought trail the star leaves that instead of the plain ring.
    const ringTrail = trail ? null : new T.Mesh(new T.RingGeometry(0.5, 0.66, 24), show.glowMat(big ? '#ffc94d' : team ? '#eef3f8' : '#9ff5ff', 0.6));
    if (ringTrail) m.add(ringTrail);
    flyingOn = true;
    let dropped = 0;
    return fx(big ? 0.55 : 0.38, m, (p) => {
      m.position.lerpVectors(from, to(), p);
      m.position.y += Math.sin(Math.PI * p) * 0.5;
      m.rotation.z = -p * Math.PI * 7;
      if (ringTrail) (ringTrail.material as T.MeshBasicMaterial).opacity = 0.6 * (1 - p);
      flying.copy(m.position);
      if (p >= 1) flyingOn = false;
      // The sparkle trail: gold and white bits left along the throw.
      if (big && p >= dropped / 8) {
        dropped++;
        show.sparks(m.position.clone(), dropped % 2 ? '#ffc94d' : '#ffffff', 4, 1.5);
      }
    });
  };

  const target = () => (boss.gone ? (front ? front.actor.point(front.rig.chest) : FRONT.clone().setY(1)) : boss.point(bossRig.chest));
  const standing = (name: string, at: T.Vector3, half: number, tall: number) => ({
    name,
    box: new T.Box3(new T.Vector3(at.x - half, 0, at.z), new T.Vector3(at.x + half, tall, at.z)),
  });

  return {
    scene,
    shape: scrollShape(),
    hand,
    // Bip on the left, the minion in front of him and the one waiting behind, or the boss. On a
    // wide screen there is room to spare above and below, so Bip stands clear of his name plate.
    frame: () => ({ at: new T.Vector3(0.5, 1.8, 0), fit: [10.4, 5.8], rise: 0.14 }),
    update(_t, dt) {
      const t = show.tick(dt);
      director.tick(dt);
      place.update(dt, camera);
      B.update(t);
      bipShadow.position.set(bipRig.root.position.x, 0.03, bipRig.root.position.z);
      hand.position.copy(B.point(HAND.clone()));
      for (const b of [front, back]) {
        if (!b) continue;
        b.actor.update(t);
        b.shadow.position.set(b.rig.root.position.x, 0.03, b.rig.root.position.z);
        b.shadow.visible = b.rig.root.visible;
      }
      boss.update(t);
      bossShadow.position.set(bossRig.root.position.x, 0.03, bossRig.root.position.z);
      bossShadow.visible = bossRig.root.visible;
      tails.forEach((g, i) => (g.rotation.y = Math.sin(t * 7 + i * 1.3) * 0.35));
      shield.update(t);
      if (trail) {
        if (flyingOn) trail.follow(flying, dt);
        trail.update(dt);
      }
    },
    // Bip, the minion in front of him and the room the boss takes when it comes: the picture
    // must hold all three at every screen size, whoever is on stage now.
    shown: () => [standing('Bip', BIP_AT, 0.8, 2.5), standing('the minion', front?.at ?? FRONT, 0.55, 1.9), standing('the boss', BOSS_AT, 1.3, 3.5)],
    cast: () => ({ place: place.id, bots: (front ? 1 : 0) + (back ? 1 : 0), boss: !boss.gone }),
    dispose() {
      over = true;
      director.close();
      show.end();
      trail?.dispose();
      for (const a of [B, boss, front?.actor, back?.actor]) a?.stop();
      place.dispose();
      disposeScene(scene);
    },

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
    async throwStar(team, big = false, caught) {
      if (caught) {
        // The answer's scroll lands in his hand and turns into the star.
        await caught;
        if (over) return;
        void bursts.sparkles(hand.position.clone(), { color: big ? ['#ffc94d', '#ffffff'] : ['#fff6dc', '#9ff5ff'], n: 6, size: 0.6 });
      }
      const p = B.play('zap');
      await wait(0.18);
      await star(target, team, big);
      trail?.burst(target(), 8);
      if (!boss.gone) {
        show.hit(boss, big ? '#ffc94d' : team ? '#eef3f8' : '#9ff5ff', big ? 1.6 : team ? 0.5 : 1);
      } else if (front) {
        // The bot flashes for the hit pause, then pops.
        const b = front;
        front = null;
        show.pow(b.actor.point(b.rig.chest), '#ffe066', big ? 1.5 : team ? 0.7 : 1);
        if (big) show.sparks(b.actor.point(b.rig.chest), '#ffc94d', 24, 6);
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
    async bossIn() {
      // Any minion still waiting steps aside: the boss is here.
      if (back) {
        const b = back;
        back = null;
        dropBot(b);
      }
      // The camera leans in to meet the boss, then steps back for the next question.
      void director.play([pushIn(0.5, 0.82, BOSS_AT.clone().setY(1.7)), hold(1.1), pullBack(0.6)]);
      if (kind === 'grumble') return boss.play('enter');
      const spot = BOSS_AT.clone().setY(1.1);
      if (kind === 'swoop') {
        // Swoop glides down from the sky on spread wings and lands in a squash.
        await boss.pose(1.9, (p, r, fx) => {
          const k = ease(span(p, 0, 0.85));
          boss.move(r, -5 * (1 - k));
          r.position.y += 9 * (1 - k) ** 1.5;
          r.rotation.z = -0.35 * (1 - k);
          boss.squash(r, Math.sin(Math.PI * span(p, 0.85, 1)) * 0.3);
          fx.arms = 1 - k;
          fx.walk = p * 2;
        });
        puff(spot, 0.7);
        return;
      }
      // The others appear in a puff of smoke, springing up out of it.
      puff(spot, 1.2);
      await boss.pose(1.0, (p, r, fx) => {
        boss.squash(r, Math.sin(Math.PI * span(p, 0.6, 1)) * 0.3);
        r.scale.multiplyScalar(Math.max(0.001, backOut(span(p, 0.12, 0.6))));
        r.position.y += Math.sin(Math.PI * span(p, 0.12, 0.6)) * 0.5;
        fx.arms = 0;
      });
    },
    async bossCheer() {
      await boss.play('hops');
    },
    async bossAway() {
      show.dizzy(boss, 1.3);
      if (kind === 'grumble') return boss.play('defeat');
      // Dizzy, a wave goodbye, then it vanishes in a puff of smoke.
      const spot = boss.point(bossRig.chest);
      show.wait(2.45).then(() => puff(spot, 1.3));
      await boss.pose(2.8, (p, r, fx) => {
        const t = p * 2.8;
        if (t < 1.3) {
          const k = 1 - span(t, 1.0, 1.3);
          r.rotation.z = Math.sin(t * 7) * 0.13 * k;
          r.rotation.x = Math.cos(t * 5.5) * 0.09 * k;
          boss.move(r, Math.sin(t * 3.5) * 0.18 * k);
          boss.look = 'dizzy';
          return;
        }
        boss.look = 'bye';
        boss.squash(r, Math.sin(Math.PI * span(t, 1.3, 1.55)) * 0.4);
        fx.wave = Math.sin(Math.PI * span(t, 1.4, 2.4));
        r.scale.multiplyScalar(1 - span(t, 2.5, 2.8));
        if (p >= 1) boss.gone = true;
      });
    },
    async cheer() {
      show.confetti(new T.Vector3(0, 0, 0));
      await B.play('cheer');
    },
    setShield(on) {
      shield.mesh.visible = on;
    },
  };
}
