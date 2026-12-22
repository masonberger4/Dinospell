import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flat } from './kit';
import { BUMP_AT, LOOK, SceneClock, backOut, clamp01, ease, out3, span, spring, squash } from './look';
import type { Face, Fx, Rig } from './models';

// What the battle scenes share: the actors and their moves, the scene clock
// with its hit pause, and the cartoon effects (POW, star bursts, dizzy stars,
// confetti, screen shake). Dino Battle and Ninja Bip both run on it.

export type Action = 'enter' | 'hurt' | 'cheer' | 'hops' | 'spin' | 'roar' | 'zap' | 'defeat';

/** A move: sets the root and the frame's Fx at progress p. */
export type PoseFn = (p: number, root: T.Group, fx: Fx) => void;
/** A move with its length in seconds. */
export type Move = [number, PoseFn];

const UP = new T.Vector3(0, 1, 0);
const SPARK = ['#ffc94d', '#ff7a59', '#7cffcb', '#ffffff', '#ffe066'];

/** A model on stage: its idle motion plus one move at a time. */
export class Actor {
  private act: { start: number; dur: number; fn: PoseFn; resolve: () => void } | null = null;
  private now = 0;
  private scale: number;
  private base: T.Vector3;
  private ry: number;
  private flashEnd = -1;
  private flashBy = 0;
  private tapAt = -9;
  private off = new T.Vector3();
  gone = false;
  rig: Rig;
  /** Flat unit vector the way the model faces: toward its foe. */
  readonly fwd: T.Vector3;
  /** The look a move asks for this frame; set inside a pose. */
  look: Face | null = null;
  /** A look that stays between moves (dizzy after a bump). */
  hold: Face | null = null;

  constructor(rig: Rig, base: T.Vector3, ry: number, fwd: T.Vector3) {
    this.rig = rig;
    this.base = base;
    this.ry = ry;
    this.fwd = fwd.clone().setY(0).normalize();
    this.scale = rig.root.scale.x;
  }

  /** Play a move that lasts `dur` seconds. */
  pose(dur: number, fn: PoseFn): Promise<void> {
    this.act?.resolve();
    this.gone = false;
    return new Promise((resolve) => (this.act = { start: this.now, dur, fn, resolve }));
  }

  play(name: Action): Promise<void> {
    return this.pose(...ACTIONS[name](this));
  }

  /** End the move in progress and let whoever waits on it go on. */
  stop(): void {
    this.act?.resolve();
    this.act = null;
  }

  /** Where the model stands and how it is turned. */
  get at(): T.Vector3 {
    return this.base;
  }
  get facing(): number {
    return this.ry;
  }
  get size(): number {
    return this.scale;
  }

  /** Turn white for `s` seconds of scene time; a hit pause holds it longer. */
  flash(s = 0.05, strength = 0.85): void {
    if (!LOOK.hitFlash) return;
    this.flashEnd = this.now + s;
    this.flashBy = strength;
  }

  /**
   * A light knock that plays on top of whatever the model is doing. It only
   * pales the model: six quick taps at full white would strobe.
   */
  tap(): void {
    this.tapAt = this.now;
    this.flash(0.04, 0.3);
  }

  /** Slide along the facing line: forward is toward the foe. */
  move(r: T.Group, dist: number): void {
    r.position.addScaledVector(this.fwd, dist);
  }

  /** Squash (k > 0) or stretch (k < 0), feet staying on the ground. */
  squash(r: T.Group, k: number): void {
    const s = squash(k);
    r.scale.set(this.scale * s.wide, this.scale * s.tall, this.scale * s.wide);
  }

  /** Tip forward by `a` radians around the model's middle, not its feet. */
  flip(r: T.Group, a: number): void {
    const h = this.rig.chest.y * this.scale;
    r.rotation.z = a;
    r.position.add(this.off.set(h * Math.sin(a), h - h * Math.cos(a), 0).applyAxisAngle(UP, r.rotation.y));
  }

  update(t: number): void {
    this.now = t;
    const r = this.rig.root;
    const fx: Fx = { jaw: 0, walk: 0, arms: 0, head: 0, glow: 0, sit: 0, wave: 0, aim: this.act ? 1 : 0 };
    r.position.copy(this.base);
    r.rotation.set(0, this.ry, 0);
    r.scale.setScalar(this.scale);
    this.look = this.hold;
    if (this.act) {
      const a = this.act;
      const p = clamp01((t - a.start) / a.dur);
      a.fn(p, r, fx);
      if (p >= 1) {
        this.act = null;
        a.resolve();
      }
    }
    const tap = (t - this.tapAt) / 0.22;
    if (tap >= 0 && tap < 1) {
      const k = Math.sin(Math.PI * tap);
      this.move(r, -0.22 * k);
      r.rotation.z -= 0.1 * k;
    }
    const white = t < this.flashEnd ? this.flashBy : 0;
    for (const m of this.rig.flash) {
      m.emissive.set('#ffffff');
      m.emissiveIntensity = white;
    }
    r.visible = !this.gone;
    this.rig.face(this.look);
    this.rig.idle(t, fx);
  }

  /** A point on the model, in world space. */
  point(local: T.Vector3): T.Vector3 {
    this.rig.root.updateWorldMatrix(true, false);
    return this.rig.root.localToWorld(local.clone());
  }
}

/** The moves every model knows, as [seconds, pose]. */
const ACTIONS: Record<Action, (a: Actor) => Move> = {
  // Walks in from off stage with little hops and lands with a squash.
  enter: (a) => [
    1.6,
    (p, r, fx) => {
      a.move(r, -8 * (1 - ease(p)));
      r.position.y += Math.abs(Math.sin(p * Math.PI * 6)) * 0.14 * (1 - p);
      a.squash(r, Math.sin(Math.PI * span(p, 0.82, 1)) * 0.3);
      fx.walk = p * 3;
    },
  ],
  // Knocked back in 0.3 s, then springs home in 0.45 s.
  hurt: (a) => [
    0.75,
    (p, r, fx) => {
      const t = p * 0.75;
      const k = t < 0.3 ? out3(t / 0.3) : 1 - spring((t - 0.3) / 0.45);
      a.move(r, -0.8 * k);
      r.rotation.z = -0.3 * k;
      a.squash(r, Math.sin(Math.PI * span(t, 0, 0.14)) * 0.45 - 0.2 * k);
      fx.head = -0.2 * k;
      if (t < 0.5) a.look = 'hit';
    },
  ],
  // A happy jump, then a jump with a front flip.
  cheer: (a) => [
    1.1,
    (p, r, fx) => {
      const t = p * 1.1;
      const jump = span(t, 0, 0.5);
      const flip = span(t, 0.5, 1.1);
      a.squash(r, Math.sin(Math.PI * span(t, 0.42, 0.56)) * 0.35 + Math.sin(Math.PI * span(t, 1.0, 1.1)) * 0.3 - Math.sin(Math.PI * jump) * 0.15);
      r.position.y += Math.sin(Math.PI * jump) * 0.8 + Math.sin(Math.PI * flip) * 1.3;
      if (flip > 0 && flip < 1) a.flip(r, Math.PI * 2 * ease(flip));
      fx.arms = 1;
      a.look = 'happy';
    },
  ],
  // Two pleased hops on the spot.
  hops: (a) => [
    1.1,
    (p, r, fx) => {
      const hop = (p * 2) % 1;
      r.position.y += Math.sin(Math.PI * hop) * 0.6;
      a.squash(r, hop < 0.12 || hop > 0.88 ? 0.3 : -0.12);
      fx.arms = 1;
      fx.jaw = 0.6;
      a.look = 'bye';
    },
  ],
  // Crouch 0.16 s, jump and spin 0.42 s, land and settle.
  spin: (a) => [
    0.9,
    (p, r) => {
      const t = p * 0.9;
      const up = span(t, 0.16, 0.58);
      a.squash(r, Math.sin((Math.PI / 2) * span(t, 0, 0.16)) * (1 - span(t, 0.16, 0.22)) * 0.5 - Math.sin(Math.PI * up) * 0.3 + Math.sin(Math.PI * span(t, 0.58, 0.74)) * 0.45);
      r.rotation.y += Math.PI * 2 * ease(up);
      r.position.y += Math.sin(Math.PI * up) * 0.9;
      a.move(r, Math.sin(Math.PI * span(t, 0.16, 0.9)) * 1.2);
    },
  ],
  // Lean back 0.32 s, then roar forward with the mouth wide.
  roar: (a) => [
    1.0,
    (p, r, fx) => {
      const t = p;
      const back = Math.sin((Math.PI / 2) * span(t, 0, 0.32)) * (1 - span(t, 0.32, 0.4));
      const out = span(t, 0.32, 0.4) * (1 - spring(span(t, 0.8, 1)));
      a.move(r, -0.3 * back + 0.25 * out);
      r.rotation.z = -0.22 * back + 0.16 * out;
      a.squash(r, 0.35 * back - 0.25 * out + Math.sin(t * 60) * 0.04 * out);
      fx.head = -0.2 * back;
      fx.jaw = out * 1.6;
    },
  ],
  // Wind up 0.18 s, fire, and rock back from the kick.
  zap: (a) => [
    0.8,
    (p, r, fx) => {
      const t = p * 0.8;
      const wind = Math.sin((Math.PI / 2) * span(t, 0, 0.18)) * (1 - span(t, 0.18, 0.24));
      const fire = span(t, 0.18, 0.24) * (1 - spring(span(t, 0.34, 0.8)));
      a.move(r, -0.28 * wind + 0.22 * fire);
      r.rotation.z = -0.18 * wind + 0.14 * fire;
      a.squash(r, 0.4 * wind - 0.25 * fire);
      fx.glow = wind;
      fx.jaw = fire;
    },
  ],
  // Beaten, gently: dizzy 1.3 s, sits 0.3 s, waves 0.9 s, then three hops away.
  defeat: (a) => [
    3.4,
    (p, r, fx) => {
      const t = p * 3.4;
      if (t < 1.3) {
        const k = 1 - span(t, 1.0, 1.3);
        r.rotation.z = Math.sin(t * 7) * 0.13 * k;
        r.rotation.x = Math.cos(t * 5.5) * 0.09 * k;
        a.move(r, Math.sin(t * 3.5) * 0.18 * k);
        a.look = 'dizzy';
        return;
      }
      const hop = t - 2.5;
      fx.sit = ease(span(t, 1.3, 1.6)) * (1 - span(hop, 0, 0.12));
      a.look = 'bye';
      if (hop < 0) {
        a.squash(r, Math.sin(Math.PI * span(t, 1.5, 1.75)) * 0.4);
        fx.wave = Math.sin(Math.PI * span(t, 1.6, 2.5));
        return;
      }
      const n = Math.min(2, Math.floor(hop / 0.3));
      const f = clamp01(hop / 0.3 - n);
      r.rotation.y += Math.PI * ease(span(hop, 0, 0.3));
      a.move(r, -(n + ease(f)) * 3.2);
      r.position.y += Math.sin(Math.PI * f) * 0.9;
      a.squash(r, f < 0.14 || f > 0.86 ? 0.35 : -0.2);
      fx.walk = hop * 2;
      if (p >= 1) a.gone = true;
    },
  ],
};

function charge(a: Actor, reach: number, t: number, r: T.Group, fx: Fx): void {
  const wind = out3(span(t, 0, 0.22));
  const go = span(t, 0.22, BUMP_AT) ** 2;
  a.move(r, -0.5 * wind * (1 - go) + reach * go);
  r.rotation.z = -0.2 * wind * (1 - go) + 0.2 * go;
  a.squash(r, 0.4 * wind * (1 - go) - 0.3 * go);
  fx.jaw = go;
}

/** The foe winds up, bumps Bip `reach` away and springs home in 0.45 s, pleased with itself. */
export function lunge(a: Actor, reach: number): Move {
  return [
    BUMP_AT + 0.45,
    (p, r, fx) => {
      const t = p * (BUMP_AT + 0.45);
      if (t < BUMP_AT) return charge(a, reach, t, r, fx);
      const home = spring((t - BUMP_AT) / 0.45);
      a.move(r, reach * (1 - home));
      a.look = 'bye';
    },
  ];
}

/** The foe bumps the shield instead: it flies back in 0.36 s and springs home in 0.42 s. */
export function bounceOff(a: Actor, reach: number): Move {
  return [
    BUMP_AT + 0.78,
    (p, r, fx) => {
      const t = p * (BUMP_AT + 0.78);
      if (t < BUMP_AT) return charge(a, reach, t, r, fx);
      const fly = span(t, BUMP_AT, BUMP_AT + 0.36);
      const home = spring(span(t, BUMP_AT + 0.36, BUMP_AT + 0.78));
      a.move(r, reach * (1 - out3(fly)) - 1.3 * out3(fly) * (1 - home));
      r.position.y += Math.sin(Math.PI * fly) * 0.9;
      r.rotation.z = -0.5 * Math.sin(Math.PI * fly);
      a.squash(r, Math.sin(Math.PI * span(t, BUMP_AT + 0.3, BUMP_AT + 0.5)) * 0.4);
      a.look = fly < 1 ? 'hit' : 'dizzy';
    },
  ];
}

/** Bip takes the bump: knocked back in 0.32 s, springs home in 0.45 s. */
export function knocked(a: Actor): Move {
  return [
    0.77,
    (p, r, fx) => {
      const t = p * 0.77;
      const k = t < 0.32 ? out3(t / 0.32) : 1 - spring((t - 0.32) / 0.45);
      a.move(r, -0.9 * k);
      r.rotation.z = -0.32 * k;
      a.squash(r, Math.sin(Math.PI * span(t, 0, 0.14)) * 0.5 - 0.15 * k);
      fx.arms = k;
      a.look = 'oops';
    },
  ];
}

/** Bip behind his shield: a start, then a grin. */
export function guard(a: Actor): Move {
  return [
    BUMP_AT + 0.78,
    (p, r, fx) => {
      const t = p * (BUMP_AT + 0.78) - BUMP_AT;
      if (t < 0) return;
      a.squash(r, Math.sin(Math.PI * span(t, 0, 0.2)) * 0.3);
      fx.arms = t > 0.4 ? 1 : 0;
      a.look = t < 0.43 ? 'surprised' : 'happy';
    },
  ];
}

interface Effect {
  start: number;
  dur: number;
  obj: T.Object3D;
  step(p: number): void;
  done(): void;
  /** Leave the object alone at the end (a part of Bip that flew off). */
  keep?: boolean;
}

/** A flat star with `n` points, facing +z. */
export function starGeo(n: number, r: number, inner: number): T.ShapeGeometry {
  const s = new T.Shape();
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 ? r * inner : r;
    const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2;
    if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return new T.ShapeGeometry(s);
}

function free(o: T.Object3D): void {
  o.traverse((c) => {
    if (c instanceof T.Mesh) {
      c.geometry.dispose();
      (Array.isArray(c.material) ? c.material : [c.material]).forEach((m: T.Material) => m.dispose());
    }
  });
}

export interface Show {
  clock: SceneClock;
  /** Move the scene on by `dt` real seconds; returns the scene time. */
  tick(dt: number): number;
  wait(s: number): Promise<void>;
  /** Run an effect for `dur` seconds; resolves when it ends. `keep` leaves obj in place after. */
  fx(dur: number, obj: T.Object3D, step: (p: number) => void, keep?: boolean): Promise<void>;
  /** A see-through color for beams, rings and glows. */
  glowMat(color: string, opacity?: number): T.MeshBasicMaterial;
  /** Bits bursting out of a point. */
  sparks(at: T.Vector3, color: string, n?: number, speed?: number): void;
  /** A POW star with a burst of little stars around it. */
  pow(at: T.Vector3, color: string, size?: number): void;
  /**
   * A hit lands on `who`: POW, stars and sparks at the spot, a white flash,
   * the hit pause, a shake, and the knock back and spring home.
   */
  hit(who: Actor, color: string, power?: number, at?: T.Vector3): void;
  /** Hold the scene still for a part of the hit pause. */
  pause(part?: number): void;
  shake(power: number): void;
  /** Three stars circle the model's head for `dur` seconds. */
  dizzy(who: Actor, dur: number): void;
  confetti(center: T.Vector3): void;
  /** Where the camera sits this frame, shake included. */
  camera(home: T.Vector3): T.Vector3;
  /** Let every wait and effect finish now: the scene is going away. */
  end(): void;
}

/**
 * `rig` is for a scene whose camera something else moves (a CamRig, in a framed game): the
 * shakes go to it, and `camera` hands `home` back as it is.
 */
export function makeShow(scene: T.Scene, cam: T.Camera, rig?: { shake(power: number): void }): Show {
  const clock = new SceneClock();
  const effects: Effect[] = [];
  const waits: { at: number; go: () => void }[] = [];
  let shakeAt = -9;
  let shakePower = 0;
  const camAt = new T.Vector3();

  const fx: Show['fx'] = (dur, obj, step, keep = false) =>
    new Promise<void>((done) => {
      if (!keep) scene.add(obj);
      step(0);
      effects.push({ start: clock.t, dur, obj, step, done, keep });
    });

  const glowMat: Show['glowMat'] = (color, opacity = 0.9) => flat(color, { transparent: true, opacity, depthWrite: false });

  const sparks: Show['sparks'] = (at, color, n = 18, speed = 4) => {
    const g = new T.Group();
    const m = glowMat(color, 1);
    const geo = new T.BoxGeometry(0.14, 0.14, 0.14);
    const vel: T.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      g.add(new T.Mesh(geo, m));
      vel.push(new T.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random())));
    }
    g.position.copy(at);
    fx(0.8, g, (p) => {
      const tt = p * 0.8;
      g.children.forEach((c, i) => {
        c.position.copy(vel[i]).multiplyScalar(tt);
        c.position.y -= 4.9 * tt * tt;
        c.rotation.set(tt * 9, tt * 7, 0);
        c.scale.setScalar(1 - p);
      });
    });
  };

  const pow: Show['pow'] = (at, color, size = 1) => {
    // Drawn over the fighters and turned to the camera, like a comic panel.
    const top = { transparent: true, depthTest: false, depthWrite: false };
    const g = new T.Group();
    g.position.copy(at);
    g.quaternion.copy(cam.quaternion);
    g.renderOrder = 10;
    const burst = new T.Mesh(starGeo(16, 0.95, 0.66), flat(color, top));
    const core = new T.Mesh(starGeo(16, 0.6, 0.62), flat('#ffffff', top));
    core.position.z = 0.01;
    burst.renderOrder = 10;
    core.renderOrder = 11;
    g.add(burst, core);
    const bits: { m: T.Mesh; a: number; d: number }[] = [];
    if (LOOK.starBursts) {
      for (let i = 0; i < 7; i++) {
        const m = new T.Mesh(starGeo(5, 0.2, 0.45), flat(SPARK[i % SPARK.length], top));
        m.renderOrder = 12;
        g.add(m);
        bits.push({ m, a: (i / 7) * Math.PI * 2 + Math.random() * 0.5, d: 1.5 + Math.random() * 0.9 });
      }
    }
    fx(0.5, g, (p) => {
      // The star is already big on its first frame: the hit pause holds that frame.
      const k = span(p, 0, 0.48);
      const s = size * (0.8 + 0.35 * backOut(k)) * (p > 0.48 ? 1 - span(p, 0.48, 0.62) : 1);
      burst.scale.setScalar(s);
      core.scale.setScalar(s);
      burst.rotation.z = p * 0.6;
      burst.visible = core.visible = p < 0.62;
      for (const b of bits) {
        const d = size * (0.5 + b.d * out3(p));
        b.m.position.set(Math.cos(b.a) * d, Math.sin(b.a) * d, 0.02);
        b.m.rotation.z = p * 5 + b.a;
        b.m.scale.setScalar(size * (1 - p * p));
      }
    });
  };

  const shake: Show['shake'] = (power) => {
    if (!LOOK.screenShake) return;
    if (rig) return rig.shake(power);
    shakeAt = clock.t;
    shakePower = power;
  };

  const pause: Show['pause'] = (part = 1) => clock.pause(LOOK.hitPauseMs * part);

  return {
    clock,
    fx,
    glowMat,
    sparks,
    pow,
    shake,
    pause,
    wait: (s) => new Promise<void>((go) => waits.push({ at: clock.t + s, go })),
    hit(who, color, power = 1, at) {
      const spot = at ?? who.point(who.rig.chest);
      pow(spot, '#ffe066', 0.75 + 0.45 * power);
      sparks(spot, color, Math.round(12 * power), 4);
      who.flash();
      who.play('hurt');
      pause();
      shake(0.5 * power);
    },
    dizzy(who, dur) {
      const g = new T.Group();
      const m = flat('#ffe066');
      const geo = starGeo(5, 0.2, 0.45);
      for (let i = 0; i < 3; i++) g.add(new T.Mesh(geo, m));
      fx(dur, g, (p) => {
        g.position.copy(who.point(who.rig.crown));
        g.children.forEach((c, i) => {
          const a = p * dur * 6 + (i * Math.PI * 2) / 3;
          c.position.set(Math.cos(a) * 0.6, Math.sin(a * 2) * 0.06, Math.sin(a) * 0.3);
          c.quaternion.copy(cam.quaternion);
          c.scale.setScalar(Math.min(1, p * 8, (1 - p) * 6));
        });
      });
    },
    confetti(center) {
      const N = 40;
      const colors = ['#ffc94d', '#ff7a59', '#2bb5b5', '#7cffcb', '#9b7bea'];
      const mesh = new T.InstancedMesh(new T.PlaneGeometry(0.22, 0.14), flat('#ffffff', { side: T.DoubleSide }), N);
      const bits = Array.from({ length: N }, (_, i) => {
        mesh.setColorAt(i, new T.Color(colors[i % colors.length]));
        return {
          x: (Math.random() - 0.5) * 11,
          z: (Math.random() - 0.5) * 3,
          y: 5 + Math.random() * 3.5,
          fall: 3 + Math.random() * 2,
          sway: Math.random() * 6,
          spin: 4 + Math.random() * 8,
        };
      });
      const o = new T.Object3D();
      fx(1.8, mesh, (p) => {
        const t = p * 1.8;
        bits.forEach((b, i) => {
          o.position.set(center.x + b.x + Math.sin(t * 3 + b.sway) * 0.3, Math.max(0.05, center.y + b.y - b.fall * t), center.z + b.z);
          o.rotation.set(t * b.spin, t * b.spin * 0.7, b.sway);
          o.scale.setScalar(p > 0.85 ? 1 - span(p, 0.85, 1) : 1);
          o.updateMatrix();
          mesh.setMatrixAt(i, o.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      });
    },
    camera(home) {
      const p = (clock.t - shakeAt) / 0.28;
      camAt.copy(home);
      if (p >= 0 && p < 1) {
        const k = 0.09 * shakePower * (1 - p);
        camAt.x += Math.sin(clock.t * 95) * k;
        camAt.y += Math.cos(clock.t * 71) * k;
      }
      return camAt;
    },
    tick(dt) {
      const t = clock.tick(dt);
      for (let i = waits.length - 1; i >= 0; i--) {
        if (waits[i].at <= t) waits.splice(i, 1)[0].go();
      }
      for (let i = effects.length - 1; i >= 0; i--) {
        const e = effects[i];
        const p = clamp01((t - e.start) / e.dur);
        e.step(p);
        if (p >= 1) {
          effects.splice(i, 1);
          if (!e.keep) {
            scene.remove(e.obj);
            free(e.obj);
          }
          e.done();
        }
      }
      return t;
    },
    end() {
      waits.splice(0).forEach((w) => w.go());
      effects.splice(0).forEach((e) => e.done());
    },
  };
}

/**
 * A wrong tap: the foe winds up and bumps Bip. He is knocked back with an
 * oops face and dizzy stars, or, with the shield up, the foe bounces off it.
 */
export async function bump(show: Show, foe: Actor, bip: Actor, shield: { hit(t: number): void }, shieldUp: boolean): Promise<void> {
  // The foe's nose stops just short of Bip's middle.
  const reach = foe.at.distanceTo(bip.at) - foe.rig.front * foe.size - 0.8;
  const spot = bip.at.clone().addScaledVector(bip.fwd, 0.9).setY(1.4);
  if (shieldUp) {
    foe.pose(...bounceOff(foe, reach));
    bip.pose(...guard(bip));
    await show.wait(BUMP_AT);
    shield.hit(show.clock.t);
    show.pow(spot.addScaledVector(bip.fwd, 0.8), '#7cffcb', 0.8);
    show.sparks(spot, '#7cffcb', 10, 2.5);
    show.pause(0.7);
    show.shake(0.3);
    await show.wait(0.78);
    return;
  }
  foe.pose(...lunge(foe, reach));
  await show.wait(BUMP_AT);
  show.pow(spot, '#ffe066', 0.9);
  bip.flash();
  const back = bip.pose(...knocked(bip));
  show.pause(0.7);
  show.shake(1);
  // Dizzy stars and the oops face outlast the knock by a moment.
  show.dizzy(bip, 1.0);
  bip.hold = 'oops';
  show.wait(1.0).then(() => (bip.hold = null));
  await back;
}

/** A soft sky-to-ground gradient to hang behind a scene. */
export function gradient(stops: [number, string][]): T.Texture {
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

/**
 * Lights and a floor that shows shadows. One white light does the shading
 * steps; the even light around it sets how dark the darkest step is.
 */
export function baseScene(): { scene: T.Scene; key: T.DirectionalLight; floor: T.Mesh } {
  const scene = new T.Scene();
  scene.add(new T.AmbientLight('#ffffff', 0.6 * Math.PI));
  const key = new T.DirectionalLight('#ffffff', 0.4 * Math.PI);
  key.position.set(-5, 9, 6);
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  key.shadow.radius = 5;
  scene.add(key);
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ color: '#1a2a33', opacity: 0.26 }));
  floor.material.userData.outlineParameters = { visible: false };
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  return { scene, key, floor };
}

let blobTex: T.Texture | null = null;
/** A soft dark spot under a model: Bip's shadow on his own, and a fighter's when real shadows are off. */
export function blob(size: number): T.Mesh {
  if (!blobTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(26,42,51,0.34)');
    grad.addColorStop(0.72, 'rgba(26,42,51,0.3)');
    grad.addColorStop(1, 'rgba(26,42,51,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    blobTex = new T.CanvasTexture(c);
  }
  const m = new T.Mesh(new T.PlaneGeometry(size, size * 0.6), flat('#ffffff', { map: blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  return m;
}

export function shadows(key: T.DirectionalLight, floor: T.Mesh, blobs: T.Mesh[], on: boolean) {
  key.castShadow = on;
  floor.visible = on;
  blobs.forEach((b) => (b.visible = !on));
}

export function disposeScene(scene: T.Object3D) {
  scene.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    }
  });
}

/** The shield bubble around Bip, with a bright rim. Call the result every frame. */
export function shieldBubble(scene: T.Scene, at: T.Vector3, cam: T.Camera): { mesh: T.Group; hit(t: number): void; update(t: number): void } {
  const g = new T.Group();
  g.position.set(at.x, 1.45, at.z);
  const fill = flat('#7cffcb', { transparent: true, opacity: 0.2, depthWrite: false });
  g.add(new T.Mesh(new T.SphereGeometry(1.9, 24, 16), fill));
  const rim = new T.Mesh(new T.TorusGeometry(1.9, 0.05, 6, 48), flat('#2fd4a0', { transparent: true, opacity: 0.9, depthWrite: false }));
  g.add(rim);
  g.visible = false;
  scene.add(g);
  let hitAt = -9;
  return {
    mesh: g,
    hit: (t) => (hitAt = t),
    update(t) {
      const p = clamp01((t - hitAt) / 0.4);
      const k = p < 1 ? Math.sin(Math.PI * p) : 0;
      g.scale.setScalar(1 + Math.sin(t * 3) * 0.03 + k * 0.18);
      fill.opacity = 0.2 + k * 0.35;
      rim.quaternion.copy(cam.quaternion);
    },
  };
}

/** Many static pieces drawn as one mesh: scenery costs one draw call per material, which a Fire tablet needs. */
export function merged(parts: T.Mesh[], m: T.Material): T.Mesh {
  const geos = parts.map((p) => {
    p.updateMatrix();
    return p.geometry.clone().applyMatrix4(p.matrix);
  });
  parts.forEach((p) => p.geometry.dispose());
  const one = new T.Mesh(mergeGeometries(geos, false)!, m);
  geos.forEach((g) => g.dispose());
  return one;
}

