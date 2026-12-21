import { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldIcon } from '../components/Icons';
import { BlendIt, SoundHunt } from '../components/Activities';
import { load3d, type Mood } from '../components/Bip';
import { BipFlat } from '../components/BipFlat';
import { stickerById } from '../components/Stickers';
import { PresentPick, WRAPPING, useGift } from '../components/PresentPick';
import type { Card, Outcome } from '../engine/scheduler';
import type { ArenaHandle, Move } from '../three/views';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L } from '../lines';
import { BIP_HEARTS, type BattleState, type Opponent } from './battle';
import { nextAttack } from './attacks';
import { Hearts } from './Hearts';
import { bumpLagMs } from '../three/look';

export interface Reward {
  stars: number;
  sticker: string;
}

interface Props {
  opponent: Opponent;
  state: BattleState;
  /** The opponent already stomped in (coming back from a bonus sound mid-battle). */
  entered: boolean;
  onEntered: () => void;
  card: Card | null;
  qKey: number;
  introduced: string[];
  /** Report an answer and its wrong taps once its attack has played. */
  onAnswer: (o: Outcome, wrongTaps: number) => void;
  onMiss: () => void;
  reward: Reward | null;
  onHome: () => void;
  onScene: () => void;
}

/**
 * Dino Battle: Bip and a robot dinosaur in a 3D arena, the question below.
 * The question is the attack: a right answer fires Bip's move, a wrong tap
 * lets the opponent bump Bip. The learning engine still picks every question.
 */
export function BattleShell(p: Props) {
  const el = useRef<HTMLDivElement>(null);
  const arena = useRef<ArenaHandle | null>(null);
  const [flat, setFlat] = useState(false);
  const [ready, setReady] = useState(p.entered);
  const [busy, setBusy] = useState(false);
  // The prize's buttons come as soon as the battle is won; its picture waits for the opponent to leave.
  const [showPrize, setShowPrize] = useState(false);
  const [prizeShown, setPrizeShown] = useState(false);
  const [badge, setBadge] = useState(false);
  const gift = useGift();
  const attack = useRef<Promise<void>>(Promise.resolve());
  const ended = useRef(false);
  const gone = useRef(false);
  /** A tap ended the opening talk. */
  const introCut = useRef(false);
  const entered = useRef(p.entered);
  const finishIntro = () => {
    if (entered.current) return;
    entered.current = true;
    setReady(true);
    p.onEntered();
  };
  const shieldRef = useRef(p.state.shield);

  // Build the arena; the opponent stomps in on a fresh battle.
  useEffect(() => {
    let live = true;
    // React's StrictMode (npm run dev) unmounts and mounts again on the first
    // render, so a flag set by the cleanup below must be cleared here.
    gone.current = false;
    load3d()
      .then(async (v) => {
        if (!live || !el.current) return;
        if (!v.webglOk()) throw new Error('no webgl');
        arena.current = v.showArena(el.current, p.opponent.kind, p.entered);
        arena.current.setShield(shieldRef.current);
        if (p.entered) return;
        setTimeout(sfx.stomp, 300);
        await arena.current.intro();
        if (!live || introCut.current) return;
        await say(L.oppIntro(p.opponent.name));
        if (!live || introCut.current) return;
        await say(L.battleGo());
        if (live && !introCut.current) finishIntro();
      })
      .catch(async () => {
        if (!live) return;
        setFlat(true);
        if (!p.entered) {
          await say(L.oppIntro(p.opponent.name));
          if (live && !introCut.current) finishIntro();
        }
      });
    return () => {
      live = false;
      gone.current = true;
      stopSpeaking();
      arena.current?.unmount();
      arena.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    shieldRef.current = p.state.shield;
    arena.current?.setShield(p.state.shield);
  }, [p.state.shield]);

  // The last question beat the opponent: it gets dizzy, waves and hops off; then confetti, the stars won and the prize.
  useEffect(() => {
    if (!p.state.won || !p.reward || ended.current) return;
    ended.current = true;
    setShowPrize(true);
    (async () => {
      await attack.current;
      sfx.hit();
      await arena.current?.defeat();
      beep.win();
      arena.current?.cheer();
      setBadge(true);
      await say(L.victory(p.opponent.name));
      if (gone.current) return;
      setPrizeShown(true);
      await gift.ask(() => gone.current);
      if (gone.current) return;
      await say(L.prize());
      if (gone.current) return;
      await say(L.finish(p.reward!.stars));
    })();
  }, [p.state.won, p.reward, p.opponent.name]);

  const onMood = useCallback((m: Mood) => arena.current?.setMood(m), []);
  const card = p.card;
  const battle = {
    onMood,
    onTap: () => {
      introCut.current = true;
      finishIntro();
    },
    onMiss: () => {
      sfx.boing();
      if (shieldRef.current) setTimeout(sfx.shield, 300);
      arena.current?.bump(shieldRef.current);
      p.onMiss();
    },
    onRight: (shown: boolean) => {
      if (!card) return;
      const move: Move = shown ? 'team' : nextAttack();
      setBusy(true);
      attack.current = arena.current?.attack(move) ?? new Promise((r) => setTimeout(r, 600));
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
    <div className="battle">
      <div className="arena" ref={el}>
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
        <div className="hud hud-bip" aria-label={`Bip: ${s.bip} hearts`}>
          <span className="hud-name">Bip {s.shield && <span className="shield-mark" title="Shield up"><ShieldIcon /></span>}</span>
          <Hearts n={s.bip} max={BIP_HEARTS} lagMs={bumpLagMs()} />
        </div>
        {badge && p.reward && <div className="star-badge">+{p.reward.stars} ⭐</div>}
      </div>
      <div className={`battle-panel ${busy ? 'busy' : ''}`}>
        {card && !s.won && (
          card.kind === 'sound' ? (
            <SoundHunt key={p.qKey} card={card} introduced={p.introduced} onDone={onDone} battle={battle} muted={!ready} />
          ) : (
            <BlendIt key={p.qKey} card={card} introduced={p.introduced} onDone={onDone} battle={battle} muted={!ready} />
          )
        )}
      </div>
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
