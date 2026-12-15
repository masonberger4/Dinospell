// Adaptive model: Leitner boxes counted in sessions, not days.
// See the build plan, "Adaptive model".

export type CardKind = 'sound' | 'read';

export interface Card {
  id: string; // e.g. "sound:s" or "read:sat"
  kind: CardKind;
  target: string; // the sound or word
  box: number; // 0..5
  dueSession: number; // session number when it is next due
  seen: boolean;
  right: number; // answered with no help
  helped: number; // needed a hint or the answer
}

/** How an answer went. */
export type Outcome = 'clean' | 'hint' | 'shown';

/** Sessions until a card in each box comes back. Box 0 is re-asked in the same session. */
export const BOX_INTERVAL = [0, 1, 2, 4, 8, 15] as const;
export const MAX_BOX = 5;
/** A right answer slower than this counts as needing a hint. */
export const SLOW_MS = 8000;
/**
 * In-session gaps (number of other questions) before a missed card is asked again.
 * A miss climbs the whole ladder (back after 1, 2, 3, then 4 others); a hint starts
 * on the second rung. Any slip on the way starts the climb again.
 */
export const REQUEUE_GAPS = [1, 2, 3, 4] as const;

export function newCard(kind: CardKind, target: string): Card {
  return { id: `${kind}:${target}`, kind, target, box: 0, dueSession: 0, seen: false, right: 0, helped: 0 };
}

/** Turn a raw answer into an outcome: how many wrong taps came first, and how long it took. */
export function classify(wrongTaps: number, ms: number): Outcome {
  if (wrongTaps >= 2) return 'shown';
  if (wrongTaps === 1 || ms > SLOW_MS) return 'hint';
  return 'clean';
}

/** Move a card after an answer given in session `session`. */
export function applyOutcome(card: Card, outcome: Outcome, session: number): Card {
  let box = card.box;
  if (outcome === 'clean') box = Math.min(MAX_BOX, box + 1);
  else if (outcome === 'shown') box = 0;
  // 'hint' keeps the box
  const interval = box === 0 ? 1 : BOX_INTERVAL[box];
  return {
    ...card,
    box,
    seen: true,
    dueSession: session + interval,
    right: card.right + (outcome === 'clean' ? 1 : 0),
    helped: card.helped + (outcome === 'clean' ? 0 : 1),
  };
}

export function isDue(card: Card, session: number): boolean {
  return card.seen && card.dueSession <= session;
}

/** How many new sounds to introduce, given last session's share answered with no help. */
export function newSoundsAllowed(lastAccuracy: number | null): number {
  if (lastAccuracy === null) return 3; // first session: s, a, t gives enough variety
  if (lastAccuracy < 0.7) return 0;
  if (lastAccuracy < 0.85) return 1;
  if (lastAccuracy < 0.95) return 2;
  return 3;
}

/** Weakest first: lowest box, then most help needed. */
export function weakest(cards: Card[], n: number): Card[] {
  return cards
    .filter((c) => c.seen)
    .sort((a, b) => a.box - b.box || b.helped - a.helped)
    .slice(0, n);
}

export interface QueueItem {
  cardId: string;
  /** How many times it has been re-asked this session after a miss. */
  step: number;
}

/**
 * Re-insert a card into the remaining queue after an answer (expanding retrieval).
 * A miss ('shown') comes back after 1 other question, then 2, 3 and 4: four more goes.
 * A hint comes back after 2, then 3 and 4. A slip on any repeat starts the climb again.
 * A clean first answer is not asked again this session. With no other questions
 * left, the climb stops, so a card is never asked twice in a row for nothing.
 */
export function requeue(queue: QueueItem[], item: QueueItem, outcome: Outcome): QueueItem[] {
  const q =
    outcome === 'clean' && item.step === 0
      ? queue.filter((i) => !(i.cardId === item.cardId && i.step === 0))
      : [...queue];
  let rung: number | null = null; // index into REQUEUE_GAPS
  if (outcome === 'shown') rung = 0;
  else if (outcome === 'hint') rung = 1;
  else if (item.step > 0 && item.step < REQUEUE_GAPS.length) rung = item.step;
  if (rung === null) return q;
  // Nothing left to space it with: one more try after a miss, otherwise stop.
  if (q.length === 0 && rung > 0) return q;
  q.splice(Math.min(REQUEUE_GAPS[rung], q.length), 0, { cardId: item.cardId, step: rung + 1 });
  return q;
}

/**
 * Build a session's question order: due review first, then current material,
 * then new cards, shuffled within each group. `rand` is injectable for tests.
 */
export function buildQueue(
  cards: Card[],
  session: number,
  newIds: string[],
  size: number,
  rand: () => number = Math.random,
): QueueItem[] {
  const shuffle = <T>(xs: T[]) => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // Due cards, weakest box first (shuffled within a box).
  const due = shuffle(cards.filter((c) => isDue(c, session))).sort((a, b) => a.box - b.box);
  const notDue = shuffle(cards.filter((c) => c.seen && !isDue(c, session) && c.box < MAX_BOX));
  const fresh = newIds.map((id) => cards.find((c) => c.id === id)).filter((c): c is Card => !!c);

  const picked: Card[] = [];
  const add = (c: Card) => {
    if (picked.length < size && !picked.includes(c)) picked.push(c);
  };
  // New cards are asked twice so they get practice on the day they are met.
  fresh.forEach(add);
  due.slice(0, Math.ceil(size * 0.6)).forEach(add);
  notDue.forEach(add);
  due.forEach(add);

  const order = shuffle(picked);
  const out: QueueItem[] = order.map((c) => ({ cardId: c.id, step: 0 }));
  // Second practice of each new card, and of each card missed last time (box 0),
  // placed later in the session. A clean first answer drops the second go.
  const twice = [...fresh, ...picked.filter((c) => c.box === 0 && c.seen)];
  for (const c of twice) out.push({ cardId: c.id, step: 0 });
  // Never ask the same card twice in a row.
  for (let i = 1; i < out.length; i++) {
    if (out[i].cardId === out[i - 1].cardId) {
      const j = out.findIndex((x, k) => k > i && x.cardId !== out[i].cardId);
      if (j > 0) [out[i], out[j]] = [out[j], out[i]];
    }
  }
  return out;
}
