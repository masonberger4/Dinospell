import { FrameAnswers, FrameScene, GameFrame } from '../frame/GameFrame';
import { useStage3D } from '../frame/Stage3D';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { WornContext } from '../wornContext';
import { ShieldIcon } from '../components/Icons';
import { BlendIt, SoundHunt } from '../components/Activities';
import type { Mood } from '../components/Bip';
import { BipFlat } from '../components/BipFlat';
import { stickerById } from '../components/Stickers';
import { PresentPick, WRAPPING, useGift } from '../components/PresentPick';
import type { Card, Outcome } from '../engine/scheduler';
import type { NinjaPlace, NinjaScene } from '../three/ninja';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L, SHORT_OPENING_AFTER, nextReaction, type Line } from '../lines';
import { BIP_HEARTS } from './battle';
import type { NinjaState } from './ninja';
import { askedPlace, type NinjaBoss } from './ninjaBosses';
import type { Reward } from './BattleShell';
import { Hearts } from './Hearts';
import { PowerMeter } from './PowerMeter';
import { charge } from './power';
import { bumpLagMs } from '../three/look';
import './ninja3d.css';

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

/** How long a right answer's scroll takes to reach Bip's hand (CATCH_S in src/three/ninja.ts), in milliseconds. */
const CATCH_MS = 300;

/**
 * Ninja Bip: every right answer throws a star. The boss's minions pop one by
 * one, then the boss comes in for the rest of the round (see ninjaHit). The
 * learning engine still picks every question; this only turns answers into
 * stars and bumps.
 *
 * Where the device can draw 3D, the mission is a 3D scene behind the frame (src/three/ninja.ts)
 * and the answers are scrolls standing in it: a right one flies to Bip's hand and he throws
 * his star. Without 3D the flat drawing is the picture, and the answers are the usual tiles.
 */
export function NinjaShell(p: Props) {
  const { power = 0, supers = 0 } = p;
  // Bought outfits cannot change while a round is played, so the arena reads them once.
  const worn = useContext(WornContext);
  const answers = useRef<HTMLDivElement>(null);
  const [place] = useState(() => askedPlace() ?? p.place);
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
  const phaseNow = useRef(s.phase);
  phaseNow.current = s.phase;
  // A question that has been tapped keeps the picture it has: a 3D scene that is only now
  // ready waits for the next question, and so it does while a star is in the air or the prize is up.
  const [tappedQ, setTappedQ] = useState<number | null>(null);
  const s3 = useStage3D<NinjaScene>(
    () =>
      import('../three/ninja').then((m) =>
        m.ninjaScene({ place, kind: p.boss.id, worn, start: () => (!entered.current ? 'none' : phaseNow.current === 'boss' ? 'boss' : 'bot') }),
      ),
    { hold: tappedQ === p.qKey || busy || s.won },
  );
  const flat = s3.mode === 'off';
  const stage = useRef<NinjaScene | null>(null);
  const play = useRef(s3.play);
  play.current = s3.play;
  stage.current = s3.play?.scene ?? null;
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
    return () => {
      live.current = false;
      gone.current = true;
      stopSpeaking();
    };
  }, []);

  // The picture is ready: the 3D scene, or the flat drawing where there is no 3D. A new mission
  // opens here. A mission already under way gets its minion back on stage.
  useEffect(() => {
    if (s3.mode === 'wait') return;
    // StrictMode runs this twice on the first render: the first run must not start the opening.
    let mine = true;
    (async () => {
      await Promise.resolve();
      if (!mine) return;
      const h = s3.play?.scene;
      h?.setShield(shieldRef.current);
      if (entered.current) {
        if (h && phaseNow.current === 'bots') h.botIn(moreRef.current);
        return;
      }
      await say(L.ninjaIntro(p.boss));
      if (!mine || introCut.current) return;
      if (h) {
        if (p.newPlace && place === 'castle') await say(L.newPlace('castle'));
        if (!mine || introCut.current) return;
        sfx.whoosh();
        await h.botIn(moreRef.current);
        if (!mine || introCut.current) return;
        if (!returning) await say(L.ninjaGo());
      }
      if (mine && !introCut.current) finishIntro();
    })();
    return () => {
      mine = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s3.mode]);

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
      setTappedQ(p.qKey);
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
    onRight: (shown: boolean, tile: { index: number }, wrongTaps: number) => {
      // Minions stay silent; a hit that wins leaves no next question, so its reaction is never said.
      reaction.current = s.phase === 'boss' ? nextReaction(p.boss.id) : null;
      // The same rule the app applies when the answer is reported.
      const c = charge(powerRef.current, wrongTaps);
      // In 3D the answer's scroll flies to Bip's hand first, and the throw and its sounds follow it.
      const scroll = play.current ? answers.current?.querySelectorAll<HTMLElement>('.choices button.tile')[tile.index] : undefined;
      const caught = play.current && scroll ? play.current.fly(scroll, { object: play.current.scene.hand, size: 0.5, dur: CATCH_MS / 1000, arc: 0.9 }) : undefined;
      const lead = caught ? CATCH_MS : 0;
      const after = (ms: number, fn: () => void) => void (ms ? setTimeout(fn, ms) : fn());
      if (c.super) {
        glowRef.current = true;
        setGlow(true);
        after(lead, sfx.charge);
        setTimeout(sfx.boom, lead + 760);
        setTimeout(sfx.sparkle, lead + 820);
      } else {
        after(lead, sfx.whoosh);
        setTimeout(sfx.hit, lead + 560);
        if (wrongTaps === 0) {
          setFill(c.power);
          sfx.pip(c.power);
        }
      }
      setBusy(true);
      attack.current = stage.current?.throwStar(shown, c.super, caught) ?? new Promise((r) => setTimeout(r, c.super ? 1200 : 600));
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
      {s3.stage}
      <FrameScene className={`arena arena-${place} ${s3.mode === 'on' ? 'arena-3d' : ''}`}>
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
      <FrameAnswers className={`battle-panel ${busy ? 'busy' : ''}`} ref={answers}>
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
