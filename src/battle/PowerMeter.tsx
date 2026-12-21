import { POWER_PIPS } from './power';

/**
 * Three round pips. `power` is how many are full; on a super move `glow` lights
 * all three before they empty one by one as the bonus star flies off.
 */
export function PowerMeter({ power, glow = false }: { power: number; glow?: boolean }) {
  const full = glow ? POWER_PIPS : power;
  return (
    <span className={`power${glow ? ' power-super' : ''}`} role="img" aria-label={`Power ${full} of ${POWER_PIPS}`}>
      {Array.from({ length: POWER_PIPS }, (_, i) => (
        <span key={i} className={`pip${i < full ? ' full' : ''}`} style={{ ['--i' as string]: i }}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M13.5 2 5 13.5h5.5L9.5 22 19 9.5h-5.8z" />
          </svg>
        </span>
      ))}
    </span>
  );
}
