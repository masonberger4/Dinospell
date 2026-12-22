import { FrameAnswers, FrameScene, GameFrame } from '../frame/GameFrame';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { WornContext } from '../wornContext';
import { ShieldIcon } from '../components/Icons';
import { BlendIt, SoundHunt } from '../components/Activities';
import { load3d, type Mood } from '../components/Bip';
import { BipFlat } from '../components/BipFlat';
import { stickerById } from '../components/Stickers';
import { PresentPick, WRAPPING, useGift } from '../components/PresentPick';
import type { Card, Outcome } from '../engine/scheduler';
import type { NinjaHandle, NinjaPlace } from '../three/ninja';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L, SHORT_OPENING_AFTER, nextReaction, type Line } from '../lines';
import { BIP_HEARTS } from './battle';
import type { NinjaState } from './ninja';
import type { NinjaBoss } from './ninjaBosses';
import type { Reward } from './BattleShell';
import { Hearts } from './Hearts';
import { PowerMeter } from './PowerMeter';
import { charge } from './power';
import { bumpLagMs } from '../three/look';

interface Props {
  boss: NinjaBoss;
  place: NinjaPlace;
  /** The child has never fought in this arena before. */
  newPlace?: boolean;
  state: NinjaState;
  /** Questions still waiting after the one on screen. */
  left: number;
  /** Times this boss was beaten before: from the 4th mission the opening is short. */
  beaten?: number;
  /** The mission already started (coming back from a bonus sound). */
  entered: boolean;
  onEntered: () => void;
  card: Card | null;
  qKey: number;
  introduced: string[];
  onAnswer: (o: Outcome, wrongTaps: number) => void;
  onMiss: () => void;
  /** Pips full in the power meter, and the super stars thrown this round. */
  power?: number;
  supers?: number;
  reward: Reward | null;
  onHome: () => void;
  onScene: () => void;
}

const loadNinja = () => import('../three/ninja');

/**
 * Ninja Bip: every right answer throws a star. The boss's minions pop one by
 * one, then the boss comes in for the rest of the round (see ninjaHit). The
 * learning engine still picks every question; this only turns answers into
 * stars and bumps.
 */
export function NinjaShell(p: Props) {
  const { power = 0, supers = 0 } = p;
  // Bought outfits cannot change while a round is played, so the arena reads them once.
  const worn = useContext(WornContext);
  const el = useRef<HTMLDivElement>(null);
  const stage = useRef<NinjaHandle | null>(null);
  const [flat, setFlat] = useState(false);
  const [ready, setReady] = useState(p.entered);
  // The boss is arriving: Bip waits to ask the question until it is done. A tap ends it.
  const [scene, setScene] = useState(false);
  const [busy, setBusy] = useState(false);
  // The prize's buttons come as soon as the mission is won; its picture waits for the boss to leave.
  const [showPrize, setShowPrize] = useState(false);
  const [prizeShown, setPrizeShown] = useState(false);
  const gift = useGift();
  const attack = useRef<Promise<void>>(Promise.resolve());
  const ended = useRef(false);
  const gone = useRef(false);
  /** A tap ended the opening or the boss's arrival talk. */
  const introCut = useRef(false);
  const sceneCut = useRef(false);
  const entered = useRef(p.entered);
  const returning = (p.beaten ?? 0) >= SHORT_OPENING_AFTER;
  /** The boss's reaction to the last hit, said at the start of the next question. */
  const reaction = useRef<Line | null>(null);
  const finishIntro = () => {
    if (entered.current) return;
    entered.current = true;
    setReady(true);
    p.onEntered();
  };
  const retryLine = useRef(false);
  const live = useRef(true);
  const s = p.state;
  const shieldRef = useRef(s.shield);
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
  // Another minion waits behind this one unless the boss comes after
  // this question: when the questions after it are no more than the bots popped by then.
  const moreRef = useRef(p.left > s.popped + 1);
  useEffect(() => {
    moreRef.current = p.left > s.popped + 1;
  }, [p.left, s.popped]);

  useEffect(() => {
    live.current = true;
    // React's StrictMode (npm run dev) unmounts and mounts again on the first
    // render, so a flag set by the cleanup below must be cleared here.
    gone.current = false;
    // This mount's loading checks its own flag, not live: StrictMode's second mount
    // sets live again before the first mount's loading ends, and that loading would
    // then build a second arena and start the opening again.
    let mine = true;
    const start = !p.entered ? 'none' : s.phase === 'boss' ? 'boss' : 'bot';
    Promise.all([load3d(), loadNinja()])
      .then(async ([v, n]) => {
        if (!mine || !el.current) return;
        if (!v.webglOk()) throw new Error('no webgl');
        const h = n.showNinja(el.current, p.place, start, p.boss.id, worn);
        stage.current = h;
        h.setShield(shieldRef.current);
        if (p.entered) {
          if (s.phase === 'bots') h.botIn(moreRef.current);
          return;
        }
        await say(L.ninjaIntro(p.boss));
        if (!mine || introCut.current) return;
        if (p.newPlace && p.place === 'castle') await say(L.newPlace('castle'));
        if (!mine || introCut.current) return;
        sfx.whoosh();
        await h.botIn(moreRef.current);
        if (!mine || introCut.current) return;
        if (!returning) await say(L.ninjaGo());
        if (mine && !introCut.current) finishIntro();
      })
      .catch(async () => {
        if (!mine) return;
        setFlat(true);
        if (!p.entered) {
          await say(L.ninjaIntro(p.boss));
          if (mine && !introCut.current) finishIntro();
        }
      });
    return () => {
      mine = false;
      live.current = false;
      gone.current = true;
      stopSpeaking();
      stage.current?.unmount();
      stage.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    shieldRef.current = s.shield;
    stage.current?.setShield(s.shield);
  }, [s.shield]);

  // A minion popped: the next one rolls up.
  const popped = useRef(s.popped);
  useEffect(() => {
    if (s.popped === popped.current) return;
    popped.current = s.popped;
    if (s.phase === 'bots') stage.current?.botIn(moreRef.current);
  }, [s.popped, s.phase]);

  // The last minion popped: the boss comes in. The scene starts while rendering,
  // not in the effect below: the question that comes with the boss mounts in this
  // same render, and its own effect runs before this one, so it must already be
  // muted, or it starts its prompt under the boss's lines and asks again after them.
  const [phaseShown, setPhaseShown] = useState(s.phase);
  if (s.phase !== phaseShown) {
    setPhaseShown(s.phase);
    if (s.phase === 'boss') setScene(true);
  }
  const phase = useRef(s.phase);
  useEffect(() => {
    if (s.phase === phase.current) return;
    phase.current = s.phase;
    if (s.phase !== 'boss') return;
    sceneCut.current = false;
    (async () => {
      sfx.stomp();
      await stage.current?.bossIn();
      if (!live.current || sceneCut.current) return;
      // Captain Grumble's words stay the same however often he has been met.
      await say(returning && p.boss.id !== 'grumble' ? L.bossBack(p.boss) : L.bossIn(p.boss));
      if (!live.current || sceneCut.current) return;
      if (!returning) await say(L.bossGo(p.boss, s.bossMax));
      if (live.current && !sceneCut.current) setScene(false);
    })();
  }, [s.phase, s.bossMax, p.boss, returning]);

  // Bip ran out of hearts: the boss bounces about, Bip's hearts fill up
  // again, and the round goes on. "Let's try again!" waits for this
  // question's answer so it never talks over the hint.
  const retries = useRef(s.retries);
  useEffect(() => {
    if (s.retries === retries.current) return;
    retries.current = s.retries;
    retryLine.current = true;
    stage.current?.bossCheer();
  }, [s.retries]);

  // The boss is beaten: away it goes, then the prize.
  useEffect(() => {
    if (!s.won || !p.reward || ended.current) return;
    ended.current = true;
    setShowPrize(true);
    (async () => {
      await attack.current;
      sfx.hit();
      const away = stage.current?.bossAway();
      await say(L.bossBye(p.boss));
      await away;
      if (gone.current) return;
      beep.win();
      stage.current?.cheer();
      setPrizeShown(true);
      await gift.ask(() => gone.current);
      if (gone.current) return;
      await say(L.ninjaWin(p.boss));
      if (gone.current) return;
      await say(L.finish(p.reward!.stars));
    })();
  }, [s.won, p.reward, p.boss]);

  const onMood = useCallback((m: Mood) => stage.current?.setMood(m), []);
  const battle = {
    onMood,
    takeReaction: () => {
      const r = reaction.current;
      reaction.current = null;
      return r;
    },
    onTap: () => {
      introCut.current = true;
      sceneCut.current = true;
      setScene(false);
      finishIntro();
    },
    onMiss: () => {
      sfx.boing();
      if (shieldRef.current) setTimeout(sfx.shield, 300);
      stage.current?.bump(shieldRef.current);
      p.onMiss();
    },
    onRight: (shown: boolean, _tile: unknown, wrongTaps: number) => {
      // Minions stay silent; a hit that wins leaves no next question, so its reaction is never said.
      reaction.current = s.phase === 'boss' ? nextReaction(p.boss.id) : null;
      // The same rule the app applies when the answer is reported.
      const c = charge(powerRef.current, wrongTaps);
      if (c.super) {
        glowRef.current = true;
        setGlow(true);
        sfx.charge();
        setTimeout(sfx.boom, 760);
        setTimeout(sfx.sparkle, 820);
      } else {
        sfx.whoosh();
        setTimeout(sfx.hit, 560);
        if (wrongTaps === 0) {
          setFill(c.power);
          sfx.pip(c.power);
        }
      }
      setBusy(true);
      attack.current = stage.current?.throwStar(shown, c.super) ?? new Promise((r) => setTimeout(r, c.super ? 1200 : 600));
      return c.super ? L.superStar() : undefined;
    },
  };
  const onDone = async (o: Outcome, wrongTaps: number) => {
    await attack.current;
    if (retryLine.current) {
      retryLine.current = false;
      await say(L.tryAgain());
    }
    setBusy(false);
    p.onAnswer(o, wrongTaps);
  };

  const card = p.card;
  const sticker = p.reward ? stickerById(p.reward.sticker) : null;
  const boss = s.phase === 'boss';
  return (
    <GameFrame className="battle ninja">
      <FrameScene className={`arena arena-${p.place}`} ref={el}>
        {flat && (
          <div className="arena-flat">
            <BipFlat mood="happy" size={180} />
            <span className="opp-flat" style={{ opacity: s.won ? 0 : 1 }}>
              {boss ? '👾' : '🤖'}
            </span>
          </div>
        )}
        <div
          className="hud hud-opp"
          aria-label={boss ? `${p.boss.name}: ${s.boss} hearts` : `${p.boss.minions} popped: ${s.popped}`}
        >
          <span className="hud-name">{boss ? p.boss.name : p.boss.minions}</span>
          {boss ? <Hearts n={s.boss} max={s.bossMax} /> : <span className="hearts">💥 {s.popped}</span>}
        </div>
        <div className="hud hud-bip" aria-label={`Bip: ${s.bip} hearts`}>
          <span className="hud-name">Ninja Bip {s.shield && <span className="shield-mark" title="Shield up"><ShieldIcon /></span>}</span>
          <div className="hud-row">
            <Hearts n={s.bip} max={BIP_HEARTS} lagMs={bumpLagMs()} />
            <PowerMeter power={fill ?? power} glow={glow} />
          </div>
        </div>
      </FrameScene>
      {flyStar && (
        <span className="super-star" aria-hidden="true" onAnimationEnd={() => setFlyStar(false)}>
          ⭐ +1
        </span>
      )}
      <FrameAnswers className={`battle-panel ${busy ? 'busy' : ''}`}>
        {card && !s.won && (
          card.kind === 'sound' ? (
            <SoundHunt key={p.qKey} card={card} introduced={p.introduced} onDone={onDone} battle={battle} muted={!ready || scene} />
          ) : (
            <BlendIt key={p.qKey} card={card} introduced={p.introduced} onDone={onDone} battle={battle} muted={!ready || scene} />
          )
        )}
      </FrameAnswers>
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
