// The five treasures a finished volcano run gives: die-cut stickers (a white edge and a soft
// shadow) drawn in SVG and sized in em, so each grows and shrinks with its font size like an emoji.
import type { ReactNode } from 'react';

const EDGE = { stroke: '#fff', strokeWidth: 8, strokeLinejoin: 'round' as const };
const TOES = [
  [14, 20],
  [24, 12],
  [36, 11],
  [47, 17],
  [54, 28],
];

function Sticker({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width="1.3em"
      role="img"
      aria-label={label}
      style={{ display: 'block', overflow: 'visible', filter: 'drop-shadow(0 3px 0 rgba(29,26,58,0.28))' }}
    >
      {children}
    </svg>
  );
}

export const SmileyVolcanoSticker = () => (
  <Sticker label="smiley volcano sticker">
    <path d="M6 58 22 24h20l16 34z" fill="#8a5a3c" {...EDGE} />
    <path d="M22 24 17 14l9 4 6-8 6 8 9-4-5 10z" fill="#ff7a2f" {...EDGE} strokeWidth={6} />
    <path d="M6 58 22 24h20l16 34z" fill="#8a5a3c" />
    <path d="M22 24 17 14l9 4 6-8 6 8 9-4-5 10z" fill="#ff7a2f" />
    <circle cx="25" cy="40" r="3" fill="#2b2d42" />
    <circle cx="39" cy="40" r="3" fill="#2b2d42" />
    <path d="M25 48q7 6 14 0" stroke="#2b2d42" strokeWidth="3" fill="none" strokeLinecap="round" />
  </Sticker>
);

export const FireGemSticker = () => (
  <Sticker label="fire gem sticker">
    <path d="M32 6 54 24 32 58 10 24z" fill="#ff5a36" {...EDGE} />
    <path d="M32 6 54 24 32 58 10 24z" fill="#ff5a36" />
    <path d="M10 24h44L32 58zM32 6 22 24l10 34 10-34z" fill="none" stroke="#ffb02e" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M22 24 32 6l10 18z" fill="#ffd166" />
  </Sticker>
);

export const LavaRockBuddySticker = () => (
  <Sticker label="lava rock buddy sticker">
    <path d="M12 52C4 38 10 14 32 12s30 22 20 40z" fill="#4a4458" {...EDGE} />
    <path d="M12 52C4 38 10 14 32 12s30 22 20 40z" fill="#4a4458" />
    <path d="M18 22 26 28 22 36M46 24 40 32l6 8" stroke="#ff7a2f" strokeWidth="3" fill="none" strokeLinecap="round" />
    <circle cx="26" cy="36" r="4" fill="#fff" />
    <circle cx="40" cy="36" r="4" fill="#fff" />
    <circle cx="27" cy="37" r="2" fill="#2b2d42" />
    <circle cx="41" cy="37" r="2" fill="#2b2d42" />
    <path d="M27 46q6 5 12 0" stroke="#ffd166" strokeWidth="3" fill="none" strokeLinecap="round" />
  </Sticker>
);

export const FlameBootsSticker = () => (
  <Sticker label="flame boots sticker">
    <path d="M14 8h22v26l16 8c4 2 6 5 6 9v5H14z" fill="#d6333a" {...EDGE} />
    <path d="M14 8h22v26l16 8c4 2 6 5 6 9v5H14z" fill="#d6333a" />
    <path d="M14 52h44v5H14z" fill="#2b2d42" />
    <path d="M14 8h22v8H14z" fill="#ffd166" />
    <path d="M28 46c-4-4 0-8 2-12 1 4 6 5 5 11 3-1 4-4 3-6 4 3 4 9-2 11-3 1-6 1-8-4z" fill="#ffb02e" />
  </Sticker>
);

export const GoldenFootprintSticker = () => (
  <Sticker label="golden footprint sticker">
    <ellipse cx="32" cy="42" rx="14" ry="17" fill="#ffc94d" {...EDGE} />
    {TOES.map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r="6" fill="#ffc94d" {...EDGE} strokeWidth={6} />
    ))}
    <ellipse cx="32" cy="42" rx="14" ry="17" fill="#ffc94d" />
    {TOES.map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r="6" fill="#ffc94d" />
    ))}
    <ellipse cx="27" cy="36" rx="4" ry="8" fill="#fff3bf" opacity="0.8" />
  </Sticker>
);
