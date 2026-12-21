// Fossil dig's rules, kept apart from the pictures so they can be tested.
// The learning engine still picks every question; a dig only turns each right
// answer into bones for a skeleton in the wall, and a finished skeleton goes
// to the museum.

/** Bones in every skeleton, tail first and skull last. */
export const BONES = 10;

export interface Fossil {
  id: string;
  name: string;
  /** What Bip says about it in the museum, after its name. */
  fact: string;
}

/** The museum's eight skeletons, in shelf order. */
export const FOSSILS: Fossil[] = [
  { id: 'trex', name: 'T. rex', fact: 'It had big teeth and tiny arms.' },
  { id: 'triceratops', name: 'Triceratops', fact: 'It had three horns.' },
  { id: 'stegosaurus', name: 'Stegosaurus', fact: 'It had big plates on its back.' },
  { id: 'brachiosaurus', name: 'Brachiosaurus', fact: 'It had a very long neck.' },
  { id: 'ankylosaurus', name: 'Ankylosaurus', fact: 'It had a club on its tail.' },
  { id: 'spinosaurus', name: 'Spinosaurus', fact: 'It had a big sail on its back.' },
  { id: 'parasaurolophus', name: 'Parasaurolophus', fact: 'It had a long crest on its head.' },
  { id: 'pteranodon', name: 'Pteranodon', fact: 'It flew on big wings.' },
];

export const fossilById = (id: string) => FOSSILS.find((f) => f.id === id);

export interface DigRecord {
  /** Digs finished. */
  wins: number;
  /** Times each skeleton was dug up, by id. Found once is bones, twice or more is gold. */
  found: Record<string, number>;
  /** The skeleton of the last dig, so the next one is another. */
  last?: string;
}

export const emptyDig = (): DigRecord => ({ wins: 0, found: {} });

export interface DigState {
  /** Bones on the wall, 0 to BONES. */
  bones: number;
  won: boolean;
}

export const startDig = (): DigState => ({ bones: 0, won: false });

/**
 * A right answer sends bones to the wall. `asked` is the questions answered so
 * far, this one included, and `left` the questions still waiting in the round.
 * The wall holds BONES x asked / (asked + left), rounded down, so the last
 * question always makes 10 and no earlier one can. A question that comes back
 * after a miss grows `left` again, but bones already on the wall stay.
 */
export function digHit(s: DigState, asked: number, left: number): DigState {
  if (s.won) return s;
  if (left <= 0) return { bones: BONES, won: true };
  return { bones: Math.max(s.bones, Math.floor((BONES * asked) / (asked + left))), won: false };
}

/** A skeleton found twice or more is gold. */
export const isGold = (rec: Pick<DigRecord, 'found'>, id: string): boolean => (rec.found[id] ?? 0) >= 2;

/**
 * Which skeleton to dig: one not found yet, at random; once all are found, one
 * not yet gold; then any but last time's.
 */
export function pickFossil(rec: DigRecord, rand: () => number = Math.random): Fossil {
  const from = (list: Fossil[]) => list[Math.floor(rand() * list.length)];
  const unfound = FOSSILS.filter((f) => !rec.found[f.id]);
  if (unfound.length) return from(unfound);
  const notGold = FOSSILS.filter((f) => !isGold(rec, f.id));
  if (notGold.length) return from(notGold);
  const others = FOSSILS.filter((f) => f.id !== rec.last);
  return from(others.length ? others : FOSSILS);
}

/** A finished dig of skeleton `id`. */
export function recordDig(rec: DigRecord, id: string): DigRecord {
  return { wins: rec.wins + 1, found: { ...rec.found, [id]: (rec.found[id] ?? 0) + 1 }, last: id };
}

const count = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/** Read a saved record, dropping anything that is not a count of a known skeleton. */
export function loadDig(raw: unknown): DigRecord {
  if (!raw || typeof raw !== 'object') return emptyDig();
  const r = raw as { wins?: unknown; found?: unknown; last?: unknown };
  const found: Record<string, number> = {};
  if (r.found && typeof r.found === 'object') {
    for (const f of FOSSILS) {
      const n = count((r.found as Record<string, unknown>)[f.id]);
      if (n) found[f.id] = n;
    }
  }
  const last = typeof r.last === 'string' && fossilById(r.last) ? { last: r.last } : {};
  return { wins: count(r.wins), found, ...last };
}

/** How the sand feels, as the captain tuned it on the plan's preview. */
export const DIG_FEEL = {
  /** The brush's width in px. */
  brushPx: 64,
  /** The share of a tile brushed clear at which it opens. */
  clearAt: 0.55,
  /** Seconds with no brushing until Bip blows the sand away; a hand shows how at half. */
  helpAfterS: 10,
};
