import { useEffect, useRef, useState } from 'react';
import { HeartIcon } from '../components/Icons';

/**
 * A row of hearts. A heart can be part full: the red part shrinks with every
 * hit. A heart that loses some pops. `lagMs` holds a loss back so the heart
 * pops when the bump lands on stage, not when the tile is tapped.
 */
export function Hearts({ n, max, lagMs = 0 }: { n: number; max: number; lagMs?: number }) {
  const [shown, setShown] = useState(n);
  const [popped, setPopped] = useState(-1);
  const was = useRef(n);
  useEffect(() => {
    if (n === was.current) return;
    const loss = n < was.current;
    const id = setTimeout(
      () => {
        if (loss) setPopped(Math.ceil(was.current) - 1);
        was.current = n;
        setShown(n);
      },
      loss ? lagMs : 0,
    );
    return () => clearTimeout(id);
  }, [n, lagMs]);
  return (
    <span className="hearts">
      {Array.from({ length: max }, (_, i) => {
        const fill = Math.min(1, Math.max(0, shown - i));
        return (
          <span key={i} className={`heart${fill <= 0 ? ' empty' : ''}${i === popped ? ' pop' : ''}`} onAnimationEnd={() => setPopped(-1)}>
            <HeartIcon full={false} />
            <span className="heart-fill" style={{ width: `${fill * 100}%` }}>
              <HeartIcon />
            </span>
          </span>
        );
      })}
    </span>
  );
}
