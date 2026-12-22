import { useContext, useEffect, useRef, useState, type CSSProperties } from 'react';
import { FrameAnswers, FrameScene, GameFrame } from '../frame/GameFrame';
import { useStage3D } from '../frame/Stage3D';
import type { TileLook } from '../frame/fit';
import type { Play } from '../three/playHost';
import type { TrainScene } from '../three/trainScene';
import { WornContext } from '../wornContext';
import { showLetter } from '../content';
import { BipFlat } from '../components/BipFlat';
import { StationIcon } from '../components/Icons';
import { stickerById } from '../components/Stickers';
import { PresentPick, WRAPPING, useGift } from '../components/PresentPick';
import type { Card, Outcome } from '../engine/scheduler';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L } from '../lines';
import { PowerMeter } from '../battle/PowerMeter';
import { charge } from '../battle/power';
import { crateWide, trainPlace } from './places';
import { carWidths, fitsSlot, type Crate } from './train';
import { useSpelling } from './useSpelling';
import './train3d.css';

export interface TrainReward {
  stars: number;
  sticker: string;
}

interface Props {
  card: Card | null;
  qKey: number;
  introduced: string[];
  /** Trains that have left, and the questions the round asks now (roundLength): the map's stops. */
  asked: number;
  total: number;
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
 * a full train toots off to the next stop on the map. Taps only.
 *
 * Where the device can draw 3D, the picture is a 3D train on a track through one of several
 * places (src/three/trainScene.ts): Bip drives a steam engine, and the letter crates fly from
 * their buttons onto its flatcars. Everywhere else, and until the 3D code has loaded, it is
 * the flat drawing below. The rules, the buttons, the help and Bip's words are the same in both.
 */
export function TrainShell(p: Props) {
  const { power = 0, supers = 0 } = p;
  const worn = useContext(WornContext);
  const [place] = useState(() => trainPlace(!p.entered));
  // The 3D picture cannot join a word halfway: it has no way to show the crates already loaded.
  const [midWord, setMidWord] = useState(false);
  const s3 = useStage3D<TrainScene>(() => import('../three/trainScene').then((m) => m.trainScene({ place, worn })), { hold: midWord });
  const playRef = useRef(s3.play);
  playRef.current = s3.play;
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
    playRef.current?.scene.station();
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

  // The round is over: in 3D the engine stands alone at the last stop. A picture that arrives late catches up.
  useEffect(() => {
    if (!s3.play || !p.reward) return;
    s3.play.release();
    s3.play.scene.station();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s3.play]);

  const sticker = p.reward ? stickerById(p.reward.sticker) : null;
  return (
    <GameFrame
      className="train"
      tile={CRATE}
      top={
        <div className="train-map" role="img" aria-label={`Stop ${Math.min(p.asked + 1, p.total)} of ${p.total}`}>
          {Array.from({ length: p.total }, (_, i) => (
            <span key={i} className={`stop ${i < p.asked ? 'passed' : i === p.asked ? 'here' : ''}`} />
          ))}
          <span className="station">
            <StationIcon />
          </span>
        </div>
      }
    >
      {s3.stage}
      {/* In a corner of the scene and not in the row of stops, so ten stops stay round on a phone. */}
      <div className="train-power">
        <PowerMeter power={fill ?? power} glow={glow} />
      </div>
      {p.card && !p.reward && (
        <TrainQuestion
          key={p.qKey}
          play={s3.play}
          onMidWord={setMidWord}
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
    </GameFrame>
  );
}

/** A letter crate: square, a little smaller than a battle tile. */
const CRATE: TileLook = { aspect: 1, letters: 0.64, words: 0.5, max: 104 };

/** One train: a spelling card's word or a sound card's one car. */
function TrainQuestion({
  card,
  introduced,
  muted,
  onTap,
  onDone,
  onLoaded,
  play,
  onMidWord,
}: {
  /** The 3D picture, when it is showing. */
  play: Play<TrainScene> | null;
  /** Whether crates are loaded, so the picture must stay as it is. */
  onMidWord: (mid: boolean) => void;
  card: Card;
  introduced: string[];
  muted: boolean;
  onTap: () => void;
  onDone: (o: Outcome, wrongTaps: number) => void;
  /** The train is full; true when it is a super train. */
  onLoaded: (wrongTaps: number) => boolean;
}) {
  const [leaving, setLeaving] = useState(false);
  const [gold, setGold] = useState(false);
  const s = useSpelling({
    card,
    introduced,
    muted,
    onTap,
    onFull: async () => {
      const { outcome, wrongTaps } = s.outcome();
      const superTrain = onLoaded(wrongTaps);
      if (superTrain) setGold(true);
      s.setMood('cheer');
      beep.yes();
      if (!(await s.readOut())) return;
      if (superTrain) {
        sfx.charge();
        sfx.sparkle();
        await say(L.superTrain());
        if (!s.alive.current) return;
      }
      sfx.whistle();
      setLeaving(true);
      sfx.chug();
      // In 3D the train pulls away as a short show, and the next train waits for the last car
      // to go: never longer than a show may last, and a tap skips it.
      await Promise.all([wait(1500), playRef.current?.scene.leave()]);
      if (s.alive.current) onDone(outcome, wrongTaps);
    },
  });
  const { word, train, cars, placed: coupled, faded, bounce, lit, mood, slot, glowing, shed, crates: yard } = s;
  const slotGroups = cars.map((c) => cars.filter((x) => x.group === c.group).length > 1);

  // ---- the 3D picture, when there is one ----
  const playRef = useRef(play);
  playRef.current = play;
  useEffect(() => {
    onMidWord(coupled.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coupled.length]);
  useEffect(
    () => () => onMidWord(false),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // A new train, with a car for each piece of its word.
  useEffect(() => {
    if (!play) return;
    play.release();
    play.scene.newTrain(cars.map((c, i) => ({ wide: crateWide(showLetter(c.letter)), group: slotGroups[i] ? c.group % 3 : undefined })));
    return () => play.release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);
  useEffect(() => play?.scene.setFilled(coupled.length), [play, coupled.length]);
  useEffect(() => play?.scene.setLit(lit), [play, lit]);
  useEffect(() => play?.scene.setMood(mood), [play, mood]);
  useEffect(() => play?.scene.setGold(gold), [play, gold]);

  /** A tap on a crate. In 3D a right crate flies to its car in the same tap, while its button is still there. */
  const pick = (c: Crate, el: Element) => {
    const p3 = playRef.current;
    const at = p3 ? s.fits(c) : -1;
    if (p3 && at >= 0) {
      const to = p3.scene.slot(at);
      // As tall as the car allows, and no wider than its deck, whatever shape the button is.
      const r = el.getBoundingClientRect();
      const shape = r.height > 0 ? r.width / r.height : 0;
      const size = shape > 0 ? Math.min(to.userData.size, to.userData.room / shape) : to.userData.size;
      void p3.fly(el, { object: to, size, keep: true }).then(() => {
        if (s.alive.current) p3.scene.landed(at);
      });
    }
    void s.pick(c);
  };
  return (
    <div className={`train-play gf-through ${leaving ? 'leaving' : ''} ${gold ? 'gold' : ''}`}>
      {play ? (
        // The engine, the cars and the track are in the 3D picture behind the frame.
        <FrameScene className="train-scene train-3d" />
      ) : (
      <FrameScene className="train-scene">
      {/* The cars share the scene's width, so the track knows how many there are. */}
      <div className="track" style={{ '--cars': carWidths(cars) } as CSSProperties}>
        <div className="engine">
          <BipFlat mood={mood} fill />
        </div>
        {cars.map((car, i) => (
          <div
            key={i}
            className={`flatcar ${car.letter.length > 2 ? 'chunk' : ''} ${i < coupled.length ? 'filled' : ''} ${lit === i ? 'lit' : ''} ${slotGroups[i] ? `together together-${car.group % 3}` : ''}`}
            data-car={word ? undefined : 'sound'}
          >
            {coupled[i] && <span className="car-letter">{showLetter(coupled[i].letter)}</span>}
          </div>
        ))}
      </div>
      <div className="rails" aria-hidden="true" />
      </FrameScene>
      )}
      <FrameAnswers className="yard">
        <button
          className="replay"
          onClick={s.replay}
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
              onClick={(e) => pick(c, e.currentTarget)}
            >
              {showLetter(c.letter)}
            </button>
          ))}
        </div>
      </FrameAnswers>
    </div>
  );
}

