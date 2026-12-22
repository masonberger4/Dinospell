// Which place a Letter train round runs through, when it is drawn in 3D, and how long a car
// is. No three.js here.
import type { PlaceId } from '../three/places';

/** The places a round can run through, in the order they come round. */
export const TRAIN_PLACES: readonly PlaceId[] = ['meadow', 'canyon', 'beach', 'snow', 'cave'];

let at = -1;

/**
 * The place for a round. The first is any of them; each new round moves on to the next, so
 * two rounds in a row never look the same. A round picked up again (`fresh` false, as after a
 * bonus sound) keeps its place. `?place=snow` in the page's address fixes it, for pictures.
 */
export function trainPlace(fresh: boolean, random: () => number = Math.random): PlaceId {
  const asked = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('place') : null;
  if (asked && TRAIN_PLACES.includes(asked as PlaceId)) return asked as PlaceId;
  if (at < 0) at = Math.min(TRAIN_PLACES.length - 1, Math.floor(random() * TRAIN_PLACES.length));
  else if (fresh) at = (at + 1) % TRAIN_PLACES.length;
  return TRAIN_PLACES[at];
}

/**
 * A crate's width on its car as a part of its height. One letter's crate is square; two
 * letters and a letter team (sh, ing, a-e) need a longer car, as their answer tiles are wider.
 */
export const crateWide = (label: string): number => (label.length <= 1 ? 1 : label.length === 2 ? 1.25 : 1.5);
