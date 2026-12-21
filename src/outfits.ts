// What Bip can wear, bought with stars. This file holds no 3D code, so the
// shop, the saved-progress loader and the flat drawing can use it without
// loading the 3D chunk.

export type Slot = 'hat' | 'paint' | 'band' | 'trail';
export const SLOTS: Slot[] = ['hat', 'paint', 'band', 'trail'];

export interface Outfit {
  /** `slot:name`. */
  id: string;
  slot: Slot;
  name: string;
  /** Stars. 0 is the free item every slot starts with. */
  price: number;
}

const o = (slot: Slot, key: string, name: string, price: number): Outfit => ({ id: `${slot}:${key}`, slot, name, price });

export const OUTFITS: Outfit[] = [
  o('hat', 'party', 'Party hat', 15),
  o('hat', 'cap', 'Cap', 20),
  o('hat', 'cowboy', 'Cowboy hat', 30),
  o('hat', 'propeller', 'Propeller hat', 35),
  o('hat', 'wizard', 'Wizard hat', 45),
  o('hat', 'crown', 'Crown', 60),
  o('paint', 'teal', 'Teal', 0),
  o('paint', 'orange', 'Orange', 20),
  o('paint', 'pink', 'Pink', 25),
  o('paint', 'purple', 'Purple', 30),
  o('paint', 'blue', 'Blue', 35),
  o('paint', 'red', 'Red', 40),
  o('paint', 'galaxy', 'Galaxy', 60),
  o('band', 'red', 'Red', 0),
  o('band', 'blue', 'Blue', 15),
  o('band', 'green', 'Green', 15),
  o('band', 'pink', 'Pink', 20),
  o('band', 'black', 'Shadow', 25),
  o('band', 'gold', 'Gold', 35),
  o('trail', 'hearts', 'Hearts', 20),
  o('trail', 'bubbles', 'Bubbles', 25),
  o('trail', 'notes', 'Music', 30),
  o('trail', 'snow', 'Snow', 35),
  o('trail', 'rainbow', 'Rainbow', 50),
];

export const outfitById = (id: string): Outfit | undefined => OUTFITS.find((x) => x.id === id);
export const outfitsIn = (slot: Slot): Outfit[] => OUTFITS.filter((x) => x.slot === slot);
/** The outfits that cost stars: the ones that are bought, owned and saved. */
export const PAID = OUTFITS.filter((x) => x.price > 0);

export const SLOT_NAMES: Record<Slot, string> = { hat: 'Hats', paint: 'Paint', band: 'Headbands', trail: 'Trails' };

export interface Worn {
  hat?: string;
  paint?: string;
  band?: string;
  trail?: string;
}

export interface Outfits {
  /** Ids of bought outfits. Free ones are never listed. */
  owned: string[];
  worn: Worn;
  /** The too-dear outfit the child is saving for. */
  goal?: string;
}

export const emptyOutfits = (): Outfits => ({ owned: [], worn: {} });

/** Saved outfits, kept only as far as they make sense (an older save, a hand-edited backup). */
export function loadOutfits(raw: unknown): Outfits {
  const r = raw as { owned?: unknown; worn?: unknown; goal?: unknown } | null;
  const known = (id: unknown): id is string => typeof id === 'string' && PAID.some((x) => x.id === id);
  const owned = Array.isArray(r?.owned) ? [...new Set(r.owned.filter(known))] : [];
  const w = (r?.worn && typeof r.worn === 'object' ? r.worn : {}) as Record<string, unknown>;
  const worn: Worn = {};
  for (const slot of SLOTS) {
    const id = w[slot];
    if (known(id) && outfitById(id)!.slot === slot && owned.includes(id)) worn[slot] = id;
  }
  const goal = known(r?.goal) && !owned.includes(r.goal) ? r.goal : undefined;
  return { owned, worn, ...(goal ? { goal } : {}) };
}

/** What a tap on an outfit does to stars and outfits. `short` leaves the stars and sets the goal. */
export function buyOutfit(
  stars: number,
  have: Outfits,
  id: string,
): { stars: number; outfits: Outfits; result: 'bought' | 'short' | 'none' } {
  const item = outfitById(id);
  if (!item || item.price === 0 || have.owned.includes(id)) return { stars, outfits: have, result: 'none' };
  if (stars < item.price) return { stars, outfits: { ...have, goal: id }, result: 'short' };
  const { goal, ...rest } = have;
  return {
    stars: stars - item.price,
    outfits: { ...rest, owned: [...have.owned, id], worn: { ...have.worn, [item.slot]: id }, ...(goal && goal !== id ? { goal } : {}) },
    result: 'bought',
  };
}

/** Wear an owned outfit, take the worn one off, or (a free tile, no id) take the slot off. */
export function wearOutfit(have: Outfits, slot: Slot, id: string | undefined): Outfits {
  const worn = { ...have.worn };
  if (id && have.owned.includes(id) && worn[slot] !== id) worn[slot] = id;
  else delete worn[slot];
  return { ...have, worn };
}

export interface Paint {
  plate: string;
  shade: string;
  dark: string;
  belly: string;
  stripe: string;
  /** Galaxy paint's white and yellow specks. */
  specks?: boolean;
}

export const PAINTS: Record<string, Paint> = {
  teal: { plate: '#2bb5b5', shade: '#1e9c9c', dark: '#1c4f57', belly: '#bff3ec', stripe: '#8fd9cf' },
  orange: { plate: '#ff8f3f', shade: '#e87326', dark: '#7a3412', belly: '#ffe3c4', stripe: '#ffc08f' },
  pink: { plate: '#ff7eb9', shade: '#e9619f', dark: '#7a2550', belly: '#ffe0ef', stripe: '#ffb6d6' },
  purple: { plate: '#9a6cf0', shade: '#7e52d6', dark: '#3a2470', belly: '#e9dcff', stripe: '#c6abff' },
  blue: { plate: '#3f8ff0', shade: '#2a74d0', dark: '#173d70', belly: '#d6e8ff', stripe: '#9cc6ff' },
  red: { plate: '#ec4b55', shade: '#cf3540', dark: '#6a1a22', belly: '#ffd9db', stripe: '#ff9aa0' },
  galaxy: { plate: '#34358f', shade: '#25266f', dark: '#14154a', belly: '#c9c4ff', stripe: '#8f89ff', specks: true },
};

export const BANDS: Record<string, string> = {
  red: '#e23b3b',
  blue: '#3c7be0',
  green: '#3fb24f',
  pink: '#ff6fae',
  black: '#2a2d3a',
  gold: '#ffc23a',
};

export type TrailShape = 'heart' | 'bubble' | 'note' | 'flake' | 'dot';
export const TRAILS: Record<string, { shape: TrailShape; colors: string[] }> = {
  hearts: { shape: 'heart', colors: ['#ff5c8a', '#ff9ec0', '#ff3d6e'] },
  bubbles: { shape: 'bubble', colors: ['#bdf3ff', '#ffffff', '#8fe3ff'] },
  notes: { shape: 'note', colors: ['#7b5cff', '#3fa9ff', '#ff6fae'] },
  snow: { shape: 'flake', colors: ['#ffffff', '#bfe9ff', '#e6f7ff'] },
  rainbow: { shape: 'dot', colors: ['#ff5a5a', '#ffa53d', '#ffe14d', '#5fd16a', '#4aa8ff', '#9b6cff'] },
};

/** The part of an id after `slot:`, or `fallback` when nothing is worn. */
export const keyOf = (id: string | undefined, fallback: string): string => (id ? id.slice(id.indexOf(':') + 1) : fallback);
