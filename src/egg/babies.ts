// Egg hatch's babies: which one an egg brings, and how the saved book is read back.
// No React, so the tests can hatch whole rounds.
import type { Random } from '../choices';

export const KINDS = [
  { id: 'trex', name: 'T. rex' },
  { id: 'longneck', name: 'long-neck' },
  { id: 'triceratops', name: 'triceratops' },
  { id: 'stegosaurus', name: 'stegosaurus' },
  { id: 'raptor', name: 'raptor' },
  { id: 'ankylosaurus', name: 'ankylosaurus' },
  { id: 'pterodactyl', name: 'pterodactyl' },
  { id: 'duckbill', name: 'duck-bill' },
] as const;

export const COLORS = ['teal', 'yellow', 'purple'] as const;

export type Kind = (typeof KINDS)[number]['id'];
export type BabyColor = (typeof COLORS)[number];

/** A baby's three shades, shared by its flat drawing and its 3D model. */
export interface BabyPalette {
  main: string;
  light: string;
  dark: string;
}

export const BABY_PALETTES: Record<BabyColor, BabyPalette> = {
  teal: { main: '#2bb5b5', light: '#aeece6', dark: '#1a7f80' },
  yellow: { main: '#ffc94d', light: '#fff0b8', dark: '#d9962a' },
  purple: { main: '#9775fa', light: '#dcd0ff', dark: '#6741d9' },
};

/** A baby's id is its kind and color: "trex-teal". */
export const BABY_IDS: string[] = KINDS.flatMap((k) => COLORS.map((c) => `${k.id}-${c}`));

/** Hatched babies by id. Insertion order is the order they were first found, newest last. */
export type Babies = Record<string, number>;

/** The first three eggs ever hatch these, in this order. */
export const STARTERS = ['trex-teal', 'triceratops-yellow', 'longneck-purple'];

/** The meadow shows this many of the newest babies. */
export const MEADOW = 12;

export function parseBaby(id: string): { kind: Kind; color: BabyColor } {
  const [kind, color] = id.split('-');
  return { kind: kind as Kind, color: color as BabyColor };
}

export const kindName = (id: string): string => KINDS.find((k) => k.id === parseBaby(id).kind)?.name ?? '';

/** Saved babies read back: only real ids with a count of at least 1, kept in their saved order. */
export function loadBabies(raw: unknown): Babies {
  const out: Babies = {};
  if (raw && typeof raw === 'object') {
    for (const [id, n] of Object.entries(raw)) {
      if (BABY_IDS.includes(id) && typeof n === 'number' && Number.isFinite(n) && n >= 1) out[id] = Math.floor(n);
    }
  }
  return out;
}

export const totalHatched = (babies: Babies): number => Object.values(babies).reduce((a, b) => a + b, 0);

export const foundCount = (babies: Babies): number => Object.keys(babies).length;

/** The newest found babies, newest first. */
export const newestFound = (babies: Babies, n: number = MEADOW): string[] => Object.keys(babies).reverse().slice(0, n);

const pick = <T>(xs: T[], random: Random): T => xs[Math.min(xs.length - 1, Math.floor(random() * xs.length))];

export interface Hatch {
  id: string;
  /** Not found before this egg. */
  isNew: boolean;
  babies: Babies;
}

/**
 * The baby an egg brings. A new baby comes only from the golden egg, which brings one not
 * found yet (any, once the book is full). An ordinary egg brings one already found, the
 * first three ever the starters.
 */
export function hatchBaby(babies: Babies, golden: boolean, random: Random = Math.random): Hatch {
  const unfound = BABY_IDS.filter((id) => !babies[id]);
  const found = BABY_IDS.filter((id) => babies[id]);
  let id: string;
  if (golden) id = pick(unfound.length ? unfound : BABY_IDS, random);
  else {
    const total = totalHatched(babies);
    id = total < STARTERS.length ? STARTERS[total] : pick(found.length ? found : BABY_IDS, random);
  }
  return { id, isNew: !babies[id], babies: { ...babies, [id]: (babies[id] ?? 0) + 1 } };
}
