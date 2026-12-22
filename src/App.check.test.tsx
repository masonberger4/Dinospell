// @vitest-environment happy-dom
// Source: the owner's saved picks on the fast track page. The level check starts only from the grown-ups page,
// saves what it finds, and can be undone there; a new sound is asked before its lesson, and a sound whose
// lesson was skipped gets it after all when its question is missed.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress, type Progress } from './engine/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const store = vi.hoisted(() => ({ saved: [] as unknown[], start: null as unknown }));

vi.mock('./storage', () => ({
  loadProgress: vi.fn(() => Promise.resolve(store.start)),
  saveProgress: vi.fn((p: unknown) => {
    store.saved.push(structuredClone(p));
    return Promise.resolve();
  }),
}));
vi.mock('./components/Bip', () => ({ Bip: () => null, load3d: () => Promise.reject(new Error('no webgl in test')) }));
vi.mock('./fullscreen', () => ({
  enterFullscreen: vi.fn(),
  fullscreenSupported: () => false,
  isFullscreen: () => false,
  needsHomeScreenSteps: () => false,
  onFullscreenChange: () => () => {},
}));
vi.mock('./audio', () => {
  const silent = new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => {}) });
  return { say: vi.fn(() => Promise.resolve()), stopSpeaking: vi.fn(), beep: silent, sfx: silent };
});

import App from './App';

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  store.saved.length = 0;
  store.start = emptyProgress();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const byLabel = (l: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${l}"]`);
const tick = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 25));
  });
const until = async (what: () => unknown, ms = 8000) => {
  const end = Date.now() + ms;
  while (!what()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await tick();
  }
};

const saved = () => store.saved.at(-1) as Progress;
const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === text);
const openGrownUps = async () => {
  act(() => void host.querySelector('.gear')!.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  await until(() => host.querySelector('.parent'));
};

describe('the level check', () => {
  it('starts from the grown-ups page, skips a child who knows everything ahead, and can be undone', async () => {
    vi.stubGlobal('confirm', () => true);
    await act(async () => root.render(<App />));
    await until(() => host.querySelector('.gear'));
    await openGrownUps();
    act(() => button('Start the level check')!.click());
    await until(() => {
      const right = host.querySelector<HTMLButtonElement>('.battle-panel:not(.busy) [data-right]');
      if (right) act(() => right.click());
      return byLabel('Done');
    }, 30000);
    expect(saved().check).toMatchObject({ stage: 16, questions: 18, right: 18 });
    expect(saved().sessions).toBe(0);
    expect(saved().tray).toHaveLength(1);
    act(() => byLabel('Done')!.click());
    act(() => button('Done')?.click());
    await openGrownUps();
    act(() => button('Undo the level check')!.click());
    expect(saved().check).toBeUndefined();
    expect(saved().cards).toEqual({});
    expect(saved().stars).toBe(18); // the prize stays
  }, 45000);
});

describe('a new sound', () => {
  const tryTile = (kind: 'right' | 'wrong') => host.querySelector<HTMLButtonElement>(`[data-try="${kind}"]`);
  const begin = async () => {
    await act(async () => root.render(<App />));
    await until(() => byLabel('Play Dino Battle'));
    act(() => byLabel('Play Dino Battle')!.click());
    await until(() => tryTile('right'));
  };

  it('is taught when the first tap is wrong', async () => {
    await begin();
    act(() => tryTile('wrong')!.click());
    await until(() => host.querySelector('.meet'));
    expect(host.querySelector('.meet .tile')!.textContent).toBe('s');
  });

  it('skips its lesson when right, and gets it after all when its question is missed', async () => {
    await begin();
    for (const _ of ['s', 'a', 't']) {
      await until(() => tryTile('right') && !host.querySelector('.choices .faded'));
      act(() => tryTile('right')!.click());
      await tick();
      expect(host.querySelector('.meet')).toBeNull();
    }
    await until(() => host.querySelector('[data-right]'));
    const letter = host.querySelector('[data-right]')!.textContent;
    act(() => host.querySelector<HTMLButtonElement>('.choices .tile:not([data-right])')!.click());
    await tick();
    act(() => host.querySelector<HTMLButtonElement>('[data-right]')!.click());
    await until(() => host.querySelector('.meet'));
    expect(host.querySelector('.meet .tile')!.textContent).toBe(letter);
    act(() => byLabel('Next')!.click());
    await until(() => host.querySelector('[data-right]')); // back to the battle, not another lesson
  }, 20000);
});
