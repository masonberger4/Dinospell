// Bip: Dinospell's original robot dinosaur guide.
import type { Mood } from '../three/models';

export function BipFlat({ mood = 'happy', size = 220, fill = false }: { mood?: Mood; size?: number; fill?: boolean }) {
  const eye = (cx: number) => {
    if (mood === 'cheer')
      return <path d={`M${cx - 9} 84 q9 -12 18 0`} stroke="#7CFFCB" strokeWidth="5" fill="none" strokeLinecap="round" />;
    if (mood === 'think') return <rect x={cx - 8} y={78} width="16" height="6" rx="3" fill="#7CFFCB" />;
    return <rect x={cx - 7} y={70} width="14" height="18" rx="7" fill="#7CFFCB" />;
  };
  return (
    <svg
      viewBox="0 0 260 240"
      width={fill ? undefined : size}
      height={fill ? undefined : (size * 240) / 260}
      className={`bip bip-${mood}${fill ? ' bip-fill' : ''}`}
      role="img"
      aria-label="Bip the robot dinosaur"
    >
      {/* tail */}
      <path d="M70 170 Q20 175 8 140 Q40 160 78 148 Z" fill="#1E9C9C" />
      {/* back plates (light up) */}
      {[
        [92, 104],
        [112, 92],
        [134, 88],
      ].map(([x, y], i) => (
        <path
          key={i}
          className="plate"
          d={`M${x - 12} ${y + 22} L${x} ${y} L${x + 12} ${y + 22} Z`}
          fill="#FFC94D"
          stroke="#E8A317"
          strokeWidth="3"
          strokeLinejoin="round"
          style={{ animationDelay: `${i * 0.25}s` }}
        />
      ))}
      {/* body */}
      <rect x="66" y="110" width="110" height="88" rx="40" fill="#2BB5B5" />
      <rect x="92" y="138" width="56" height="40" rx="14" fill="#BFF3EC" />
      <circle cx="108" cy="158" r="5" fill="#FF7A59" />
      <circle cx="132" cy="158" r="5" fill="#FFC94D" />
      {/* legs with treads */}
      <rect x="78" y="188" width="34" height="30" rx="10" fill="#1E9C9C" />
      <rect x="130" y="188" width="34" height="30" rx="10" fill="#1E9C9C" />
      <rect x="74" y="212" width="42" height="14" rx="7" fill="#355" />
      <rect x="126" y="212" width="42" height="14" rx="7" fill="#355" />
      {/* arm */}
      <path
        className={mood === 'cheer' ? 'arm-up' : ''}
        d="M168 140 q22 -4 26 12"
        stroke="#1E9C9C"
        strokeWidth="12"
        strokeLinecap="round"
        fill="none"
      />
      {/* neck + head */}
      <rect x="140" y="80" width="34" height="46" rx="14" fill="#2BB5B5" />
      <rect x="128" y="44" width="112" height="72" rx="30" fill="#2BB5B5" />
      {/* snout bolts */}
      <circle cx="226" cy="64" r="4" fill="#1E9C9C" />
      <circle cx="226" cy="98" r="4" fill="#1E9C9C" />
      {/* antenna */}
      <line x1="170" y1="44" x2="166" y2="22" stroke="#355" strokeWidth="4" />
      <circle className="antenna" cx="166" cy="18" r="8" fill="#FF7A59" />
      {/* screen visor */}
      <rect x="146" y="58" width="76" height="40" rx="16" fill="#123" />
      <g transform="translate(-6 0)">
        {eye(172)}
        {eye(204)}
      </g>
      {/* mouth */}
      {mood === 'talk' || mood === 'cheer' ? (
        <ellipse cx="200" cy="107" rx="9" ry="5" fill="#123" className="mouth" />
      ) : (
        <path d="M190 104 q10 7 20 0" stroke="#123" strokeWidth="4" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}
