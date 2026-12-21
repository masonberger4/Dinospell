import { useEffect, useRef, useState } from 'react';
import type { Mood } from '../components/Bip';
import type { Card } from '../engine/scheduler';
import { beep, say, sfx } from '../audio';
import { L } from '../lines';
import { buildTrain, fitsSlot, helpFor, shedCars, trainOutcome, visibleCrates, type Crate } from './train';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * One spelling question shared by Letter train and Egg hatch: Bip's prompt, the crates in
 * spelling order, the help ladder for a wrong one, and the letter-by-letter readout of a
 * full word. Each game keeps its own drawing and its own ending (`onFull`).
 */
export function useSpelling({
  card,
  introduced,
  muted,
  onTap,
  onFull,
}: {
  card: Card;
  introduced: string[];
  /** Bip's opening words are still being said: hold the question's own prompt. */
  muted: boolean;
  /** The child touched something: the opening words end. */
  onTap: () => void;
  /** Every space is filled. The game plays its ending here. */
  onFull: () => Promise<void>;
}) {
  const word = card.kind === 'sound' ? null : card.target;
  const [train] = useState(() => buildTrain(card, introduced));
  const { cars } = train;
  const [placed, setPlaced] = useState<Crate[]>([]);
  const [faded, setFaded] = useState<string[]>([]);
  const [bounce, setBounce] = useState<string | null>(null);
  const [wrongBySlot, setWrongBySlot] = useState<number[]>(() => cars.map(() => 0));
  const [lit, setLit] = useState(-1);
  const [mood, setMood] = useState<Mood>('talk');
  const wrongRef = useRef(wrongBySlot);
  const placedRef = useRef<Crate[]>([]);
  const busy = useRef(false);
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

  const pick = async (crate: Crate) => {
    if (busy.current || faded.includes(crate.id)) return;
    tapped.current = true;
    onTap();
    const at = placedRef.current.length;
    if (fitsSlot(train, crate, at)) {
      sfx.clank();
      const after = [...placedRef.current, crate];
      placedRef.current = after;
      setPlaced(after);
      const car = cars[at];
      if (car.plays) say(L.pure(car.sound, car.clip));
      if (after.length === cars.length) {
        busy.current = true;
        await onFull();
      }
      return;
    }
    beep.oops();
    const wrong = wrongRef.current.map((w, i) => (i === at ? w + 1 : w));
    wrongRef.current = wrong;
    setWrongBySlot(wrong);
    // A spare, or a wrong sound tile, fades and stays out; a crate for a later slot bounces back.
    if (crate.slot === undefined) setFaded((f) => [...f, crate.id]);
    else {
      setBounce(crate.id);
      setTimeout(() => alive.current && setBounce(null), 500);
    }
    setMood('talk');
    const car = cars[at];
    if (helpFor(wrong[at]) === 'glow') await say(L.showIt());
    else await say(word ? [L.wordSlow(word), L.trainNext(), L.pure(car.sound, car.clip)] : L.huntHint(card.target));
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
    glowing: helpFor(wrongBySlot[slot] ?? 0) === 'glow',
    shed: shedCars(cars),
    /** The crates the child sees: every one not yet placed (a faded one stays, drawn faded), a shed crate only when its slot is next. */
    crates: visibleCrates(train, new Set(placed.map((c) => c.id)), slot),
    outcome: () => trainOutcome(wrongRef.current),
    readOut,
    pick,
    /** The child asked to hear the word or sound again. */
    replay: () => {
      tapped.current = true;
      say(word ? L.word(word) : L.sound(card.target));
    },
    alive,
  };
}
