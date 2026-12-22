import { useEffect, useState } from 'react';
import { OPPONENTS } from '../battle/dinoBattle';
import type { RoadUnlock } from '../engine/road';
import { load3d } from './Bip';

const INK = '#2b2b3a';

/** A postcard of each new place, drawn in the arena's own colors. */
export function Postcard({ id }: { id: string }) {
  const frame = { fill: 'none', stroke: INK, strokeWidth: 4 } as const;
  return (
    <svg className="unlock-art" viewBox="0 0 200 130" role="img" aria-label={`Postcard of the ${id}`}>
      {id === 'grass' && (
        <>
          <rect width="200" height="130" fill="#bfe9ff" />
          <circle cx="160" cy="26" r="14" fill="#ffd23f" />
          <ellipse cx="60" cy="124" rx="130" ry="50" fill="#7fd36a" />
          <ellipse cx="170" cy="128" rx="70" ry="34" fill="#5fbf55" />
          {[40, 100, 150].map((x) => (
            <circle key={x} cx={x} cy={96 + (x % 3) * 8} r="4" fill="#fff" />
          ))}
        </>
      )}
      {id === 'roof' && (
        <>
          <rect width="200" height="130" fill="#26305f" />
          <circle cx="150" cy="30" r="14" fill="#fff8dc" />
          <path d="M0 96 L100 56 L200 96 L200 130 L0 130 Z" fill="#8a4b3a" />
          <path d="M0 96 L100 56 L200 96" fill="none" stroke={INK} strokeWidth="4" />
          {[30, 70, 110, 150].map((x) => (
            <path key={x} d={`M${x} 110 q10 -8 20 0`} fill="none" stroke="#6a3a2c" strokeWidth="3" />
          ))}
        </>
      )}
      {id === 'bamboo' && (
        <>
          <rect width="200" height="130" fill="#cdeccf" />
          {[24, 66, 110, 150, 184].map((x) => (
            <g key={x}>
              <rect x={x - 6} y="0" width="12" height="130" fill="#58b560" stroke={INK} strokeWidth="2.5" />
              {[28, 64, 100].map((y) => (
                <rect key={y} x={x - 8} y={y} width="16" height="4" fill="#3c8f46" />
              ))}
            </g>
          ))}
        </>
      )}
      {id === 'garden' && (
        <>
          <rect width="200" height="130" fill="#cfeaff" />
          <path d="M96 74 L146 26 L200 74 Z" fill="#ffd3e2" />
          <path d="M0 72 Q100 58 200 86 V130 H0 Z" fill="#a6dc86" />
          <path d="M100 130 Q116 78 200 78 V130 Z" fill="#93d07a" />
          <ellipse cx="142" cy="106" rx="50" ry="14" fill="#7fd3f2" />
          <path d="M96 104 Q142 60 188 104" fill="none" stroke={INK} strokeWidth="13" strokeLinecap="round" />
          <path d="M96 104 Q142 60 188 104" fill="none" stroke="#d9534f" strokeWidth="8" strokeLinecap="round" />
          <path d="M50 112 Q56 86 50 60" fill="none" stroke="#7a4b3a" strokeWidth="9" strokeLinecap="round" />
          <circle cx="28" cy="52" r="20" fill="#ff9fc0" />
          <circle cx="74" cy="50" r="20" fill="#ffb7d0" />
          <circle cx="50" cy="34" r="24" fill="#ffc9dc" />
          {[
            [92, 30],
            [104, 58],
            [84, 88],
            [22, 92],
            [120, 16],
          ].map(([x, y]) => (
            <ellipse key={x} cx={x} cy={y} rx="4" ry="2.5" fill="#ff9fc0" transform={`rotate(-25 ${x} ${y})`} />
          ))}
        </>
      )}
      {id === 'beach' && (
        <>
          <rect width="200" height="130" fill="#a8e6ff" />
          <rect y="44" width="200" height="24" fill="#33b4e8" />
          <rect y="66" width="200" height="4" fill="#e9fbff" />
          <rect y="70" width="200" height="60" fill="#f6e2a8" />
          <circle cx="160" cy="24" r="14" fill="#ffd23f" />
          <path d="M44 112 Q40 80 50 56" stroke="#9a6b3f" strokeWidth="6" fill="none" strokeLinecap="round" />
          {[-50, -20, 10, 40, 70].map((a) => (
            <path key={a} d="M50 56 q18 -4 30 8" fill="none" stroke="#3fae4f" strokeWidth="6" strokeLinecap="round" transform={`rotate(${a} 50 56)`} />
          ))}
        </>
      )}
      {id === 'snow' && (
        <>
          <rect width="200" height="130" fill="#d4e8f7" />
          <ellipse cx="70" cy="120" rx="120" ry="44" fill="#ffffff" />
          <ellipse cx="170" cy="126" rx="70" ry="30" fill="#f4fbff" />
          {[40, 140].map((x) => (
            <g key={x}>
              <rect x={x - 3} y="84" width="6" height="12" fill="#7a5a44" />
              <path d={`M${x} 40 L${x - 20} 74 L${x + 20} 74 Z M${x} 56 L${x - 24} 90 L${x + 24} 90 Z`} fill="#3f8f6a" />
              <path d={`M${x} 40 L${x - 8} 54 L${x + 8} 54 Z`} fill="#fff" />
            </g>
          ))}
          {[24, 80, 112, 176, 60, 150].map((x, i) => (
            <circle key={x} cx={x} cy={14 + ((i * 23) % 50)} r="2.5" fill="#fff" />
          ))}
        </>
      )}
      {id === 'crater' && (
        <>
          <rect width="200" height="130" fill="#e8845a" />
          <rect width="200" height="40" fill="#7a4a7a" />
          <path d="M0 80 L30 40 L60 70 L90 36 L120 70 L150 40 L200 80 L200 130 L0 130 Z" fill="#5e3b2e" />
          <rect y="96" width="200" height="34" fill="#8a5a44" />
          <ellipse cx="100" cy="106" rx="46" ry="12" fill="#ff7a2b" />
          <ellipse cx="100" cy="106" rx="26" ry="6" fill="#ffd23f" />
        </>
      )}
      {id === 'castle' && (
        <>
          <rect width="200" height="130" fill="#4a4a9c" />
          <rect width="200" height="40" fill="#1d1f5a" />
          <circle cx="40" cy="28" r="14" fill="#fff8dc" />
          {[100, 140, 170, 20, 70].map((x, i) => (
            <rect key={x} x={x} y={8 + ((i * 17) % 36)} width="3" height="3" fill="#fff" />
          ))}
          <rect y="100" width="200" height="30" fill="#8a86b4" />
          <rect x="30" y="62" width="140" height="42" fill="#6b66a8" />
          {[30, 54, 78, 102, 126, 150].map((x) => (
            <rect key={x} x={x} y="54" width="14" height="10" fill="#6b66a8" />
          ))}
          {[40, 160].map((x) => (
            <g key={x}>
              <rect x={x - 14} y="36" width="28" height="68" fill="#6b66a8" />
              <path d={`M${x - 18} 38 L${x} 10 L${x + 18} 38 Z`} fill="#b0486a" />
            </g>
          ))}
          <rect x="88" y="78" width="24" height="26" rx="12" fill="#2b2b3a" />
          <path d="M150 112 q4 -10 0 -14 q-6 4 0 14" fill="#ffb347" />
        </>
      )}
      <rect x="2" y="2" width="196" height="126" rx="10" {...frame} />
    </svg>
  );
}

/** Where a drawing stands in for a model when 3D is missing: the character's colors on a round face. */
export function FlatPortrait({ id }: { id: string }) {
  const c = { puff: ['#7fe0c0', '#ffd36b'], glimmer: ['#c3a4f2', '#8ff3ff'], boomer: ['#f08a4b', '#ffb04d'], rusty: ['#e0793f', '#ffc83d'], clank: ['#6fb0e8', '#ffc83d'], zippy: ['#7fd36a', '#ffc83d'] }[id] ?? ['#ccc', '#999'];
  return (
    <svg className="unlock-art" viewBox="0 0 160 130" role="img" aria-label={`Drawing of ${id}`}>
      <ellipse cx="80" cy="76" rx="56" ry="46" fill={c[0]} stroke={INK} strokeWidth="4" />
      <path d="M70 18 Q80 0 92 18 Z" fill={c[1]} stroke={INK} strokeWidth="3" />
      <circle cx="58" cy="66" r="12" fill={INK} />
      <circle cx="58" cy="66" r="9" fill="#fff" />
      <circle cx="102" cy="66" r="12" fill={INK} />
      <circle cx="102" cy="66" r="9" fill="#fff" />
      <path d="M56 96 Q80 112 104 96" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

/** One portrait of a character, drawn once from its real 3D model. Falls back to a flat drawing where there is no 3D. */
function Portrait({ id }: { id: string }) {
  const kind = OPPONENTS.find((o) => o.id === id)?.kind;
  const [src, setSrc] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    let live = true;
    load3d()
      .then((v) => {
        if (!live || !kind) return;
        // One screen at a time owns the renderer; the moment has no 3D of its own.
        setSrc(v.webglOk() ? v.portrait(kind) : null);
      })
      .catch(() => {})
      .finally(() => live && setTried(true));
    return () => {
      live = false;
    };
  }, [kind]);
  if (src) return <img className="unlock-art" src={src} alt={`Portrait of ${id}`} />;
  return tried ? <FlatPortrait id={id} /> : <div className="unlock-art" aria-hidden="true" />;
}

/** The real portrait of a new character, or the postcard of a new place. */
export function UnlockArt({ unlock }: { unlock: RoadUnlock }) {
  return unlock.kind === 'character' ? <Portrait id={unlock.id} /> : <Postcard id={unlock.id} />;
}
