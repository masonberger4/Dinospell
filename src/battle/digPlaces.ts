// Which place a Fossil dig is in, when it is drawn in 3D. No three.js here.
import type { PlaceId } from '../three/places';

/** The places a dig can be in, in the order they come round: rock first, where fossils are found. */
export const DIG_PLACES: readonly PlaceId[] = ['canyon', 'cave', 'beach', 'snow', 'meadow'];

let at = -1;

/**
 * The place for a dig. The first is any of them; each new dig moves on to the next, so two
 * digs in a row never look the same. A dig picked up again (`fresh` false, as after a bonus
 * sound) keeps its place. `?place=cave` in the page's address fixes it, for pictures.
 */
export function digPlace(fresh: boolean, random: () => number = Math.random): PlaceId {
  const asked = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('place') : null;
  if (asked && DIG_PLACES.includes(asked as PlaceId)) return asked as PlaceId;
  if (at < 0) at = Math.min(DIG_PLACES.length - 1, Math.floor(random() * DIG_PLACES.length));
  else if (fresh) at = (at + 1) % DIG_PLACES.length;
  return DIG_PLACES[at];
}
