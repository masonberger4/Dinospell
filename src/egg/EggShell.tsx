import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { showLetter } from '../content';
import type { Mood } from '../components/Bip';
import { BipFlat } from '../components/BipFlat';
import { Baby } from '../components/Babies';
import { NestIcon } from '../components/Icons';
import type { Card, Outcome } from '../engine/scheduler';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L } from '../lines';
import { buildTrain, fitsSlot, helpFor, shedCars, trainOutcome, visibleCrates, type Crate } from '../train/train';
import { kindName } from './babies';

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
  /** Eggs hatched so far this round, and the most it runs: the strip across the top. */
  asked: number;
  limit: number;
  /** The babies this round's eggs brought, in order. */
  babies: string[];
  /** Bip's opening words were already said (coming back from a bonus sound). */
  entered: boolean;
  onEntered: () => void;
  /** An egg's word is full: the app picks the baby it brings. */
  onHatch: () => Hatched;
  onAnswer: (o: Outcome, wrongTaps: number) => void;
  reward: EggReward | null;
  onHome: () => void;
  onNursery: () => void;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const praiseKind = (o: Outcome) => (o === 'clean' ? 'clean' : o === 'shown' ? 'shown' : 'tried');
const babyLine = (b: Hatched) => (b.isNew ? L.newBaby(kindName(b.id)) : L.baby(kindName(b.id)));

/**
 * Egg hatch: Bip says a word, the child drops a lettered egg into each space of a cracked egg
 * in order, and a full word hatches a baby. Flat SVG and CSS; tap an egg or drag it to the egg.
 */
export function EggShell(p: Props) {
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
    <div className="egg">
      <div className="egg-strip" role="img" aria-label={`Egg ${Math.min(p.asked + 1, p.limit)} of ${p.limit}, then the golden egg`}>
        {Array.from({ length: p.limit }, (_, i) => (
          <span key={i} className={`mini-egg ${p.babies[i] ? 'hatched' : i === p.asked && !p.reward ? 'here' : ''}`}>
            {p.babies[i] && <Baby id={p.babies[i]} size={34} />}
          </span>
        ))}
        <span className="mini-egg golden-mini" />
      </div>
      {p.card && !p.reward && (
        <EggQuestion
          key={p.qKey}
          card={p.card}
          introduced={p.introduced}
          muted={!ready}
          onTap={() => {
            introCut.current = true;
            finishIntro();
          }}
          onHatch={p.onHatch}
          onDone={p.onAnswer}
        />
      )}
      {p.reward && <GoldenEgg reward={p.reward} onHome={p.onHome} onNursery={p.onNursery} />}
    </div>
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
}: {
  card: Card;
  introduced: string[];
  muted: boolean;
  onTap: () => void;
  onHatch: () => Hatched;
  onDone: (o: Outcome, wrongTaps: number) => void;
}) {
  const word = card.kind === 'sound' ? null : card.target;
  const [nest] = useState(() => buildTrain(card, introduced));
  const { cars } = nest;
  const [placed, setPlaced] = useState<Crate[]>([]);
  const [faded, setFaded] = useState<string[]>([]);
  const [bounce, setBounce] = useState<string | null>(null);
  const [wrongBySlot, setWrongBySlot] = useState<number[]>(() => cars.map(() => 0));
  const [lit, setLit] = useState(-1);
  const [mood, setMood] = useState<Mood>('talk');
  const [stage, setStage] = useState<'spell' | 'shake' | 'open'>('spell');
  const [baby, setBaby] = useState<Hatched | null>(null);
  const [next, setNext] = useState(false);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const wrongRef = useRef(wrongBySlot);
  const placedRef = useRef<Crate[]>([]);
  const result = useRef<{ outcome: Outcome; wrongTaps: number } | null>(null);
  const busy = useRef(false);
  const tapped = useRef(false);
  const alive = useRef(true);
  const nestEl = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const afterDrag = useRef(false);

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
  const glowing = stage === 'spell' && helpFor(wrongBySlot[slot] ?? 0) === 'glow';
  const shed = shedCars(cars);
  const tray = stage === 'spell' ? visibleCrates(nest, new Set(placed.map((c) => c.id)), slot) : [];

  const hatch = async () => {
    const res = trainOutcome(wrongRef.current);
    result.current = res;
    setMood('cheer');
    beep.yes();
    // A word's letters light in turn, each saying its sound; a sound card already said its own.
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
    setStage('shake');
    sfx.crack();
    await wait(700);
    if (!alive.current) return;
    const b = onHatch();
    setBaby(b);
    setStage('open');
    sfx.cheep();
    setNext(true);
    await say([L.praise(praiseKind(res.outcome)), babyLine(b)]);
  };

  const pick = async (crate: Crate) => {
    if (busy.current || faded.includes(crate.id)) return;
    tapped.current = true;
    onTap();
    const at = placedRef.current.length;
    if (fitsSlot(nest, crate, at)) {
      sfx.clank();
      const after = [...placedRef.current, crate];
      placedRef.current = after;
      setPlaced(after);
      const car = cars[at];
      if (car.plays) say(L.pure(car.sound, car.clip));
      if (after.length === cars.length) {
        busy.current = true;
        await hatch();
      }
      return;
    }
    beep.oops();
    const wrong = wrongRef.current.map((w, i) => (i === at ? w + 1 : w));
    wrongRef.current = wrong;
    setWrongBySlot(wrong);
    // A spare, or a wrong sound egg, wobbles away and stays out; an egg for a later space wobbles back.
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
    if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) pick(c);
  };

  const groups = cars.map((c) => cars.filter((x) => x.group === c.group).length > 1);
  return (
    <div className={`egg-play stage-${stage}`}>
      <div className="egg-stage">
        <div className={`egg-bip ${mood === 'cheer' ? 'cheer' : ''}`}>
          <BipFlat mood={mood} size={150} />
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
            <div className="egg-spaces">
              {cars.map((car, i) => (
                <div
                  key={i}
                  className={`egg-space ${i < placed.length ? 'filled' : ''} ${i === slot && stage === 'spell' ? 'next' : ''} ${lit === i ? 'lit' : ''} ${groups[i] ? `together together-${car.group % 3}` : ''}`}
                  data-space={word ? undefined : 'sound'}
                >
                  {placed[i] && <span className="space-letter">{showLetter(placed[i].letter)}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
        <button
          className="replay egg-replay"
          onClick={() => {
            tapped.current = true;
            say(word ? L.word(word) : L.sound(card.target));
          }}
          aria-label={word ? 'Hear the word again' : 'Hear the sound again'}
        >
          🔊
        </button>
      </div>
      <div className="egg-tray">
        {tray.map((c, i) => (
          <button
            key={c.id}
            className={`tile egg-tile egg-${i % 4} ${faded.includes(c.id) ? 'faded' : ''} ${bounce === c.id ? 'bounce' : ''} ${glowing && fitsSlot(nest, c, slot) ? 'glow' : ''} ${c.slot !== undefined && c.slot === slot && shed[slot] ? 'from-shed' : ''} ${drag?.id === c.id ? 'dragging' : ''}`}
            style={drag?.id === c.id ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined}
            data-right={import.meta.env.DEV && fitsSlot(nest, c, slot) ? '' : undefined}
            onPointerDown={(e) => down(e, c)}
            onPointerMove={(e) => move(e, c)}
            onPointerUp={(e) => up(e, c)}
            onPointerCancel={() => {
              dragRef.current = null;
              setDrag(null);
            }}
            onClick={() => {
              if (afterDrag.current) return;
              pick(c);
            }}
          >
            {showLetter(c.letter)}
          </button>
        ))}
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
      </div>
    </div>
  );
}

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
function GoldenEgg({ reward, onHome, onNursery }: { reward: EggReward; onHome: () => void; onNursery: () => void }) {
  const [taps, setTaps] = useState(0);
  const gone = useRef(false);
  const open = taps >= 3;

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
    if (open) return;
    sfx.crack();
    setTaps((t) => t + 1);
  };

  return (
    <div className="prize golden-prize" role="dialog" aria-label={open ? 'You hatched' : 'Golden egg'}>
      {!open ? (
        <button className={`golden-egg crack-${taps}`} onClick={tap} aria-label={`Golden egg: tap it ${3 - taps} more ${3 - taps === 1 ? 'time' : 'times'}`}>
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
            <Baby id={reward.golden.id} size={190} />
            {reward.golden.isNew && <span className="new-badge">New!</span>}
          </div>
          <div className="prize-stars">+{reward.stars} ⭐</div>
          <div className="prize-hatched">{L.hatched(reward.hatched).text}</div>
        </>
      )}
      <div className="home-buttons">
        {open && (
          <>
            <button className="play" onClick={onHome} aria-label="Done">
              ✔
            </button>
            <button className="round scene-round" onClick={onNursery} aria-label="My babies">
              <NestIcon />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
