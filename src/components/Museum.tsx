import { useEffect } from 'react';
import { FOSSILS, isGold, type DigRecord } from '../battle/dig';
import { beep, say, sfx } from '../audio';
import { L } from '../lines';
import { Fossil } from './Fossils';

/**
 * The museum: two shelves of four. A skeleton found shows its bones with a name
 * plate, one found twice is gold, and one not found yet is a shadow. Tap one and
 * Bip says its name and a fact.
 */
export function Museum({ digs }: { digs: DigRecord }) {
  useEffect(() => {
    say(L.museumWelcome());
  }, []);
  const found = FOSSILS.filter((f) => digs.found[f.id]).length;
  return (
    <main className="museum">
      <h1 className="museum-title">
        Museum <span className="museum-count">{found} of {FOSSILS.length} found</span>
      </h1>
      {[FOSSILS.slice(0, 4), FOSSILS.slice(4)].map((shelf, i) => (
        <div className="shelf" key={i}>
          {shelf.map((f) => {
            const have = !!digs.found[f.id];
            const gold = isGold(digs, f.id);
            return (
              <button
                key={f.id}
                className={`exhibit ${have ? 'found' : 'buried'} ${gold ? 'gold' : ''}`}
                aria-label={have ? `${f.name}${gold ? ', gold' : ''}` : 'Not found yet'}
                onClick={() => {
                  beep.tap();
                  if (have) {
                    say(L.fossilFact(f));
                    if (gold) sfx.sparkle();
                  } else say(L.museumShadow());
                }}
              >
                <span className="exhibit-art">
                  <Fossil id={f.id} form={gold ? 'gold' : have ? 'bone' : 'shadow'} label="" />
                </span>
                <span className="plate">{have ? f.name : '?'}</span>
              </button>
            );
          })}
        </div>
      ))}
    </main>
  );
}
