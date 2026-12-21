// Bip: Dinospell's original robot dinosaur guide.
import { useContext, type CSSProperties, type ReactNode } from 'react';
import type { Mood } from '../three/models';
import { BANDS, keyOf, PAINTS, TRAILS, type TrailShape } from '../outfits';
import { WornContext } from '../wornContext';

/** How far each hat reaches above the head's top edge (y 44), in drawing units. */
const HAT_RISE: Record<string, number> = { party: 54, cap: 22, cowboy: 28, propeller: 36, wizard: 70, crown: 26 };

/** A hat sitting on the head: its brim is at y 46 and its middle at x 184. */
export function Hat({ id }: { id: string }) {
  switch (id) {
    case 'party':
      return (
        <>
          <path d="M158 48 L184 -6 L210 48 Z" fill="#ff5fa2" stroke="#c43c7d" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="184" cy="-6" r="7" fill="#ffe14d" />
        </>
      );
    case 'cap':
      return (
        <>
          <path d="M152 48 Q152 24 184 24 Q216 24 216 48 Z" fill="#e84545" />
          <rect x="116" y="42" width="56" height="8" rx="4" fill="#b02e2e" />
        </>
      );
    case 'cowboy':
      return (
        <>
          <ellipse cx="184" cy="46" rx="48" ry="7" fill="#a8683a" />
          <path d="M162 46 Q160 20 170 20 Q184 26 198 20 Q208 20 206 46 Z" fill="#a8683a" />
          <rect x="162" y="36" width="44" height="7" fill="#5a3519" />
        </>
      );
    case 'propeller':
      return (
        <>
          <path d="M152 48 Q152 24 184 24 Q216 24 216 48 Z" fill="#ffd23f" />
          <rect x="182" y="14" width="4" height="12" fill="#ffd23f" />
          <ellipse cx="184" cy="12" rx="26" ry="4" fill="#e84545" />
          <ellipse cx="184" cy="12" rx="4" ry="9" fill="#3f8ff0" />
        </>
      );
    case 'wizard':
      return (
        <>
          <path d="M160 48 L184 -22 L208 48 Z" fill="#5b3fc9" />
          <ellipse cx="184" cy="48" rx="40" ry="6" fill="#4a31a8" />
          <circle cx="178" cy="22" r="4" fill="#ffd23f" />
          <circle cx="190" cy="4" r="3" fill="#ffd23f" />
        </>
      );
    default:
      return (
        <>
          <path
            d="M160 48 L160 28 L172 38 L184 22 L196 38 L208 28 L208 48 Z"
            fill="#ffc23a"
            stroke="#e8a317"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="172" cy="43" r="3.5" fill="#ff4d6d" />
          <circle cx="196" cy="43" r="3.5" fill="#ff4d6d" />
        </>
      );
  }
}

export const TRAIL_SHAPES: Record<TrailShape, (c: string) => ReactNode> = {
  heart: (c) => <path d="M0 8 C-12 -2 -8 -12 0 -5 C8 -12 12 -2 0 8 Z" fill={c} />,
  bubble: (c) => <circle r="8" fill="none" stroke={c} strokeWidth="3" />,
  note: (c) => (
    <>
      <circle cx="-3" cy="6" r="4" fill={c} />
      <path d="M0 6 V-8 L8 -3" stroke={c} strokeWidth="3" fill="none" />
    </>
  ),
  flake: (c) => <path d="M0 -9 V9 M-8 -4 L8 4 M-8 4 L8 -4" stroke={c} strokeWidth="3" strokeLinecap="round" />,
  dot: (c) => <circle r="6" fill={c} />,
};

const SPECKS: [number, number, string][] = [
  [84, 128, '#fff'],
  [150, 122, '#ffe14d'],
  [100, 176, '#ffe14d'],
  [160, 184, '#fff'],
  [76, 156, '#fff'],
  [124, 120, '#fff'],
];

export function BipFlat({ mood = 'happy', size = 220, fill = false, band = false }: { mood?: Mood; size?: number; fill?: boolean; band?: boolean }) {
  const worn = useContext(WornContext);
  const paint = PAINTS[keyOf(worn.paint, 'teal')] ?? PAINTS.teal;
  const hat = keyOf(worn.hat, '');
  const rise = HAT_RISE[hat] ?? 0;
  const trail = TRAILS[keyOf(worn.trail, '')];
  const eye = (cx: number) => {
    if (mood === 'cheer')
      return <path d={`M${cx - 9} 84 q9 -12 18 0`} stroke="#7CFFCB" strokeWidth="5" fill="none" strokeLinecap="round" />;
    if (mood === 'think') return <rect x={cx - 8} y={78} width="16" height="6" rx="3" fill="#7CFFCB" />;
    return <rect x={cx - 7} y={70} width="14" height="18" rx="7" fill="#7CFFCB" />;
  };
  return (
    <svg
      viewBox={`0 ${-rise} 260 ${240 + rise}`}
      width={fill ? undefined : size}
      height={fill ? undefined : (size * (240 + rise)) / 260}
      style={fill && rise ? { aspectRatio: `260 / ${240 + rise}` } : undefined}
      className={`bip bip-${mood}${fill ? ' bip-fill' : ''}`}
      role="img"
      aria-label="Bip the robot dinosaur"
    >
      {/* tail */}
      <path d="M70 170 Q20 175 8 140 Q40 160 78 148 Z" fill={paint.shade} />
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
      <rect x="66" y="110" width="110" height="88" rx="40" fill={paint.plate} />
      {paint.specks && SPECKS.map(([x, y, c], i) => <circle key={i} cx={x} cy={y} r={2.5 + (i % 3)} fill={c} />)}
      <rect x="92" y="138" width="56" height="40" rx="14" fill={paint.belly} />
      <circle cx="108" cy="158" r="5" fill="#FF7A59" />
      <circle cx="132" cy="158" r="5" fill="#FFC94D" />
      {/* legs with treads */}
      <rect x="78" y="188" width="34" height="30" rx="10" fill={paint.shade} />
      <rect x="130" y="188" width="34" height="30" rx="10" fill={paint.shade} />
      <rect x="74" y="212" width="42" height="14" rx="7" fill="#355" />
      <rect x="126" y="212" width="42" height="14" rx="7" fill="#355" />
      {/* arm */}
      <path
        className={mood === 'cheer' ? 'arm-up' : ''}
        d="M168 140 q22 -4 26 12"
        stroke={paint.shade}
        strokeWidth="12"
        strokeLinecap="round"
        fill="none"
      />
      {/* neck + head */}
      <rect x="140" y="80" width="34" height="46" rx="14" fill={paint.plate} />
      <rect x="128" y="44" width="112" height="72" rx="30" fill={paint.plate} />
      {/* snout bolts */}
      <circle cx="226" cy="64" r="4" fill={paint.shade} />
      <circle cx="226" cy="98" r="4" fill={paint.shade} />
      {/* Ninja Bip's headband, shown in the shop when one was just tapped */}
      {band && (
        <>
          <rect x="128" y="50" width="112" height="10" rx="4" fill={BANDS[keyOf(worn.band, 'red')] ?? BANDS.red} />
          <path d="M130 54 L104 44 M130 56 L106 64" stroke={BANDS[keyOf(worn.band, 'red')] ?? BANDS.red} strokeWidth="7" strokeLinecap="round" />
        </>
      )}
      {/* a hat, with the antenna standing on top of it */}
      {rise > 0 && <Hat id={hat} />}
      <g transform={rise ? `translate(${184 - 168} ${-rise + 4})` : undefined}>
        <line x1="170" y1="44" x2="166" y2="22" stroke="#355" strokeWidth="4" />
        <circle className="antenna" cx="166" cy="18" r="8" fill="#FF7A59" />
      </g>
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
      {/* a bought trail bursts out when Bip cheers */}
      {trail && mood === 'cheer' && (
        <g transform="translate(150 110)">
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <g
                key={i}
                className="trail-bit"
                style={{ '--dx': `${Math.cos(a) * 110}px`, '--dy': `${Math.sin(a) * 90 - 20}px` } as CSSProperties}
              >
                {TRAIL_SHAPES[trail.shape](trail.colors[i % trail.colors.length])}
              </g>
            );
          })}
        </g>
      )}
    </svg>
  );
}
