import { useCallback, useEffect, useRef, useState } from 'react';
import { BlendIt, SoundHunt } from '../components/Activities';
import type { Mood } from '../components/Bip';
import { BipFlat } from '../components/BipFlat';
import { stickerById, TREASURE_STICKERS } from '../components/Stickers';
import type { Card, Outcome } from '../engine/scheduler';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L } from '../lines';
import type { Reward } from './BattleShell';
import { PowerMeter } from './PowerMeter';
import { charge } from './power';
import { volcanoSize, type VolcanoState } from './volcano';
import { Backdrop, Confetti, Volcano } from './VolcanoScene';

interface Props {
  state: VolcanoState;
  /** Questions still to ask, the one on screen included. */
  left: number;
  /** Ids of the treasures found, the one just won included. */
  found: string[];
  /** Pips full in the power meter, and the super jumps this run. */
  power?: number;
  supers?: number;
  /** The run already started (coming back from a bonus sound). */
  entered: boolean;
  onEntered: () => void;
  card: Card | null;
  qKey: number;
  introduced: string[];
  onAnswer: (o: Outcome, wrongTaps: number) => void;
  reward: Reward | null;
  onHome: () => void;
  onScene: () => void;
}

/** How long Bip takes to run in, and to hop onto a stone or off it. */
const RUN_MS = 700;
const HOP_MS = 450;

interface Spot {
  x: number;
  y: number;
  /** Milliseconds the move takes; 0 is a cut. */
  ms: number;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Volcano run, paced "wait": each question is one lava stream. Bip runs to
 * the edge and stops, the stones rise, and he asks. A right tap hops him onto
 * that stone and over to the far bank while he says his praise; a wrong tap
 * sinks the stone and he wobbles. Bip never falls and a run never goes back.
 * The learning engine still picks every question; the answer tiles are the stones.
 */
export function VolcanoShell(p: Props) {
  const { power = 0, supers = 0 } = p;
  // The power meter: `fill` shows a pip the moment it fills, before the app's meter catches up; `glow` lights all three on a super.
  const powerRef = useRef(power);
  powerRef.current = power;
  const [fill, setFill] = useState<number | null>(null);
  const [glow, setGlow] = useState(false);
  const glowRef = useRef(false);
  useEffect(() => {
    setFill(null);
  }, [power]);
  // The app saved the bonus star: the pips empty one by one and the star flies to the count.
  useEffect(() => {
    if (!glowRef.current) return;
    glowRef.current = false;
    setGlow(false);
  }, [supers]);
  const box = useRef<HTMLDivElement>(null);
  const bankL = useRef<HTMLDivElement>(null);
  const bankR = useRef<HTMLDivElement>(null);
  const volcano = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(p.entered);
  const [arrivedFor, setArrivedFor] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [pos, setPos] = useState<Spot>({ x: -200, y: 0, ms: 0 });
  const [hop, setHop] = useState<'' | 'hop' | 'super'>('');
  const [wobbling, setWobbling] = useState(false);
  const [fly, setFly] = useState<{ key: number; from: Spot; going: boolean } | null>(null);
  const [confetti, setConfetti] = useState(false);
  const [showPrize, setShowPrize] = useState(false);
  const [prizeShown, setPrizeShown] = useState(false);
  const attack = useRef<Promise<void>>(Promise.resolve());
  const ended = useRef(false);
  const gone = useRef(false);
  /** A tap ended the opening talk. */
  const introCut = useRef(false);
  const entered = useRef(p.entered);
  const rest = useRef<'edge' | 'far' | 'foot'>('edge');
  const finishIntro = () => {
    if (entered.current) return;
    entered.current = true;
    setReady(true);
    p.onEntered();
  };

  /** Where Bip's feet go, in pixels inside the scene. */
  const spot = (where: 'edge' | 'far' | 'foot' | HTMLElement, ms: number): Spot => {
    const b = box.current?.getBoundingClientRect();
    const l = bankL.current?.getBoundingClientRect();
    const r = bankR.current?.getBoundingClientRect();
    if (!b || !l || !r) return { x: 0, y: 0, ms };
    const y = l.top - b.top + 10;
    if (where === 'edge') return { x: l.left - b.left + l.width * 0.6, y, ms };
    if (where === 'far') return { x: r.left - b.left + r.width * 0.3, y, ms };
    if (where === 'foot') {
      const v = volcano.current?.getBoundingClientRect();
      return { x: v ? v.left - b.left + v.width / 2 : r.left - b.left + r.width * 0.6, y, ms };
    }
    const s = where.getBoundingClientRect();
    return { x: s.left - b.left + s.width / 2, y: s.top - b.top + 14, ms };
  };

  useEffect(() => {
    gone.current = false;
    if (!p.entered) {
      (async () => {
        await say(L.volcanoGo());
        if (!gone.current && !introCut.current) finishIntro();
      })();
    }
    return () => {
      gone.current = true;
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Each stream: Bip runs in from the left to the edge, stops, and the stones rise. He asks once he is there.
  useEffect(() => {
    rest.current = 'edge';
    setPos({ ...spot('edge', 0), x: -120 });
    let mine = true;
    const t = setTimeout(() => {
      setPos(spot('edge', RUN_MS));
      setTimeout(() => mine && setArrivedFor(p.qKey), RUN_MS);
    }, 30);
    return () => {
      mine = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.qKey]);

  // A resized window moves the banks: Bip stays where he stands.
  useEffect(() => {
    const onResize = () => setPos(spot(rest.current, 0));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Bip hops onto the stone, then over to the far bank. */
  const jump = async (index: number, superJump: boolean) => {
    const stone = box.current?.querySelectorAll<HTMLElement>('.choices .tile')[index];
    if (superJump) sfx.rocket();
    setHop(superJump ? 'super' : 'hop');
    if (stone) setPos(spot(stone, HOP_MS));
    sfx.whoosh();
    await wait(HOP_MS);
    if (gone.current) return;
    setPos(spot('far', HOP_MS));
    rest.current = 'far';
    await wait(HOP_MS);
    if (gone.current) return;
    setHop('');
    if (superJump) sfx.sparkle();
  };

  const flyStar = (from: Spot) => {
    const key = Date.now();
    setFly({ key, from, going: false });
    setTimeout(() => setFly((f) => (f && f.key === key ? { ...f, going: true } : f)), 30);
    setTimeout(() => setFly((f) => (f && f.key === key ? null : f)), 1000);
  };

  // The last stream is crossed: Bip runs to the foot of the volcano, which puffs confetti. Then the prize.
  useEffect(() => {
    if (!p.state.won || !p.reward || ended.current) return;
    ended.current = true;
    setShowPrize(true);
    (async () => {
      await attack.current;
      if (gone.current) return;
      rest.current = 'foot';
      setPos(spot('foot', RUN_MS));
      await wait(RUN_MS);
      if (gone.current) return;
      setConfetti(true);
      beep.win();
      sfx.sparkle();
      await say(L.volcanoWin());
      if (gone.current) return;
      setPrizeShown(true);
      sfx.sparkle();
      const name = stickerById(p.reward!.sticker)?.name;
      if (name) await say(L.treasure(name));
      if (gone.current) return;
      await say(L.finish(p.reward!.stars));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.state.won, p.reward]);

  const onMood = useCallback((m: Mood) => void m, []);
  const battle = {
    onMood,
    onTap: () => {
      introCut.current = true;
      finishIntro();
    },
    onMiss: () => {
      sfx.boing();
      setWobbling(true);
      setTimeout(() => setWobbling(false), 600);
    },
    onRight: (_shown: boolean, tile: { choice: string; index: number }, wrongTaps: number) => {
      // The same rule the app applies when the answer is reported.
      const c = charge(powerRef.current, wrongTaps);
      if (c.super) {
        glowRef.current = true;
        setGlow(true);
      } else if (wrongTaps === 0) {
        setFill(c.power);
        sfx.pip(c.power);
      }
      setBusy(true);
      flyStar(pos);
      attack.current = jump(tile.index, c.super);
      return c.super ? L.superJump() : undefined;
    },
  };
  const onDone = async (o: Outcome, wrongTaps: number) => {
    await attack.current;
    setBusy(false);
    p.onAnswer(o, wrongTaps);
  };

  const card = p.card;
  const size = volcanoSize(p.state.crossed, p.left);
  const muted = !ready || arrivedFor !== p.qKey;
  const sticker = p.reward ? stickerById(p.reward.sticker) : null;
  return (
    <div className="battle volcano">
      <div className="vol" ref={box}>
        <Backdrop />
        <Volcano ref={volcano} size={size} />
        {confetti && <Confetti />}
        <div className="hud hud-stars" aria-label={`Stars this run: ${p.state.crossed + supers}`}>
          <span className="hud-name">⭐ {p.state.crossed + supers}</span>
        </div>
        <div className="hud hud-meter" aria-label="Bip's power">
          <span className="hud-name">Bip</span>
          <PowerMeter power={fill ?? power} glow={glow} />
        </div>
        <div className="vol-lava">
          <div className="vol-bank vol-bank-l" ref={bankL} />
          <div className="vol-bank vol-bank-r" ref={bankR} />
          <div className={`battle-panel ${busy ? 'busy' : ''}`}>
            {card && !p.state.won && (
              card.kind === 'sound' ? (
                <SoundHunt key={p.qKey} card={card} introduced={p.introduced} onDone={onDone} battle={battle} muted={muted} />
              ) : (
                <BlendIt key={p.qKey} card={card} introduced={p.introduced} onDone={onDone} battle={battle} muted={muted} />
              )
            )}
          </div>
        </div>
        <div
          className="vol-bip"
          style={{ left: pos.x, top: pos.y, transitionDuration: `${pos.ms}ms` }}
          data-spot={rest.current}
        >
          <div className={`vol-bip-in ${hop} ${wobbling && !hop ? 'wobble' : ''}`} style={{ animationDuration: `${HOP_MS * 2}ms` }}>
            <BipFlat mood={p.state.won ? 'cheer' : 'happy'} size={110} />
          </div>
        </div>
        {fly && (
          <span
            key={fly.key}
            className="vol-fly"
            style={fly.going ? { left: 'calc(100% - 60px)', top: 22 } : { left: fly.from.x, top: fly.from.y - 100 }}
          >
            ⭐
          </span>
        )}
      </div>
      {showPrize && p.reward && (
        <div className={`prize ${prizeShown ? '' : 'prize-wait'}`} role="dialog" aria-label="You finished the run">
          <div className="prize-sticker">{sticker?.art ?? '🎁'}</div>
          <div className="prize-stars">+{p.reward.stars} ⭐</div>
          <div className="treasure-slots" aria-label={`${p.found.length} of ${TREASURE_STICKERS.length} treasures found`}>
            {TREASURE_STICKERS.map((t) => (
              <span key={t.id} className={p.found.includes(t.id) ? 'got' : 'missing'}>
                {p.found.includes(t.id) ? t.art : '❔'}
              </span>
            ))}
          </div>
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
