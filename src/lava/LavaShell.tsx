import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import type { Mood } from '../components/Bip';
import { stickerById, TREASURE_STICKERS } from '../components/Stickers';
import type { Card } from '../engine/scheduler';
import { beep, say, sfx, stopSpeaking } from '../audio';
import { L } from '../lines';
import type { Reward } from '../battle/BattleShell';
import { Hearts } from '../battle/Hearts';
import { LAVA_HEARTS, lavaFall, lavaHop, RIVERS, rockGlows, type LavaState } from '../battle/lava';
import { PowerMeter } from '../battle/PowerMeter';
import { wordCars, type Crate } from '../train/train';
import { useSpelling, type LetterPlay } from '../train/useSpelling';
import { ACT_MS, farBank, OFF, volcanoFoot, type Act, type Choice, type RiverViewProps, type Rock } from './river';
import { RiverFlat } from './RiverFlat';
import './lava.css';

interface Props {
  state: LavaState;
  /** Each hop and fall, the moment it starts, so a break comes back to the same rock. */
  onState: (s: LavaState) => void;
  /** Bip is on the far bank: the app reports the word (lavaTurn) and brings the next river or the win. */
  onCross: () => void;
  card: Card | null;
  qKey: number;
  introduced: string[];
  /** Bip's opening words were already said (coming back from a bonus sound). */
  entered: boolean;
  onEntered: () => void;
  /** Ids of the treasures found, the one just won included. */
  found: string[];
  reward: Reward | null;
  onHome: () => void;
  onScene: () => void;
  /** What draws the river. */
  View?: ComponentType<RiverViewProps>;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** How the word stands, passed up from the question so that one picture lasts the whole round. */
interface Shown {
  choices: Choice[];
  lit: number;
  mood: Mood;
}
interface Controls {
  pick: (id: string) => void;
  replay: () => void;
}

/**
 * Lava river: each word is one river and each letter one rock. A right letter hops Bip
 * onto the next rock; a wrong one sinks under him, he plops in and pops back out where
 * he stood. The rules are in battle/lava.ts, the spelling question is the one Letter
 * train and Egg hatch share, and `View` draws it all.
 */
export function LavaShell(p: Props) {
  const { state, card, View = RiverFlat } = p;
  const now = useRef(p);
  now.current = p;
  const resumed = state.rock > 0;
  const [scene, setScene] = useState<{ at: number; act: Act; crossed: number; wrong: Crate | null }>({
    at: resumed ? state.rock : OFF,
    act: 'stand',
    crossed: state.rock,
    wrong: null,
  });
  const [arrived, setArrived] = useState(resumed);
  const [ready, setReady] = useState(p.entered);
  const [shown, setShown] = useState<Shown>({ choices: [], lit: -1, mood: 'happy' });
  const controls = useRef<Controls | null>(null);
  /** What the hearts show while a fall plays; the rules have already moved on. */
  const [hearts, setHearts] = useState<number | null>(null);
  const [glow, setGlow] = useState(false);
  const [atVolcano, setAtVolcano] = useState(false);
  const [prizeShown, setPrizeShown] = useState(false);
  const entered = useRef(p.entered);
  const introCut = useRef(false);
  const ended = useRef(false);
  const gone = useRef(false);

  // The last river stays in the picture after the win, when there is no card.
  const letters = useRef<string[]>([]);
  if (card) letters.current = card.kind === 'sound' ? [card.target] : wordCars(card.target).map((c) => c.letter);
  const total = letters.current.length;

  const finishIntro = () => {
    if (entered.current) return;
    entered.current = true;
    setReady(true);
    now.current.onEntered();
  };

  useEffect(() => {
    gone.current = false;
    let live = true;
    if (!entered.current)
      say(L.riverGo()).then(() => {
        if (live && !introCut.current) finishIntro();
      });
    return () => {
      live = false;
      gone.current = true;
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A new river: Bip runs in from the left to the near bank, unless a break left him on a rock.
  // Before the paint, or the last river's crossed rocks would show the new word's letters.
  useLayoutEffect(() => {
    if (now.current.state.won) return;
    const rock = now.current.state.rock;
    setScene({ at: rock || OFF, act: 'stand', crossed: rock, wrong: null });
    setArrived(rock > 0);
    if (rock) return;
    const run = setTimeout(() => setScene((s) => ({ ...s, at: 0, act: 'run' })), 30);
    const stop = setTimeout(() => {
      setScene((s) => ({ ...s, act: 'stand' }));
      setArrived(true);
    }, 30 + ACT_MS.run);
    return () => {
      clearTimeout(run);
      clearTimeout(stop);
    };
  }, [p.qKey]);

  /** One act of Bip's. False when the child has left the game. */
  const act = async (name: Exclude<Act, 'stand'>, at: number, more: { crossed?: number; wrong?: Crate | null } = {}): Promise<boolean> => {
    setScene((s) => ({ ...s, ...more, act: name, at }));
    await wait(ACT_MS[name]);
    return !gone.current;
  };
  const stand = () => setScene((s) => ({ ...s, act: 'stand' }));

  const onRight: LetterPlay['onRight'] = (_crate, at) => {
    const before = now.current.state;
    const h = lavaHop(before, total);
    now.current.onState(h.state);
    if (h.super) {
      setGlow(true);
      sfx.rocket();
    }
    sfx.whoosh();
    const done = act(h.super ? 'super' : 'hop', at + 1, { crossed: at + 1 }).then((here) => {
      if (!here) return;
      stand();
      if (h.super) {
        sfx.sparkle();
        setTimeout(() => !gone.current && setGlow(false), 900);
      } else if (h.state.meter.power > before.meter.power) sfx.pip(h.state.meter.power);
    });
    return { done, after: h.super ? L.superJump() : undefined };
  };

  const onWrong: LetterPlay['onWrong'] = (crate, at) => {
    const before = now.current.state;
    const { state: after, restart } = lavaFall(before);
    setHearts(before.hearts);
    now.current.onState(after);
    let plopped = () => {};
    const splash = new Promise<void>((r) => (plopped = r));
    sfx.whoosh();
    const done = (async () => {
      if (!(await act('hop', at + 1, { wrong: crate }))) return;
      sfx.boing();
      if (!(await act('sink', at + 1))) return;
      sfx.splash();
      sfx.heartLost();
      setHearts(before.hearts - 1);
      plopped();
      if (!(await act('under', at + 1))) return;
      sfx.steamPop();
      const back = await act('back', restart ? 0 : at, { wrong: null, ...(restart ? { crossed: 0 } : {}) });
      if (!back) return;
      stand();
      setHearts(null);
    })();
    const falls = after.falls.reduce((a, b) => a + b, 0);
    const said = splash.then(() => (gone.current ? undefined : say(restart ? [L.riverFall(falls), L.riverAgain()] : L.riverFall(falls))));
    return { done, said, restart, glow: rockGlows(after) };
  };

  /** The word is read out: Bip steps onto the far bank. */
  const cross = async () => {
    beep.yes();
    sfx.whoosh();
    if (!(await act('hop', farBank(total)))) return;
    stand();
    // On the last river his next words are at the volcano.
    if (now.current.state.rivers + 1 < RIVERS) await say(L.riverCrossed());
    if (!gone.current) now.current.onCross();
  };

  // The last river is crossed: Bip runs to the foot of the volcano, which puffs confetti. Then the prize.
  useEffect(() => {
    if (!state.won || !p.reward || ended.current) return;
    ended.current = true;
    const { reward } = p;
    (async () => {
      if (!(await act('run', volcanoFoot(total)))) return;
      stand();
      setAtVolcano(true);
      beep.win();
      sfx.sparkle();
      await say(L.volcanoWin());
      if (gone.current) return;
      setPrizeShown(true);
      sfx.sparkle();
      const name = stickerById(reward.sticker)?.name;
      if (name) await say(L.treasure(name));
      if (gone.current) return;
      await say(L.finish(reward.stars));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.won, p.reward]);

  const open = arrived && !state.won;
  const falling = scene.wrong !== null || scene.act === 'back';
  const rocks = letters.current.map((letter, i): Rock => {
    const lit = shown.lit === i;
    if (i < scene.crossed) return { letter, state: 'up', lit };
    if (i > scene.crossed || !open) return { letter: null, state: 'hidden', lit };
    if (scene.wrong) return { letter: scene.wrong.letter, state: scene.act === 'hop' ? 'next' : 'sinking', lit };
    return { letter: null, state: scene.act === 'stand' ? 'next' : 'hidden', lit };
  });
  // Nothing glows, and the rock he is falling with stays away, until he is back.
  const choices = open
    ? shown.choices.map((c) => (falling ? { ...c, glow: false, state: c.id === scene.wrong?.id ? ('out' as const) : c.state } : c))
    : [];
  const stars = state.stars + state.meter.supers;
  const sticker = p.reward ? stickerById(p.reward.sticker) : null;

  return (
    <div className="lava">
      <div className="lava-hud">
        <span className="lava-pill" role="img" aria-label={`Bip has ${hearts ?? state.hearts} of ${LAVA_HEARTS} hearts`}>
          <Hearts n={hearts ?? state.hearts} max={LAVA_HEARTS} />
        </span>
        <span className="lava-pill">
          <PowerMeter power={state.meter.power} glow={glow} />
        </span>
        <span className="lava-pill lava-stars" aria-label={`Stars this run: ${stars}`}>
          <span key={stars} className="lava-star">
            ⭐
          </span>{' '}
          {stars}
        </span>
      </div>
      <View
        river={state.won ? state.rivers - 1 : state.rivers}
        rocks={rocks}
        at={scene.at}
        act={scene.act}
        mood={state.won ? 'cheer' : shown.mood}
        choices={choices}
        onPick={(id) => arrived && controls.current?.pick(id)}
        speaker={
          <button
            className="replay"
            onClick={() => {
              introCut.current = true;
              finishIntro();
              controls.current?.replay();
            }}
            aria-label={card?.kind === 'sound' ? 'Hear the sound again' : 'Hear the word again'}
          >
            🔊
          </button>
        }
        volcano={state.rivers / RIVERS}
        won={atVolcano}
      />
      {card && !state.won && (
        <Word
          key={p.qKey}
          card={card}
          introduced={p.introduced}
          muted={!ready || !arrived}
          onTap={() => {
            introCut.current = true;
            finishIntro();
          }}
          onFull={cross}
          play={{ from: { placed: state.rock, wrong: state.falls }, glowing: rockGlows(state), onRight, onWrong }}
          controls={controls}
          onShown={setShown}
        />
      )}
      {state.won && p.reward && (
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

/** One river's spelling question. It draws nothing: the picture belongs to the round, and the question to one word. */
function Word({
  card,
  introduced,
  muted,
  onTap,
  onFull,
  play,
  controls,
  onShown,
}: {
  card: Card;
  introduced: string[];
  muted: boolean;
  onTap: () => void;
  onFull: () => Promise<void>;
  play: LetterPlay;
  controls: { current: Controls | null };
  onShown: (s: Shown) => void;
}) {
  const s = useSpelling({
    card,
    introduced,
    muted,
    onTap,
    play,
    onFull: async () => {
      s.setMood('cheer');
      if (await s.readOut()) await onFull();
    },
  });
  const { cars, slot, crates, faded, glowing, lit, mood } = s;
  useLayoutEffect(() => {
    controls.current = {
      pick: (id) => {
        const crate = crates.find((c) => c.id === id);
        if (crate) void s.pick(crate);
      },
      replay: s.replay,
    };
    return () => {
      controls.current = null;
    };
  });
  // The word is full: the spare that is left has nothing to do.
  const full = slot === cars.length;
  useLayoutEffect(() => {
    onShown({
      choices: full
        ? []
        : crates.map((c) => ({
            id: c.id,
            letter: c.letter,
            state: faded.includes(c.id) ? 'faded' : 'ready',
            glow: glowing && c.letter === cars[slot].letter,
          })),
      lit,
      mood,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, slot, faded, glowing, lit, mood]);
  return null;
}
