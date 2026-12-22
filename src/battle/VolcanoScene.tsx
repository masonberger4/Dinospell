// Volcano run's backdrop, drawn flat in SVG and CSS: sky, sun, hills and the volcano.
// The lava, banks and rocks are in src/lava/lava.css; these parts are in index.css (.vol-*).
import { forwardRef } from 'react';

export function Backdrop() {
  return (
    <svg className="vol-sky" viewBox="0 0 750 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="vol-sky-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6fc6f5" />
          <stop offset="1" stopColor="#ffe3b8" />
        </linearGradient>
      </defs>
      <rect width="750" height="420" fill="url(#vol-sky-grad)" />
      <circle cx="330" cy="60" r="24" fill="#ffd43b" />
      <path d="M0 200Q120 120 250 190T520 170 750 200V420H0z" fill="#9ccf6a" />
      <path d="M0 235Q150 170 300 225T600 205 750 235V420H0z" fill="#7bb857" />
    </svg>
  );
}

/** The volcano ahead: it grows with `size` (0 to 1) and smiles; at the run's end it puffs confetti, never lava. */
export const Volcano = forwardRef<HTMLDivElement, { size: number }>(function Volcano({ size }, ref) {
  return (
    <div ref={ref} className="vol-volcano" style={{ ['--grow' as string]: 0.4 + 0.6 * size }}>
      <svg viewBox="0 0 200 180" width="100%" role="img" aria-label="volcano">
        <path d="M6 178 66 56h68l60 122z" fill="#8a5a3c" stroke="#5b3a26" strokeWidth="5" strokeLinejoin="round" />
        <path d="M66 56 58 30l26 12 16-26 16 26 26-12-8 26z" fill="#ff7a2f" stroke="#b8400f" strokeWidth="4" strokeLinejoin="round" />
        <circle cx="82" cy="108" r="7" fill="#2b2d42" />
        <circle cx="118" cy="108" r="7" fill="#2b2d42" />
        <path d="M82 130q18 18 36 0" stroke="#2b2d42" strokeWidth="6" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
});

const COLORS = ['#ff6b6b', '#ffd43b', '#4dd4ac', '#74c0fc', '#f783ac'];

/** Confetti puffing from the volcano's top. */
export function Confetti() {
  return (
    <div className="vol-confetti" aria-hidden="true">
      {Array.from({ length: 24 }, (_, i) => (
        <span
          key={i}
          style={{
            background: COLORS[i % COLORS.length],
            ['--dx' as string]: `${((i * 53) % 260) - 130}px`,
            ['--dy' as string]: `${-120 - ((i * 37) % 120)}px`,
            animationDelay: `${(i % 6) * 0.05}s`,
          }}
        />
      ))}
    </div>
  );
}
