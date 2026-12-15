import { useEffect, useRef, useState } from 'react';
import { Bip } from './components/Bip';
import { BlendIt, MeetSound, SoundHunt } from './components/Activities';
import { Parent } from './components/Parent';
import { Scene, Shop } from './components/Stickers';
import { applyOutcome, newCard, requeue, type Outcome, type QueueItem } from './engine/scheduler';
import { bonusSound, introducedLetters, planSession, type Progress, type SessionPlan } from './engine/session';
import { loadProgress, saveProgress } from './storage';
import { beep, say, stopSpeaking } from './audio';
import { L } from './lines';
import { enterFullscreen, exitFullscreen, fullscreenSupported, isFullscreen, onFullscreenChange } from './fullscreen';
import './index.css';

type Screen = 'loading' | 'home' | 'meet' | 'play' | 'done' | 'parent' | 'shop' | 'scene';

export default function App() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [screen, setScreen] = useState<Screen>('loading');
  const [plan, setPlan] = useState<SessionPlan | null>(null);
  const [meetIdx, setMeetIdx] = useState(0);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [current, setCurrent] = useState<QueueItem | null>(null);
  const [qKey, setQKey] = useState(0);
  const stats = useRef({ start: 0, questions: 0, clean: 0, scored: new Set<string>(), streak: 0, bonus: 0 });

  useEffect(() => {
    loadProgress().then((p) => {
      setProgress(p);
      setScreen('home');
    });
  }, []);

  const startSession = async () => {
    if (!progress) return;
    enterFullscreen();
    beep.tap();
    const p = planSession(progress);
    setPlan(p);
    stats.current = { start: Date.now(), questions: 0, clean: 0, scored: new Set(), streak: 0, bonus: 0 };
    const rest = [...p.queue];
    const first = rest.shift() ?? null;
    setQueue(rest);
    setCurrent(first);
    setMeetIdx(0);
    setScreen(p.meet.length ? 'meet' : 'play');
    if (!p.meet.length) await say(L.start());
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
    const next = rest.shift() ?? null;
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
    const p: Progress = {
      ...progress,
      cards,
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
    setScreen('done');
    beep.win();
    await say(L.finish(earned));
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

  const introduced = plan ? [...introducedLetters(plan.cards), ...plan.meet] : [];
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
            🏠
          </button>
        )}
      </header>

      {screen === 'home' && (
        <main className="home">
          <Bip mood="happy" size={300} />
          <div className="home-buttons">
            <button className="round shop-round" onClick={() => { enterFullscreen(); goShop(); }} aria-label="Sticker shop">
              🛍️
            </button>
            <button className="play" onClick={startSession} aria-label="Play">
              ▶
            </button>
            <button className="round scene-round" onClick={() => { enterFullscreen(); goScene(); }} aria-label="My picture">
              🖼️
            </button>
          </div>
        </main>
      )}

      {screen === 'meet' && plan && (
        <MeetSound
          key={plan.meet[meetIdx]}
          letter={plan.meet[meetIdx]}
          bonus={plan.bonusFrom !== undefined && meetIdx >= plan.bonusFrom}
          onNext={() => {
            beep.tap();
            if (meetIdx + 1 < plan.meet.length) setMeetIdx(meetIdx + 1);
            else setScreen('play');
          }}
        />
      )}

      {screen === 'play' && card && (
        <>
          <Progressbar done={stats.current.questions} left={queue.length + 1} />
          {card.kind === 'sound' ? (
            <SoundHunt key={qKey} card={card} introduced={introduced} onDone={answer} />
          ) : (
            <BlendIt key={qKey} card={card} introduced={introduced} onDone={answer} />
          )}
        </>
      )}

      {screen === 'done' && (
        <main className="home">
          <Bip mood="cheer" size={280} />
          <div className="earned">{'⭐'.repeat(Math.min(stats.current.questions, 15))}</div>
          <div className="home-buttons">
            <button className="play" onClick={() => setScreen('home')} aria-label="Done">
              ✔
            </button>
            <button className="round shop-round" onClick={() => { enterFullscreen(); goShop(); }} aria-label="Sticker shop">
              🛍️
            </button>
          </div>
        </main>
      )}

      {screen === 'shop' && <Shop progress={progress} onChange={changeProgress} onScene={goScene} />}
      {screen === 'scene' && <Scene progress={progress} onChange={changeProgress} onShop={goShop} />}

      {screen === 'parent' && (
        <Parent progress={progress} onChange={setProgress} onClose={() => setScreen('home')} />
      )}
    </div>
  );
}

function Progressbar({ done, left }: { done: number; left: number }) {
  const pct = (done / (done + left)) * 100;
  return (
    <div className="bar" aria-hidden>
      <div style={{ width: `${pct}%` }} />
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
