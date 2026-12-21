import { useEffect, useRef, useState } from 'react';
import { showLetter } from '../content';
import type { Mood } from '../components/Bip';
import { BipFlat } from '../components/BipFlat';
import { StationIcon } from '../components/Icons';
import { stickerById } from '../components/Stickers';
import { PresentPick, WRAPPING, useGift } from '../components/PresentPick';
import type { Card, Outcome } from '../engine/scheduler';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L } from '../lines';
import { PowerMeter } from '../battle/PowerMeter';
import { charge } from '../battle/power';
import { buildTrain, fitsSlot, helpFor, shedCars, trainOutcome, visibleCrates, type Crate } from './train';

export interface TrainReward {
  stars: number;
  sticker: string;
}

interface Props {
  card: Card | null;
  qKey: number;
  introduced: string[];
  /** Trains that have left, and the most this round runs: the map's stops. */
  asked: number;
  limit: number;
  /** Bip's opening words were already said (coming back from a bonus sound). */
  entered: boolean;
  onEntered: () => void;
  onAnswer: (o: Outcome, wrongTaps: number) => void;
  /** Pips full in the power meter, and the super trains this round. */
  power?: number;
  supers?: number;
  reward: TrainReward | null;
  onHome: () => void;
  onScene: () => void;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Letter train: Bip is the engine, a word's letters are cars to load behind him, and
 * a full train toots off to the next stop on the map. Flat SVG and CSS, taps only.
 */
export function TrainShell(p: Props) {
  const { power = 0, supers = 0 } = p;
  // The power meter: `fill` shows a pip the moment it fills, before the app's meter catches up; `glow` lights all three on a super.
  const powerRef = useRef(power);
  powerRef.current = power;
  const [fill, setFill] = useState<number | null>(null);
  const [glow, setGlow] = useState(false);
  const [flyStar, setFlyStar] = useState(false);
  const glowRef = useRef(false);
  useEffect(() => {
    setFill(null);
  }, [power]);
  // The app saved the bonus star: the meter empties one pip at a time and the star flies to the count.
  useEffect(() => {
    if (!glowRef.current) return;
    glowRef.current = false;
    setGlow(false);
    setFlyStar(true);
  }, [supers]);
  /** A train is loaded: a first-try one fills a pip, and the third makes it a super train. */
  const loaded = (wrongTaps: number): boolean => {
    const c = charge(powerRef.current, wrongTaps);
    if (c.super) {
      glowRef.current = true;
      setGlow(true);
    } else if (wrongTaps === 0) {
      setFill(c.power);
      sfx.pip(c.power);
    }
    return c.super;
  };
  const [ready, setReady] = useState(p.entered);
  const [showPrize, setShowPrize] = useState(false);
  const [prizeShown, setPrizeShown] = useState(false);
  const gift = useGift();
  const entered = useRef(p.entered);
  const introCut = useRef(false);
  const gone = useRef(false);
  const finishIntro = () => {
    if (entered.current) return;
    entered.current = true;
    setReady(true);
    p.onEntered();
  };

  useEffect(() => {
    gone.current = false;
    if (!p.entered) {
      say(L.trainGo()).then(() => {
        if (!gone.current && !introCut.current) finishIntro();
      });
    }
    return () => {
      gone.current = true;
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!p.reward) return;
    setShowPrize(true);
    (async () => {
      await say(L.trainStation());
      if (gone.current) return;
      setPrizeShown(true);
      beep.win();
      await gift.ask(() => gone.current);
      if (gone.current) return;
      await say(L.prize());
      if (gone.current) return;
      await say(L.finish(p.reward!.stars));
    })();
  }, [p.reward]);

  const sticker = p.reward ? stickerById(p.reward.sticker) : null;
  return (
    <div className="train">
      <div className="train-map" role="img" aria-label={`Stop ${Math.min(p.asked + 1, p.limit)} of ${p.limit}`}>
        <PowerMeter power={fill ?? power} glow={glow} />
        {Array.from({ length: p.limit }, (_, i) => (
          <span key={i} className={`stop ${i < p.asked ? 'passed' : i === p.asked ? 'here' : ''}`} />
        ))}
        <span className="station">
          <StationIcon />
        </span>
      </div>
      {p.card && !p.reward && (
        <TrainQuestion
          key={p.qKey}
          card={p.card}
          introduced={p.introduced}
          muted={!ready}
          onTap={() => {
            introCut.current = true;
            finishIntro();
          }}
          onDone={p.onAnswer}
          onLoaded={loaded}
        />
      )}
      {flyStar && (
        <span className="super-star" aria-hidden="true" onAnimationEnd={() => setFlyStar(false)}>
          ⭐ +1
        </span>
      )}
      {showPrize && p.reward && (
        <div className={`prize ${prizeShown ? '' : 'prize-wait'}`} role="dialog" aria-label="You won">
          <PresentPick
            art={sticker?.art ?? '🎁'}
            asked={gift.asked}
            onPick={() => {}}
            onOpened={gift.open}
            onAskAgain={() => void say(L.pickGift(WRAPPING))}
          />
          {gift.opened && <div className="prize-stars">+{p.reward.stars} ⭐</div>}
          <div className="home-buttons">
            <button className="play" onClick={p.onHome} aria-label="Done">
              ✔
            </button>
            <button className="round scene-round" onClick={p.onScene} aria-label="My picture">
              🖼️
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** One train: a spelling card's word or a sound card's one car. */
function TrainQuestion({
  card,
  introduced,
  muted,
  onTap,
  onDone,
  onLoaded,
}: {
  card: Card;
  introduced: string[];
  muted: boolean;
  onTap: () => void;
  onDone: (o: Outcome, wrongTaps: number) => void;
  /** The train is full; true when it is a super train. */
  onLoaded: (wrongTaps: number) => boolean;
}) {
  const word = card.kind === 'sound' ? null : card.target;
  const [train] = useState(() => buildTrain(card, introduced));
  const { cars } = train;
  const [coupled, setCoupled] = useState<Crate[]>([]);
  const [faded, setFaded] = useState<string[]>([]);
  const [bounce, setBounce] = useState<string | null>(null);
  const [wrongBySlot, setWrongBySlot] = useState<number[]>(() => cars.map(() => 0));
  const [lit, setLit] = useState(-1);
  const [leaving, setLeaving] = useState(false);
  const [gold, setGold] = useState(false);
  const [mood, setMood] = useState<Mood>('talk');
  const wrongRef = useRef(wrongBySlot);
  const coupledRef = useRef<Crate[]>([]);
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

  const slot = coupled.length;
  const glowing = helpFor(wrongBySlot[slot] ?? 0) === 'glow';
  const shed = shedCars(cars);
  const yard = visibleCrates(train, new Set(coupled.map((c) => c.id)), slot);

  const leave = async () => {
    const { outcome, wrongTaps } = trainOutcome(wrongRef.current);
    const superTrain = onLoaded(wrongTaps);
    if (superTrain) setGold(true);
    setMood('cheer');
    beep.yes();
    // A word's cars light in turn, each saying its sound; a sound card already said its own.
    if (word) {
      for (let i = 0; i < cars.length; i++) {
        setLit(i);
        if (cars[i].plays) await say(L.pure(cars[i].sound, cars[i].clip));
        else await wait(350);
        if (!alive.current) return;
      }
      setLit(-1);
      await say(L.word(word));
      if (!alive.current) return;
    } else await wait(600);
    if (superTrain) {
      sfx.charge();
      sfx.sparkle();
      await say(L.superTrain());
      if (!alive.current) return;
    }
    sfx.whistle();
    setLeaving(true);
    sfx.chug();
    await wait(1500);
    if (alive.current) onDone(outcome, wrongTaps);
  };

  const pick = async (crate: Crate) => {
    if (busy.current || faded.includes(crate.id)) return;
    tapped.current = true;
    onTap();
    const at = coupledRef.current.length;
    if (fitsSlot(train, crate, at)) {
      sfx.clank();
      const next = [...coupledRef.current, crate];
      coupledRef.current = next;
      setCoupled(next);
      const car = cars[at];
      if (car.plays) say(L.pure(car.sound, car.clip));
      if (next.length === cars.length) {
        busy.current = true;
        await leave();
      }
      return;
    }
    beep.oops();
    const wrong = wrongRef.current.map((w, i) => (i === at ? w + 1 : w));
    wrongRef.current = wrong;
    setWrongBySlot(wrong);
    // A spare, or a wrong sound tile, fades and stays out; a car for a later slot bounces back.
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

  const slotGroups = cars.map((c) => cars.filter((x) => x.group === c.group).length > 1);
  return (
    <div className={`train-play ${leaving ? 'leaving' : ''} ${gold ? 'gold' : ''}`}>
      <div className="track">
        <div className="engine">
          <BipFlat mood={mood} size={150} />
        </div>
        {cars.map((car, i) => (
          <div
            key={i}
            className={`flatcar ${i < coupled.length ? 'filled' : ''} ${lit === i ? 'lit' : ''} ${slotGroups[i] ? `together together-${car.group % 3}` : ''}`}
            data-car={word ? undefined : 'sound'}
          >
            {coupled[i] && <span className="car-letter">{showLetter(coupled[i].letter)}</span>}
          </div>
        ))}
      </div>
      <div className="rails" aria-hidden="true" />
      <div className="yard">
        <button
          className="replay"
          onClick={() => {
            tapped.current = true;
            say(word ? L.word(word) : L.sound(card.target));
          }}
          aria-label={word ? 'Hear the word again' : 'Hear the sound again'}
        >
          🔊
        </button>
        <div className="crates">
          {yard.map((c) => (
            <button
              key={c.id}
              className={`tile crate ${faded.includes(c.id) ? 'faded' : ''} ${bounce === c.id ? 'bounce' : ''} ${glowing && fitsSlot(train, c, slot) ? 'glow' : ''} ${c.slot !== undefined && c.slot === slot && shed[slot] ? 'from-shed' : ''}`}
              data-right={import.meta.env.DEV && fitsSlot(train, c, slot) ? '' : undefined}
              onClick={() => pick(c)}
            >
              {showLetter(c.letter)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

