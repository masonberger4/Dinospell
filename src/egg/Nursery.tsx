import { Baby } from '../components/Babies';
import { say } from '../audio';
import { L } from '../lines';
import { BABY_IDS, KINDS, COLORS, foundCount, kindName, newestFound, type Babies } from './babies';

/** My babies: a meadow of the newest babies, and the book of all 24 with a count on each. */
export function Nursery({ babies }: { babies: Babies }) {
  const meadow = newestFound(babies);
  return (
    <main className="nursery">
      <h1 className="nursery-title">My babies</h1>
      <div className="meadow" aria-label="Meadow">
        {meadow.length === 0 && <p className="nursery-empty">No babies yet. Hatch an egg to meet one!</p>}
        {meadow.map((id, i) => (
          <button
            key={id}
            className="meadow-baby"
            style={{ animationDelay: `${(i % 6) * 0.25}s`, left: `${4 + ((i * 29) % 82)}%`, bottom: `${6 + ((i * 17) % 4) * 10}%` }}
            onClick={() => say(L.baby(kindName(id)))}
            aria-label={`A baby ${kindName(id)}`}
          >
            <Baby id={id} size={76} shell />
          </button>
        ))}
      </div>
      <p className="book-count">
        {foundCount(babies)} of {BABY_IDS.length} found
      </p>
      <div className="book" aria-label="Book of babies">
        {KINDS.flatMap((k) =>
          COLORS.map((color) => {
            const id = `${k.id}-${color}`;
            const n = babies[id] ?? 0;
            return (
              <button
                key={id}
                className={`book-baby ${n ? 'found' : ''}`}
                onClick={() => n && say(L.baby(k.name))}
                aria-label={n ? `A baby ${k.name}, ${color}, hatched ${n}` : 'Not found yet'}
              >
                <Baby id={id} size={64} silhouette={!n} shell />
                {n > 0 && <span className="book-n">×{n}</span>}
              </button>
            );
          }),
        )}
      </div>
    </main>
  );
}
