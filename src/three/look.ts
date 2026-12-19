// The look and feel chosen on the cartoon-robot preview: one place for the
// numbers the 3D scenes read, and the small bits of math they share.

export const LOOK = {
  /** Ink outlines around the robots: 'none' or 'ink'. */
  outline: 'none' as 'none' | 'ink',
  /** Outline width in pixels on a view 750 pixels wide. */
  outlinePxPer750: 0,
  /** 'toon' shades in three flat steps, 'flat' in one. */
  shading: 'toon' as 'toon' | 'flat',
  /** How springy squash, stretch and spring-backs are: 0 none, 100 full. */
  bouncePct: 50,
  /** Speed of every move: 1 is normal, 2 twice as fast. */
  paceX: 1,
  /** How long the whole scene holds still when a hit lands, in milliseconds. */
  hitPauseMs: 90,
  screenShake: true,
  hitFlash: true,
  starBursts: true,
};

export const bounce = () => LOOK.bouncePct / 100;

/** Seconds from the start of a bump until the foe touches Bip: 0.22 wind-up and 0.15 lunge. */
export const BUMP_AT = 0.37;
/** The same wait in real milliseconds, for the heart that pops when the bump lands. */
export const bumpLagMs = () => (BUMP_AT / LOOK.paceX) * 1000;

export const clamp01 = (p: number) => Math.min(1, Math.max(0, p));
export const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
/** Fast start, soft landing. */
export const out3 = (p: number) => 1 - (1 - p) ** 3;
/** Overshoots a little, then settles on 1. */
export const backOut = (p: number) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;
/** Part of an action's progress: 0 before `a`, 1 after `b`. */
export const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

/**
 * A spring from 0 to 1. With no bounce it only eases in; with bounce it
 * swings past 1 and settles.
 */
export function spring(p: number, b = bounce()): number {
  const q = clamp01(p);
  return 1 - (1 - q) ** 3 * Math.cos(q * Math.PI * 2.2 * b);
}

/** Squash by `k` (negative stretches): shorter and wider, scaled by the bounce setting. */
export function squash(k: number, b = bounce()): { wide: number; tall: number } {
  return { wide: 1 + 0.8 * k * b, tall: 1 - k * b };
}

/**
 * The scene's own clock. Models, effects and waits all read it, so a hit pause
 * freezes every one of them together, and the pace setting speeds all of them.
 */
export class SceneClock {
  /** Scene time in seconds. */
  t = 0;
  private hold = 0;
  private pace: number;
  constructor(pace = LOOK.paceX) {
    this.pace = pace;
  }

  /** Hold the scene still for `ms` of real time. */
  pause(ms: number): void {
    this.hold = Math.max(this.hold, ms / 1000);
  }

  /** Move on by `dt` real seconds. Returns the scene time. */
  tick(dt: number): number {
    const held = Math.min(this.hold, dt);
    this.hold -= held;
    this.t += (dt - held) * this.pace;
    return this.t;
  }
}
