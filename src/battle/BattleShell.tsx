import { FrameAnswers, FrameScene, GameFrame } from '../frame/GameFrame';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { WornContext } from '../wornContext';
import { ShieldIcon } from '../components/Icons';
import { BlendIt, SoundHunt } from '../components/Activities';
import { useStage3D } from '../frame/Stage3D';
import type { Mood } from '../components/Bip';
import { BipFlat } from '../components/BipFlat';
import { stickerById } from '../components/Stickers';
import { PresentPick, WRAPPING, useGift } from '../components/PresentPick';
import type { Card, Outcome } from '../engine/scheduler';
import type { DinoPlace } from './dinoBattle';
import type { ArenaScene, Move } from '../three/arenaScene';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L, SHORT_OPENING_AFTER, nextReaction, type Line } from '../lines';
import { BIP_HEARTS, type BattleState, type Opponent } from './battle';
import { nextAttack } from './attacks';
import { Hearts } from './Hearts';
import { PowerMeter } from './PowerMeter';
import { charge } from './power';
import { bumpLagMs } from '../three/look';
import './battle3d.css';

export interface Reward {
  stars: number;
  sticker: string;
}

interface Props {
  opponent: Opponent;
  state: BattleState;
  /** The opponent already stomped in (coming back from a bonus sound mid-battle). */
  /** Times this opponent was beaten before: from the 4th battle its opening is short. */
  beaten?: number;
  /** The arena, and whether the child has never fought in it before. */
  place?: DinoPlace;
  newPlace?: boolean;
  entered: boolean;
  onEntered: () => void;
  card: Card | null;
  qKey: number;
  introduced: string[];
  /** Report an answer and its wrong taps once its attack has played. */
  onAnswer: (o: Outcome, wrongTaps: number) => void;
  onMiss: () => void;
  /** Pips full in the power meter, and the super moves made this round. */
  power?: number;
  supers?: number;
  /** The level check against the training bot: its own lines, no bumps, no hearts to lose and no power meter. */
  check?: boolean;
  reward: Reward | null;
  onHome: () => void;
  onScene: () => void;
}

/** Seconds a right answer's letter takes to fly into Bip. */
const FLY_S = 0.42;

/**
 * Dino Battle: Bip and a robot dinosaur in a 3D arena, the question below.
 * The question is the attack: a right answer fires Bip's move, a wrong tap
 * lets the opponent bump Bip. The learning engine still picks every question.
 *
 * Where the device can draw 3D, the arena is one picture behind the fight and the answers
 * (src/three/arenaScene.ts): the answers are power cells standing in front of the fighters,
 * the right one flies into Bip before he attacks, and a short scene plays between turns
 * without holding the next question up.
 * Everywhere else it is the flat drawing below with the usual answer tiles. The rules, the
 * buttons, the help and Bip's words are the same in both.
 */
export function BattleShell(p: Props) {
  const { power = 0, supers = 0 } = p;
  // Bought outfits cannot change while a round is played, so the arena reads them once.
  const worn = useContext(WornContext);
  const panel = useRef<HTMLDivElement>(null);
  const entered = useRef(p.entered);
  const ended = useRef(false);
  // A turn with a tap in it: the picture does not change from flat to 3D in the middle of one.
  const [midTurn, setMidTurn] = useState(false);
  const s3 = useStage3D<ArenaScene>(
    () =>
      import('../three/arenaScene').then((m) =>
        m.arenaScene({ kind: p.opponent.kind, entered: () => entered.current, beaten: () => ended.current, worn, place: p.place }),
      ),
    { hold: midTurn },
  );
  const play = s3.play;
  const playRef = useRef(play);
  playRef.current = play;
  const flat = s3.mode === 'off';
  const [ready, setReady] = useState(p.entered);
  const [busy, setBusy] = useState(false);
  // The prize's buttons come as soon as the battle is won; its picture waits for the opponent to leave.
  const [showPrize, setShowPrize] = useState(false);
  const [prizeShown, setPrizeShown] = useState(false);
  const [badge, setBadge] = useState(false);
  const gift = useGift();
  const attack = useRef<Promise<void>>(Promise.resolve());
  const gone = useRef(false);
  /** A tap ended the opening talk. */
  const introCut = useRef(false);
  const beaten = p.beaten ?? 0;
  const returning = beaten >= SHORT_OPENING_AFTER;
  /** The opponent's reaction to the last hit, said at the start of the next question. */
  const reaction = useRef<Line | null>(null);
  /** What the opponent says on arriving: its return line, Boomer's own opening, or the usual one. */
  const opening = () => (p.check ? L.checkIntro() : returning ? L.oppBack(p.opponent.id, beaten) : p.opponent.boss ? L.boomerIntro() : L.oppIntro(p.opponent.name));
  /** Boomer's roar: three steps. */
  const roar = async () => {
    for (let i = 0; i < 3; i++) {
      sfx.roar();
      await new Promise((r) => setTimeout(r, 450));
    }
  };
  const finishIntro = () => {
    if (entered.current) return;
    entered.current = true;
    setReady(true);
    p.onEntered();
  };
  const shieldRef = useRef(p.state.shield);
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

  useEffect(() => {
    // React's StrictMode (npm run dev) unmounts and mounts again on the first
    // render, so a flag set by the cleanup below must be cleared here.
    gone.current = false;
    return () => {
      gone.current = true;
      stopSpeaking();
    };
  }, []);

  // The opponent stomps in on a fresh battle, once its picture is there: the 3D arena, or
  // the flat drawing where there is no 3D.
  useEffect(() => {
    if (s3.mode === 'wait') return;
    const arena = play?.scene;
    arena?.setShield(shieldRef.current);
    if (entered.current) return;
    let live = true;
    const on = () => live && !introCut.current;
    (async () => {
      if (arena) {
        setTimeout(() => live && (p.opponent.boss ? sfx.boom : sfx.stomp)(), 300);
        await arena.intro();
        if (!on()) return;
        if (p.opponent.boss) await roar();
        if (!on()) return;
        await say(opening());
        if (!on()) return;
        if (p.newPlace && p.place && p.place !== 'grass') await say(L.newPlace(p.place));
        if (!on()) return;
        if (!returning) await say(p.check ? L.checkGo() : L.battleGo());
      } else {
        await say(opening());
        if (p.check && on()) await say(L.checkGo());
      }
      if (on()) finishIntro();
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s3.mode, play]);

  // A new question is a new turn.
  useEffect(() => {
    setMidTurn(false);
  }, [p.qKey]);

  useEffect(() => {
    shieldRef.current = p.state.shield;
    playRef.current?.scene.setShield(p.state.shield);
  }, [p.state.shield]);

  // The last question beat the opponent: it gets dizzy, waves and hops off; then confetti, the stars won and the prize.
  useEffect(() => {
    if (!p.state.won || !p.reward || ended.current) return;
    ended.current = true;
    setMidTurn(false);
    setShowPrize(true);
    (async () => {
      await attack.current;
      sfx.hit();
      await playRef.current?.scene.defeat();
      beep.win();
      void playRef.current?.scene.cheer();
      setBadge(true);
      await say(p.check ? L.checkWin() : L.victory(p.opponent.name));
      if (gone.current) return;
      setPrizeShown(true);
      await gift.ask(() => gone.current);
      if (gone.current) return;
      await say(L.prize());
      if (gone.current) return;
      await say(L.finish(p.reward!.stars));
    })();
  }, [p.state.won, p.reward, p.opponent.name]);

  const onMood = useCallback((m: Mood) => playRef.current?.scene.setMood(m), []);
  /** A right answer in 3D: its power cell flies into Bip, and he attacks. */
  const strike = async (p3: NonNullable<typeof play>, move: Move, index: number) => {
    const button = panel.current?.querySelectorAll<HTMLElement>('button.tile')[index];
    if (button) {
      await p3.fly(button, { object: p3.scene.power, size: p3.scene.power.userData.size, dur: FLY_S, arc: 1.2 });
      if (gone.current) return;
      p3.scene.charge();
    }
    await p3.scene.attack(move);
  };
  const card = p.card;
  const battle = {
    onMood,
    takeReaction: () => {
      const r = reaction.current;
      reaction.current = null;
      return r;
    },
    onTap: () => {
      introCut.current = true;
      finishIntro();
      setMidTurn(true);
    },
    onMiss: () => {
      if (p.check) return;
      sfx.boing();
      if (shieldRef.current) setTimeout(sfx.shield, 300);
      void playRef.current?.scene.bump(shieldRef.current);
      p.onMiss();
    },
    onRight: (shown: boolean, tile: { index: number }, wrongTaps: number) => {
      if (!card) return;
      // The same rule the app applies when the answer is reported.
      const c = p.check ? { power: 0, super: false } : charge(powerRef.current, wrongTaps);
      // A super is not drawn from the bag, so it does not use up an attack.
      // A hit that wins leaves no next question, so its reaction is never said.
      reaction.current = nextReaction(p.opponent.id);
      const move: Move = c.super ? 'super' : shown ? 'team' : nextAttack();
      if (c.super) {
        glowRef.current = true;
        setGlow(true);
      } else if (wrongTaps === 0 && !p.check) {
        setFill(c.power);
        sfx.pip(c.power);
      }
      setBusy(true);
      const p3 = playRef.current;
      attack.current = p3 ? strike(p3, move, tile.index) : new Promise((r) => setTimeout(r, c.super ? 2000 : 600));
      return c.super ? L.superMove() : undefined;
    },
  };
  const onDone = async (o: Outcome, wrongTaps: number) => {
    await attack.current;
    setBusy(false);
    p.onAnswer(o, wrongTaps);
  };

  const s = p.state;
  const sticker = p.reward ? stickerById(p.reward.sticker) : null;
  return (
    <GameFrame className="battle dino">
      {s3.stage}
      <FrameScene className="arena">
        {flat && (
          <div className="arena-flat">
            <BipFlat mood="happy" size={180} />
            <span className="opp-flat" style={{ opacity: s.won ? 0 : 1 }}>
              🦖
            </span>
          </div>
        )}
        <div className="hud hud-opp" aria-label={`${p.opponent.name}: ${Math.ceil(s.opp)} hearts`}>
          <span className="hud-name">{p.opponent.name}</span>
          <Hearts n={s.opp} max={s.oppMax} />
        </div>
        {!p.check && <div className="hud hud-bip" aria-label={`Bip: ${s.bip} hearts`}>
          <span className="hud-name">Bip {s.shield && <span className="shield-mark" title="Shield up"><ShieldIcon /></span>}</span>
          <div className="hud-row">
            <Hearts n={s.bip} max={BIP_HEARTS} lagMs={bumpLagMs()} />
            <PowerMeter power={fill ?? power} glow={glow} />
          </div>
        </div>}
        {badge && p.reward && <div className="star-badge">+{p.reward.stars} ⭐</div>}
      </FrameScene>
      {flyStar && (
        <span className="super-star" aria-hidden="true" onAnimationEnd={() => setFlyStar(false)}>
          ⭐ +1
        </span>
      )}
      <FrameAnswers className={`battle-panel ${busy ? 'busy' : ''}`} ref={panel}>
        {card && !s.won && (
          card.kind === 'sound' ? (
            <SoundHunt key={p.qKey} card={card} introduced={p.introduced} onDone={onDone} battle={battle} muted={!ready} />
          ) : (
            <BlendIt key={p.qKey} card={card} introduced={p.introduced} onDone={onDone} battle={battle} muted={!ready} />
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
