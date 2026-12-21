import { useEffect, type CSSProperties } from 'react';
import { say, stopSpeaking } from '../audio';
import { L, trophyLine } from '../lines';
import { ROAD_UNLOCKS, type RoadUnlock, type TrophyMoment as Moment } from '../engine/road';
import { UnlockArt } from './Unlocks';

const INK = '#2b2b3a';
const CONFETTI = ['#ffc83d', '#ff7a6b', '#2bb5b5', '#9b6bd6', '#7fd8be'];
const PIECES = Array.from({ length: 24 }, (_, i) => ({
  color: CONFETTI[i % CONFETTI.length],
  dx: Math.round(Math.cos((i / 24) * Math.PI * 2) * (110 + (i % 3) * 50)),
  dy: Math.round(Math.sin((i / 24) * Math.PI * 2) * (90 + (i % 4) * 25)) - 60,
}));

function Cup() {
  return (
    <svg className="trophy-cup" viewBox="0 0 120 120" aria-hidden="true">
      <path d="M30 14 H90 V48 Q90 76 60 80 Q30 76 30 48 Z" fill="#ffc83d" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M30 24 H14 Q12 50 36 56 M90 24 H106 Q108 50 84 56" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <rect x="54" y="80" width="12" height="16" fill="#e0a21a" stroke={INK} strokeWidth="4" />
      <rect x="34" y="96" width="52" height="14" rx="4" fill="#ffc83d" stroke={INK} strokeWidth="4" />
      <path d="M60 28 l5 11 12 1 -9 8 3 12 -11 -6 -11 6 3 -12 -9 -8 12 -1 z" fill="#fff7d6" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

/** The cup grows in with confetti, Bip says the line, and each new character or place the trophies bring lights up from dark. */
export function TrophyMoment({ moment, onDone, onRoom }: { moment: Moment; onDone: () => void; onRoom: () => void }) {
  const unlocks = moment.reveal.map((n) => ROAD_UNLOCKS[n]).filter((u): u is RoadUnlock => !!u);
  useEffect(() => {
    // One call, so the reveal follows the trophy line instead of cutting it off. A catch-up can bring several:
    // Bip names the newest, and the names show for grown-ups.
    const newest = unlocks.at(-1);
    say(newest ? [trophyLine(moment), L.reveal(newest)] : trophyLine(moment));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moment]);
  return (
    <main className="trophy-moment">
      <div className="trophy-stage">
        <div className="trophy-confetti" aria-hidden="true">
          {PIECES.map((p, i) => (
            <span key={i} style={{ background: p.color, '--dx': `${p.dx}px`, '--dy': `${p.dy}px` } as CSSProperties} />
          ))}
        </div>
        <Cup />
      </div>
      <h1 className="trophy-title">{trophyLine(moment).text}</h1>
      {unlocks.length > 0 && (
        <ul className="trophy-unlocks" aria-label="New">
          {unlocks.map((u, i) => (
            <li key={u.id} style={{ '--i': i } as CSSProperties}>
              <UnlockArt unlock={u} />
              <span>{u.name}</span>
            </li>
          ))}
        </ul>
      )}
      <button
        className="trophy-done"
        onClick={() => {
          stopSpeaking();
          onDone();
        }}
      >
        Done
      </button>
      <button
        className="trophy-room-btn"
        onClick={() => {
          stopSpeaking();
          onRoom();
        }}
      >
        Trophy room
      </button>
    </main>
  );
}
