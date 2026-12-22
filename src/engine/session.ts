import { SOUND_ORDER, STAGES, WORDS_NEWEST_FIRST, stageOf, stageOpen, wordReady } from '../content';
import { emptyRecord, type BattleRecord } from '../battle/battle';
import type { NinjaRecord } from '../battle/ninja';
import { loadNinja } from '../battle/ninjaBosses';
import { loadDig, type DigRecord } from '../battle/dig';
import { RIVERS } from '../battle/lava';
import { loadVolcano, type VolcanoRecord } from '../battle/volcano';
import { loadBabies, type Babies } from '../egg/babies';
import { loadOutfits, type Outfits } from '../outfits';
import { TROPHY_COUNT } from './road';
import { KNOWN_BOX, loadCheck, type CheckRecord } from './check';
import {
  applyOutcome,
  BOX_INTERVAL,
  buildQueue,
  giveUpPlace,
  newCard,
  newSoundsAllowed,
  newWordsAllowed,
  returnMissed,
  weakest,
  type Card,
  type Outcome,
  type Planned,
  type QueueItem,
} from './scheduler';

/** A sticker placed on the scene. x and y are percentages of the scene's size. */
export interface Placed {
  uid: string;
  sticker: string;
  x: number;
  y: number;
  scale: number;
  flip: boolean;
}

export interface Progress {
  version: 2;
  /** Sessions finished so far. The next session is number `sessions + 1`. */
  sessions: number;
  /** Share answered with no help in the last session, or null before the first. */
  lastAccuracy: number | null;
  cards: Record<string, Card>;
  /** Stars to spend in the sticker shop. */
  stars: number;
  /** Bought stickers not yet placed. */
  tray?: string[];
  /** Stickers on Bip's valley, from before there were other backgrounds. Read as `scenes.valley`. */
  scene?: Placed[];
  /** Stickers on each background, keyed by background id. */
  scenes?: Record<string, Placed[]>;
  /** The background the sticker picture shows now. */
  bg?: string;
  history: { session: number; date: string; questions: number; clean: number; minutes: number }[];
  /** Dino Battle wins and who was beaten. Added in version 2. */
  battles: BattleRecord;
  /** Ninja Bip missions won. Missing until the first mission. */
  ninja?: NinjaRecord;
  /** Volcano runs finished and treasures found. Missing until the first finished run. */
  volcano?: VolcanoRecord;
  /** Fossil digs finished and the skeletons found. Missing until the first dig. */
  digs?: DigRecord;
  /** Egg hatch babies hatched, by baby id. Missing until the first egg. */
  babies?: Babies;
  /** Bip's bought and worn outfits and the one being saved for. Missing until the first tap in the Bip shop. */
  outfits?: Outfits;
  /** Reading trophies already celebrated. Missing in a save from before the road, which then celebrates what it has earned once. */
  trophies?: number;
  /** Reading trophies whose unlocks were revealed, and so can be met. Missing in a save from before the new cast. */
  revealed?: number;
  /** The last level check, for the grown-ups page and its Undo. Missing until one is finished. */
  check?: CheckRecord;
}

export function emptyProgress(): Progress {
  return { version: 2, sessions: 0, lastAccuracy: null, cards: {}, stars: 0, history: [], battles: emptyRecord() };
}

/** Bring saved progress from an older version up to date, keeping everything. */
export function migrate(
  p: Omit<Progress, 'version' | 'battles' | 'ninja' | 'volcano' | 'digs' | 'babies' | 'outfits' | 'trophies' | 'revealed' | 'check'> & {
    version: number;
    battles?: BattleRecord;
    ninja?: unknown;
    volcano?: unknown;
    digs?: unknown;
    babies?: unknown;
    outfits?: unknown;
    trophies?: unknown;
    revealed?: unknown;
    check?: unknown;
  },
): Progress {
  const { ninja, volcano, digs, babies, outfits, trophies, revealed, check, ...rest } = p;
  const checked = loadCheck(check);
  return {
    ...rest,
    version: 2,
    battles: p.battles ?? emptyRecord(),
    ...(ninja ? { ninja: loadNinja(ninja) } : {}),
    ...(volcano ? { volcano: loadVolcano(volcano) } : {}),
    ...(digs ? { digs: loadDig(digs) } : {}),
    ...(babies !== undefined ? { babies: loadBabies(babies) } : {}),
    ...(outfits ? { outfits: loadOutfits(outfits) } : {}),
    // A backup is restored unchecked: a bad count is dropped, so the road celebrates again from the start.
    ...(typeof trophies === 'number' && trophies >= 0 ? { trophies: Math.min(Math.floor(trophies), TROPHY_COUNT) } : {}),
    ...(typeof revealed === 'number' && revealed >= 0 ? { revealed: Math.min(Math.floor(revealed), TROPHY_COUNT) } : {}),
    ...(checked ? { check: checked } : {}),
  };
}

export interface SessionPlan {
  session: number;
  /** Letters to introduce with "Meet the sound" before questions start. */
  meet: string[];
  /** Index in `meet` where bonus sounds, earned mid-session, start. */
  bonusFrom?: number;
  queue: QueueItem[];
  cards: Record<string, Card>;
}

/** The most questions one round asks, missed cards coming back and bonus sounds included. */
export const SESSION_QUESTIONS = 10;
/** Pause new sounds while this many introduced sounds are still weak (box 0 or 1). */
const MAX_WEAK_BEFORE_PAUSE = 3;
/** The most new cards a round plans, so at least 3 of its questions are review. */
export const MAX_NEW = 7;

export function introducedLetters(cards: Record<string, Card>): Set<string> {
  return new Set(
    Object.values(cards)
      .filter((c) => c.kind === 'sound' && c.seen)
      .map((c) => c.target),
  );
}

/** The newest stage the child has met a word of, or null before the first word. */
export function readingStage(cards: Record<string, Card>): number | null {
  // A saved word no longer in the content (an edited list, a restored backup) has no stage: skip it.
  const stages = Object.values(cards)
    .filter((c) => c.kind === 'read' && c.seen)
    .map((c) => STAGES.find((x) => x.words.includes(c.target))?.n)
    .filter((n): n is number => n !== undefined);
  return stages.length ? Math.max(...stages) : null;
}

/** Words of a kind not asked yet whose sounds are all met, in the order new words are picked. */
function unseenWords(cards: Record<string, Card>, introduced: Set<string>, kind: 'read' | 'spell'): string[] {
  return WORDS_NEWEST_FIRST.filter(
    (w) => wordReady(w, introduced) && stageOpen(stageOf(w), introduced) && !cards[`${kind}:${w}`]?.seen,
  );
}

/** What a round asks: Sound hunt and Blend it (`mixed`, Dino Battle and Ninja Bip), or sound and spelling cards (`train`, Letter train and Egg hatch). */
export type RoundMode = 'mixed' | 'train';

export function planSession(progress: Progress, rand: () => number = Math.random, mode: RoundMode = 'mixed'): SessionPlan {
  const session = progress.sessions + 1;
  const cards: Record<string, Card> = { ...progress.cards };
  const introduced = introducedLetters(cards);

  const weakSounds = Object.values(cards).filter((c) => c.kind === 'sound' && c.seen && c.box <= 1).length;
  let allowed = newSoundsAllowed(progress.lastAccuracy);
  if (weakSounds >= MAX_WEAK_BEFORE_PAUSE) allowed = 0;
  // Always have at least three sounds to choose between.
  if (introduced.size < 3) allowed = Math.max(allowed, 3 - introduced.size);

  const meet = SOUND_ORDER.filter((l) => !introduced.has(l)).slice(0, allowed);
  const newIds: string[] = [];
  for (const l of meet) {
    const c = cards[`sound:${l}`] ?? newCard('sound', l);
    cards[c.id] = c;
    newIds.push(c.id);
  }

  // New words use only sounds met in earlier sessions, so blending builds on known ground.
  // The newest stage goes first, so a harder word comes as soon as its sounds are met; the
  // older words still come later, a stage at a time. A train round opens words for spelling
  // by the same rule, each word's spelling card kept apart from its reading card.
  const wordKind = mode === 'train' ? 'spell' : 'read';
  const readyWords = unseenWords(cards, introduced, wordKind);
  const missedWords = Object.values(cards).filter((c) => c.kind === wordKind && c.seen && c.box === 0).length;
  const newWords = Math.min(newWordsAllowed(progress.lastAccuracy, missedWords), MAX_NEW - meet.length);
  for (const w of readyWords.slice(0, newWords)) {
    const c = cards[`${wordKind}:${w}`] ?? newCard(wordKind, w);
    cards[c.id] = c;
    newIds.push(c.id);
  }

  // Reading cards are asked only in mixed rounds, spelling cards only in train rounds.
  const askable = Object.values(cards).filter((c) => (mode === 'train' ? c.kind !== 'read' : c.kind !== 'spell'));
  const queue = buildQueue(askable, session, newIds, SESSION_QUESTIONS, rand);
  return { session, meet, queue, cards };
}

/**
 * A Lava river round: one spelling word per river, in the engine's usual order, with
 * the same share of new words as a full round. When review words run short, more new
 * words fill the rivers, then words not due yet. Only a child with too few words to
 * spell gets sound cards. It teaches no new sounds, except to a child who has not yet
 * met the three needed to have something to choose between.
 */
export function planRivers(progress: Progress, rand: () => number = Math.random): SessionPlan {
  const session = progress.sessions + 1;
  const cards: Record<string, Card> = { ...progress.cards };
  const introduced = introducedLetters(cards);
  const queue: QueueItem[] = [];
  const room = () => RIVERS - queue.length;
  const add = (items: QueueItem[]) => {
    for (const q of items) if (room() > 0 && !queue.some((x) => x.cardId === q.cardId)) queue.push(q);
  };
  const ask = (c: Card): QueueItem => ({ cardId: c.id, step: 0 });
  const open = (kind: 'sound' | 'spell', target: string): Card => {
    const id = `${kind}:${target}`;
    return (cards[id] ??= newCard(kind, target));
  };
  const seen = (kind: 'sound' | 'spell') => Object.values(cards).filter((c) => c.kind === kind && c.seen);

  // A sound met on the Meet the sound screen is always asked that round, so these go first.
  const meet = SOUND_ORDER.filter((l) => !introduced.has(l)).slice(0, Math.max(0, 3 - introduced.size));
  add(meet.map((l) => ask(open('sound', l))));

  const words = seen('spell');
  const ready = unseenWords(cards, introduced, 'spell');
  const missed = words.filter((c) => c.box === 0).length;
  const share = Math.ceil((newWordsAllowed(progress.lastAccuracy, missed) * RIVERS) / SESSION_QUESTIONS);
  const fresh = ready.slice(0, Math.min(share, room())).map((w) => open('spell', w));
  add(buildQueue([...words, ...fresh], session, fresh.map((c) => c.id), room(), rand));
  add(ready.slice(fresh.length, fresh.length + room()).map((w) => ask(open('spell', w))));
  add(weakest(words, words.length).map(ask));

  const sounds = seen('sound');
  add(buildQueue(sounds, session, [], room(), rand));
  add(weakest(sounds, sounds.length).map(ask));
  return { session, meet, queue, cards };
}

/** Clean first answers in a row that earn a bonus new sound mid-session. */
export const BONUS_STREAK = 4;
/** At most this many bonus sounds in one session. */
export const MAX_BONUS = 2;

/**
 * The next sound to meet now, mid-session, after a run of clean answers,
 * or null when it is not time: streak too short, enough bonus sounds already,
 * too many weak sounds, or every sound met.
 */
export function bonusSound(
  cards: Record<string, Card>,
  meet: string[],
  streak: number,
  bonusSoFar: number,
): string | null {
  if (streak < BONUS_STREAK || bonusSoFar >= MAX_BONUS) return null;
  const weak = Object.values(cards).filter((c) => c.kind === 'sound' && c.seen && c.box <= 1).length;
  // Sounds met this session are still weak; don't count them against the bonus.
  const metNow = meet.filter((l) => {
    const c = cards[`sound:${l}`];
    return c && c.seen && c.box <= 1;
  }).length;
  if (weak - metNow >= MAX_WEAK_BEFORE_PAUSE) return null;
  const known = introducedLetters(cards);
  return SOUND_ORDER.find((l) => !known.has(l) && !meet.includes(l)) ?? null;
}

/** A round being played: one press of play, from its plan to its last question. */
export interface Round {
  plan: SessionPlan;
  /** The question on screen, or null once the round is over. */
  current: QueueItem | null;
  /** Questions waiting after the one on screen, in order. */
  queue: QueueItem[];
  /** Questions answered so far. */
  asked: number;
  /** The most questions this round asks: SESSION_QUESTIONS, or fewer once closeRound fixed it. */
  limit: number;
  /** Cards whose first answer this round was clean. */
  clean: number;
  /** Cards whose first answer this round moved their box. */
  scored: string[];
  /** Sound cards scored this round and how many were clean: a train round's lastAccuracy counts only these. */
  soundScored: number;
  soundClean: number;
  /** Clean answers in a row, toward a bonus sound. */
  streak: number;
  /** Bonus sounds met this round. */
  bonus: number;
  /**
   * Cards missed this round and not answered right since, with the session
   * their first answer made them due: until put right they are due next round.
   */
  owed: Record<string, number>;
  /** New sounds the child already knew when Bip asked before teaching (sound card ids): their lesson was skipped. */
  tried: string[];
}

export function startRound(plan: SessionPlan): Round {
  const [current = null, ...queue] = plan.queue;
  return { plan, current, queue, asked: 0, limit: SESSION_QUESTIONS, clean: 0, scored: [], soundScored: 0, soundClean: 0, streak: 0, bonus: 0, owed: {}, tried: [] };
}

/** The child knew a new sound before its lesson. Right again on its question, it counts as known. */
export function knewSound(r: Round, letter: string): Round {
  return { ...r, tried: [...r.tried, `sound:${letter}`] };
}

/** The sound to teach after all: its lesson was skipped, and its question was then missed. */
export function lessonOwed(r: Round, wrongTaps: number): string | null {
  const id = r.current?.cardId;
  return id && wrongTaps > 0 && r.tried.includes(id) && !r.scored.includes(id) ? r.plan.cards[id].target : null;
}

/** Questions still to ask, the one on screen included. */
export function questionsLeft(r: Round): number {
  return r.queue.length + (r.current ? 1 : 0);
}

/**
 * Questions this round asks as it stands: those answered and those still to ask.
 * Often fewer than `limit`, which is only the most it may grow to; a missed card
 * or bonus sound that joins adds one.
 */
export function roundLength(r: Round): number {
  return r.asked + questionsLeft(r);
}

/** No question joins the round any more: a missed card comes back only in place of a planned one. */
export function closeRound(r: Round): Round {
  return { ...r, limit: roundLength(r) };
}

/**
 * Answer the question on screen and put the next one up. `wrongTaps` counts
 * the wrong taps before the right one: with none, the card is done for the
 * round, however slow; with any, it comes back (returnMissed). `outcome`
 * moves the card's box, on its first answer of the round only.
 * Returns the bonus sound to meet before the next question, if one was earned.
 */
export function answerRound(r: Round, outcome: Outcome, wrongTaps: number): { round: Round; bonus: string | null } {
  const item = r.current;
  if (!item) return { round: r, bonus: null };
  const { plan } = r;
  const id = item.cardId;
  let cards = plan.cards;
  let { clean, scored, streak, bonus, soundScored, soundClean } = r;
  const owed = { ...r.owed };
  const asked = r.asked + 1;
  const room = r.limit - asked;
  // A card not seen before this round is a sound met at its start or as a
  // bonus, or a new word: planSession plans no other unseen card.
  const planned = (cardId: string): Planned => {
    const c = cards[cardId];
    return c.seen ? 'review' : c.kind === 'sound' ? 'met' : 'new';
  };
  const due = (session: number) => {
    cards = { ...cards, [id]: { ...cards[id], dueSession: session } };
  };

  if (!scored.includes(id)) {
    scored = [...scored, id];
    if (outcome === 'clean') clean++;
    if (cards[id].kind === 'sound') {
      soundScored++;
      if (outcome === 'clean') soundClean++;
    }
    cards = { ...cards, [id]: applyOutcome(cards[id], outcome, plan.session) };
    if (outcome === 'clean' && r.tried.includes(id)) {
      // Known twice over with no lesson: light review, as after the level check.
      cards = { ...cards, [id]: { ...cards[id], box: KNOWN_BOX, dueSession: plan.session + BOX_INTERVAL[KNOWN_BOX] } };
    }
    if (wrongTaps === 0) {
      // Right on the first tap, however slow: a slow answer keeps box 0 or 1, which would be due next round.
      const c = cards[id];
      cards = { ...cards, [id]: { ...c, rightRound: plan.session, dueSession: Math.max(c.dueSession, plan.session + 2) } };
    }
  }
  let queue = r.queue;
  if (wrongTaps > 0) {
    owed[id] ??= cards[id].dueSession;
    due(plan.session + 1);
    queue = returnMissed(queue, item, room, planned);
  } else if (id in owed) {
    due(owed[id]);
    delete owed[id];
  }

  // A run of clean answers moves on: meet the next sound now, not next round.
  // Any slip resets the run. Its question comes next and counts toward the round.
  streak = outcome === 'clean' ? streak + 1 : 0;
  let meet = plan.meet;
  let bonusFrom = plan.bonusFrom;
  let sound = room > 0 ? bonusSound(cards, plan.meet, streak, bonus) : null;
  const roomy = sound && (queue.length < room ? queue : giveUpPlace(queue, 0, planned));
  if (sound && roomy) {
    bonus++;
    streak = 0;
    const c = cards[`sound:${sound}`] ?? newCard('sound', sound);
    cards = { ...cards, [c.id]: c };
    meet = [...meet, sound];
    bonusFrom ??= plan.meet.length;
    queue = [{ cardId: c.id, step: 0 }, ...roomy];
  } else sound = null;

  const [current = null, ...rest] = queue;
  const next = cards === plan.cards && meet === plan.meet ? plan : { ...plan, cards, meet, bonusFrom };
  return {
    round: { plan: next, current, queue: rest, asked, limit: r.limit, clean, scored, soundScored, soundClean, streak, bonus, owed, tried: r.tried },
    bonus: sound,
  };
}
