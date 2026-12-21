// Adaptive model: Leitner boxes counted in sessions, not days.
// See the build plan, "Adaptive model".

export type CardKind = 'sound' | 'read' | 'spell';

export interface Card {
  id: string; // e.g. "sound:s", "read:sat" or "spell:sat"
  kind: CardKind;
  target: string; // the sound or word
  box: number; // 0..5
  dueSession: number; // session number when it is next due
  seen: boolean;
  right: number; // answered with no help
  helped: number; // needed a hint or the answer
  rightRound?: number; // session of the last first-tap right answer, however slow
}

/** How an answer went. */
export type Outcome = 'clean' | 'hint' | 'shown';

/** Sessions until a card in each box comes back. Box 0 (missed) comes back next session; box 1 skips one session so a right answer is not asked straight away. */
export const BOX_INTERVAL = [0, 2, 2, 4, 8, 15] as const;
export const MAX_BOX = 5;
/** A right answer slower than this counts as needing a hint. */
export const SLOW_MS = 8000;
/** Other questions asked before a missed card comes back in the same round. */
export const RETURN_GAP = 2;

export function newCard(kind: CardKind, target: string): Card {
  return { id: `${kind}:${target}`, kind, target, box: 0, dueSession: 0, seen: false, right: 0, helped: 0 };
}

/**
 * Turn a raw answer into an outcome: how many wrong taps came first, and how long it took.
 * A slow right answer is a hint unless `slowIsHint` is false: Blend it, where picking the right
 * written word first is reading it, however long the child looked.
 */
export function classify(wrongTaps: number, ms: number, slowIsHint = true): Outcome {
  if (wrongTaps >= 2) return 'shown';
  if (wrongTaps === 1 || (slowIsHint && ms > SLOW_MS)) return 'hint';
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

/** The fewest new words in a round, and how many words waiting after a miss hold them there. */
export const MIN_NEW_WORDS = 2;
export const MAX_WEAK_WORDS = 3;

/** How many new words to introduce, by the same scores as new sounds. */
export function newWordsAllowed(lastAccuracy: number | null, missedWords = 0): number {
  if (lastAccuracy === null || lastAccuracy < 0.7 || missedWords >= MAX_WEAK_WORDS) return MIN_NEW_WORDS;
  if (lastAccuracy < 0.85) return 3;
  if (lastAccuracy < 0.95) return 4;
  return 5;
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
  /** How many times it has come back this round after a miss. 0 is its planned question, not asked yet. */
  step: number;
}

/**
 * What a planned question's card is to its round: a review card, a word new
 * this round, or a sound the child met this round on the Meet the sound screen.
 */
export type Planned = 'review' | 'new' | 'met';

/**
 * The queue with one planned, not yet asked question at `from` or later taken
 * out, so another question can join a round that is full: the last review card
 * goes first, and only then the last new word. A sound met this round never
 * gives up its place: left unasked, it is not seen, so the next round would
 * meet it again as a new sound. Null when no question there can go. The card
 * taken out is not scored, so it stays due.
 */
export function giveUpPlace(queue: QueueItem[], from: number, planned: (cardId: string) => Planned): QueueItem[] | null {
  const last = (kind: Planned) => queue.findLastIndex((q, i) => i >= from && q.step === 0 && planned(q.cardId) === kind);
  const i = last('review') >= 0 ? last('review') : last('new');
  return i < 0 ? null : queue.filter((_, k) => k !== i);
}

/**
 * A card answered with one or more wrong taps comes back after RETURN_GAP other
 * questions, or after 1 when only 1 more fits, and never straight after itself.
 * `queue` is what waits after the card just asked; `room` is how many more
 * questions the round may ask. A full round makes room with giveUpPlace after
 * the card's new place. With no question to put between, or no place to give
 * up, it is not asked again this round.
 */
export function returnMissed(
  queue: QueueItem[],
  item: QueueItem,
  room: number,
  planned: (cardId: string) => Planned,
): QueueItem[] {
  const at = Math.min(RETURN_GAP, room - 1, queue.length);
  if (at < 1) return queue;
  const q = queue.length < room ? [...queue] : giveUpPlace(queue, at, planned);
  if (!q) return queue;
  q.splice(at, 0, { cardId: item.cardId, step: item.step + 1 });
  return q;
}

/**
 * Build a session's question order: up to `size` different cards, each asked
 * once (new cards, then due review, then current material), shuffled. A card
 * comes back in the session only when it is missed (returnMissed).
 * `rand` is injectable for tests.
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
  // Due cards, weakest box first (shuffled within a box). In a box sounds go before words: weak
  // sounds hold back the next new ones, so many new words must not crowd out their review.
  const due = shuffle(cards.filter((c) => isDue(c, session))).sort(
    (a, b) => a.box - b.box || Number(b.kind === 'sound') - Number(a.kind === 'sound'),
  );
  const notDue = shuffle(cards.filter((c) => c.seen && !isDue(c, session) && c.box < MAX_BOX && c.rightRound !== session - 1));
  const fresh = newIds.map((id) => cards.find((c) => c.id === id)).filter((c): c is Card => !!c);

  const picked: Card[] = [];
  const add = (c: Card) => {
    if (picked.length < size && !picked.includes(c)) picked.push(c);
  };
  fresh.forEach(add);
  due.slice(0, Math.ceil(size * 0.6)).forEach(add);
  notDue.forEach(add);
  due.forEach(add);

  return shuffle(picked).map((c) => ({ cardId: c.id, step: 0 }));
}
