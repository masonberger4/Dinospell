// The level check: a short battle a grown-up starts, which finds the newest stage a child
// already knows and marks everything up to it as known. It takes big jumps (halving the
// stages left each time), then asks the edge again, since one tap in three is right by luck.
import { ALL_SOUNDS, STAGES } from '../content';
import { shuffle, type Random } from '../choices';
import { BOX_INTERVAL, newCard, type Card, type CardKind } from './scheduler';
import type { Progress } from './session';

/** The most questions one check asks. */
export const CHECK_MAX = 25;
/** The stage a first check opens on, however many stages there are: a gentle start for a child who knows little. */
const FIRST = 5;
/** Questions on one stage, before a tie-break for a single miss. */
const PROBE = 3;
/** This many misses on a stage and it is not known. */
const MISSES_OUT = 2;
/** The box known cards start in: they come back for a light review every few rounds. */
export const KNOWN_BOX = 3;
/** Known cards falling due per round, so they do not all come back at once. */
const DUE_PER_ROUND = 4;

export interface Check {
  /** Every stage up to here was met before the check, sounds and words: it is not asked. */
  floor: number;
  /** The newest stage taken as known so far, and the newest that may still be. */
  lo: number;
  hi: number;
  /** The stage being asked, whether this is the second look at the edge, and its misses. */
  stage: number;
  confirming: boolean;
  misses: number;
  /** Second looks failed in a row: each one drops further, so a child who guessed upward is brought down within the question limit. */
  drops: number;
  tieBreak: boolean;
  /** The question on screen, or null once the check is over; `lo` is then the result. */
  current: Card | null;
  queue: Card[];
  asked: number;
  used: string[];
  right: string[];
  missed: string[];
}

/** What a finished check leaves in the saved progress, for the grown-ups page and Undo. */
export interface CheckRecord {
  date: string;
  /** The newest stage known, 0 for none. */
  stage: number;
  questions: number;
  right: number;
  /** Each card the check changed: how it left it, and how it was before (null: not met). */
  marked: Record<string, { due: number; before: Card | null }>;
}

const LAST = STAGES[STAGES.length - 1].n;
const stage = (n: number) => STAGES.find((s) => s.n === n)!;

/** The last stage of the unbroken run from stage 1 with every sound and word met. */
export function metThrough(cards: Record<string, Card>): number {
  let n = 0;
  for (const s of STAGES) {
    if (!s.sounds.every((x) => cards[`sound:${x.letter}`]?.seen) || !s.words.every((w) => cards[`read:${w}`]?.seen)) break;
    n = s.n;
  }
  return n;
}

/** The letters a question of stage `n` may show: every sound up to it. */
export const lettersThrough = (n: number): string[] =>
  ALL_SOUNDS.filter((s) => STAGES.some((st) => st.n <= n && st.sounds.includes(s))).map((s) => s.letter);

function draw(kind: CardKind, targets: string[], used: string[], n: number, random: Random): Card[] {
  const fresh = targets.filter((t) => !used.includes(`${kind}:${t}`));
  return shuffle(fresh, random).slice(0, n).map((t) => newCard(kind, t));
}

/** Put a stage's questions up: 2 sounds and 1 word, or 3 words for a stage with no sounds of its own. */
function probe(c: Check, n: number, confirming: boolean, random: Random): Check {
  const s = stage(n);
  const sounds = draw('sound', s.sounds.map((x) => x.letter), c.used, PROBE - 1, random);
  const words = draw('read', s.words, c.used, PROBE - sounds.length, random);
  const [current, ...queue] = [...sounds, ...words];
  return { ...c, stage: n, confirming, misses: 0, tieBreak: false, current, queue };
}

/** The next stage to ask, or the end. */
function next(c: Check, random: Random): Check {
  if (!c.confirming && c.lo < c.hi) {
    const middle = Math.floor((c.lo + c.hi + 1) / 2);
    return probe(c, c.asked === 0 && c.lo < FIRST ? Math.min(FIRST, middle) : middle, false, random);
  }
  const settled = c.confirming && c.lo === c.stage;
  if (settled || c.lo === c.floor || c.asked + PROBE + 1 > CHECK_MAX) return { ...c, current: null, queue: [] };
  return probe(c, c.lo, true, random);
}

/** Begin a check, or null when every stage was met already. */
export function startCheck(cards: Record<string, Card>, random: Random = Math.random): Check | null {
  const floor = metThrough(cards);
  if (floor >= LAST) return null;
  return next(
    { floor, lo: floor, hi: LAST, stage: 0, confirming: false, misses: 0, drops: 0, tieBreak: false, current: null, queue: [], asked: 0, used: [], right: [], missed: [] },
    random,
  );
}

/** Answer the question on screen. Only the first tap counts, and never how long it took. */
export function answerCheck(c: Check, wrongTaps: number, random: Random = Math.random): Check {
  if (!c.current) return c;
  const id = c.current.id;
  const ok = wrongTaps === 0;
  const now: Check = {
    ...c,
    asked: c.asked + 1,
    used: [...c.used, id],
    right: ok ? [...c.right, id] : c.right,
    missed: ok ? c.missed : [...c.missed, id],
    misses: c.misses + (ok ? 0 : 1),
  };
  if (now.misses < MISSES_OUT) {
    if (now.queue.length) return { ...now, current: now.queue[0], queue: now.queue.slice(1) };
    // One slip: a last word decides.
    if (now.misses === 1 && !now.tieBreak) {
      const [current] = draw('read', stage(now.stage).words, now.used, 1, random);
      return { ...now, tieBreak: true, current };
    }
    return next({ ...now, lo: now.stage }, random);
  }
  return next(now.confirming ? { ...now, lo: Math.max(now.floor, now.stage - 1 - now.drops), drops: now.drops + 1 } : { ...now, hi: now.stage - 1 }, random);
}

/**
 * Save a finished check. Every sound and word up to its stage is marked known, except the ones
 * missed in the check. It only moves cards forward: a card already past the known box stays, and so
 * does one the child missed when last asked (box 0), unless the check itself saw it answered right.
 */
export function applyCheck(p: Progress, c: Check, date: string): Progress {
  const cards = { ...p.cards };
  const marked: CheckRecord['marked'] = {};
  let n = 0;
  // Newest stage first: those are the least sure, so they are looked at again soonest.
  for (const s of STAGES.filter((x) => x.n <= c.lo).reverse()) {
    for (const [kind, target] of [...s.sounds.map((x) => ['sound', x.letter] as const), ...s.words.map((w) => ['read', w] as const)]) {
      const id = `${kind}:${target}`;
      const before = cards[id]?.seen ? cards[id] : null;
      if (c.missed.includes(id)) continue;
      if (before && (before.box >= KNOWN_BOX || (before.box === 0 && !c.right.includes(id)))) continue;
      const due = p.sessions + BOX_INTERVAL[KNOWN_BOX] + Math.floor(n++ / DUE_PER_ROUND);
      cards[id] = { ...(before ?? newCard(kind, target)), seen: true, box: KNOWN_BOX, dueSession: due };
      marked[id] = { due, before };
    }
  }
  return { ...p, cards, check: { date, stage: c.lo, questions: c.asked, right: c.right.length, marked } };
}

/** Take the check back. A card asked since then has its own record by now, and keeps it. */
export function undoCheck(p: Progress): Progress {
  const { check, ...rest } = p;
  if (!check) return p;
  const cards = { ...p.cards };
  for (const [id, m] of Object.entries(check.marked)) {
    const c = cards[id];
    if (!c || c.box !== KNOWN_BOX || c.dueSession !== m.due) continue;
    if (m.before) cards[id] = m.before;
    else delete cards[id];
  }
  return { ...rest, cards };
}

/** Read a saved record. A backup is restored unchecked: anything that is not a check is dropped. */
export function loadCheck(raw: unknown): CheckRecord | undefined {
  const r = raw as Partial<CheckRecord> | null;
  if (!r || typeof r !== 'object' || typeof r.stage !== 'number' || typeof r.date !== 'string' || !r.marked || typeof r.marked !== 'object') return undefined;
  return { date: r.date, stage: r.stage, questions: Number(r.questions) || 0, right: Number(r.right) || 0, marked: r.marked };
}
