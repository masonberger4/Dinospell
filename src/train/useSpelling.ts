import { useEffect, useRef, useState } from 'react';
import type { Mood } from '../components/Bip';
import type { Card } from '../engine/scheduler';
import { beep, say, sfx } from '../audio';
import { L, type Speech } from '../lines';
import { buildTrain, fitsSlot, helpFor, shedCars, trainOutcome, visibleCrates, type Crate } from './train';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A game that acts out every letter, not only the full word (Lava river's hops and falls). */
export interface LetterPlay {
  /** How many letters are already placed, and the wrong tries at each slot: a word picked up again after a break. */
  from: { placed: number; wrong: number[] };
  /** The game's own word on whether the right crate glows now, in place of the help ladder's. */
  glowing: boolean;
  /** A right letter was tapped. Taps wait for `done`; `after` is said once the letter's sound has ended. */
  onRight: (crate: Crate, at: number) => { done: Promise<void>; after?: Speech };
  /**
   * A wrong letter was tapped. Taps wait for `done` and the spoken help for `said`. `restart`
   * empties the word once `done`; `glow` is whether the right crate glows from then on.
   */
  onWrong: (crate: Crate, at: number) => { done: Promise<void>; said: Promise<void>; restart: boolean; glow: boolean };
}

/**
 * One spelling question shared by Letter train, Egg hatch and Lava river: Bip's prompt, the crates in
 * spelling order, the help ladder for a wrong one, and the letter-by-letter readout of a
 * full word. Each game keeps its own drawing and its own ending (`onFull`).
 */
export function useSpelling({
  card,
  introduced,
  muted,
  onTap,
  onFull,
  play,
}: {
  card: Card;
  introduced: string[];
  /** Bip's opening words are still being said: hold the question's own prompt. */
  muted: boolean;
  /** The child touched something: the opening words end. */
  onTap: () => void;
  /** Every space is filled. The game plays its ending here. */
  onFull: () => Promise<void>;
  play?: LetterPlay;
}) {
  const word = card.kind === 'sound' ? null : card.target;
  const [train] = useState(() => buildTrain(card, introduced));
  const { cars } = train;
  const [placed, setPlaced] = useState<Crate[]>(() =>
    cars.slice(0, play?.from.placed ?? 0).map((_, i) => train.crates.find((c) => c.slot === i)!),
  );
  const [faded, setFaded] = useState<string[]>([]);
  const [bounce, setBounce] = useState<string | null>(null);
  const [wrongBySlot, setWrongBySlot] = useState<number[]>(() => cars.map((_, i) => play?.from.wrong[i] ?? 0));
  const [lit, setLit] = useState(-1);
  const [mood, setMood] = useState<Mood>('talk');
  const wrongRef = useRef(wrongBySlot);
  const placedRef = useRef<Crate[]>(placed);
  const busy = useRef(false);
  /** Counts taps, so help that waited for a fall is dropped once the child has moved on. */
  const taps = useRef(0);
  const tapped = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (muted || tapped.current) return;
    let live = true;
    say(word ? [L.trainSpell(), L.word(word)] : L.huntPrompt(card.target)).then(() => {
      if (live && !tapped.current) setMood('think');
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [muted]);

  const slot = placed.length;

  /** A word's letters light in turn, each saying its sound, then the word; a sound card already said its own. False once the question is gone. */
  const readOut = async (): Promise<boolean> => {
    if (word) {
      for (let i = 0; i < cars.length; i++) {
        setLit(i);
        if (cars[i].plays) await say(L.pure(cars[i].sound, cars[i].clip));
        else await wait(350);
        if (!alive.current) return false;
      }
      setLit(-1);
      await say(L.word(word));
    } else await wait(600);
    return alive.current;
  };

  const letterSound = (at: number): Speech => (cars[at].plays ? L.pure(cars[at].sound, cars[at].clip) : []);

  const pick = async (crate: Crate) => {
    if (busy.current || faded.includes(crate.id)) return;
    tapped.current = true;
    const tap = ++taps.current;
    onTap();
    const at = placedRef.current.length;
    if (fitsSlot(train, crate, at)) {
      if (!play) sfx.clank();
      const after = [...placedRef.current, crate];
      placedRef.current = after;
      setPlaced(after);
      if (play) {
        busy.current = true;
        const move = play.onRight(crate, at);
        const lines = [letterSound(at), move.after ?? []].flat();
        const said = lines.length ? say(lines) : Promise.resolve();
        await move.done;
        // The last letter's sound ends before the word is read out over it.
        if (after.length === cars.length) await said;
        if (!alive.current) return;
        busy.current = false;
      } else if (cars[at].plays) say(letterSound(at));
      if (after.length === cars.length) {
        busy.current = true;
        await onFull();
      }
      return;
    }
    if (!play) beep.oops();
    const wrong = wrongRef.current.map((w, i) => (i === at ? w + 1 : w));
    wrongRef.current = wrong;
    setWrongBySlot(wrong);
    const fall = play?.onWrong(crate, at);
    // A spare, or a wrong sound tile, fades and stays out; a crate for a later slot bounces back.
    if (crate.slot === undefined) setFaded((f) => [...f, crate.id]);
    else if (!fall) {
      setBounce(crate.id);
      setTimeout(() => alive.current && setBounce(null), 500);
    }
    setMood('talk');
    let next = at;
    if (fall) {
      busy.current = true;
      await fall.done;
      if (!alive.current) return;
      if (fall.restart) {
        next = 0;
        placedRef.current = [];
        setPlaced([]);
        setFaded([]);
      }
      busy.current = false;
      await fall.said;
      if (!alive.current || taps.current !== tap) return;
    }
    const car = cars[next];
    // A word that starts over is said again, though its right crates glow.
    const show = fall ? fall.glow && !fall.restart : helpFor(wrong[at]) === 'glow';
    if (show) await say(L.showIt());
    else await say(word ? [L.word(word), L.trainNext(), L.pure(car.sound, car.clip)] : L.huntHint(card.target));
    if (alive.current) setMood('think');
  };

  return {
    word,
    train,
    cars,
    placed,
    faded,
    bounce,
    lit,
    mood,
    setMood,
    slot,
    glowing: play ? play.glowing : helpFor(wrongBySlot[slot] ?? 0) === 'glow',
    shed: shedCars(cars),
    /** The crates the child sees: every one not yet placed (a faded one stays, drawn faded), a shed crate only when its slot is next. */
    crates: visibleCrates(train, new Set(placed.map((c) => c.id)), slot),
    outcome: () => trainOutcome(wrongRef.current),
    readOut,
    pick,
    /**
     * The space a tap on this crate would fill right now, or -1 when the tap would be a wrong
     * one or would do nothing. For a game that sends the crate on its way in the same tap.
     */
    fits: (crate: Crate): number => {
      const at = placedRef.current.length;
      return !busy.current && !faded.includes(crate.id) && fitsSlot(train, crate, at) ? at : -1;
    },
    /** The child asked to hear the word or sound again. */
    replay: () => {
      tapped.current = true;
      taps.current++;
      say(word ? L.word(word) : L.sound(card.target));
    },
    alive,
  };
}
