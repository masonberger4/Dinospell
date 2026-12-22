import * as T from 'three';
import { ACT_MS, farBank, type Act, type RiverViewProps } from '../lava/river';
import type { Worn } from '../outfits';
import type { Bursts } from './bursts';
import { flat } from './kit';
import { clamp01, ease, out3, span } from './look';
import { bip, type Fx } from './models';
import { Actor, blob, disposeScene, type Show } from './show';
import { trailCap } from './stage';

// Bip in Lava river: the 3D acting for every act in lava/river.ts. The run to the
// bank, the hop to a rock, the super jump, the wobble as a wrong rock sinks, the
// plop with an orange splash, and the pop back out in a puff of steam with a giggle.
//
// The scene owns the river. It says where Bip's feet go (`spot`) and how high the
// lava is, passes its props to `set` and calls `update` each frame. The screen, not
// this file, says when an act ends. A slow tablet can cut an act short, so the next
// one slides on from wherever Bip was last drawn.

export interface RiverBipOptions {
  scene: T.Scene;
  show: Show;
  bursts: Bursts;
  /**
   * Where Bip's feet go for each `at` in RiverViewProps, OFF to volcanoFoot. Asked every
   * frame, so a rock may bob. Return the rock's place at rest: `ride` is added here.
   */
  spot: (at: number) => T.Vector3;
  /** The height of the lava's surface. The surface must be opaque, for Bip to go out of sight under it. */
  lava: number;
  /** Bip's size: 1 is about 3 units tall. */
  size?: number;
  worn?: Worn;
  calm?: () => boolean;
}

/** How the wrong rock moves under Bip: tip it by `tilt` radians about z, around its spot, and lower it by `drop`. */
export interface Ride {
  at: number;
  tilt: number;
  drop: number;
}

export type RiverPose = Pick<RiverViewProps, 'river' | 'at' | 'act' | 'mood' | 'won'> & { rocks: { length: number } };

export interface RiverBip {
  actor: Actor;
  /** Tell him the newest props. Call it on every change; the same act twice is ignored. */
  set(p: RiverPose): void;
  /** Every frame, after `show.tick`, with the scene's time. */
  update(t: number): void;
  /** The rock he is sinking with, during `sink` and `under`; null the rest of the time. */
  readonly ride: Ride | null;
  /** Real shadows on: his soft spot shadow goes away. */
  setShadows(on: boolean): void;
  /** Stop acting, leave the scene and free his shapes. */
  dispose(): void;
}

const UP = new T.Vector3(0, 1, 0);
const Z = new T.Vector3(0, 0, 1);
/** Bip's height with his antenna, at size 1. */
const TALL = 3.3;
/** How far the feet are under the lava when `sink` ends, at size 1. */
const KNEE = 0.9;
/** Seconds to slide on from where the last act was cut short. */
const CATCH_UP = 0.12;
/** Seconds of giggling after a fall. */
const GIGGLE = 0.7;
/** The most he turns away from the viewer while he stands, in radians. */
const STAND_TURN = 1.1;
/** How far he turns to the viewer while he moves, in radians. */
const MOVE_TURN = 0.6;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The turn that points Bip along a flat direction, brought round toward the viewer (+z). */
export function facing(dir: T.Vector3, standing: boolean): number {
  // 0 looks at the viewer, positive to the right.
  const away = Math.atan2(dir.x, dir.z);
  const size = Math.abs(away);
  const turned = Math.sign(away) * (standing ? Math.min(STAND_TURN, size) : Math.max(0, size - MOVE_TURN));
  // The model faces -x.
  return wrap(turned + Math.PI / 2);
}

/** How the wrong rock tips and goes down at progress `p`. `high` is its top above the lava. */
export function sinking(p: number, high: number, size: number, calm: boolean): { tilt: number; drop: number } {
  return {
    tilt: Math.sin(p * Math.PI * 5) * Math.sin(Math.PI * Math.min(1, p * 1.1)) * (calm ? 0.06 : 0.22),
    drop: (high + KNEE * size) * span(p, 0.3, 1) ** 2,
  };
}

export function makeRiverBip(o: RiverBipOptions): RiverBip {
  const { scene, show, bursts, spot } = o;
  const size = o.size ?? 1;
  const calm = () => !!o.calm?.();
  const rig = bip(o.worn);
  rig.root.scale.setScalar(size);
  scene.add(rig.root);
  const actor = new Actor(rig, new T.Vector3(), 0, new T.Vector3(1, 0, 0));
  const shade = blob(2.3 * size);
  scene.add(shade);
  let soft = true;

  let now: RiverPose = { river: -1, at: 0, act: 'stand', mood: 'happy', won: false, rocks: [] };
  let start = 0;
  /** The spot this act sets off from. */
  let from = 0;
  let landed = -9;
  let giggle = -9;
  let wonAt = -9;
  let ride: Ride | null = null;
  let turn: number | null = null;
  let last = 0;
  /** Where he was last drawn, and how far that was from where this act began. */
  const drawn = new T.Vector3();
  const slip = new T.Vector3();
  let fresh = true;
  let seen = false;
  let acting = false;

  const a = new T.Vector3();
  const b = new T.Vector3();
  const pos = new T.Vector3();
  const dir = new T.Vector3();
  const tip = new T.Quaternion();

  const surface = (at: number) => spot(at).clone().setY(o.lava);

  /**
   * Little balls that fly from a spot, drawn as one mesh. `path` places ball `i` at
   * progress p and returns its size.
   */
  function balls(dur: number, n: number, colors: string[], opacity: number, path: (i: number, p: number, at: T.Vector3) => number) {
    const N = Math.max(3, Math.round(n * (trailCap() < 48 ? 0.5 : 1) * (calm() ? 0.6 : 1)));
    const m = flat('#ffffff', opacity < 1 ? { transparent: true, opacity, depthWrite: false } : {});
    const mesh = new T.InstancedMesh(new T.IcosahedronGeometry(size, 1), m, N);
    mesh.frustumCulled = false;
    const c = new T.Color();
    for (let i = 0; i < N; i++) mesh.setColorAt(i, c.set(colors[i % colors.length]));
    const bit = new T.Object3D();
    void show.fx(dur, mesh, (p) => {
      if (opacity < 1) m.opacity = opacity * (1 - span(p, 0.5, 1));
      for (let i = 0; i < N; i++) {
        bit.scale.setScalar(Math.max(0, path(i / N, p, bit.position)));
        bit.updateMatrix();
        mesh.setMatrixAt(i, bit.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  /** A crown of orange drops, and a ring that spreads on the lava. */
  function splash(at: T.Vector3) {
    const DUR = 0.75;
    balls(DUR, 26, ['#ffc94d', '#ff9d2e', '#fff0a8', '#e8590c', '#ffb03a'], 1, (i, p, to) => {
      const inner = Math.round(i * 26) % 2;
      const s = p * DUR;
      // Uneven drops, so the crown does not look like a flower.
      const own = 0.8 + 0.4 * Math.abs(Math.sin(i * 91));
      const out = (inner ? 1.1 : 2.3) * s + 0.55;
      const spin = i * Math.PI * 2;
      const y = (inner ? 8.2 : 6) * own * s - 11 * s * s;
      to.set(at.x + Math.cos(spin) * out * size, at.y + y * size, at.z + Math.sin(spin) * out * 0.8 * size);
      return (inner ? 0.32 : 0.24) * own * (1 - span(p, 0.7, 1) * 0.6);
    });
    const m = flat('#ffe28a', { transparent: true, depthWrite: false });
    const ring = new T.Mesh(new T.RingGeometry(0.8, 1, 28), m);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(at).setY(at.y + 0.04);
    void show.fx(0.8, ring, (p) => {
      ring.scale.setScalar(size * (0.7 + 1.5 * out3(p)));
      m.opacity = 0.9 * (1 - p);
    });
  }

  /** Bubbles that swell where he went under. */
  function bubbles(at: T.Vector3) {
    balls(0.5, 6, ['#ffc94d', '#ffb03a'], 1, (i, p, to) => {
      const q = span(p, i * 0.5, i * 0.5 + 0.5);
      const spin = i * Math.PI * 4;
      to.set(at.x + Math.cos(spin) * 0.6 * size, at.y, at.z + Math.sin(spin) * 0.5 * size);
      return 0.26 * Math.sin(Math.PI * q);
    });
  }

  /** White puffs that swell and drift up. */
  function steam(at: T.Vector3, n: number, big: number) {
    balls(0.95, n, ['#ffffff', '#f3f8fa'], 0.85, (i, p, to) => {
      const spin = i * Math.PI * 2 * 1.6;
      const out = (0.25 + 0.75 * out3(p)) * big * (0.6 + 0.4 * Math.cos(i * 9));
      to.set(at.x + Math.cos(spin) * out * size, at.y + (0.3 + (1.2 + i) * out3(p)) * big * size, at.z + Math.sin(spin) * out * size);
      return big * (0.2 + 0.32 * out3(p)) * (1 - span(p, 0.6, 1) * 0.5);
    });
  }

  /** Effects that go off as an act begins. */
  function begin(act: Act, before: Act) {
    const flew = before === 'hop' || before === 'super' || before === 'back';
    if (flew && (act === 'stand' || act === 'sink')) landed = start;
    if (act === 'stand' && flew) {
      const feet = spot(now.at).clone();
      void bursts.dust(feet, { n: 6, size: 0.7 * size, color: '#fff1d6' });
      if (before === 'super') void bursts.stars(feet.addScaledVector(UP, 1.4 * size), { size: 1.2 * size });
      if (before === 'back') {
        giggle = start;
        steam(feet.addScaledVector(UP, 2.4 * size), 5, 0.55);
      }
    }
    if (act === 'super') void bursts.sparkles(spot(from).clone().addScaledVector(UP, size), { size: 1.3 * size });
    if (act === 'under') {
      splash(surface(now.at));
      bubbles(surface(now.at));
    }
    if (act === 'back') steam(surface(from), 12, 1);
  }

  function pose(t: number, r: T.Group, fx: Fx) {
    const still = calm();
    const act = now.act;
    const p = act === 'stand' ? 0 : clamp01(((t - start) * 1000) / ACT_MS[act]);
    b.copy(spot(now.at));
    a.copy(act === 'stand' ? b : spot(from));
    pos.copy(b);
    fx.aim = act === 'stand' ? 0 : 1;
    let squash = 0;
    let flip = 0;
    let spin = 0;
    let tilt = 0;
    let lift = 0;
    ride = null;
    actor.gone = false;

    if (act === 'run') {
      pos.lerpVectors(a, b, p);
      fx.walk = p * 3;
      lift = Math.abs(Math.sin(p * Math.PI * 4)) * 0.22 * size * (still ? 0.3 : 1);
      fx.arms = 0.3;
      r.rotation.z = 0.1 * Math.sin(Math.PI * p);
    } else if (act === 'hop' || act === 'super') {
      const big = act === 'super';
      // A quick crouch, then the flight; the landing squash plays in the act after.
      const air = span(p, big ? 0.16 : 0.12, 1);
      const far = Math.hypot(b.x - a.x, b.z - a.z);
      pos.lerpVectors(a, b, big ? ease(air) * 0.4 + air * 0.6 : air);
      lift = Math.sin(Math.PI * air) * (big ? 0.35 * far + 1.7 * size : 0.22 * far + 0.45 * size) * (still ? 0.6 : 1);
      squash = air === 0 ? (big ? 0.6 : 0.4) * Math.sin((Math.PI / 2) * (p / (big ? 0.16 : 0.12))) : -0.3 * Math.sin(Math.PI * air);
      fx.arms = Math.min(1, air * 4);
      fx.walk = air * 0.5;
      if (big) {
        if (!still) flip = Math.PI * 2 * ease(span(air, 0.12, 0.9));
        fx.jaw = Math.sin(Math.PI * air);
        actor.look = 'happy';
      }
    } else if (act === 'sink') {
      const s = sinking(p, b.y - o.lava, size, still);
      ride = { at: now.at, ...s };
      pos.y -= s.drop;
      tilt = s.tilt;
      fx.arms = 1;
      fx.walk = still ? 0 : p * 2;
      actor.look = p < 0.45 ? 'surprised' : 'oops';
    } else if (act === 'under') {
      const high = b.y - o.lava;
      const k = span(p, 0, 0.4);
      const drop = high + (KNEE + (TALL - KNEE) * k * k) * size;
      ride = { at: now.at, tilt: 0, drop };
      pos.y -= drop;
      fx.arms = 1;
      actor.look = 'oops';
      actor.gone = k >= 1;
    } else if (act === 'back') {
      const far = Math.hypot(b.x - a.x, b.z - a.z);
      const deep = o.lava - TALL * 0.8 * size;
      // Up and over: straight up out of the lava first, then across.
      pos.lerpVectors(a, b, ease(span(p, 0.12, 1)));
      pos.y = deep + (b.y - deep) * out3(p);
      lift = Math.sin(Math.PI * p) * (1.3 * size + 0.12 * far) * (still ? 0.7 : 1);
      if (!still) spin = Math.PI * 2 * ease(p);
      squash = -0.35 * Math.sin(Math.PI * p);
      fx.arms = 1;
      fx.jaw = 0.6;
      actor.look = 'happy';
    } else {
      const g = (t - giggle) / GIGGLE;
      if (g >= 0 && g < 1) {
        // The giggle: quick little bobs with his eyes squeezed happy.
        squash += (still ? 0.05 : 0.16) * Math.sin(g * Math.PI * 9) * (1 - g);
        fx.head = Math.sin(g * Math.PI * 9) * (still ? 0.02 : 0.07) * (1 - g);
        fx.jaw = 0.5 * (1 - g);
        actor.look = 'happy';
      }
      if (now.won) {
        const hop = ((t - wonAt) / 0.62) % 1;
        lift = Math.sin(Math.PI * hop) * 0.6 * size * (still ? 0.15 : 1);
        if (!still) squash = hop < 0.1 || hop > 0.9 ? 0.25 : -0.12;
        fx.arms = 1;
        actor.look = 'happy';
      }
    }

    // The landing squash runs on into whatever comes after the flight.
    const l = (t - landed) / 0.24;
    if (l >= 0 && l < 1 && (act === 'stand' || act === 'sink')) squash += (still ? 0.15 : 0.45) * Math.sin(Math.PI * l);

    // Standing, he looks to the next spot; past the last rock, and on the move, the way he came.
    const waits = (act === 'stand' && now.at < farBank(now.rocks.length)) || act === 'back';
    if (now.won && act === 'stand') dir.copy(Z);
    else if (waits) dir.subVectors(spot(now.at + 1), b);
    else dir.subVectors(b, spot(now.at - 1));
    const want = facing(dir, act === 'stand' || act === 'back');
    const dt = Math.max(0, t - last);
    last = t;
    turn = turn === null ? want : wrap(turn + wrap(want - turn) * (1 - Math.exp(-14 * dt)));

    pos.y += lift;
    if (fresh) {
      // A short hop from where he was last seen is smoothed over; a new river is not.
      slip.subVectors(drawn, pos);
      if (!seen || slip.length() > 1.5 * size) slip.set(0, 0, 0);
      fresh = false;
    }
    pos.addScaledVector(slip, 1 - ease(clamp01((t - start) / CATCH_UP)));
    drawn.copy(pos);
    seen = !actor.gone;

    r.position.copy(pos);
    r.rotation.y = turn + spin;
    actor.squash(r, squash);
    if (flip) actor.flip(r, flip);
    if (tilt) r.quaternion.premultiply(tip.setFromAxisAngle(Z, tilt));

    // The spot shadow lies where he stands and closes up as he leaves the ground.
    const dry = act === 'stand' || act === 'run' || act === 'hop' || act === 'super';
    const close = Math.max(0, 1 - lift / (0.8 * size));
    shade.visible = soft && dry && close > 0;
    shade.position.set(pos.x, pos.y - lift + 0.03, pos.z);
    shade.scale.setScalar(Math.max(0.001, close));
  }

  return {
    actor,
    get ride() {
      return ride;
    },
    set(p) {
      const before = now;
      now = { river: p.river, at: p.at, act: p.act, mood: p.mood, won: p.won, rocks: p.rocks };
      rig.mood?.(p.mood);
      const t = show.clock.t;
      if (p.won && !before.won) wonAt = t;
      const newRiver = p.river !== before.river;
      if (!newRiver && p.act === before.act && p.at === before.at) return;
      start = t;
      fresh = true;
      // He sets off from the spot before, except out of the lava, where he went down.
      from = p.act === 'back' ? (before.act === 'under' || before.act === 'sink' ? before.at : p.at + 1) : p.at - 1;
      if (newRiver) {
        seen = false;
        turn = null;
        landed = giggle = -9;
      }
      begin(p.act, newRiver ? 'stand' : before.act);
    },
    update(t) {
      if (!acting) {
        acting = true;
        // One pose that never ends: it reads the act and its clock from here.
        void actor.pose(Infinity, (_p, r, fx) => pose(show.clock.t, r, fx));
      }
      actor.update(t);
    },
    setShadows(on) {
      soft = !on;
    },
    dispose() {
      actor.stop();
      for (const part of [rig.root, shade]) {
        scene.remove(part);
        disposeScene(part);
      }
    },
  };
}
