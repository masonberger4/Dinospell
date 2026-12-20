import { describe, expect, it } from 'vitest';
import { resizePlaced, previewSize } from './stickerSize';

// Ask: placed Dinospell stickers can still be made bigger or smaller with + and -.
describe('resizing a stuck sticker', () => {
  const a = { uid: 'a', scale: 1 };
  const b = { uid: 'b', scale: 2 };

  it('grows 1.25x per press and leaves other stickers alone', () => {
    const out = resizePlaced([a, b], 'a', 1.25);
    expect(out[0].scale).toBe(1.25);
    expect(out[1]).toBe(b);
  });

  it('stops at 3x after five presses and at 0.5x after four from normal', () => {
    let up = [a];
    for (let i = 0; i < 9; i++) up = resizePlaced(up, 'a', 1.25);
    expect(up[0].scale).toBe(3);
    let down = [a];
    for (let i = 0; i < 9; i++) down = resizePlaced(down, 'a', 1 / 1.25);
    expect(down[0].scale).toBe(0.5);
  });

  it('sizes the toolbar preview as 44px at normal size', () => {
    expect(previewSize(1)).toBe(44);
  });
});
