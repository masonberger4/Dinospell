// Volcano run's rules, kept apart from the pictures so they can be tested.
// Each question is one lava stream. A right tap crosses it; nothing ever takes
// a stream back, so a run is exactly as long as the round.

export interface VolcanoState {
  /** Streams crossed so far. */
  crossed: number;
  /** The last stream is crossed: Bip is at the volcano. */
  won: boolean;
}

export const startVolcano = (): VolcanoState => ({ crossed: 0, won: false });

/**
 * A stream is crossed. `left` is the questions still to ask after this one;
 * the run is won when there are none. Super jumps belong to the power meter, not here.
 */
export function volcanoCross(s: VolcanoState, left: number): VolcanoState {
  if (s.won) return s;
  return { crossed: s.crossed + 1, won: left <= 0 };
}

/** How big the volcano ahead is, 0 to 1: stones crossed over crossed plus questions left. */
export function volcanoSize(crossed: number, left: number): number {
  return crossed + left > 0 ? crossed / (crossed + left) : 0;
}

export interface Treasure {
  /** Also its sticker id. */
  id: string;
  name: string;
}

/** The prizes of a finished run, in the order they are found. Never sold in the shop. */
export const TREASURES: Treasure[] = [
  { id: 'smiley volcano', name: 'smiley volcano' },
  { id: 'fire gem', name: 'fire gem' },
  { id: 'lava rock buddy', name: 'lava rock buddy' },
  { id: 'flame boots', name: 'flame boots' },
  { id: 'golden footprint', name: 'golden footprint' },
];

export interface VolcanoRecord {
  /** Runs finished. */
  runs: number;
  /** Ids of the treasures found, each once, in the order found. */
  found: string[];
}

export const emptyVolcano = (): VolcanoRecord => ({ runs: 0, found: [] });

/** Saved volcano record, kept only as far as it makes sense (a hand-edited backup, say). */
export function loadVolcano(raw: unknown): VolcanoRecord {
  const r = raw as Partial<VolcanoRecord> | null;
  const runs = typeof r?.runs === 'number' && r.runs >= 0 ? Math.floor(r.runs) : 0;
  const found = Array.isArray(r?.found) ? r.found.filter((id) => TREASURES.some((t) => t.id === id)) : [];
  return { runs, found: [...new Set(found)] };
}

/** The next treasure not found yet; once all five are found, any one of them. */
export function nextTreasure(found: string[], rand: () => number = Math.random): Treasure {
  const missing = TREASURES.find((t) => !found.includes(t.id));
  return missing ?? TREASURES[Math.floor(rand() * TREASURES.length)];
}

/** A finished run that gave `treasure`. */
export function recordVolcano(r: VolcanoRecord, treasure: Treasure): VolcanoRecord {
  return { runs: r.runs + 1, found: r.found.includes(treasure.id) ? r.found : [...r.found, treasure.id] };
}
