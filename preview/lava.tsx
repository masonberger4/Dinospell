// A test page for Volcano run's lava river, to play it with words of your own. Not part of the game or its build.
// Run `npm run dev` and open /preview/lava.html, or /preview/lava.html?words=pig,ship,sheep to pick the words.
// It is drawn in 3D; add &flat for the flat picture.
import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/index.css';
import { startLava, type LavaState } from '../src/battle/lava';
import { lavaTurn } from '../src/battle/turns';
import { ALL_SOUNDS } from '../src/content';
import { newCard } from '../src/engine/scheduler';
import { startRound, type Round } from '../src/engine/session';
import { LavaShell } from '../src/lava/LavaShell';
import { River3D } from '../src/lava/River3D';

const query = new URLSearchParams(location.search);
const words = (query.get('words') ?? 'pig,ship,sat').split(',');
const introduced = ALL_SOUNDS.map((s) => s.letter);

function newRound(): Round {
  const cards = words.map((w) => newCard(w.length === 1 ? 'sound' : 'spell', w));
  return startRound({
    session: 1,
    meet: [],
    queue: cards.map((c) => ({ cardId: c.id, step: 0 })),
    cards: Object.fromEntries(cards.map((c) => [c.id, c])),
  });
}

function Page() {
  const [round, setRound] = useState(newRound);
  const [state, setState] = useState(startLava);
  const [qKey, setQKey] = useState(0);
  const [entered, setEntered] = useState(false);
  const latest = useRef(state);
  const update = (s: LavaState) => {
    latest.current = s;
    setState(s);
  };
  return (
    <div className="app">
      {/* As tall as the game's own top bar. */}
      <header>
        <button className="home-btn">🏠</button>
      </header>
      <LavaShell
        state={state}
        onState={update}
        onCross={() => {
          const t = lavaTurn(round, latest.current);
          setRound(t.round);
          update(t.state);
          setQKey((k) => k + 1);
        }}
        card={round.current ? round.plan.cards[round.current.cardId] : null}
        qKey={qKey}
        introduced={introduced}
        entered={entered}
        onEntered={() => setEntered(true)}
        found={['smiley volcano']}
        reward={state.won ? { stars: state.stars + state.meter.supers, sticker: 'smiley volcano' } : null}
        View={query.has('flat') ? undefined : River3D}
        onHome={() => location.reload()}
        onScene={() => location.reload()}
      />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
