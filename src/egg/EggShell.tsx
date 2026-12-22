import { useContext, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { FrameAnswers, FrameScene, GameFrame } from '../frame/GameFrame';
import { useStage3D } from '../frame/Stage3D';
import type { TileLook } from '../frame/fit';
import type { EggScene } from '../three/eggScene';
import type { Play } from '../three/playHost';
import { WornContext } from '../wornContext';
import { showLetter } from '../content';
import { BipFlat } from '../components/BipFlat';
import { Baby } from '../components/Babies';
import { NestIcon } from '../components/Icons';
import type { Card, Outcome } from '../engine/scheduler';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L, nextPraise } from '../lines';
import { carWidths, fitsSlot, type Crate } from '../train/train';
import { useSpelling } from '../train/useSpelling';
import { kindName } from './babies';
import { eggWide, roundPlace } from './places';
import './egg3d.css';
import { PowerMeter } from '../battle/PowerMeter';
import { charge } from '../battle/power';

export interface EggReward {
  stars: number;
  /** Babies hatched this round, the golden egg's included. */
  hatched: number;
  golden: { id: string; isNew: boolean };
}

export interface Hatched {
  id: string;
  isNew: boolean;
}

interface Props {
  card: Card | null;
  qKey: number;
  introduced: string[];
  /** Eggs hatched so far this round, and the questions it asks now (roundLength): the strip across the top. */
  asked: number;
  total: number;
  /** The babies this round's eggs brought, in order. */
  babies: string[];
  /** Bip's opening words were already said (coming back from a bonus sound). */
  entered: boolean;
  onEntered: () => void;
  /** An egg's word is full: the app picks the baby it brings. */
  onHatch: () => Hatched;
  onAnswer: (o: Outcome, wrongTaps: number) => void;
  /** Pips full in the power meter, and the super hatches this round. */
  power?: number;
  supers?: number;
  reward: EggReward | null;
  onHome: () => void;
  onNursery: () => void;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const babyLine = (b: Hatched) => (b.isNew ? L.newBaby(kindName(b.id)) : L.baby(kindName(b.id)));

/**
 * Egg hatch: Bip says a word, the child drops a lettered egg into each space of a cracked egg
 * in order, and a full word hatches a baby. Tap an egg or drag it to the egg.
 *
 * Where the device can draw 3D, the picture is a 3D nest in one of several places
 * (src/three/eggScene.ts): the letter eggs fly from their buttons into a row of spaces in
 * front of the nest. Everywhere else, and until the 3D code has loaded, it is the flat
 * drawing below, with the letters dropped into spaces on the egg. The rules, the buttons,
 * the help and Bip's words are the same in both.
 */
export function EggShell(p: Props) {
  const { power = 0, supers = 0 } = p;
  const worn = useContext(WornContext);
  const [place] = useState(() => roundPlace(!p.entered));
  // The 3D picture cannot join a word halfway: it has no way to show the letters already placed.
  const [midWord, setMidWord] = useState(false);
  const s3 = useStage3D<EggScene>(() => import('../three/eggScene').then((m) => m.eggScene({ place, worn })), { hold: midWord });
  // The power meter: `fill` shows a pip the moment it fills, before the app's meter catches up; `glow` lights all three on a super hatch.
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
  /** An egg's word is full: a first-try one fills a pip, and the third makes it a super hatch. */
  const hatchedWith = (wrongTaps: number): boolean => {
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
      say(L.eggGo()).then(() => {
        if (!gone.current && !introCut.current) finishIntro();
      });
    }
    return () => {
      gone.current = true;
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <GameFrame
      className="egg"
      tile={EGG_TILE}
      top={
        <div className="egg-strip" role="img" aria-label={`Egg ${Math.min(p.asked + 1, p.total)} of ${p.total}, then the golden egg`}>
          {Array.from({ length: p.total }, (_, i) => (
            <span key={i} className={`mini-egg ${p.babies[i] ? 'hatched' : i === p.asked && !p.reward ? 'here' : ''}`}>
              {p.babies[i] && <Baby id={p.babies[i]} size={34} shell />}
            </span>
          ))}
          <span className="mini-egg golden-mini" />
        </div>
      }
    >
      {s3.stage}
      {p.card && !p.reward && (
        <EggQuestion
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
          onHatch={p.onHatch}
          onDone={p.onAnswer}
          onCharge={hatchedWith}
          power={fill ?? power}
          glow={glow}
        />
      )}
      {flyStar && (
        <span className="super-star" aria-hidden="true" onAnimationEnd={() => setFlyStar(false)}>
          ⭐ +1
        </span>
      )}
      {p.reward && <GoldenEgg reward={p.reward} onHome={p.onHome} onNursery={p.onNursery} play={s3.play} />}
    </GameFrame>
  );
}

/** One egg: a spelling card's word or a sound card's one space. */
function EggQuestion({
  card,
  introduced,
  muted,
  onTap,
  onHatch,
  onDone,
  onCharge,
  power,
  glow,
  play,
  onMidWord,
}: {
  /** The 3D picture, when it is showing. */
  play: Play<EggScene> | null;
  /** Whether letters are placed, so the picture must stay as it is. */
  onMidWord: (mid: boolean) => void;
  card: Card;
  introduced: string[];
  muted: boolean;
  onTap: () => void;
  onHatch: () => Hatched;
  onDone: (o: Outcome, wrongTaps: number) => void;
  /** The egg's word is full; true when it is a super hatch. */
  onCharge: (wrongTaps: number) => boolean;
  power: number;
  glow: boolean;
}) {
  const [stage, setStage] = useState<'spell' | 'shake' | 'open'>('spell');
  const [baby, setBaby] = useState<Hatched | null>(null);
  const [next, setNext] = useState(false);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const result = useRef<{ outcome: Outcome; wrongTaps: number } | null>(null);
  const nestEl = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const afterDrag = useRef(false);
  const s = useSpelling({
    card,
    introduced,
    muted,
    onTap,
    onFull: async () => {
      const res = s.outcome();
      result.current = res;
      const superHatch = onCharge(res.wrongTaps);
      s.setMood('cheer');
      beep.yes();
      if (!(await s.readOut())) return;
      setStage('shake');
      sfx.crack();
      playRef.current?.scene.rock(0.7);
      if (superHatch) {
        sfx.charge();
        sfx.sparkle();
      }
      await wait(700);
      if (!s.alive.current) return;
      const b = onHatch();
      setBaby(b);
      setStage('open');
      sfx.cheep();
      setNext(true);
      // The show never holds the next egg up: the arrow is there at once, as in the flat game.
      const p3 = playRef.current;
      if (p3) {
        p3.release();
        void p3.scene.hatch(b.id, { superHatch });
      }
      await say([superHatch ? L.superHatch() : nextPraise(res.wrongTaps, res.outcome === 'shown'), babyLine(b)]);
    },
  });
  const { word, train: nest, cars, placed, faded, bounce, lit, mood, slot, glowing, shed } = s;
  const tray = stage === 'spell' ? s.crates : [];
  const groups = cars.map((c) => cars.filter((x) => x.group === c.group).length > 1);

  // ---- the 3D picture, when there is one ----
  const playRef = useRef(play);
  playRef.current = play;
  useEffect(() => {
    onMidWord(placed.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed.length]);
  useEffect(
    () => () => onMidWord(false),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // A new egg, with a space in the row for each piece of its word.
  useEffect(() => {
    if (!play) return;
    play.release();
    play.scene.newEgg(cars.map((c, i) => ({ wide: eggWide(showLetter(c.letter)), group: groups[i] ? c.group % 3 : undefined })));
    return () => play.release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);
  useEffect(() => play?.scene.setFilled(placed.length), [play, placed.length]);
  useEffect(() => play?.scene.setLit(lit), [play, lit]);
  useEffect(() => play?.scene.setMood(mood), [play, mood]);

  /** A tap or a drop on the egg. In 3D a right letter egg flies to its space in the same tap, while its button is still there. */
  const pick = (c: Crate, el: Element) => {
    const p3 = playRef.current;
    const at = p3 ? s.fits(c) : -1;
    if (p3 && at >= 0) {
      const to = p3.scene.space(at);
      void p3.fly(el, { object: to, size: to.userData.size, keep: true }).then(() => {
        if (s.alive.current) p3.scene.landed(at + 1, cars.length);
      });
    }
    void s.pick(c);
  };

  const down = (e: ReactPointerEvent<HTMLButtonElement>, c: Crate) => {
    dragRef.current = { id: c.id, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: ReactPointerEvent<HTMLButtonElement>, c: Crate) => {
    const d = dragRef.current;
    if (!d || d.id !== c.id) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) > 10) d.moved = true;
    if (d.moved) setDrag({ id: c.id, dx, dy });
  };
  const up = (e: ReactPointerEvent<HTMLButtonElement>, c: Crate) => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d?.moved) return;
    // The click that follows a drag must not tap the egg a second time.
    afterDrag.current = true;
    setTimeout(() => (afterDrag.current = false), 50);
    const r = nestEl.current?.getBoundingClientRect();
    if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) pick(c, e.currentTarget);
  };

  return (
    <div className={`egg-play gf-through stage-${stage} ${glow ? 'super' : ''}`}>
      {play ? (
        <FrameScene className="egg-stage egg-3d">
          {/* Anywhere in the picture is the egg, for a letter egg that is dragged. */}
          <div className="egg-drop" ref={nestEl} />
          <div className="egg-meter3d">
            <PowerMeter power={power} glow={glow} />
          </div>
          {baby?.isNew && <span className="new-badge egg-new3d">New!</span>}
        </FrameScene>
      ) : (
      <FrameScene className="egg-stage">
        <div className={`egg-bip ${mood === 'cheer' ? 'cheer' : ''}`}>
          <BipFlat mood={mood} fill />
          <PowerMeter power={power} glow={glow} />
        </div>
        <div className="egg-nest" ref={nestEl}>
          <div className="egg-art">
            <EggBack />
            {baby && (
              <div className="egg-baby">
                <Baby id={baby.id} size={150} />
                {baby.isNew && <span className="new-badge">New!</span>}
              </div>
            )}
            <EggFront progress={cars.length ? placed.length / cars.length : 0} />
            <EggCap />
            {/* The spaces share the egg's width, so they know how many there are. */}
            <div className="egg-spaces" style={{ '--spaces': carWidths(cars) } as CSSProperties}>
              {cars.map((car, i) => (
                <div
                  key={i}
                  className={`egg-space ${car.letter.length > 2 ? 'chunk' : ''} ${i < placed.length ? 'filled' : ''} ${i === slot && stage === 'spell' ? 'next' : ''} ${lit === i ? 'lit' : ''} ${groups[i] ? `together together-${car.group % 3}` : ''}`}
                  data-space={word ? undefined : 'sound'}
                >
                  {placed[i] && <span className="space-letter">{showLetter(placed[i].letter)}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </FrameScene>
      )}
      <FrameAnswers className="egg-answers">
        <button
          className="replay egg-replay"
          onClick={s.replay}
          aria-label={word ? 'Hear the word again' : 'Hear the sound again'}
        >
          🔊
        </button>
        <div className="egg-tray">
        {tray.map((c, i) => (
          <button
            key={c.id}
            className={`tile egg-tile ${c.letter.length > 2 ? 'chunk' : ''} egg-${i % 4} ${faded.includes(c.id) ? 'faded' : ''} ${bounce === c.id ? 'bounce' : ''} ${glowing && fitsSlot(nest, c, slot) ? 'glow' : ''} ${c.slot !== undefined && c.slot === slot && shed[slot] ? 'from-shed' : ''} ${drag?.id === c.id ? 'dragging' : ''}`}
            style={drag?.id === c.id ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined}
            data-right={import.meta.env.DEV && fitsSlot(nest, c, slot) ? '' : undefined}
            onPointerDown={(e) => down(e, c)}
            onPointerMove={(e) => move(e, c)}
            onPointerUp={(e) => up(e, c)}
            onPointerCancel={() => {
              dragRef.current = null;
              setDrag(null);
            }}
            onClick={(e) => {
              if (afterDrag.current) return;
              pick(c, e.currentTarget);
            }}
          >
            {showLetter(c.letter)}
          </button>
        ))}
        </div>
        {next && (
          <button
            className="play egg-next"
            aria-label="Next egg"
            onClick={() => {
              stopSpeaking();
              onDone(result.current!.outcome, result.current!.wrongTaps);
            }}
          >
            ➜
          </button>
        )}
      </FrameAnswers>
    </div>
  );
}

/** A letter egg: taller than wide, and never much wider than tall, or it stops looking like an egg. */
const EGG_TILE: TileLook = { aspect: 84 / 104, letters: 0.54, words: 0.5, max: 112, widest: 1.1 };

const SHELL = '#fff4d6';
const OUTLINE = '#2b2d42';
const EGG_W = 300;
const EGG_H = 270;
// The crack runs along this zigzag; the cap is the egg above it, the shell the egg below.
const ZIG = 'M62 130 L88 112 L112 134 L138 110 L162 134 L188 112 L212 134 L238 120';
const CAP = `M62 130 C62 70 100 20 150 20 C200 20 238 70 238 120 L238 120 L212 134 L188 112 L162 134 L138 110 L112 134 L88 112 Z`;
const SHELL_BOTTOM = `M62 130 L88 112 L112 134 L138 110 L162 134 L188 112 L212 134 L238 120 C240 200 200 244 150 244 C100 244 60 200 62 130 Z`;

function EggBack() {
  return (
    <svg className="egg-layer" viewBox={`0 0 ${EGG_W} ${EGG_H}`} aria-hidden="true">
      <ellipse cx="150" cy="232" rx="140" ry="30" fill="#a96f2a" stroke={OUTLINE} strokeWidth="4" />
      <ellipse cx="150" cy="150" rx="82" ry="70" fill="#f1d9a5" />
    </svg>
  );
}

function EggFront({ progress }: { progress: number }) {
  return (
    <svg className="egg-layer" viewBox={`0 0 ${EGG_W} ${EGG_H}`} aria-hidden="true">
      <path className="shell-bottom" d={SHELL_BOTTOM} fill={SHELL} stroke={OUTLINE} strokeWidth="4" strokeLinejoin="round" />
      <circle cx="104" cy="196" r="9" fill="#ff6b6b" opacity="0.8" />
      <circle cx="194" cy="188" r="8" fill="#5b4ba8" opacity="0.8" />
      <path className="egg-crack" d={ZIG} pathLength="100" strokeDasharray="100" strokeDashoffset={100 - progress * 100} fill="none" stroke={OUTLINE} strokeWidth="5" strokeLinejoin="round" />
      <path d="M20 220 Q60 200 80 232 Q110 252 150 254 Q200 252 224 232 Q250 204 282 220 Q280 262 150 266 Q20 262 20 220Z" fill="#c98a3c" stroke={OUTLINE} strokeWidth="4" strokeLinejoin="round" />
    </svg>
  );
}

function EggCap() {
  return (
    <svg className="egg-layer egg-cap" viewBox={`0 0 ${EGG_W} ${EGG_H}`} aria-hidden="true">
      <path d={CAP} fill={SHELL} stroke={OUTLINE} strokeWidth="4" strokeLinejoin="round" />
      <circle cx="118" cy="70" r="9" fill="#2bb5b5" opacity="0.8" />
      <circle cx="184" cy="92" r="10" fill="#ffc94d" opacity="0.9" />
    </svg>
  );
}

/** The round's last egg: three taps crack it, then the stars and the babies hatched. */
function GoldenEgg({ reward, onHome, onNursery, play }: { reward: EggReward; onHome: () => void; onNursery: () => void; play: Play<EggScene> | null }) {
  const [taps, setTaps] = useState(0);
  const tapsNow = useRef(0);
  const gone = useRef(false);
  const open = taps >= 3;

  // In 3D the golden egg is the egg in the nest, turned to gold. A picture that arrives late catches up.
  useEffect(() => {
    if (!play) return;
    play.release();
    play.scene.newEgg([], true);
    if (tapsNow.current >= 3) play.scene.hatched(reward.golden.id);
    else if (tapsNow.current) play.scene.landed(tapsNow.current, 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);

  useEffect(() => {
    gone.current = false;
    say(L.goldenEgg());
    return () => {
      gone.current = true;
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    (async () => {
      sfx.cheep();
      await say(babyLine(reward.golden));
      if (gone.current) return;
      sfx.sparkle();
      beep.win();
      await say([L.finish(reward.stars), L.hatched(reward.hatched)]);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const tap = () => {
    if (tapsNow.current >= 3) return;
    sfx.crack();
    const n = ++tapsNow.current;
    setTaps(n);
    play?.scene.landed(n, 3);
    if (n >= 3) void play?.scene.hatch(reward.golden.id);
  };
  const tapLabel = `Golden egg: tap it ${3 - taps} more ${3 - taps === 1 ? 'time' : 'times'}`;
  const buttons = (
    <>
      <button className="play" onClick={onHome} aria-label="Done">
        ✔
      </button>
      <button className="round scene-round" onClick={onNursery} aria-label="My babies">
        <NestIcon />
      </button>
    </>
  );

  if (play) {
    // The egg and its baby are in the 3D picture: the whole picture is the button, and the
    // stars and the way on wait where the answers were.
    return (
      <div className="egg-play gf-through">
        <FrameScene className="egg-stage egg-3d" role="group" aria-label={open ? 'You hatched' : 'Golden egg'}>
          {!open && <button className="golden-egg golden-tap" onClick={tap} aria-label={tapLabel} />}
          {open && reward.golden.isNew && <span className="new-badge egg-new3d">New!</span>}
        </FrameScene>
        <FrameAnswers className="egg-answers golden-answers">
          {open && (
            <>
              <div className="prize-stars">+{reward.stars} ⭐</div>
              <div className="prize-hatched">{L.hatched(reward.hatched).text}</div>
              <div className="home-buttons">{buttons}</div>
            </>
          )}
        </FrameAnswers>
      </div>
    );
  }

  return (
    <div className="prize golden-prize" role="dialog" aria-label={open ? 'You hatched' : 'Golden egg'}>
      {!open ? (
        <button className={`golden-egg crack-${taps}`} onClick={tap} aria-label={tapLabel}>
          <svg viewBox="0 0 160 200" aria-hidden="true">
            <path d="M80 8C46 8 14 70 14 124c0 44 30 68 66 68s66-24 66-68C146 70 114 8 80 8z" fill="#ffd43b" stroke={OUTLINE} strokeWidth="5" />
            <path d="M40 50C52 30 66 20 80 20" stroke="#fff8d6" strokeWidth="8" fill="none" strokeLinecap="round" />
            {taps >= 1 && <path d="M70 70 L88 88 L72 104" stroke={OUTLINE} strokeWidth="5" fill="none" strokeLinejoin="round" />}
            {taps >= 2 && <path d="M88 88 L116 80 M72 104 L48 120 L66 138" stroke={OUTLINE} strokeWidth="5" fill="none" strokeLinejoin="round" />}
          </svg>
        </button>
      ) : (
        <>
          <div className="prize-sticker egg-gold-baby">
            <Baby id={reward.golden.id} size={190} shell />
            {reward.golden.isNew && <span className="new-badge">New!</span>}
          </div>
          <div className="prize-stars">+{reward.stars} ⭐</div>
          <div className="prize-hatched">{L.hatched(reward.hatched).text}</div>
        </>
      )}
      <div className="home-buttons">{open && buttons}</div>
    </div>
  );
}
