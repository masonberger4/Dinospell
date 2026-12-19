import { useEffect, useRef, useState } from 'react';
import { DinoIcon, HomeIcon, NinjaIcon, PictureIcon, ShopIcon } from './components/Icons';
import { Bip } from './components/Bip';
import { MeetSound } from './components/Activities';
import { Parent } from './components/Parent';
import { GRUMBLE_STICKER, Scene, Shop, STICKERS } from './components/Stickers';
import { BattleShell, type Reward } from './battle/BattleShell';
import { NinjaShell } from './battle/NinjaShell';
import { emptyNinja, extraCard, ninjaBump, ninjaHit, startNinja, type NinjaState } from './battle/ninja';
import { bump, hit, pickOpponent, recordWin, startBattle, type BattleState, type Opponent } from './battle/battle';
import { OPPONENTS } from './battle/dinoBattle';
import { applyOutcome, newCard, requeue, type Outcome, type QueueItem } from './engine/scheduler';
import { bonusSound, introducedLetters, planSession, type Progress, type SessionPlan } from './engine/session';
import { loadProgress, saveProgress } from './storage';
import { beep, say, stopSpeaking } from './audio';
import { L } from './lines';
import { enterFullscreen, exitFullscreen, fullscreenSupported, isFullscreen, onFullscreenChange } from './fullscreen';
import './index.css';

type Screen = 'loading' | 'home' | 'meet' | 'play' | 'parent' | 'shop' | 'scene';
/** The battle game a session is played as. */
type Game = 'dino' | 'ninja';

export default function App() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [screen, setScreen] = useState<Screen>('loading');
  const [plan, setPlan] = useState<SessionPlan | null>(null);
  const [meetIdx, setMeetIdx] = useState(0);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [current, setCurrent] = useState<QueueItem | null>(null);
  const [qKey, setQKey] = useState(0);
  // Every session is one Dino Battle.
  const [opponent, setOpponent] = useState<Opponent>(OPPONENTS[0]);
  const [battle, setBattle] = useState<BattleState>(() => startBattle(OPPONENTS[0]));
  // Or one Ninja Bip mission. The ref is the latest state: answers and bumps
  // can come from a question rendered before the last change.
  const [game, setGame] = useState<Game>('dino');
  const [ninja, setNinjaState] = useState<NinjaState>(startNinja);
  const ninjaRef = useRef(ninja);
  const setNinja = (n: NinjaState) => {
    ninjaRef.current = n;
    setNinjaState(n);
  };
  const [entered, setEntered] = useState(false);
  const [reward, setReward] = useState<Reward | null>(null);
  const stats = useRef({ start: 0, questions: 0, clean: 0, scored: new Set<string>(), missed: new Set<string>(), streak: 0, bonus: 0 });

  useEffect(() => {
    loadProgress().then((p) => {
      setProgress(p);
      setScreen('home');
    });
  }, []);

  const startSession = async (g: Game) => {
    if (!progress) return;
    setGame(g);
    setNinja(startNinja());
    enterFullscreen();
    beep.tap();
    const p = planSession(progress);
    setPlan(p);
    stats.current = { start: Date.now(), questions: 0, clean: 0, scored: new Set(), missed: new Set(), streak: 0, bonus: 0 };
    const rest = [...p.queue];
    const first = rest.shift() ?? null;
    setQueue(rest);
    setCurrent(first);
    setMeetIdx(0);
    const o = pickOpponent(OPPONENTS, progress.battles);
    setOpponent(o);
    setBattle(startBattle(o));
    setEntered(false);
    setReward(null);
    setScreen(p.meet.length ? 'meet' : 'play');
  };

  const answer = async (outcome: Outcome) => {
    if (!plan || !current || !progress) return;
    const s = stats.current;
    s.questions++;
    let cards = plan.cards;
    let updated = plan;
    // Only the first answer of a card in a session moves it between boxes.
    if (!s.scored.has(current.cardId)) {
      s.scored.add(current.cardId);
      if (outcome === 'clean') s.clean++;
      cards = { ...cards, [current.cardId]: applyOutcome(cards[current.cardId], outcome, plan.session) };
      updated = { ...plan, cards };
      saveProgress({ ...progress, cards });
    }
    // A run of clean answers moves on: meet the next sound now, not next session.
    // Any slip resets the run.
    s.streak = outcome === 'clean' ? s.streak + 1 : 0;
    if (outcome !== 'clean') s.missed.add(current.cardId);
    let rest = requeue(queue, current, outcome);
    const bonus = bonusSound(cards, plan.meet, s.streak, s.bonus);
    if (bonus) {
      s.bonus++;
      s.streak = 0;
      const c = cards[`sound:${bonus}`] ?? newCard('sound', bonus);
      cards = { ...cards, [c.id]: c };
      updated = { ...updated, cards, meet: [...plan.meet, bonus], bonusFrom: plan.bonusFrom ?? plan.meet.length };
      // Practise it straight after meeting it, then again a few questions later.
      rest = [{ cardId: c.id, step: 0 }, ...rest];
      rest.splice(Math.min(4, rest.length), 0, { cardId: c.id, step: 0 });
    }
    if (updated !== plan) setPlan(updated);
    let next = rest.shift() ?? null;
    if (game === 'ninja') {
      // The star lands. Captain Grumble comes for the last questions, and if
      // he is still flying when they run out, practice goes on with this
      // session's cards (they are not scored again).
      const n = ninjaHit(ninjaRef.current, rest.length + (next ? 1 : 0));
      setNinja(n);
      if (!n.won && !next) {
        const id = extraCard([...s.scored], [...s.missed], current.cardId);
        if (id) next = { cardId: id, step: 0 };
      }
      if (n.won) {
        setQueue(rest);
        setQKey((k) => k + 1);
        return finish(cards);
      }
    } else {
      // The attack lands. A normal opponent falls on the session's last question.
      const nb = hit(battle, s.questions, rest.length + (next ? 1 : 0));
      setBattle(nb);
      if (nb.won && next) {
        setQueue(rest);
        setQKey((k) => k + 1);
        return finish(cards);
      }
    }
    setQueue(rest);
    setCurrent(next);
    setQKey((k) => k + 1);
    if (!next) return finish(cards);
    if (bonus) {
      setMeetIdx(updated.meet.length - 1);
      setScreen('meet');
    }
  };

  const finish = async (cards: SessionPlan['cards']) => {
    if (!progress || !plan) return;
    const s = stats.current;
    const scored = s.scored.size || 1;
    const earned = s.questions;
    // A win: a random sticker for the tray, plus stars for the shop. Beating
    // Captain Grumble gives his own sticker, which nothing else gives.
    const ninjaWin = game === 'ninja';
    const sticker = ninjaWin ? GRUMBLE_STICKER : STICKERS[Math.floor(Math.random() * STICKERS.length)].id;
    const p: Progress = {
      ...progress,
      cards,
      tray: [...(progress.tray ?? []), sticker],
      battles: ninjaWin ? progress.battles : recordWin(progress.battles, opponent),
      ninja: ninjaWin ? { wins: (progress.ninja ?? emptyNinja()).wins + 1 } : progress.ninja,
      sessions: plan.session,
      lastAccuracy: s.clean / scored,
      stars: progress.stars + earned,
      history: [
        ...progress.history,
        {
          session: plan.session,
          date: new Date().toISOString(),
          questions: s.questions,
          clean: s.clean,
          minutes: Math.round((Date.now() - s.start) / 60000),
        },
      ],
    };
    await saveProgress(p);
    setProgress(p);
    setReward({ stars: earned, sticker });
  };

  const changeProgress = (p: Progress) => {
    setProgress(p);
    saveProgress(p);
  };
  const goShop = () => {
    stopSpeaking();
    setScreen('shop');
    say(L.shop());
  };
  const goScene = () => {
    stopSpeaking();
    setScreen('scene');
    say(L.scene());
  };

  if (screen === 'loading' || !progress) return <div className="app" />;

  // A sound met this session is in both lists: count it once.
  const introduced = plan ? [...new Set([...introducedLetters(plan.cards), ...plan.meet])] : [];
  const card = plan && current ? plan.cards[current.cardId] : null;

  return (
    <div className="app">
      <header>
        <span className="logo">Dinospell</span>
        <span className="stars">⭐ {progress.stars}</span>
        {screen === 'home' && <FullscreenButton />}
        {screen === 'home' && <HoldGear onOpen={() => setScreen('parent')} />}
        {(screen === 'play' || screen === 'meet' || screen === 'shop' || screen === 'scene') && (
          <button
            className="home-btn"
            aria-label="Home"
            onClick={() => {
              stopSpeaking();
              if (screen === 'play' || screen === 'meet') loadProgress().then(setProgress);
              setScreen('home');
            }}
          >
            <HomeIcon />
          </button>
        )}
      </header>

      {screen === 'home' && (
        <main className="home">
          <Bip mood="happy" size={300} />
          <div className="home-buttons">
            <button className="round shop-round" onClick={() => { enterFullscreen(); goShop(); }} aria-label="Sticker shop">
              <ShopIcon />
            </button>
            <button className="play" onClick={() => startSession('dino')} aria-label="Play Dino Battle">
              <DinoIcon />
            </button>
            <button className="play play-ninja" onClick={() => startSession('ninja')} aria-label="Play Ninja Bip">
              <NinjaIcon />
            </button>
            <button className="round scene-round" onClick={() => { enterFullscreen(); goScene(); }} aria-label="My picture">
              <PictureIcon />
            </button>
          </div>
        </main>
      )}

      {screen === 'meet' && plan && (
        <MeetSound
          key={plan.meet[meetIdx]}
          letter={plan.meet[meetIdx]}
          bonus={plan.bonusFrom !== undefined && meetIdx >= plan.bonusFrom}
          training={meetIdx === 0 && !entered}
          onNext={() => {
            beep.tap();
            if (meetIdx + 1 < plan.meet.length) setMeetIdx(meetIdx + 1);
            else setScreen('play');
          }}
        />
      )}

      {screen === 'play' && plan && game === 'ninja' && (
        <NinjaShell
          key={plan.session}
          place={(progress.ninja?.wins ?? 0) % 2 ? 'bamboo' : 'roof'}
          state={ninja}
          left={queue.length}
          entered={entered}
          onEntered={() => setEntered(true)}
          card={card}
          qKey={qKey}
          introduced={introduced}
          onAnswer={answer}
          onMiss={() => setNinja(ninjaBump(ninjaRef.current).state)}
          reward={reward}
          onHome={() => {
            stopSpeaking();
            setScreen('home');
          }}
          onScene={() => {
            enterFullscreen();
            goScene();
          }}
        />
      )}

      {screen === 'play' && plan && game === 'dino' && (
        <BattleShell
          key={plan.session}
          opponent={opponent}
          state={battle}
          entered={entered}
          onEntered={() => setEntered(true)}
          card={card}
          qKey={qKey}
          introduced={introduced}
          onAnswer={answer}
          onMiss={() => setBattle((b) => bump(b).state)}
          reward={reward}
          onHome={() => {
            stopSpeaking();
            setScreen('home');
          }}
          onScene={() => {
            enterFullscreen();
            goScene();
          }}
        />
      )}

      {screen === 'shop' && <Shop progress={progress} onChange={changeProgress} onScene={goScene} />}
      {screen === 'scene' && <Scene progress={progress} onChange={changeProgress} onShop={goShop} />}

      {screen === 'parent' && (
        <Parent progress={progress} onChange={setProgress} onClose={() => setScreen('home')} />
      )}
    </div>
  );
}

/** Grown-ups' full screen switch on the home screen. Pressing play also goes full screen. */
function FullscreenButton() {
  const [full, setFull] = useState(isFullscreen);
  useEffect(() => onFullscreenChange(() => setFull(isFullscreen())), []);
  if (!fullscreenSupported()) return null;
  return (
    <button
      className="fs-btn"
      aria-label={full ? 'Leave full screen' : 'Full screen'}
      title={full ? 'Leave full screen' : 'Full screen'}
      onClick={() => (full ? exitFullscreen() : enterFullscreen())}
    >
      {full ? '🗗' : '⛶'}
    </button>
  );
}

/** Parent area: press and hold for 3 seconds so the child does not wander in. */
function HoldGear({ onOpen }: { onOpen: () => void }) {
  const t = useRef<number | undefined>(undefined);
  const [holding, setHolding] = useState(false);
  const start = () => {
    setHolding(true);
    t.current = window.setTimeout(onOpen, 3000);
  };
  const stop = () => {
    setHolding(false);
    window.clearTimeout(t.current);
  };
  return (
    <button
      className={`gear ${holding ? 'holding' : ''}`}
      aria-label="Grown-ups: press and hold"
      title="Grown-ups: press and hold for 3 seconds"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
    >
      ⚙
    </button>
  );
}
