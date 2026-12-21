import { useEffect, useState, type CSSProperties } from 'react';
import { say, stopSpeaking } from '../audio';
import { L, trophyLine } from '../lines';
import type { RoadUnlock, TrophyMoment as Moment } from '../engine/road';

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

/** A drawing of what the trophy brought. Each cast member's and place's own art comes with the new cast. */
function Portrait({ unlock, lit }: { unlock: RoadUnlock; lit: boolean }) {
  return (
    <figure className={`trophy-unlock${lit ? ' lit' : ''}`} style={{ '--c': unlock.color } as CSSProperties}>
      <svg viewBox="0 0 100 80" aria-hidden="true">
        {unlock.kind === 'place' ? (
          <>
            <rect x="4" y="4" width="92" height="72" rx="8" fill="var(--c)" stroke={INK} strokeWidth="4" />
            <circle cx="72" cy="26" r="9" fill="#fff7d6" stroke={INK} strokeWidth="3" />
            <path d="M4 76 V56 Q30 34 56 56 T96 52 V76 Z" fill="#fff7d6" stroke={INK} strokeWidth="3" />
          </>
        ) : (
          <>
            <ellipse cx="50" cy="48" rx="34" ry="24" fill="var(--c)" stroke={INK} strokeWidth="4" />
            <circle cx="66" cy="36" r="14" fill="var(--c)" stroke={INK} strokeWidth="4" />
            <circle cx="70" cy="33" r="3.5" fill={INK} />
            <path d="M22 40 L12 28 L30 34 Z" fill="var(--c)" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          </>
        )}
      </svg>
      <figcaption>{unlock.name}</figcaption>
    </figure>
  );
}

/** The cup grows in with confetti, Bip says the line, and each unlock lights up from dark as he names it. */
export function TrophyMoment({ moment, onDone }: { moment: Moment; onDone: () => void }) {
  const [lit, setLit] = useState(0);
  useEffect(() => {
    let alive = true;
    (async () => {
      await say(trophyLine(moment));
      for (let i = 0; i < moment.unlocks.length && alive; i++) {
        setLit(i + 1);
        await say(L.reveal(moment.unlocks[i]));
      }
    })();
    return () => {
      alive = false;
    };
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
      {moment.unlocks.length > 0 && (
        <div className="trophy-unlocks">
          {moment.unlocks.map((u, i) => (
            <Portrait key={u.id} unlock={u} lit={i < lit} />
          ))}
        </div>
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
    </main>
  );
}
