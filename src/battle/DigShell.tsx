import { FrameAnswers, FrameScene, GameFrame } from '../frame/GameFrame';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BlendIt, SoundHunt } from '../components/Activities';
import { Bip, type Mood } from '../components/Bip';
import { MuseumIcon } from '../components/Icons';
import { Fossil } from '../components/Fossils';
import type { Card, Outcome } from '../engine/scheduler';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L } from '../lines';
import { BONES, DIG_FEEL, type DigState, type Fossil as FossilInfo } from './dig';
import type { Reward } from './BattleShell';
import { PowerMeter } from './PowerMeter';
import { charge } from './power';

interface Props {
  /** The skeleton in the wall, and whether finishing it makes it gold. */
  fossil: FossilInfo;
  gold: boolean;
  state: DigState;
  /** The dig already started (coming back from a bonus sound). */
  entered: boolean;
  onEntered: () => void;
  card: Card | null;
  qKey: number;
  introduced: string[];
  onAnswer: (o: Outcome, wrongTaps: number) => void;
  /** Pips full in the power meter, and the super moves made this round. */
  power?: number;
  supers?: number;
  reward: Reward | null;
  onHome: () => void;
  onMuseum: () => void;
}

const SAND = '#d9a35f';

/** Where the sample points of a tile sit: 7 by 5 inside its rectangle. */
function samplePoints(r: { x: number; y: number; w: number; h: number }): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) pts.push([r.x + ((i + 0.5) / 7) * r.w, r.y + ((j + 0.5) / 5) * r.h]);
  return pts;
}

/** Distance from point p to the segment a-b. */
function distToSegment(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/**
 * The sand over a question's three choices, on one canvas that is brushed clear
 * with a finger or the mouse. A tile opens once enough of it is brushed; when
 * all three are open the question can be answered. Once Bip has asked, and while
 * nothing is brushed, a hand shows how and then Bip blows the sand away.
 */
function Sand({ onClear, brushedAt, armed }: { onClear: () => void; brushedAt: { current: number }; armed: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hand, setHand] = useState<{ x: number; y: number } | null>(null);
  const [blown, setBlown] = useState(false);
  const clear = useRef(onClear);
  clear.current = onClear;
  const armedNow = useRef(armed);
  armedNow.current = armed;
  /** Starts the idle timers; set by the effect below. */
  const arm = useRef<() => void>(() => {});

  useEffect(() => {
    const cv = canvas.current;
    const box = cv?.parentElement;
    if (!cv || !box) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let live = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const PAD = 6;
    type Rect = { x: number; y: number; w: number; h: number };
    let tiles: Rect[] = [];
    let pts: [number, number][][] = [];
    const brushed: Set<number>[] = [];
    const open: boolean[] = [];

    // The sand: a grainy slab over each tile that is not open.
    const paintSand = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      tiles.forEach((t, i) => {
        if (open[i]) return;
        ctx.fillStyle = SAND;
        ctx.beginPath();
        ctx.roundRect(t.x - PAD, t.y - PAD, t.w + 2 * PAD, t.h + 2 * PAD, 26);
        ctx.fill();
        for (let k = 0; k < (t.w * t.h) / 60; k++) {
          ctx.fillStyle = k % 2 ? 'rgba(168,111,53,0.55)' : 'rgba(247,226,176,0.6)';
          ctx.fillRect(t.x - PAD + Math.random() * (t.w + 2 * PAD), t.y - PAD + Math.random() * (t.h + 2 * PAD), 3, 3);
        }
      });
    };
    // The canvas covers the sandbox, which changes size when the page goes full screen or turns.
    const measure = () => {
      const at = box.getBoundingClientRect();
      cv.width = Math.round(at.width * dpr);
      cv.height = Math.round(at.height * dpr);
      tiles = [...box.querySelectorAll<HTMLElement>('.tile')].map((t) => {
        const r = t.getBoundingClientRect();
        return { x: r.left - at.left, y: r.top - at.top, w: r.width, h: r.height };
      });
      pts = tiles.map(samplePoints);
      tiles.forEach((_, i) => {
        brushed[i] ??= new Set();
        open[i] ??= false;
      });
      paintSand();
    };
    measure();
    let size = `${box.clientWidth}x${box.clientHeight}`;
    const watch = new ResizeObserver(() => {
      const now = `${box.clientWidth}x${box.clientHeight}`;
      if (now === size || !live) return;
      size = now;
      measure();
    });
    watch.observe(box);

    const remaining = () => open.filter((o) => !o).length;
    const finish = () => {
      box.dataset.sand = String(remaining());
      if (remaining() === 0 && live) clear.current();
    };
    box.dataset.sand = String(remaining());

    const openTile = (i: number) => {
      if (open[i]) return;
      open[i] = true;
      const t = tiles[i];
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.roundRect(t.x - PAD - 2, t.y - PAD - 2, t.w + 2 * PAD + 4, t.h + 2 * PAD + 4, 28);
      ctx.fill();
      ctx.restore();
      sfx.tink();
    };

    let idle = 0;
    let idle2 = 0;
    arm.current = () => {
      window.clearTimeout(idle);
      window.clearTimeout(idle2);
      setHand(null);
      // Bip's question comes first: neither line may cut it off.
      if (!armedNow.current) return;
      idle = window.setTimeout(() => {
        const first = tiles.findIndex((_, i) => !open[i]);
        if (first < 0 || !live) return;
        const t = tiles[first];
        setHand({ x: t.x + t.w / 2, y: t.y + t.h / 2 });
        say(L.digBrush());
      }, (DIG_FEEL.helpAfterS * 1000) / 2);
      idle2 = window.setTimeout(async () => {
        if (!live) return;
        setHand(null);
        setBlown(true);
        sfx.whoosh();
        // The tiles open once "Whoosh!" is said: the question's own line would cut it short.
        await Promise.all([say(L.digBlow()), new Promise((r) => setTimeout(r, 700))]);
        if (!live) return;
        open.fill(true);
        finish();
      }, DIG_FEEL.helpAfterS * 1000);
    };
    arm.current();

    let last: [number, number] | null = null;
    const local = (e: PointerEvent): [number, number] => {
      const r = box.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const brushTo = (to: [number, number]) => {
      const from = last ?? to;
      const r = DIG_FEEL.brushPx / 2;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = DIG_FEEL.brushPx;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(to[0], to[1]);
      ctx.stroke();
      ctx.restore();
      sfx.brush();
      brushedAt.current = performance.now();
      tiles.forEach((_, i) => {
        if (open[i]) return;
        pts[i].forEach((p, k) => {
          if (distToSegment(p, from, to) <= r) brushed[i].add(k);
        });
        if (brushed[i].size / pts[i].length >= DIG_FEEL.clearAt) openTile(i);
      });
      last = to;
      finish();
    };
    const down = (e: PointerEvent) => {
      if (remaining() === 0 || (e.target as HTMLElement).closest('button.replay')) return;
      last = null;
      arm.current();
      brushTo(local(e));
    };
    const move = (e: PointerEvent) => {
      if (!last || remaining() === 0 || e.buttons === 0) return;
      arm.current();
      brushTo(local(e));
    };
    const up = () => {
      last = null;
    };
    box.addEventListener('pointerdown', down);
    box.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      live = false;
      watch.disconnect();
      window.clearTimeout(idle);
      window.clearTimeout(idle2);
      box.removeEventListener('pointerdown', down);
      box.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [brushedAt]);

  // Bip has finished asking: the idle timers start.
  useEffect(() => {
    if (armed) arm.current();
  }, [armed]);

  return (
    <>
      <canvas ref={canvas} className={`sand ${blown ? 'blown' : ''}`} aria-hidden="true" />
      {hand && (
        <span className="sand-hand" style={{ left: hand.x, top: hand.y }} aria-hidden="true">
          👆
        </span>
      )}
    </>
  );
}

/** One question with its choices under sand. Answers wait until all three are uncovered. */
function Sandbox(p: { card: Card; introduced: string[]; ready: boolean; onDone: Props['onAnswer']; battle: Parameters<typeof SoundHunt>[0]['battle'] }) {
  const [buried, setBuried] = useState(true);
  // Bip has asked the question (his mood turns to thinking): the hand and the blow may start.
  const [asked, setAsked] = useState(false);
  // The finger that brushed the last sand clear lifts onto a tile: that lift is not an answer.
  // The Sand listeners go when the last tile opens, but the finger often keeps moving, so the
  // gesture is tracked here until it lifts.
  const brushedAt = useRef(0);
  const brushing = useRef(false);
  const parentMood = p.battle!.onMood;
  const onMood = useCallback(
    (m: Mood) => {
      parentMood(m);
      if (m === 'think') setAsked(true);
    },
    [parentMood],
  );
  const battle = { ...p.battle!, onMood };
  const props = { card: p.card, introduced: p.introduced, onDone: p.onDone, battle, muted: !p.ready, buried };
  return (
    <div
      className={`sandbox ${buried ? 'buried' : ''}`}
      onPointerDownCapture={() => {
        brushing.current = buried;
      }}
      onPointerMoveCapture={(e) => {
        if (brushing.current && e.buttons) brushedAt.current = performance.now();
      }}
      onPointerUpCapture={() => {
        if (brushing.current) brushedAt.current = performance.now();
        brushing.current = false;
      }}
      onClickCapture={(e) => {
        if (performance.now() - brushedAt.current < 350) e.stopPropagation();
      }}
    >
      {p.card.kind === 'sound' ? <SoundHunt {...props} /> : <BlendIt {...props} />}
      {buried && <Sand onClear={() => setBuried(false)} brushedAt={brushedAt} armed={asked} />}
    </div>
  );
}

/** Flies a bone from one place to another and resolves when it lands. */
function flyBone(from: DOMRect, to: DOMRect, gold = false): Promise<void> {
  return new Promise((resolve) => {
    const el = document.createElement('span');
    el.textContent = '🦴';
    el.className = gold ? 'bone-fly gold' : 'bone-fly';
    document.body.appendChild(el);
    if (!el.animate) {
      el.remove();
      return resolve();
    }
    const x0 = from.left + from.width / 2 - 20;
    const y0 = from.top + from.height / 2 - 20;
    const x1 = to.left + to.width / 2 - 20;
    const y1 = to.top + to.height / 2 - 20;
    const a = el.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(1) rotate(0deg)` },
        { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 60}px) scale(1.4) rotate(180deg)` },
        { transform: `translate(${x1}px, ${y1}px) scale(0.8) rotate(360deg)` },
      ],
      { duration: 700, easing: 'ease-in-out', fill: 'forwards' },
    );
    a.onfinish = () => {
      el.remove();
      resolve();
    };
  });
}

/**
 * Fossil dig: every question's three choices are buried under sand. Brush them
 * clear, tap the one Bip says, and bones fly to a skeleton in the wall. The
 * learning engine still picks every question; this only turns answers into bones.
 */
export function DigShell(p: Props) {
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
  const [mood, setMood] = useState<Mood>('happy');
  const [ready, setReady] = useState(p.entered);
  const [showPrize, setShowPrize] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const wall = useRef<HTMLDivElement>(null);
  const lastTile = useRef<HTMLElement | null>(null);
  const attack = useRef<Promise<void>>(Promise.resolve());
  const [busy, setBusy] = useState(false);
  const entered = useRef(p.entered);
  const introCut = useRef(false);
  const ended = useRef(false);
  const gone = useRef(false);
  const s = p.state;

  const finishIntro = () => {
    if (entered.current) return;
    entered.current = true;
    setReady(true);
    p.onEntered();
  };

  useEffect(() => {
    // StrictMode (npm run dev) mounts twice: the first mount's talk must end without starting the question.
    gone.current = false;
    let mine = true;
    if (!p.entered) {
      say(L.digIntro()).then(() => {
        if (mine && !introCut.current) finishIntro();
      });
    }
    return () => {
      mine = false;
      gone.current = true;
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The skeleton is finished: it hops and glows and roars, Bip says who it is, then the prize.
  useEffect(() => {
    if (!s.won || !p.reward || ended.current) return;
    ended.current = true;
    (async () => {
      await attack.current;
      if (gone.current) return;
      setCelebrate(true);
      sfx.roar();
      await say(L.digReveal());
      if (gone.current) return;
      setShowPrize(true);
      beep.win();
      sfx.sparkle();
      await say(p.gold ? L.digGold(p.fossil) : L.digFound(p.fossil));
      if (gone.current) return;
      await say(L.finish(p.reward!.stars));
    })();
  }, [s.won, p.reward, p.gold, p.fossil]);

  const onMood = useCallback((m: Mood) => setMood(m), []);
  const battle = {
    onMood,
    onTap: () => {
      introCut.current = true;
      finishIntro();
    },
    onMiss: () => sfx.crumble(),
    onRight: (_shown: boolean, _tile: unknown, wrongTaps: number) => {
      // The same rule the app applies when the answer is reported.
      const c = charge(powerRef.current, wrongTaps);
      if (c.super) {
        glowRef.current = true;
        setGlow(true);
        sfx.sparkle();
      } else if (wrongTaps === 0) {
        setFill(c.power);
        sfx.pip(c.power);
      }
      setBusy(true);
      sfx.tink();
      const tile = lastTile.current;
      const target = wall.current;
      tile?.animate?.([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-14px) scale(1.12)' }], { duration: 300, fill: 'forwards' });
      attack.current = tile && target ? flyBone(tile.getBoundingClientRect(), target.getBoundingClientRect(), c.super) : Promise.resolve();
      return c.super ? L.superDig() : undefined;
    },
  };
  const onDone = async (o: Outcome, wrongTaps: number) => {
    await attack.current;
    setBusy(false);
    p.onAnswer(o, wrongTaps);
  };

  const card = p.card;
  return (
    <GameFrame
      className="battle dig"
      onClickCapture={(e) => {
        lastTile.current = (e.target as HTMLElement).closest<HTMLElement>('.tile');
      }}
    >
      <FrameScene className="dig-top">
        <div className="dig-bip">
          <Bip mood={mood} fill />
          <PowerMeter power={fill ?? power} glow={glow} />
        </div>
        <div className={`dig-wall ${glow ? 'shine' : ''}`} ref={wall} aria-label={`${p.fossil.name} skeleton: ${s.bones} of ${BONES} bones`}>
          <div className={`dig-skeleton ${celebrate ? 'celebrate' : ''} ${celebrate && p.gold ? 'gold' : ''}`}>
            <span className="dig-ghost">
              <Fossil id={p.fossil.id} form="shadow" label="" />
            </span>
            <Fossil id={p.fossil.id} bones={s.bones} pop form={celebrate && p.gold ? 'gold' : 'bone'} />
          </div>
          <span className="dig-count">
            🦴 {s.bones}/{BONES}
          </span>
        </div>
      </FrameScene>
      {flyStar && (
        <span className="super-star" aria-hidden="true" onAnimationEnd={() => setFlyStar(false)}>
          ⭐ +1
        </span>
      )}
      <FrameAnswers className={`battle-panel ${busy ? 'busy' : ''}`}>
        {card && !s.won && <Sandbox key={p.qKey} card={card} introduced={p.introduced} ready={ready} onDone={onDone} battle={battle} />}
      </FrameAnswers>
      {showPrize && p.reward && (
        <div className="prize" role="dialog" aria-label="You found a skeleton">
          <div className="prize-skeleton">
            <Fossil id={p.fossil.id} form={p.gold ? 'gold' : 'bone'} />
          </div>
          <div className="prize-name">{p.gold ? `Golden ${p.fossil.name}` : p.fossil.name}</div>
          <div className="prize-stars">+{p.reward.stars} ⭐</div>
          <div className="home-buttons">
            <button className="play" onClick={p.onHome} aria-label="Done">
              ✔
            </button>
            <button className="round museum-round" onClick={p.onMuseum} aria-label="Museum">
              <MuseumIcon />
            </button>
          </div>
        </div>
      )}
    </GameFrame>
  );
}
