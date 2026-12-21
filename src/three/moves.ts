import * as T from 'three';
import { sfx } from '../audio';
import type { AttackId } from '../battle/attacks';
import { flat, mat } from './kit';
import { clamp01, ease, span } from './look';
import type { BipParts } from './models';
import { starGeo, type Actor } from './show';

// Bip's attacks in the arena: one function each. They run on the arena's
// effect helpers (beams, rings, sparks), move Bip with a pose, and some pull a
// part of Bip off for a moment (Rocket Head, Spring Jaw, Rocket Fist).
// Each one winds up, strikes and lands with the scene's hit pause.
// Gentle on purpose: the opponent is only knocked back and springs home.

export interface Kit {
  scene: T.Scene;
  B: Actor;
  O: Actor;
  bip: BipParts;
  /** Flat unit vector from Bip toward the opponent. */
  toFoe: T.Vector3;
  /** Distance between the two battle pads. */
  gap: number;
  /** Run an effect for `dur` seconds; resolves when it ends. `keep` leaves obj in place after. */
  fx(dur: number, obj: T.Object3D, step: (p: number) => void, keep?: boolean): Promise<void>;
  glowMat(color: string, opacity?: number): T.MeshBasicMaterial;
  beam(a: T.Vector3, b: T.Vector3, color: string, width: number, dur: number): T.Mesh;
  ring(a: T.Vector3, b: T.Vector3, color: string, dur: number): void;
  sparks(at: T.Vector3, color: string, n?: number, speed?: number): void;
  swirl(at: T.Vector3, color: string): void;
  mouth(): T.Vector3;
  chest(): T.Vector3;
  wait(s: number): Promise<void>;
  /** The hit lands: POW, sparks, a white flash, the hit pause, and the opponent knocked back. `n` is its size, 20 the usual. */
  hit(color: string, n?: number, at?: T.Vector3): void;
  /** One light knock in a flurry: a few sparks and a flinch, no pause. */
  tap(color: string, at?: T.Vector3): void;
}

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);
const FWD = V(-1, 0, 0); // every model faces -x
const world = (o: T.Object3D, v: T.Vector3) => o.localToWorld(v.clone());

/** Move Bip toward the opponent by `k(p)` of `dist`. */
const toward = (kit: Kit, r: T.Group, dist: number) => r.position.addScaledVector(kit.toFoe, dist);

/** How far Bip can dash before he bumps into the opponent. */
const reach = (k: Kit) => Math.max(1, k.gap - 3.1);

/** The opponent's size and middle, for effects that wrap around it. */
function foeBox(k: Kit): { center: T.Vector3; size: T.Vector3 } {
  const b = new T.Box3().setFromObject(k.O.rig.root);
  return { center: b.getCenter(V()), size: b.getSize(V()) };
}

/** A glowing flame cone pointing along +x of its parent (behind a part flying along -x). */
function flame(k: Kit, len: number, r: number): T.Mesh {
  const m = new T.Mesh(new T.ConeGeometry(r, len, 10, 1, true), k.glowMat('#ff9a2a', 0.85));
  m.rotation.z = -Math.PI / 2;
  const core = new T.Mesh(new T.ConeGeometry(r * 0.5, len * 0.6, 8, 1, true), k.glowMat('#fff3b0', 0.95));
  core.position.y = -len * 0.15;
  m.add(core);
  return m;
}

interface Flight {
  target: () => T.Vector3;
  out: number;
  back: number;
  /** Height of the arc, in world units. */
  arc?: number;
  /** Size while flying, times normal. */
  grow?: number;
  /** Turns around the flight line on the way out. */
  roll?: number;
  /** A flame behind the part: where it sits in the part's own space, and its size. */
  flame?: { at: T.Vector3; len: number; r: number };
  /** Time to stay at the target before coming back. */
  hold?: number;
  /** Runs on every frame of the flight with the part's world position. */
  frame?: (pos: T.Vector3, home: T.Vector3) => void;
  onHit(): void;
  /** Runs while the part waits at the target, p from 0 to 1. */
  holdStep?: (p: number) => void;
}

/**
 * Pull a part off Bip, fly it to the target and back, and put it back exactly
 * where it was. The part stays one of Bip's own meshes the whole time.
 */
async function flyPart(k: Kit, part: T.Object3D, f: Flight): Promise<void> {
  const parent = part.parent!;
  const home = { pos: part.position.clone(), quat: part.quaternion.clone(), scale: part.scale.clone() };
  part.updateWorldMatrix(true, false);
  const start = part.getWorldPosition(V());
  k.scene.attach(part);
  const q0 = part.quaternion.clone();
  const s0 = part.scale.clone();
  const target = f.target();
  const dir = target.clone().sub(start).normalize();
  const face = new T.Quaternion().setFromUnitVectors(FWD, dir);
  const roll = new T.Quaternion();
  const arc = f.arc ?? 0;
  const grow = f.grow ?? 1;
  let fl: T.Mesh | null = null;
  if (f.flame) {
    fl = flame(k, f.flame.len, f.flame.r);
    fl.position.copy(f.flame.at).add(V(f.flame.len / 2, 0, 0));
    part.add(fl);
  }
  const homeWorld = () => parent.localToWorld(home.pos.clone());
  const homeQuat = () => parent.getWorldQuaternion(new T.Quaternion()).multiply(home.quat);
  await k.fx(
    f.out,
    part,
    (p) => {
      const e = p * p * (3 - 2 * p);
      part.position.lerpVectors(start, target, e).addScaledVector(UP, Math.sin(Math.PI * e) * arc);
      roll.setFromAxisAngle(FWD, (f.roll ?? 0) * Math.PI * 2 * e);
      part.quaternion.slerpQuaternions(q0, face, Math.min(1, p * 3)).multiply(roll);
      part.scale.copy(s0).multiplyScalar(1 + (grow - 1) * Math.min(1, p * 3));
      if (fl) fl.scale.set(1, 0.8 + Math.random() * 0.4, 1);
      f.frame?.(part.position, homeWorld());
    },
    true,
  );
  f.onHit();
  if (f.hold) {
    await k.fx(
      f.hold,
      part,
      (p) => {
        f.holdStep?.(p);
        f.frame?.(part.position, homeWorld());
      },
      true,
    );
  }
  if (fl) fl.scale.setScalar(0.6);
  const from = part.position.clone();
  const qa = part.quaternion.clone();
  await k.fx(
    f.back,
    part,
    (p) => {
      const e = ease(p);
      part.position.lerpVectors(from, homeWorld(), e).addScaledVector(UP, Math.sin(Math.PI * e) * arc * 0.6);
      part.quaternion.slerpQuaternions(qa, homeQuat(), e);
      part.scale.copy(s0).multiplyScalar(grow + (1 - grow) * e);
      f.frame?.(part.position, homeWorld());
    },
    true,
  );
  if (fl) {
    part.remove(fl);
    fl.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        (o.material as T.Material).dispose();
      }
    });
  }
  parent.attach(part);
  part.position.copy(home.pos);
  part.quaternion.copy(home.quat);
  part.scale.copy(home.scale);
}

/** A short glowing bolt that flies from a to b. */
function bolt(k: Kit, a: T.Vector3, b: T.Vector3, color: string, dur: number, onHit: () => void) {
  const m = new T.Mesh(new T.CapsuleGeometry(0.07, 0.5, 4, 8), k.glowMat(color, 1));
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  const core = new T.Mesh(new T.CapsuleGeometry(0.03, 0.45, 4, 6), k.glowMat('#ffffff', 1));
  m.add(core);
  return k.fx(dur, m, (p) => m.position.lerpVectors(a, b, p)).then(onHit);
}

/** A zigzag line of glowing sticks through the given points. */
function zigzag(k: Kit, pts: T.Vector3[], color: string, width: number, opacity: number): T.Group {
  const g = new T.Group();
  const mat = k.glowMat(color, opacity);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const m = new T.Mesh(new T.BoxGeometry(width, a.distanceTo(b) + width, width), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
    g.add(m);
  }
  return g;
}

/** A little rocket for Plate Rockets: white body, colored nose, flame. */
function miniRocket(k: Kit, color: string): T.Group {
  const g = new T.Group();
  const body = new T.Mesh(new T.CapsuleGeometry(0.13, 0.3, 3, 10), mat('#f4f6f8'));
  const nose = new T.Mesh(new T.ConeGeometry(0.14, 0.26, 10), mat(color));
  nose.position.y = 0.36;
  const fire = new T.Mesh(new T.ConeGeometry(0.11, 0.42, 8, 1, true), k.glowMat('#ffb340', 0.9));
  fire.rotation.x = Math.PI;
  fire.position.y = -0.42;
  g.add(body, nose, fire);
  return g;
}

const RAINBOW = ['#ff4d6d', '#ffa53b', '#ffe14d', '#5ee07a', '#4dc3ff', '#9a7bff'];

export const MOVES: Record<AttackId | 'team' | 'super', (k: Kit) => Promise<void>> = {
  // ------------------------------------------------------------------ lasers
  async zap(k) {
    const p = k.B.play('zap');
    sfx.zap();
    await k.wait(0.18);
    k.beam(k.mouth(), k.chest(), '#38e8ff', 0.24, 0.4);
    await k.wait(0.12);
    sfx.hit();
    k.hit('#9ff5ff', 20);
    await p;
  },

  async team(k) {
    const p = k.B.play('zap');
    sfx.zap();
    await k.wait(0.18);
    k.beam(k.mouth(), k.chest(), '#eef3f8', 0.13, 0.4);
    await k.wait(0.12);
    sfx.hit();
    k.hit('#eef3f8', 10);
    await p;
  },

  async eyes(k) {
    const p = k.B.pose(1.0, (q, r, fx) => {
      // Chin down to aim, then a kick back as the eyes fire.
      const aim = Math.sin((Math.PI / 2) * span(q, 0, 0.25));
      const kick = Math.sin(Math.PI * span(q, 0.25, 0.6));
      fx.head = 0.14 * aim * (1 - span(q, 0.7, 1));
      k.B.squash(r, 0.3 * aim * (1 - span(q, 0.25, 0.32)) - 0.15 * kick);
      k.B.move(r, -0.2 * kick);
    });
    await k.wait(0.25);
    sfx.zap();
    const tgt = k.chest();
    for (const e of k.bip.eyes) k.beam(world(k.bip.head, e), tgt, '#ff2a4a', 0.08, 0.5);
    await k.wait(0.15);
    sfx.hit();
    k.hit('#ff8a9e', 22);
    await p;
  },

  async rainbow(k) {
    const p = k.B.play('zap');
    sfx.zap();
    k.wait(0.2).then(sfx.sparkle);
    await k.wait(0.18);
    const tgt = k.chest();
    const m = k.beam(k.mouth(), tgt, RAINBOW[0], 0.3, 0.8);
    const band = m.material as T.MeshBasicMaterial;
    k.fx(0.8, m, (q) => band.color.setHSL((q * 2.5) % 1, 1, 0.55), true);
    RAINBOW.forEach((c, i) => k.wait(i * 0.07).then(() => k.ring(k.mouth(), tgt, c, 0.45)));
    await k.wait(0.3);
    sfx.hit();
    RAINBOW.forEach((c) => k.sparks(tgt, c, 5));
    k.hit('#ffffff', 22);
    await p;
  },

  async bounce(k) {
    const p = k.B.play('zap');
    sfx.zap();
    await k.wait(0.18);
    const a = k.mouth();
    const tgt = k.chest();
    const g = a.clone().lerp(tgt, 0.45).setY(0.2);
    k.beam(a, g, '#3ddc5f', 0.15, 0.4);
    await k.wait(0.14);
    sfx.pop();
    k.sparks(g, '#b4ffbf', 10, 2.5);
    k.beam(g, tgt, '#3ddc5f', 0.15, 0.4);
    await k.wait(0.14);
    sfx.hit();
    k.hit('#b4ffbf', 20);
    await p;
  },

  async pew(k) {
    const p = k.B.pose(1.25, (q, r, fx) => {
      // A little kick back on each of the six shots.
      const shot = Math.abs(Math.sin(q * Math.PI * 6)) * (q < 0.72 ? 1 : 0);
      fx.jaw = shot * 1.4;
      k.B.squash(r, 0.18 * shot);
      k.B.move(r, -0.08 * shot);
    });
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 6; i++) {
      sfx.pew();
      const off = V((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
      const tgt = k.chest().add(off);
      shots.push(
        bolt(k, k.mouth(), tgt, '#ff4fd8', 0.22, () => {
          if (i < 5) return k.tap('#ffb3f0', tgt);
          sfx.hit();
          k.hit('#ffb3f0', 18, tgt);
        }),
      );
      await k.wait(0.14);
    }
    await Promise.all(shots);
    await p;
  },

  /**
   * The power meter's third pip: Mega Charge Beam in gold, a longer charge, a
   * beam twice as wide with a white core, and a bigger hit with gold star sparks.
   */
  async super(k) {
    const GOLD = '#ffc94d';
    const p = k.B.pose(2.4, (q, r, fx) => {
      const charge = span(q, 0, 0.5);
      const kick = Math.sin(Math.PI * span(q, 0.5, 0.8));
      fx.jaw = charge > 0 && q < 0.85 ? 1.6 : 0;
      fx.head = -0.14 * Math.sin(Math.PI * span(q, 0, 0.85));
      k.B.squash(r, 0.5 * charge * (1 - span(q, 0.5, 0.55)) - 0.32 * kick);
      toward(k, r, -0.6 * kick);
      r.position.x += Math.sin(q * 90) * 0.025 * (q < 0.5 ? charge : 0);
    });
    sfx.charge();
    const ball = new T.Mesh(new T.SphereGeometry(1, 20, 14), k.glowMat(GOLD, 0.65));
    ball.add(new T.Mesh(new T.SphereGeometry(0.6, 16, 10), flat('#ffffff')));
    const pull = new T.Mesh(new T.TorusGeometry(1, 0.05, 6, 32), k.glowMat('#fff0b8', 0.85));
    k.fx(1.2, ball, (q) => {
      ball.position.copy(k.mouth());
      ball.scale.setScalar(0.05 + 0.6 * q + Math.sin(q * 40) * 0.04);
    });
    k.fx(1.2, pull, (q) => {
      pull.position.copy(k.mouth());
      pull.lookAt(k.chest());
      pull.scale.setScalar(2.6 * (1 - ((q * 3) % 1)));
    });
    k.wait(0.6).then(() => k.sparks(k.mouth(), GOLD, 8, 2));
    await k.wait(1.2);
    sfx.zap();
    sfx.boom();
    const tgt = k.chest();
    k.beam(k.mouth(), tgt, GOLD, 1.0, 0.85);
    k.beam(k.mouth(), tgt, '#ffffff', 0.4, 0.85);
    k.ring(k.mouth(), tgt, '#fff0b8', 0.5);
    await k.wait(0.3);
    sfx.hit();
    k.hit(GOLD, 40);
    k.sparks(tgt, GOLD, 24, 7);
    k.sparks(tgt, '#ffffff', 10, 5);
    k.wait(0.15).then(sfx.sparkle);
    await p;
  },

  async mega(k) {
    const p = k.B.pose(2.0, (q, r, fx) => {
      const charge = span(q, 0, 0.45);
      const kick = Math.sin(Math.PI * span(q, 0.45, 0.75));
      fx.jaw = charge > 0 && q < 0.8 ? 1.6 : 0;
      fx.head = -0.12 * Math.sin(Math.PI * span(q, 0, 0.8));
      // Squashes down while it charges, then stretches as the beam kicks.
      k.B.squash(r, 0.45 * charge * (1 - span(q, 0.45, 0.5)) - 0.3 * kick);
      toward(k, r, -0.5 * kick);
      r.position.x += Math.sin(q * 90) * 0.02 * (q < 0.45 ? charge : 0);
    });
    sfx.charge();
    const ball = new T.Mesh(new T.SphereGeometry(1, 20, 14), k.glowMat('#7cf6ff', 0.6));
    const core = new T.Mesh(new T.SphereGeometry(0.6, 16, 10), flat('#ffffff'));
    ball.add(core);
    const pull = new T.Mesh(new T.TorusGeometry(1, 0.04, 6, 32), k.glowMat('#bff9ff', 0.8));
    k.fx(0.9, ball, (q) => {
      ball.position.copy(k.mouth());
      ball.scale.setScalar(0.05 + 0.4 * q + Math.sin(q * 40) * 0.03);
    });
    k.fx(0.9, pull, (q) => {
      pull.position.copy(k.mouth());
      pull.lookAt(k.chest());
      pull.scale.setScalar(2.4 * (1 - ((q * 3) % 1)));
    });
    await k.wait(0.9);
    sfx.zap();
    sfx.boom();
    const tgt = k.chest();
    k.beam(k.mouth(), tgt, '#38e8ff', 0.5, 0.75);
    k.ring(k.mouth(), tgt, '#bff9ff', 0.45);
    await k.wait(0.3);
    sfx.hit();
    k.hit('#9ff5ff', 30);
    k.sparks(tgt, '#ffffff', 14, 6);
    await p;
  },

  async freeze(k) {
    const p = k.B.play('zap');
    sfx.zap();
    await k.wait(0.18);
    k.beam(k.mouth(), k.chest(), '#8fdcff', 0.17, 0.45);
    await k.wait(0.14);
    sfx.freeze();
    k.tap('#ffffff');
    const { center, size } = foeBox(k);
    const ice = new T.Mesh(
      new T.BoxGeometry(size.x * 0.9, size.y * 1.02, size.z * 1.05),
      k.glowMat('#bfeeff', 0.5),
    );
    const edges = new T.LineSegments(new T.EdgesGeometry(ice.geometry), new T.LineBasicMaterial({ color: '#ffffff' }));
    ice.add(edges);
    ice.position.copy(center);
    await k.fx(1.0, ice, (q) => {
      const grow = ease(span(q, 0, 0.25));
      ice.scale.set(grow, grow, grow);
      ice.rotation.z = q > 0.3 && q < 0.85 ? Math.sin(q * 60) * 0.015 : 0;
    });
    sfx.hit();
    sfx.sparkle();
    k.sparks(center, '#ffffff', 24, 5);
    k.hit('#bfefff', 18);
    await p;
  },

  // ------------------------------------------------------------------- bites
  async chomp(k) {
    const d = reach(k);
    let snapped = false;
    await k.B.pose(1.15, (q, r, fx) => {
      const go = ease(span(q, 0, 0.4));
      const back = ease(span(q, 0.62, 1));
      // Rocks back first, then stretches into the dash.
      const wind = Math.sin(Math.PI * span(q, 0, 0.16));
      toward(k, r, d * (go - back) - 0.35 * wind);
      k.B.squash(r, 0.35 * wind - 0.25 * Math.sin(Math.PI * span(q, 0.16, 0.44)));
      r.position.y += Math.sin(Math.PI * span(q, 0.1, 0.4)) * 0.35;
      fx.jaw = q < 0.42 ? 2.2 * go : 0;
      fx.walk = q * 4;
      if (!snapped && q >= 0.44) {
        snapped = true;
        sfx.chomp();
        sfx.hit();
        k.hit('#ffffff', 22);
        k.ring(k.chest().add(V(-0.6, 0, 0)), k.chest(), '#ffffff', 0.3);
      }
    });
  },

  async triple(k) {
    const d = reach(k);
    const bites = [0.32, 0.47, 0.62];
    let next = 0;
    await k.B.pose(1.7, (q, r, fx) => {
      const go = ease(span(q, 0, 0.25));
      const back = ease(span(q, 0.72, 1));
      const wind = Math.sin(Math.PI * span(q, 0, 0.12));
      toward(k, r, d * (go - back) - 0.3 * wind);
      k.B.squash(r, 0.3 * wind);
      // Open between bites, shut on each bite.
      fx.jaw = q < 0.7 ? 2 * Math.abs(Math.sin(((q - 0.17) / 0.15) * Math.PI)) * go : 0;
      fx.head = q > 0.25 && q < 0.7 ? Math.sin(q * 40) * 0.08 : 0;
      fx.walk = q * 4;
      if (next < bites.length && q >= bites[next]) {
        next++;
        sfx.chomp();
        if (next < 3) return k.tap('#e9f2ff');
        sfx.hit();
        k.hit('#ffffff', 22);
      }
    });
  },

  async spring(k) {
    const jaw = k.bip.jaw;
    const coils = new T.Group();
    const coilMat = mat('#d8dce0');
    const coilGeo = new T.TorusGeometry(0.2, 0.06, 6, 16);
    for (let i = 0; i < 9; i++) coils.add(new T.Mesh(coilGeo, coilMat));
    k.scene.add(coils);
    const lay = (pos: T.Vector3, home: T.Vector3) => {
      const dir = pos.clone().sub(home);
      coils.children.forEach((c, i) => {
        c.position.copy(home).addScaledVector(dir, (i + 0.5) / coils.children.length);
        c.lookAt(pos);
      });
    };
    const p = k.B.pose(1.6, (q, r, fx) => {
      fx.head = -0.1 * Math.sin(Math.PI * q);
      // The launch kicks him back a little.
      const kick = Math.sin(Math.PI * span(q, 0, 0.3));
      k.B.squash(r, 0.3 * Math.sin(Math.PI * span(q, 0, 0.1)) - 0.12 * kick);
      k.B.move(r, -0.18 * kick);
    });
    sfx.spring();
    await flyPart(k, jaw, {
      target: () => k.chest().add(V(-0.2, 0.2, 0)),
      out: 0.38,
      back: 0.4,
      arc: 0.3,
      grow: 2.2,
      hold: 0.32,
      frame: lay,
      onHit() {
        sfx.chomp();
        sfx.hit();
        k.hit('#ffffff', 20);
      },
      holdStep(q) {
        jaw.rotateZ(Math.sin(q * Math.PI * 4) * 0.08);
      },
    });
    sfx.click();
    k.scene.remove(coils);
    coilGeo.dispose();
    coilMat.dispose();
    await p;
  },

  // ----------------------------------------------------------------- rockets
  async rockethead(k) {
    const head = k.bip.head;
    const p = k.B.pose(2.5, (q, r, fx) => {
      // A little hop at launch, arms flap while the head is away.
      r.position.y += Math.sin(Math.PI * span(q, 0.03, 0.14)) * 0.25;
      k.B.squash(r, 0.35 * Math.sin(Math.PI * span(q, 0, 0.06)));
      fx.arms = q > 0.1 && q < 0.85 ? 0.6 + Math.sin(q * 50) * 0.3 : 0;
    });
    const neck = world(k.bip.body, V(-0.3, 0.75, 0));
    sfx.pop();
    k.sparks(neck, '#ffffff', 10, 2);
    await k.wait(0.12);
    sfx.rocket();
    await flyPart(k, head, {
      target: () => k.chest().add(V(0, 0.6, 0)),
      out: 0.75,
      back: 0.75,
      arc: 1.4,
      roll: 1,
      grow: 1.15,
      hold: 0.1,
      flame: { at: V(0.5, 0, 0), len: 0.9, r: 0.36 },
      onHit() {
        sfx.hit();
        sfx.sparkle();
        k.hit('#ffd84d', 24);
      },
    });
    sfx.click();
    k.sparks(world(k.bip.body, V(-0.3, 0.75, 0)), '#7cffcb', 10, 2);
    await p;
  },

  async fist(k) {
    const arm = k.bip.arms[1];
    const p = k.B.pose(1.5, (q, r, fx) => {
      // Leans back to wind up the punch, then follows it through.
      const wind = Math.sin(Math.PI * span(q, 0, 0.14));
      r.rotation.z = -0.16 * wind + 0.1 * Math.sin(Math.PI * span(q, 0.1, 0.4));
      k.B.squash(r, 0.3 * wind);
      fx.head = 0.1 * Math.sin(Math.PI * q);
    });
    await k.wait(0.15);
    sfx.rocket();
    await flyPart(k, arm, {
      target: () => k.chest(),
      out: 0.5,
      back: 0.5,
      arc: 0.5,
      grow: 3.2,
      roll: 0.5,
      flame: { at: V(0.05, 0, 0), len: 0.35, r: 0.1 },
      onHit() {
        sfx.boom();
        sfx.hit();
        k.hit('#ffb36b', 24);
      },
    });
    sfx.click();
    await p;
  },

  async plates(k) {
    const p = k.B.pose(1.8, (q, r) => {
      // Hunkers down as each rocket leaves his back.
      const launch = Math.max(0, Math.sin(Math.PI * span(q, 0, 0.3) * 3));
      k.B.squash(r, 0.25 * launch);
      r.rotation.z = 0.08 * Math.sin(Math.PI * span(q, 0, 0.35));
    });
    const colors = ['#ff5d8f', '#ffd84d', '#4de1ff'];
    const shots = k.bip.plates.map(async (pl, i) => {
      await k.wait(i * 0.18);
      sfx.rocket();
      const a = world(k.bip.body, pl);
      const end = k.chest().add(V((i - 1) * 0.5, 0.3 * i, (i - 1) * 0.4));
      const mid = a.clone().lerp(end, 0.4).add(V(0, 4 + i * 0.4, 0));
      const r = miniRocket(k, colors[i]);
      const pos = V();
      const vel = V();
      await k.fx(0.95, r, (q) => {
        // A curve up over the arena and down onto the target.
        const u = 1 - q;
        pos.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(mid, 2 * u * q).addScaledVector(end, q * q);
        vel.copy(mid).sub(a).multiplyScalar(2 * u).addScaledVector(end.clone().sub(mid), 2 * q);
        r.position.copy(pos);
        r.quaternion.setFromUnitVectors(UP, vel.normalize());
      });
      sfx.pop();
      if (i < 2) return k.tap(colors[i], end);
      sfx.hit();
      k.hit(colors[i], 22, end);
    });
    await Promise.all(shots);
    await p;
  },

  // ------------------------------------------------------------- body moves
  async spin(k) {
    const p = k.B.play('spin');
    sfx.whoosh();
    k.swirl(k.B.at, '#7cffcb');
    await k.wait(0.36);
    const tgt = k.chest();
    k.ring(k.mouth(), tgt, '#2fd4a0', 0.3);
    await k.wait(0.26);
    sfx.hit();
    k.hit('#b6ffe6', 20);
    await p;
  },

  async whip(k) {
    let hitDone = false;
    const tail = k.bip.tail[0];
    await k.B.pose(1.5, (q, r, fx) => {
      const turn = ease(span(q, 0, 0.3)) - ease(span(q, 0.7, 1));
      r.rotation.y += Math.PI * turn;
      toward(k, r, 1.4 * turn);
      r.position.y += Math.sin(Math.PI * span(q, 0, 0.3)) * 0.3 + Math.sin(Math.PI * span(q, 0.7, 1)) * 0.3;
      const swing = span(q, 0.32, 0.62);
      r.rotation.y += Math.sin(swing * Math.PI) * 0.7;
      tail.scale.setScalar(1 + 1.6 * Math.sin(Math.PI * span(q, 0.25, 0.75)));
      fx.walk = q * 3;
      if (!hitDone && q >= 0.47) {
        hitDone = true;
        sfx.whoosh();
        sfx.hit();
        k.hit('#7cffcb', 22);
      }
    });
    tail.scale.setScalar(1);
  },

  async roll(k) {
    const d = k.gap - 2.6;
    const h = 1.25;
    const off = V();
    let hitDone = false;
    k.swirl(k.B.at, '#d9cdb1');
    sfx.whoosh();
    await k.B.pose(1.7, (q, r) => {
      const go = ease(span(q, 0, 0.42));
      const back = ease(span(q, 0.55, 1));
      toward(k, r, d * (go - back));
      // Two forward rolls out, two back rolls home, turning around his middle.
      const a = Math.PI * 4 * (go - back);
      r.rotation.z = a;
      off.set(h * Math.sin(a), h - h * Math.cos(a), 0).applyAxisAngle(UP, r.rotation.y).multiplyScalar(k.B.size);
      r.position.add(off);
      r.position.y += Math.sin(Math.PI * span(q, 0.42, 0.55)) * 0.4;
      if (!hitDone && q >= 0.42) {
        hitDone = true;
        sfx.boom();
        sfx.hit();
        k.hit('#ffe27a', 24);
      }
    });
  },

  async stomp(k) {
    const p = k.B.pose(1.3, (q, r, fx) => {
      const jump = span(q, 0.06, 0.42);
      r.position.y += Math.sin(Math.PI * jump) * 1.5;
      const squash = Math.sin(Math.PI * span(q, 0.42, 0.62));
      // Crouches to jump, stretches in the air, lands flat.
      k.B.squash(r, 0.4 * Math.sin(Math.PI * span(q, 0, 0.1)) - 0.25 * Math.sin(Math.PI * span(q, 0.08, 0.42)) + 0.6 * squash);
      fx.arms = jump > 0 && jump < 1 ? 1 : 0;
      fx.jaw = squash;
    });
    await k.wait(1.3 * 0.42);
    sfx.boom();
    k.sparks(k.B.at.clone().setY(0.2), '#cbb98f', 14, 3);
    const quake = (delay: number, color: string) => {
      const m = new T.Mesh(new T.TorusGeometry(1, 0.09, 6, 48), k.glowMat(color, 0.85));
      m.rotation.x = Math.PI / 2;
      m.position.copy(k.B.at).setY(0.2);
      return k.wait(delay).then(() =>
        k.fx(0.6, m, (q) => {
          m.scale.setScalar(0.4 + q * (k.gap + 1.4));
          (m.material as T.MeshBasicMaterial).opacity = 0.85 * (1 - q * q);
        }),
      );
    };
    quake(0, '#ffcf5a');
    quake(0.14, '#ff9a3c');
    await k.wait(0.45);
    sfx.hit();
    k.hit('#ffcf5a', 20);
    await p;
  },

  // ------------------------------------------------------------ power moves
  async roar(k) {
    const p = k.B.play('roar');
    sfx.roar();
    await k.wait(0.32);
    const tgt = k.chest();
    for (let i = 0; i < 3; i++) {
      k.ring(k.mouth(), tgt, '#ffb000', 0.42);
      await k.wait(0.12);
    }
    await k.wait(0.14);
    sfx.hit();
    k.hit('#ffd07a', 26);
    await p;
  },

  async lightning(k) {
    const p = k.B.pose(1.5, (q, r, fx) => {
      fx.glow = Math.sin(Math.PI * span(q, 0, 0.75));
      fx.head = -0.1 * Math.sin(Math.PI * span(q, 0, 0.75));
      // Crouches while the antenna charges, then springs up as it strikes.
      const charge = Math.sin((Math.PI / 2) * span(q, 0, 0.3)) * (1 - span(q, 0.3, 0.36));
      k.B.squash(r, 0.4 * charge - 0.25 * Math.sin(Math.PI * span(q, 0.3, 0.6)));
    });
    sfx.charge();
    await k.wait(0.45);
    sfx.thunder();
    const a = world(k.bip.antenna, V(0, 0.5, 0));
    const b = k.chest().add(V(0, 0.5, 0));
    const bolt = new T.Group();
    for (let v = 0; v < 3; v++) {
      const pts: T.Vector3[] = [];
      const n = 8;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const pt = a.clone().lerp(b, t).addScaledVector(UP, Math.sin(Math.PI * t) * 1.6);
        if (i > 0 && i < n) pt.add(V((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6));
        pts.push(pt);
      }
      const g = new T.Group();
      g.add(zigzag(k, pts, '#ffd400', 0.16, 0.45), zigzag(k, pts, '#fffbe0', 0.06, 1));
      bolt.add(g);
    }
    let hitDone = false;
    await k.fx(0.65, bolt, (q) => {
      const show = Math.floor(q * 14) % 3;
      bolt.children.forEach((c, i) => (c.visible = i === show && q < 0.92));
      if (!hitDone && q > 0.2) {
        hitDone = true;
        sfx.hit();
        k.hit('#fff27a', 24);
      }
    });
    await p;
  },

  async stars(k) {
    const p = k.B.pose(1.8, (q, r, fx) => {
      fx.arms = Math.sin(Math.PI * clamp01(q * 1.2));
      fx.glow = Math.sin(Math.PI * q);
      r.position.y += Math.abs(Math.sin(q * Math.PI * 3)) * 0.25;
    });
    sfx.sparkle();
    await k.wait(0.3);
    const geo = starGeo(5, 0.5, 0.45);
    const { center, size } = foeBox(k);
    const falls: Promise<void>[] = [];
    for (let i = 0; i < 9; i++) {
      const s = new T.Mesh(geo.clone(), flat(i % 3 ? '#ffd84d' : '#fff4b8', { side: T.DoubleSide }));
      const land = center.clone().add(V((Math.random() - 0.5) * size.x * 0.7, (Math.random() - 0.2) * size.y * 0.4, (Math.random() - 0.5) * size.z * 0.6));
      const from = land.clone().add(V(-1.5, 8, 0));
      const spin = 4 + Math.random() * 4;
      falls.push(
        k.fx(0.55, s, (q) => {
          s.position.lerpVectors(from, land, q * q);
          s.rotation.set(0.3, 0.5, q * spin);
        }).then(() => {
          if (i % 3 === 0) sfx.pop();
          if (i < 8) return k.tap('#ffe680', land);
          sfx.hit();
          k.hit('#ffe680', 22, land);
        }),
      );
      await k.wait(0.09);
    }
    await Promise.all(falls);
    geo.dispose();
    await p;
  },
};
