import * as T from 'three';
import { LOOK, clamp01, ease } from './look';

// The show kit's director: it plays the short scene between questions. A scene
// is a list of steps played in order: camera moves (push in, swing round,
// shake, pull back) and whatever the game does in between (an egg cracks, a
// train pulls out). `play` hands back a promise, and the game shows the next
// question when it settles.
//
// What every show keeps to:
// - A tap skips it. A skipped show still ends as a played one would: every
//   step that changes the game is finished at once, only decoration is dropped.
// - It lasts at most SHOW_CAP_S. At the cap the rest is finished the same way.
//   The cap is on the show alone: nothing here puts a timer on answering.
// - With "reduce motion" set on the device, the camera stays where it is and
//   decoration is left out, so the show is shorter and calmer.
// - It ends with the camera back home and still, ready for letters to be read.
//
// Nothing here needs WebGL, so the unit tests run the real thing.

/** The longest a show between questions may last, in seconds. */
export const SHOW_CAP_S = 3;

/** How a show ended: 'played' to its end, 'skipped' by a tap, 'capped' at the limit, 'closed' with its scene. */
export type Ending = 'played' | 'skipped' | 'capped' | 'closed';

/** What a step is handed while it runs. */
export interface Ctx {
  rig: CamRig;
  /** True when the device asks for reduced motion: keep it gentle. */
  calm: boolean;
}

/** One thing a show does. Build steps with the functions below. */
export interface Step {
  /** Seconds it takes. Zero happens at once. */
  dur: number;
  start?(c: Ctx): void;
  /** Called every frame with progress from 0 to 1, and always once with 1. */
  frame?(p: number, c: Ctx): void;
  end?(c: Ctx): void;
  /**
   * Decoration: a camera move or an effect that leaves the game as it was.
   * Left out when motion is reduced, and not started when a show is skipped.
   */
  extra?: boolean;
  /** Steps that run at the same time. The group lasts as long as its longest. */
  together?: Step[];
  /** Steps that run one after another, for a line inside `together`. */
  chain?: Step[];
  /** A different step for reduced motion. `null` leaves this one out. */
  calm?: Step | null;
}

/** True when the device asks for reduced motion. */
export function prefersCalm(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ------------------------------------------------------------------ the camera

const UP = new T.Vector3(0, 1, 0);

/**
 * The show's camera. The game says where home is (it may change with the
 * screen's shape); a show only ever moves the camera relative to home, so a
 * show written once works upright and sideways.
 */
export class CamRig {
  /** Distance from what it looks at, as a part of home's: below 1 is closer. */
  zoom = 1;
  /** Swing round what it looks at, in radians. */
  yaw = 0;
  /** Swing up over what it looks at, in radians. */
  lift = 0;
  /** How far the look has moved from home's look point to `focus`: 0 to 1. */
  aim = 0;
  readonly focus = new T.Vector3();

  private home = new T.Vector3(0, 2, 8);
  private look = new T.Vector3();
  private now = 0;
  private shakeAt = -9;
  private shakePower = 0;
  private at = new T.Vector3();
  private arm = new T.Vector3();
  private side = new T.Vector3();
  private pos = new T.Vector3();

  /** Where the camera rests between shows, and the point it looks at. */
  setHome(pos: T.Vector3, look: T.Vector3): void {
    this.home.copy(pos);
    this.look.copy(look);
  }

  /** A short shake that fades by itself. Nothing happens where the look has shake turned off. */
  shake(power = 1): void {
    if (!LOOK.screenShake) return;
    this.shakeAt = this.now;
    this.shakePower = power;
  }

  tick(dt: number): void {
    this.now += dt;
  }

  /** Back home at once, shake and all. */
  reset(): void {
    this.zoom = 1;
    this.yaw = this.lift = this.aim = 0;
    this.shakePower = 0;
  }

  get atHome(): boolean {
    return this.zoom === 1 && this.yaw === 0 && this.lift === 0 && this.aim === 0;
  }

  /** The point the camera looks at this frame. */
  target(): T.Vector3 {
    return this.at.copy(this.look).lerp(this.focus, this.aim);
  }

  /** Where the camera stands this frame. */
  position(): T.Vector3 {
    const arm = this.arm.copy(this.home).sub(this.look);
    if (this.lift) {
      // Swing up around the level line across the view, but never under the ground or over the top.
      const flatLen = Math.hypot(arm.x, arm.z);
      const pitch = Math.atan2(arm.y, flatLen);
      const to = T.MathUtils.clamp(pitch + this.lift, Math.min(pitch, 0.03), Math.max(pitch, 1.4));
      if (flatLen > 1e-6) arm.applyAxisAngle(this.side.crossVectors(arm, UP).normalize(), to - pitch);
    }
    arm.applyAxisAngle(UP, this.yaw).multiplyScalar(this.zoom);
    const pos = this.pos.copy(this.target()).add(arm);
    const p = (this.now - this.shakeAt) / 0.28;
    if (p >= 0 && p < 1 && this.shakePower) {
      const k = 0.09 * this.shakePower * (1 - p);
      pos.x += Math.sin(this.now * 95) * k;
      pos.y += Math.cos(this.now * 71) * k;
    }
    return pos;
  }

  /** Put a camera where the rig says. Call every frame, after the director's tick. */
  apply(cam: T.Camera): void {
    cam.position.copy(this.position());
    cam.lookAt(this.target());
  }
}

// ------------------------------------------------------------------ the steps

type Pose = Partial<Pick<CamRig, 'zoom' | 'yaw' | 'lift' | 'aim'>>;

/** A camera move from wherever the rig is to `to(rig)`, eased. With `focus`, the look moves there too. */
function camMove(dur: number, to: (rig: CamRig) => Pose, focus?: T.Vector3): Step {
  let from: Required<Pose>;
  let goal: Required<Pose>;
  const lookFrom = new T.Vector3();
  let slide = false;
  return {
    dur,
    extra: true,
    start({ rig }) {
      slide = false;
      if (focus && rig.aim > 0) {
        // Already looking away from home: slide the look from where it is, so nothing jumps.
        lookFrom.copy(rig.target());
        rig.focus.copy(lookFrom);
        rig.aim = 1;
        slide = true;
      } else if (focus) {
        rig.focus.copy(focus);
      }
      from = { zoom: rig.zoom, yaw: rig.yaw, lift: rig.lift, aim: rig.aim };
      goal = { ...from, ...to(rig) };
    },
    frame(p, { rig }) {
      const k = ease(p);
      rig.zoom = from.zoom + (goal.zoom - from.zoom) * k;
      rig.yaw = from.yaw + (goal.yaw - from.yaw) * k;
      rig.lift = from.lift + (goal.lift - from.lift) * k;
      rig.aim = from.aim + (goal.aim - from.aim) * k;
      if (slide) rig.focus.copy(lookFrom).lerp(focus!, k);
    },
  };
}

/**
 * Push in: move closer over `dur` seconds, to `zoom` of the home distance.
 * With `focus`, the camera turns to that spot as it comes.
 */
export function pushIn(dur: number, zoom = 0.7, focus?: T.Vector3): Step {
  return camMove(dur, () => (focus ? { zoom, aim: 1 } : { zoom }), focus);
}

/** Swing round what the camera looks at by `yaw` radians, and up by `lift`, from where it is now. */
export function swing(dur: number, yaw: number, lift = 0): Step {
  return camMove(dur, (rig) => ({ yaw: rig.yaw + yaw, lift: rig.lift + lift }));
}

/** Pull back: everything eases home. */
export function pullBack(dur: number): Step {
  return camMove(dur, () => ({ zoom: 1, yaw: 0, lift: 0, aim: 0 }));
}

/** A camera shake. It takes no time in the line: the next step starts with it. */
export function shake(power = 1): Step {
  return { dur: 0, extra: true, start: ({ rig }) => rig.shake(power) };
}

/** Nothing happens for `dur` seconds. */
export function hold(dur: number): Step {
  return { dur };
}

/**
 * Something the game does over `dur` seconds: `frame` gets progress 0 to 1.
 * It is always taken to 1, even when the show is skipped, so write it to
 * land on the state the game should be left in.
 */
export function act(dur: number, frame: (p: number, c: Ctx) => void): Step {
  return { dur, frame };
}

/** Something the game does at once, such as starting a model's own move. Runs even when the show is skipped. */
export function cue(fn: (c: Ctx) => void): Step {
  return { dur: 0, start: fn };
}

/** Decoration fired at once: a burst of stars, confetti, dust. Left out on a skip and when motion is reduced. */
export function flourish(fn: (c: Ctx) => void): Step {
  return { dur: 0, extra: true, start: fn };
}

/** Steps that run at the same time. */
export function together(...steps: Step[]): Step {
  return { dur: 0, together: steps };
}

/** Steps one after another, as one line inside `together`. */
export function chain(...steps: Step[]): Step {
  return { dur: 0, chain: steps };
}

/**
 * One step for the full show and another for reduced motion (`null`: nothing).
 * The calm one is played even if it is decoration, such as a few slow sparkles in place of confetti.
 */
export function either(full: Step, calm: Step | null): Step {
  return { ...full, calm };
}

// ------------------------------------------------------------------ the timeline

interface Cue {
  step: Step;
  at: number;
  started: boolean;
  done: boolean;
}

/** Lay steps on a timeline from `at`. Returns when the last one ends. */
function layout(steps: Step[], at: number, calm: boolean, out: Cue[]): number {
  for (const listed of steps) {
    let step = listed;
    // A step picked for reduced motion is kept even if it is decoration: the game asked for it.
    const picked = calm && step.calm !== undefined;
    if (picked) {
      if (!listed.calm) continue;
      step = listed.calm;
    }
    if (step.together) {
      at = Math.max(at, ...step.together.map((s) => layout([s], at, calm, out)));
    } else if (step.chain) {
      at = layout(step.chain, at, calm, out);
    } else if (picked || !(calm && step.extra)) {
      out.push({ step, at, started: false, done: false });
      at += Math.max(0, step.dur);
    }
  }
  return at;
}

/** How long a show runs when nobody skips it, in seconds. A game's tests can hold this under SHOW_CAP_S. */
export function showLength(steps: Step[], calm = false): number {
  return layout(steps, 0, calm, []);
}

export interface DirectorOptions {
  /** The longest a show may last, in seconds. */
  cap?: number;
  /** Whether to play the calmer version; asked at the start of every show. */
  calm?: () => boolean;
  /**
   * A tap this soon after the show starts is not a skip, in seconds: the
   * second half of a double tap on the answer should not throw the show away.
   */
  skipAfter?: number;
}

/** Plays one show at a time on a camera rig. Tick it every frame. */
export class Director {
  readonly rig: CamRig;
  private cap: number;
  private calmNow: () => boolean;
  private skipAfter: number;
  private run: { cues: Cue[]; ctx: Ctx; t: number; total: number; settle: (how: Ending) => void; guard: ReturnType<typeof setTimeout> } | null = null;

  constructor(rig: CamRig, opts: DirectorOptions = {}) {
    this.rig = rig;
    this.cap = opts.cap ?? SHOW_CAP_S;
    this.calmNow = opts.calm ?? prefersCalm;
    this.skipAfter = opts.skipAfter ?? 0.3;
  }

  get playing(): boolean {
    return !!this.run;
  }

  /**
   * Play a show. The promise settles when it is over, however it ended; it
   * never rejects and never takes longer than the cap, even if frames stop
   * coming (a hidden tab, a lost 3D context).
   */
  play(steps: Step[]): Promise<Ending> {
    this.finish('closed');
    const calm = this.calmNow();
    const cues: Cue[] = [];
    const total = layout(steps, 0, calm, cues);
    if (import.meta.env?.DEV && total > this.cap + 1e-6) {
      console.warn(`This show is ${total.toFixed(2)} s long and will be cut at ${this.cap} s.`);
    }
    return new Promise<Ending>((settle) => {
      // Frames drive the show. The clock is only the backstop for when they stop or come very slowly.
      const guard = setTimeout(() => this.finish('capped'), (this.cap + 0.3) * 1000);
      this.run = { cues, ctx: { rig: this.rig, calm }, t: 0, total, settle, guard };
      this.tick(0);
    });
  }

  /** Move the show on by `dt` seconds. Call every frame, then `rig.apply(camera)`. */
  tick(dt: number): void {
    this.rig.tick(dt);
    const run = this.run;
    if (!run) return;
    run.t += dt;
    if (run.total > this.cap && run.t >= this.cap) return this.finish('capped');
    for (const c of run.cues) {
      if (c.done || run.t < c.at) continue;
      // A step may skip or close the show from inside: then there is nothing left to do here.
      if (this.run !== run) return;
      if (!c.started) {
        c.started = true;
        c.step.start?.(run.ctx);
      }
      const p = c.step.dur > 0 ? clamp01((run.t - c.at) / c.step.dur) : 1;
      c.step.frame?.(p, run.ctx);
      if (p >= 1) {
        c.done = true;
        c.step.end?.(run.ctx);
      }
    }
    if (this.run === run && run.t >= run.total) this.finish('played');
  }

  /** Skip the show, as a tap does. Returns whether a show was skipped. */
  skip(): boolean {
    if (!this.run || this.run.t < this.skipAfter) return false;
    this.finish('skipped');
    return true;
  }

  /** The scene is going away: end the show now. */
  close(): void {
    this.finish('closed');
  }

  private finish(how: Ending): void {
    const run = this.run;
    if (!run) return;
    this.run = null;
    clearTimeout(run.guard);
    for (const c of run.cues) {
      if (c.done) continue;
      // Decoration that has not begun is dropped; everything else lands on its end.
      if (!c.started && c.step.extra) continue;
      if (!c.started) c.step.start?.(run.ctx);
      c.step.frame?.(1, run.ctx);
      c.step.end?.(run.ctx);
      c.done = true;
    }
    this.rig.reset();
    run.settle(how);
  }
}

/**
 * Let a tap or a key skip the show. Taps count anywhere on `el` (the scene);
 * Escape, Enter and Space count unless a button or a field has the key.
 * Returns the function that stops listening.
 */
export function skipOnTap(el: HTMLElement, director: Director): () => void {
  const tap = () => void director.skip();
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' && e.key !== 'Enter' && e.key !== ' ') return;
    const on = e.target as Element | null;
    if (e.key !== 'Escape' && on?.closest?.('button, a, input, textarea, select')) return;
    if (director.skip()) e.preventDefault();
  };
  const doc = el.ownerDocument;
  el.addEventListener('pointerup', tap);
  doc.addEventListener('keydown', key);
  return () => {
    el.removeEventListener('pointerup', tap);
    doc.removeEventListener('keydown', key);
  };
}
