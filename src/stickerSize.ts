export const MIN_SCALE = 0.5;
export const MAX_SCALE = 3;

/** One clamp rule for a held sticker and a stuck one: scale by `factor`, kept within the size limits. */
export const clampScale = (scale: number, factor: number) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor));

/** Resizes the stuck sticker `uid` only; every other sticker keeps its object, position, flip and order. */
export function resizePlaced<T extends { uid: string; scale: number }>(placed: T[], uid: string, factor: number): T[] {
  return placed.map((p) => (p.uid === uid ? { ...p, scale: clampScale(p.scale, factor) } : p));
}

/** Font size in px of the toolbar preview for a sticker at `scale`. */
export const previewSize = (scale: number) => Math.round(20 + 24 * scale);
