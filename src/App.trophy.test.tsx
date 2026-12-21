// @vitest-environment happy-dom
// Source: the approved "Trophy room plan", part 1: after a game's round and prize, Done opens the trophy
// moment before home when the road reached a trophy not yet celebrated; a save without Progress.trophies
// celebrates once. Bip's voice and the 3D Bip are stand-ins; the app, Egg hatch and the road are real.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newCard } from './engine/scheduler';
import { ALL_SOUNDS } from './content';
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
vi.mock('./components/Bip', () => ({ Bip: () => null }));
vi.mock('./fullscreen', () => ({
  enterFullscreen: vi.fn(),
  fullscreenSupported: () => false,
  isFullscreen: () => false,
  onFullscreenChange: () => () => {},
}));
vi.mock('./audio', () => {
  const silent = new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => {}) });
  return { say: vi.fn(() => Promise.resolve()), stopSpeaking: vi.fn(), beep: silent, sfx: silent };
});

import App from './App';

let root: Root;
let host: HTMLDivElement;

/** An older save: 25 sounds met (past the first mark of 20), and no `trophies` field. */
function oldSave(): Progress {
  const p = emptyProgress();
  p.sessions = 8;
  p.lastAccuracy = 0.5;
  for (const s of ALL_SOUNDS.slice(0, 25)) p.cards[`sound:${s.letter}`] = { ...newCard('sound', s.letter), seen: true, box: 3, dueSession: 0 };
  return p;
}

beforeEach(() => {
  store.saved.length = 0;
  store.start = oldSave();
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

describe('the trophy moment', () => {
  it('opens after Egg hatch’s prize on Done, saves the count, and goes home on its Done', async () => {
    await act(async () => root.render(<App />));
    await until(() => byLabel('Play Egg hatch'));
    act(() => byLabel('Play Egg hatch')!.click());
    const deadline = Date.now() + 25000;
    while (!host.querySelector('.golden-prize')) {
      if (Date.now() > deadline) throw new Error('the round never ended');
      const next = byLabel('Next');
      if (next) act(() => next.click());
      const nextEgg = byLabel('Next egg');
      const right = host.querySelector<HTMLButtonElement>('button.egg-tile[data-right]:not(.faded)');
      if (nextEgg) act(() => nextEgg.click());
      else if (right) act(() => right.click());
      await tick();
    }
    for (let i = 3; i > 0; i--) act(() => byLabel(`Golden egg: tap it ${i} more ${i === 1 ? 'time' : 'times'}`)!.click());
    await until(() => byLabel('Done'));
    expect((store.saved.at(-1) as Progress).trophies).toBeUndefined();
    act(() => byLabel('Done')!.click());
    expect(host.querySelector('.trophy-moment')?.textContent).toContain('A reading trophy! You know 20 sounds and words!');
    expect((store.saved.at(-1) as Progress).trophies).toBe(1);
    act(() => [...host.querySelectorAll('button')].find((b) => b.textContent === 'Done')!.click());
    expect(host.querySelector('.trophy-moment')).toBeNull();
    expect(byLabel('Play Egg hatch')).not.toBeNull();
  }, 30000);

  it('also opens when the child leaves the prize through My babies and then the header Home', async () => {
    await act(async () => root.render(<App />));
    await until(() => byLabel('Play Egg hatch'));
    act(() => byLabel('Play Egg hatch')!.click());
    const deadline = Date.now() + 25000;
    while (!host.querySelector('.golden-prize')) {
      if (Date.now() > deadline) throw new Error('the round never ended');
      const next = byLabel('Next');
      if (next) act(() => next.click());
      const nextEgg = byLabel('Next egg');
      const right = host.querySelector<HTMLButtonElement>('button.egg-tile[data-right]:not(.faded)');
      if (nextEgg) act(() => nextEgg.click());
      else if (right) act(() => right.click());
      await tick();
    }
    for (let i = 3; i > 0; i--) act(() => byLabel(`Golden egg: tap it ${i} more ${i === 1 ? 'time' : 'times'}`)!.click());
    await until(() => byLabel('My babies'));
    act(() => byLabel('My babies')!.click());
    act(() => byLabel('Home')!.click());
    expect(host.querySelector('.trophy-moment')).not.toBeNull();
  }, 30000);
});
