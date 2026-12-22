// What Lava river's picture is told. The screen (LavaShell) decides what happens and
// when; a view only draws it. RiverFlat draws it flat, and a 3D view takes the same props.
import type { ReactNode } from 'react';
import type { Mood } from '../components/Bip';

/**
 * What Bip is doing. Every act but `stand` moves on by itself after ACT_MS, and the
 * screen says when: a view fits its animation inside that time and reports nothing back.
 * - `stand`: still, at spot `at`.
 * - `run`: on foot to `at` (in from the left to the near bank, or on to the volcano).
 * - `hop`, `super`: through the air to `at`, from the spot before it.
 * - `sink`: on the wrong rock at `at`, which wobbles and goes down with him.
 * - `under`: out of sight at `at`: the splash and the bubbles.
 * - `back`: popping out with a puff of steam and landing at `at`, his last rock or the near bank.
 */
export type Act = 'stand' | 'run' | 'hop' | 'super' | 'sink' | 'under' | 'back';

/** Milliseconds each act takes. A whole fall (hop, sink, under, back) is about 2 seconds. */
export const ACT_MS: Record<Exclude<Act, 'stand'>, number> = { run: 700, hop: 480, super: 800, sink: 560, under: 420, back: 560 };

/** The spot off the left edge, where Bip waits before he runs in. */
export const OFF = -1;
/** The far bank: one spot past the last rock. */
export const farBank = (rocks: number): number => rocks + 1;
/** The foot of the volcano, on the far bank of the last river. */
export const volcanoFoot = (rocks: number): number => rocks + 2;

export interface Rock {
  /** The letter on it, or null while it still needs one. */
  letter: string | null;
  /** `hidden` is under the lava, `next` is up and waiting for a letter, `up` is crossed, `sinking` has the wrong letter. */
  state: 'hidden' | 'next' | 'up' | 'sinking';
  /** Its letter is being read out now. */
  lit: boolean;
}

export interface Choice {
  id: string;
  letter: string;
  /** `out` is the rock Bip is falling with; `faded` is a wrong letter that stays gone. */
  state: 'ready' | 'out' | 'faded';
  /** The help: this is the right one. */
  glow: boolean;
}

export interface RiverViewProps {
  /** Rivers crossed so far: a change of river starts a new picture. */
  river: number;
  /** This river's rocks from the near bank to the far one, one per letter. */
  rocks: Rock[];
  /** Where Bip is, or is on his way to: OFF, 0 (near bank), 1 to rocks.length, farBank or volcanoFoot. */
  at: number;
  act: Act;
  mood: Mood;
  /** The letters to choose from; empty once the word is spelled. Each must be a real button that calls `onPick`. */
  choices: Choice[];
  onPick: (id: string) => void;
  /** The speaker button, for the view to place where it covers nothing. */
  speaker: ReactNode;
  /** The volcano's size, 0 to 1: it grows with each river crossed. */
  volcano: number;
  /** The round is won and Bip is at the volcano: it puffs confetti. */
  won: boolean;
}
