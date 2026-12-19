import { useCallback, useEffect, useRef, useState } from 'react';
import { HeartIcon, ShieldIcon } from '../components/Icons';
import { BlendIt, SoundHunt } from '../components/Activities';
import { load3d, type Mood } from '../components/Bip';
import { BipFlat } from '../components/BipFlat';
import { stickerById } from '../components/Stickers';
import type { Card, Outcome } from '../engine/scheduler';
import type { ArenaHandle, Move } from '../three/views';
import { beep, say, sfx } from '../audio';
import { L } from '../lines';
import { BIP_HEARTS, type BattleState, type Opponent } from './battle';
import { drawAttack, type AttackId } from './attacks';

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
  /** Report an answer once its attack has played. */
  onAnswer: (o: Outcome) => void;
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
  const [showPrize, setShowPrize] = useState(false);
  const attack = useRef<Promise<void>>(Promise.resolve());
  const ended = useRef(false);
  const shieldRef = useRef(p.state.shield);
  // Every attack plays once before any repeats (see drawAttack).
  const bag = useRef<{ left: AttackId[]; last: AttackId | null }>({ left: [], last: null });

  // Build the arena; the opponent stomps in on a fresh battle.
  useEffect(() => {
    let live = true;
    load3d()
      .then(async (v) => {
        if (!live || !el.current) return;
        if (!v.webglOk()) throw new Error('no webgl');
        arena.current = v.showArena(el.current, p.opponent.kind, p.entered);
        arena.current.setShield(shieldRef.current);
        if (p.entered) return;
        setTimeout(sfx.stomp, 300);
        await arena.current.intro();
        if (!live) return;
        await say(L.oppIntro(p.opponent.name));
        if (!live) return;
        await say(L.battleGo());
        if (live) {
          setReady(true);
          p.onEntered();
        }
      })
      .catch(async () => {
        if (!live) return;
        setFlat(true);
        if (!p.entered) {
          await say(L.oppIntro(p.opponent.name));
          if (!live) return;
          setReady(true);
          p.onEntered();
        }
      });
    return () => {
      live = false;
      arena.current?.unmount();
      arena.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    shieldRef.current = p.state.shield;
    arena.current?.setShield(p.state.shield);
  }, [p.state.shield]);

  // The last question beat the opponent: sparks, a wave goodbye, then the prize.
  useEffect(() => {
    if (!p.state.won || !p.reward || ended.current) return;
    ended.current = true;
    (async () => {
      await attack.current;
      sfx.hit();
      await arena.current?.defeat();
      beep.win();
      arena.current?.cheer();
      await say(L.victory(p.opponent.name));
      setShowPrize(true);
      sfx.sparkle();
      await say(L.prize());
      await say(L.finish(p.reward!.stars));
    })();
  }, [p.state.won, p.reward, p.opponent.name]);

  const onMood = useCallback((m: Mood) => arena.current?.setMood(m), []);
  const card = p.card;
  const battle = {
    onMood,
    onMiss: () => {
      sfx.boing();
      if (shieldRef.current) setTimeout(sfx.shield, 300);
      arena.current?.bump(shieldRef.current);
      p.onMiss();
    },
    onRight: (shown: boolean) => {
      if (!card) return;
      let move: Move = 'team';
      if (!shown) {
        const d = drawAttack(bag.current.left, bag.current.last);
        bag.current = { left: d.bag, last: d.id };
        move = d.id;
      }
      setBusy(true);
      attack.current = arena.current?.attack(move) ?? new Promise((r) => setTimeout(r, 600));
    },
  };
  const onDone = async (o: Outcome) => {
    await attack.current;
    setBusy(false);
    p.onAnswer(o);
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
          <Hearts n={s.bip} max={BIP_HEARTS} />
        </div>
      </div>
      <div className={`battle-panel ${busy ? 'busy' : ''}`}>
        {ready && card && !s.won && (
          card.kind === 'sound' ? (
            <SoundHunt key={p.qKey} card={card} introduced={p.introduced} onDone={onDone} battle={battle} />
          ) : (
            <BlendIt key={p.qKey} card={card} introduced={p.introduced} onDone={onDone} battle={battle} />
          )
        )}
      </div>
      {showPrize && p.reward && (
        <div className="prize" role="dialog" aria-label="You won">
          <div className="prize-sticker">{sticker?.art ?? '🎁'}</div>
          <div className="prize-stars">+{p.reward.stars} ⭐</div>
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

function Hearts({ n, max }: { n: number; max: number }) {
  // A heart can be part full: the red part shrinks with every hit.
  return (
    <span className="hearts">
      {Array.from({ length: max }, (_, i) => {
        const fill = Math.min(1, Math.max(0, n - i));
        return (
          <span key={i} className={`heart ${fill <= 0 ? 'empty' : ''}`}>
            <HeartIcon full={false} />
            <span className="heart-fill" style={{ width: `${fill * 100}%` }}>
              <HeartIcon />
            </span>
          </span>
        );
      })}
    </span>
  );
}
