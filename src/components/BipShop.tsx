import { useState } from 'react';
import type { Progress } from '../engine/session';
import { beep, say } from '../audio';
import { L } from '../lines';
import {
  BANDS,
  buyOutfit,
  emptyOutfits,
  keyOf,
  outfitById,
  outfitsIn,
  PAINTS,
  SLOTS,
  SLOT_NAMES,
  TRAILS,
  wearOutfit,
  type Outfit,
  type Slot,
} from '../outfits';
import { Hat, TRAIL_SHAPES } from './BipFlat';

/** A small picture of an outfit, for its tile and the saving goal. */
export function OutfitArt({ item, size = 62 }: { item: Outfit; size?: number }) {
  const key = keyOf(item.id, '');
  switch (item.slot) {
    case 'hat':
      return (
        <svg width={size} height={size} viewBox="112 -26 124 80" aria-hidden>
          <Hat id={key} />
        </svg>
      );
    case 'paint': {
      const p = PAINTS[key];
      return (
        <svg width={size} height={size} viewBox="-30 -30 60 60" aria-hidden>
          <circle r="26" fill={p.plate} stroke={p.dark} strokeWidth="3" />
          <path d="M-14 6 Q0 24 14 6 Q0 14 -14 6Z" fill={p.belly} />
          {p.specks && (
            <>
              <circle cx="-10" cy="-10" r="2.5" fill="#fff" />
              <circle cx="8" cy="-14" r="2" fill="#ffe14d" />
              <circle cx="14" cy="-2" r="2.5" fill="#fff" />
            </>
          )}
        </svg>
      );
    }
    case 'band':
      return (
        <svg width={size} height={size} viewBox="-30 -30 68 60" aria-hidden>
          <rect x="-26" y="-9" width="52" height="18" rx="5" fill={BANDS[key]} stroke="#0003" strokeWidth="2" />
          <path d="M20 -2 L34 -14 M20 2 L34 14" stroke={BANDS[key]} strokeWidth="6" strokeLinecap="round" />
        </svg>
      );
    default: {
      const t = TRAILS[key];
      return (
        <svg width={size} height={size} viewBox="-30 -30 60 60" aria-hidden>
          <g transform="translate(-14 8) scale(1.1)">{TRAIL_SHAPES[t.shape](t.colors[0])}</g>
          <g transform="translate(10 -8) scale(1.5)">{TRAIL_SHAPES[t.shape](t.colors[1 % t.colors.length])}</g>
        </svg>
      );
    }
  }
}

/** The free tile at the start of each row: it takes the slot's outfit off. */
function freeArt(slot: Slot) {
  if (slot === 'paint') return <OutfitArt item={outfitById('paint:teal')!} />;
  if (slot === 'band') return <OutfitArt item={outfitById('band:red')!} />;
  return <span className="none-art">✕</span>;
}

const FREE_NAMES: Record<Slot, string> = { hat: 'No hat', paint: 'Teal, no paint', band: 'Red headband', trail: 'No trail' };

/** The Bip shelf: tap an outfit to buy it with stars, tap one you own to wear it or take it off. */
export function BipShelf({
  progress,
  onChange,
  onMood,
  onBand,
}: {
  progress: Progress;
  onChange: (p: Progress) => void;
  onMood: (m: 'happy' | 'cheer' | 'think') => void;
  /** Whether the shop's Bip wears the headband: only while a headband tile was the last tapped. */
  onBand: (show: boolean) => void;
}) {
  const [just, setJust] = useState<string | null>(null);
  const have = progress.outfits ?? emptyOutfits();

  const tap = (item: Outfit) => {
    onBand(item.slot === 'band');
    if (have.owned.includes(item.id)) {
      const wearing = have.worn[item.slot] === item.id;
      onChange({ ...progress, outfits: wearOutfit(have, item.slot, item.id) });
      if (!wearing) {
        beep.yes();
        onMood('cheer');
        say(item.slot === 'band' ? L.outfitBand() : L.outfitWorn());
      }
      return;
    }
    const r = buyOutfit(progress.stars, have, item.id);
    if (r.result === 'short') {
      beep.oops();
      onMood('think');
      onChange({ ...progress, outfits: r.outfits });
      say(L.outfitSave());
    } else if (r.result === 'bought') {
      beep.yes();
      onMood('cheer');
      setJust(item.id);
      onChange({ ...progress, stars: r.stars, outfits: r.outfits });
      say(item.slot === 'band' ? L.outfitBand() : L.outfitBought());
    }
  };

  const takeOff = (slot: Slot) => {
    onBand(slot === 'band');
    onChange({ ...progress, outfits: wearOutfit(have, slot, undefined) });
  };

  return (
    <div className="bip-shelf">
      {SLOTS.map((slot) => (
        <section key={slot} className="shelf-row" aria-label={SLOT_NAMES[slot]}>
          <h3>
            {SLOT_NAMES[slot]}
            {slot === 'band' && <small> in Ninja Bip</small>}
          </h3>
          <div className="shelf-tiles">
            <button
              className={`outfit-tile ${have.worn[slot] ? '' : 'worn'}`}
              aria-label={FREE_NAMES[slot]}
              aria-pressed={!have.worn[slot]}
              onClick={() => takeOff(slot)}
            >
              <span className="art">{freeArt(slot)}</span>
              <span className="price">free</span>
            </button>
            {outfitsIn(slot)
              .filter((x) => x.price > 0)
              .map((item) => {
                const owned = have.owned.includes(item.id);
                const worn = have.worn[slot] === item.id;
                const afford = progress.stars >= item.price;
                return (
                  <button
                    key={item.id}
                    className={`outfit-tile ${owned ? 'owned' : ''} ${worn ? 'worn' : ''} ${!owned && !afford ? 'pricey' : ''} ${just === item.id ? 'just-bought' : ''}`}
                    aria-label={owned ? `${item.name}, ${worn ? 'worn' : 'yours'}` : `${item.name}, ${item.price} stars`}
                    aria-pressed={owned ? worn : undefined}
                    onClick={() => tap(item)}
                  >
                    <span className="art">
                      <OutfitArt item={item} />
                    </span>
                    {owned && <span className="tick">✓</span>}
                    <span className="price">{owned ? item.name : `${item.price} ⭐`}</span>
                  </button>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Beside the star count: the outfit being saved for and how close the stars are. */
export function GoalChip({ progress }: { progress: Progress }) {
  const id = progress.outfits?.goal;
  const item = id ? outfitById(id) : undefined;
  if (!item || progress.outfits?.owned.includes(item.id)) return null;
  const have = Math.min(progress.stars, item.price);
  return (
    <span className="goal-chip" aria-label={`Saving for ${item.name}: ${have} of ${item.price} stars`}>
      <OutfitArt item={item} size={30} />
      <span className="goal-bar">
        <span style={{ width: `${(have / item.price) * 100}%` }} />
      </span>
      <span className="goal-num">
        {have}/{item.price}
      </span>
    </span>
  );
}
