// @vitest-environment happy-dom
// Source: the approved Egg hatch plan: every right answer hatches a baby, Progress.babies is saved,
// and a child who leaves a round early keeps the babies already hatched. The power meter plan
// (meter-egg-hatch): the third egg hatched with no wrong egg is a super hatch that saves one bonus star at once.
// Bip's voice and the 3D Bip are stand-ins; the app, the egg screen and the round rules are real.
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
vi.mock('./audio', () => ({
  say: vi.fn(() => Promise.resolve()),
  stopSpeaking: vi.fn(),
  beep: { tap: vi.fn(), yes: vi.fn(), oops: vi.fn(), win: vi.fn() },
  sfx: { clank: vi.fn(), crack: vi.fn(), cheep: vi.fn(), sparkle: vi.fn(), pip: vi.fn(), charge: vi.fn() },
}));

import App from './App';
import { say } from './audio';

let root: Root;
let host: HTMLDivElement;

/** A child who met every sound, so a round opens with questions rather than new sounds. */
function metEverything(): Progress {
  const p = emptyProgress();
  p.sessions = 8;
  p.lastAccuracy = 0.5;
  for (const s of ALL_SOUNDS) p.cards[`sound:${s.letter}`] = { ...newCard('sound', s.letter), seen: true, box: 3, dueSession: 0 };
  return p;
}

beforeEach(() => {
  store.saved.length = 0;
  store.start = metEverything();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const until = async (what: () => unknown, ms = 6000) => {
  const end = Date.now() + ms;
  while (!what()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });
  }
};
const byLabel = (l: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${l}"]`);
const lastSaved = () => store.saved.at(-1) as Progress;

describe('Egg hatch in the app', () => {
  it('keeps the baby of an egg after Next egg, when the child then leaves the round', async () => {
    await act(async () => root.render(<App />));
    await until(() => byLabel('Play Egg hatch'));
    act(() => byLabel('Play Egg hatch')!.click());
    // Meet the sound, if the plan opens any.
    while (!host.querySelector('.egg-play')) {
      const next = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Next');
      if (next) act(() => next.click());
      await act(async () => {
        await new Promise((r) => setTimeout(r, 25));
      });
    }
    while (!byLabel('Next egg')) {
      const right = host.querySelector<HTMLButtonElement>('button.egg-tile[data-right]');
      if (right) act(() => right.click());
      await act(async () => {
        await new Promise((r) => setTimeout(r, 25));
      });
    }
    // The first egg ever hatches the teal T. rex.
    expect(lastSaved().babies).toEqual({ 'trex-teal': 1 });
    store.saved.length = 0;
    act(() => byLabel('Next egg')!.click());
    await until(() => store.saved.length > 0);
    // Next egg saves the answered card; the book must still hold the baby.
    expect(lastSaved().babies).toEqual({ 'trex-teal': 1 });
    expect(Object.keys(lastSaved().cards).length).toBeGreaterThan(0);
  }, 30000);

  it('saves one bonus star when the third egg in a row hatches with no wrong egg', async () => {
    await act(async () => root.render(<App />));
    await until(() => byLabel('Play Egg hatch'));
    const start = (store.start as Progress).stars;
    act(() => byLabel('Play Egg hatch')!.click());
    while (!host.querySelector('.egg-play')) {
      const next = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Next');
      if (next) act(() => next.click());
      await act(async () => {
        await new Promise((r) => setTimeout(r, 25));
      });
    }
    for (let egg = 1; egg <= 3; egg++) {
      while (!byLabel('Next egg')) {
        const right = host.querySelector<HTMLButtonElement>('button.egg-tile[data-right]');
        if (right) act(() => right.click());
        await act(async () => {
          await new Promise((r) => setTimeout(r, 25));
        });
      }
      expect(host.querySelector('.egg-bip .power')?.getAttribute('aria-label')).toBe(egg === 3 ? 'Power 3 of 3' : `Power ${egg} of 3`);
      store.saved.length = 0;
      act(() => byLabel('Next egg')!.click());
      await until(() => store.saved.length > 0);
      // Only the third egg's answer changes the star count.
      expect(lastSaved().stars).toBe(start + (egg === 3 ? 1 : 0));
      if (egg < 3) await until(() => !byLabel('Next egg') && host.querySelector('.egg-play'));
    }
    const said = vi.mocked(say).mock.calls.map((c) => JSON.stringify(c[0]));
    expect(said.some((l) => l.includes('Super hatch!'))).toBe(true);
  }, 60000);
});
