// Which place an Egg hatch round is played in, when it is drawn in 3D. No three.js here.
import type { PlaceId } from '../three/places';

/** The places a round can be in, in the order they come round. */
export const EGG_PLACES: readonly PlaceId[] = ['meadow', 'beach', 'canyon', 'snow', 'cave'];

let at = -1;

/**
 * The place for a round. The first is any of them; each new round moves on to the next, so
 * two rounds in a row never look the same. A round picked up again (`fresh` false, as after a
 * bonus sound) keeps its place. `?place=snow` in the page's address fixes it, for pictures.
 */
export function roundPlace(fresh: boolean, random: () => number = Math.random): PlaceId {
  const asked = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('place') : null;
  if (asked && EGG_PLACES.includes(asked as PlaceId)) return asked as PlaceId;
  if (at < 0) at = Math.min(EGG_PLACES.length - 1, Math.floor(random() * EGG_PLACES.length));
  else if (fresh) at = (at + 1) % EGG_PLACES.length;
  return EGG_PLACES[at];
}

/** A letter egg's width in the word row as a part of its height: a letter team's egg is wider. */
export const eggWide = (label: string): number => (label.length <= 1 ? 0.81 : label.length === 2 ? 0.98 : 1.1);
