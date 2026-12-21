// @vitest-environment happy-dom
// Source: a bug fix. A new player's first round asks 3 questions, yet Letter train's map drew 10 stops
// and Egg hatch's strip 10 eggs, so the station and the golden egg came with stops and eggs still ahead.
// Both must show as many as the round asks, a missed card that comes back included.
// Bip's voice, the sound effects and the 3D Bip are stand-ins; the app, both screens and the round rules are real.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress } from './engine/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const store = vi.hoisted(() => ({ start: null as unknown }));

vi.mock('./storage', () => ({
  loadProgress: vi.fn(() => Promise.resolve(store.start)),
  saveProgress: vi.fn(() => Promise.resolve()),
}));
vi.mock('./components/Bip', () => ({ Bip: () => null }));
vi.mock('./fullscreen', () => ({
  enterFullscreen: vi.fn(),
  fullscreenSupported: () => false,
  isFullscreen: () => false,
  onFullscreenChange: () => () => {},
}));
vi.mock('./audio', () => {
  // Every beep and sound effect is silent; `then` stays unset so nothing takes them for a promise.
  const silent = new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => {}) });
  return { say: vi.fn(() => Promise.resolve()), stopSpeaking: vi.fn(), beep: silent, sfx: silent };
});

import App from './App';

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  // A new player: the first round meets its first sounds and asks only a few questions.
  store.start = emptyProgress();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const tap = (b: HTMLButtonElement) => act(() => b.click());
const tick = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 25));
  });

/**
 * Presses play and plays the round to its end with right tiles, tapping one wrong tile on the first
 * question when `missFirst`. Returns how many items the map or strip drew as each question came up.
 * Each question is a new `question` element, so the list's length is the questions the round asked.
 */
async function play(game: { play: string; question: string; tile: string; next?: string; end: string; items: string }, missFirst: boolean) {
  await act(async () => root.render(<App />));
  for (let i = 0; i < 100 && !button(game.play); i++) await tick();
  tap(button(game.play)!);
  const shown: number[] = [];
  let current: Element | null = null;
  let missed = !missFirst;
  const deadline = Date.now() + 25000;
  while (!host.querySelector(game.end)) {
    if (Date.now() > deadline) throw new Error('the round never ended');
    // Meet the sound, before the first question.
    const meet = button('Next');
    if (meet) tap(meet);
    const question = host.querySelector(game.question);
    if (question && question !== current) {
      current = question;
      shown.push(host.querySelectorAll(game.items).length);
    }
    const next = game.next && button(game.next);
    if (next) tap(next);
    else if (question) {
      const pick = host.querySelector<HTMLButtonElement>(`${game.tile}${missed ? '[data-right]' : ':not([data-right])'}:not(.faded)`);
      if (pick) {
        tap(pick);
        missed = true;
      }
    }
    await tick();
  }
  return shown;
}

const TRAIN = {
  play: 'Play Letter train',
  question: '.train-play:not(.leaving)',
  tile: 'button.crate',
  end: '.prize',
  items: '.train-map .stop',
};
const EGG = {
  play: 'Play Egg hatch',
  question: '.egg-play',
  tile: 'button.egg-tile',
  next: 'Next egg',
  end: '.golden-prize',
  items: '.egg-strip .mini-egg:not(.golden-mini)',
};

describe('the stop map and egg strip in a short round', () => {
  it('Letter train shows one stop per train, and reaches the station after the last', async () => {
    const shown = await play(TRAIN, false);
    const trains = shown.length;
    expect(trains).toBeLessThan(10);
    expect(shown).toEqual(shown.map(() => trains));
    expect(host.querySelectorAll('.train-map .stop').length).toBe(trains);
    expect(host.querySelectorAll('.train-map .stop.passed').length).toBe(trains);
  }, 30000);

  it('Egg hatch shows one egg per question, and the golden egg comes after the last hatches', async () => {
    const shown = await play(EGG, false);
    const eggs = shown.length;
    expect(eggs).toBeLessThan(10);
    expect(shown).toEqual(shown.map(() => eggs));
    expect(host.querySelectorAll(EGG.items).length).toBe(eggs);
    expect(host.querySelectorAll('.egg-strip .mini-egg.hatched').length).toBe(eggs);
  }, 30000);

  it('a missed train that comes back adds its stop, so the station still comes after the last train', async () => {
    const shown = await play(TRAIN, true);
    const trains = shown.length;
    // The missed card joined the round after the first train left: the map grew by one then.
    expect(shown[0]).toBe(trains - 1);
    expect(host.querySelectorAll('.train-map .stop').length).toBe(trains);
    expect(host.querySelectorAll('.train-map .stop.passed').length).toBe(trains);
  }, 30000);
});
