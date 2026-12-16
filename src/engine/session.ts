import { SOUND_ORDER, ALL_WORDS, wordReady } from '../content';
import { emptyRecord, type BattleRecord } from '../battle/battle';
import type { NinjaRecord } from '../battle/ninja';
import { buildQueue, newCard, newSoundsAllowed, type Card, type QueueItem } from './scheduler';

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
}

export function emptyProgress(): Progress {
  return { version: 2, sessions: 0, lastAccuracy: null, cards: {}, stars: 0, history: [], battles: emptyRecord() };
}

/** Bring saved progress from an older version up to date, keeping everything. */
export function migrate(p: Omit<Progress, 'version' | 'battles'> & { version: number; battles?: BattleRecord }): Progress {
  return { ...p, version: 2, battles: p.battles ?? emptyRecord() };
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

export const SESSION_QUESTIONS = 10;
/** Pause new sounds while this many introduced sounds are still weak (box 0 or 1). */
const MAX_WEAK_BEFORE_PAUSE = 3;
const NEW_WORDS_PER_SESSION = 2;

export function introducedLetters(cards: Record<string, Card>): Set<string> {
  return new Set(
    Object.values(cards)
      .filter((c) => c.kind === 'sound' && c.seen)
      .map((c) => c.target),
  );
}

export function planSession(progress: Progress, rand: () => number = Math.random): SessionPlan {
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
  const readyWords = ALL_WORDS.filter((w) => wordReady(w, introduced) && !cards[`read:${w}`]?.seen);
  for (const w of readyWords.slice(0, NEW_WORDS_PER_SESSION)) {
    const c = cards[`read:${w}`] ?? newCard('read', w);
    cards[c.id] = c;
    newIds.push(c.id);
  }

  const queue = buildQueue(Object.values(cards), session, newIds, SESSION_QUESTIONS, rand);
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
