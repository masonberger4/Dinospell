import type { CSSProperties } from 'react';
import { BipFlat } from '../components/BipFlat';
import { showLetter } from '../content';
import { Backdrop, Confetti, Volcano } from '../battle/VolcanoScene';
import { ACT_MS, type RiverViewProps } from './river';

/** Lava river drawn flat in SVG and CSS (lava.css). Devices without 3D play with this one. */
export function RiverFlat(p: RiverViewProps) {
  return (
    <div className="river">
      <RiverPicture {...p} />
      <div className="river-tray">
        {p.speaker}
        <div className={`river-choices ${p.act === 'sink' || p.act === 'under' || p.act === 'back' ? 'wait' : ''}`}>
          {p.choices.map((c) => (
            <button key={c.id} className={`tile river-tile ${c.state} ${c.glow ? 'glow' : ''}`} onClick={() => p.onPick(c.id)}>
              {showLetter(c.letter)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The flat picture alone, without its letters. River3D shows it while the 3D one loads. */
export function RiverPicture(p: RiverViewProps) {
  const ms = p.act === 'stand' ? 0 : ACT_MS[p.act];
  const inLava = p.act === 'under' || p.act === 'back';
  return (
    <div className="river-scene" style={{ '--rocks': p.rocks.length } as CSSProperties}>
      <Backdrop />
      <Volcano size={p.volcano} />
      {p.won && <Confetti />}
      <div className="river-lava" aria-hidden="true" />
      <div className="river-bank river-near" />
      <div className="river-bank river-far" />
      {p.rocks.map((r, i) => (
        <div key={`${p.river}-${i}`} className={`river-rock ${r.state} ${r.lit ? 'lit' : ''}`} style={spot(i + 1)}>
          {r.letter && <span className={`rock-letter ${r.letter.length > 2 ? 'chunk' : ''}`}>{showLetter(r.letter)}</span>}
        </div>
      ))}
      <div className="river-bip" data-at={p.at} data-act={p.act} style={{ ...spot(p.at, p.rocks.length), transitionDuration: `${ms}ms` }}>
        <div key={p.act} className={`river-bip-in ${p.act}`} style={{ animationDuration: `${ms}ms` }}>
          <BipFlat mood={p.mood} fill />
        </div>
        {inLava && <Splash key={`splash ${p.act}`} steam={p.act === 'back'} />}
      </div>
    </div>
  );
}

/** A spot's place across the river: the CSS turns it into a distance, so no layout is measured. */
function spot(at: number, rocks = Infinity): CSSProperties {
  if (at < 0) return { left: '-20%' };
  if (at === 0) return { left: 'var(--near)' };
  if (at === rocks + 1) return { left: 'var(--far)' };
  if (at > rocks + 1) return { left: 'var(--foot)' };
  return { left: `calc(var(--bank) + var(--pitch) * ${at - 0.5})` };
}

function Splash({ steam }: { steam: boolean }) {
  return (
    <svg className={`river-splash ${steam ? 'steam' : ''}`} viewBox="0 0 120 80" aria-hidden="true">
      {steam ? (
        <g fill="#fff" opacity=".85">
          <circle cx="38" cy="50" r="14" />
          <circle cx="60" cy="38" r="19" />
          <circle cx="84" cy="50" r="13" />
        </g>
      ) : (
        <g fill="#ff9d2e" stroke="#e8590c" strokeWidth="3" strokeLinejoin="round">
          <path d="M14 72Q6 40 24 26 30 46 42 50 44 20 60 6 76 20 78 50 90 46 96 26 114 40 106 72z" />
          <circle cx="12" cy="18" r="6" />
          <circle cx="106" cy="14" r="7" />
          <circle cx="38" cy="8" r="5" />
        </g>
      )}
    </svg>
  );
}
