// @vitest-environment happy-dom
// Source: the lava river plan the owner approved: Volcano run is three rivers, one spelled word each and
// one letter a rock, then the volcano's treasure. It pays a star for each rock and one for each super jump,
// a super jump's star is saved at once, and a spelling round says nothing about how well sounds are known.
// Bip's voice and the 3D Bip are stand-ins; the app, the river screen and the round rules are real. There
// is no WebGL here, so it is also the game as a device without 3D plays it. Time is stepped by hand.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newCard } from './engine/scheduler';
import { SOUND_ORDER } from './content';
import { emptyProgress, type Progress } from './engine/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const store = vi.hoisted(() => ({ saved: [] as unknown[], start: null as unknown, said: [] as string[] }));

vi.mock('./storage', () => ({
  loadProgress: vi.fn(() => Promise.resolve(store.saved.at(-1) ?? store.start)),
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
  // Every beep and sound effect is silent; `then` stays unset so nothing takes them for a promise.
  const silent = new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => {}) });
  return {
    say: vi.fn((speech: { text: string } | { text: string }[]) => {
      store.said.push([speech].flat().map((l) => l.text).join(' '));
      return Promise.resolve();
    }),
    stopSpeaking: vi.fn(),
    beep: silent,
    sfx: silent,
  };
});
// No WebGL, as in any browser without 3D; importing the real one only costs the test time.
vi.mock('./three/playHost', () => ({ webglOk: () => false }));
vi.mock('./three/riverScene', () => ({ riverScene: () => () => null }));

import App from './App';

let root: Root;
let host: HTMLDivElement;
const TREASURES_FOUND = ['smiley volcano'];
const WORDS = ['sat', 'pin', 'map', 'tap', 'dad'];

/** A child who met the first eight sounds and can spell five words: no word with those sounds has a letter team. */
function speller(): Progress {
  const p = emptyProgress();
  p.sessions = 8;
  p.lastAccuracy = 0.5;
  p.stars = 20;
  p.volcano = { runs: 1, found: [...TREASURES_FOUND] };
  for (const l of SOUND_ORDER.slice(0, 8)) p.cards[`sound:${l}`] = { ...newCard('sound', l), seen: true, box: 3, dueSession: 99 };
  for (const w of WORDS) p.cards[`spell:${w}`] = { ...newCard('spell', w), seen: true, box: 3, dueSession: 0 };
  return p;
}

beforeEach(() => {
  vi.useFakeTimers();
  store.saved.length = 0;
  store.said.length = 0;
  store.start = speller();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const step = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const until = async (what: () => unknown) => {
  for (let i = 0; i < 400; i++) {
    if (what()) return;
    await step(50);
  }
  throw new Error('timed out waiting');
};
const byLabel = (l: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${l}"]`);
const ready = () => [...host.querySelectorAll<HTMLButtonElement>('button.river-tile.ready')];
const bip = () => host.querySelector<HTMLElement>('.river-bip')?.dataset;
const lastSaved = () => store.saved.at(-1) as Progress;
/** The word this river spells, from what Bip asked last. */
const word = () => /^Let's spell\.\.\. (\w+)/.exec([...store.said].reverse().find((l) => l.startsWith("Let's spell"))!)![1];

const open = async () => {
  await act(async () => root.render(<App />));
  await until(() => byLabel('Play volcano run'));
  await act(async () => byLabel('Play volcano run')!.click());
  await until(() => ready().length);
};
/** Bip is standing on rock `at` and the next letter can be tapped. */
const on = (at: number) => until(() => bip()?.at === String(at) && bip()?.act === 'stand' && ready().length);
const tap = (letter: string) => act(async () => ready().find((t) => t.textContent === letter)!.click());
/** Spells the river's word from rock `from` on. */
const spell = async (from = 0) => {
  const w = word();
  for (let i = from; i < w.length; i++) {
    await on(i);
    await tap(w[i]);
  }
  return w;
};

/** The next river, once Bip is over this one and has asked its word. */
const next = async () => {
  const asked = () => store.said.filter((l) => l.startsWith("Let's spell")).length;
  const n = asked();
  await until(() => asked() > n);
};

describe('Volcano run in the app', () => {
  it('is three words, one star a rock and one a super jump, then the next treasure', async () => {
    await open();
    const words = [await spell(), await next().then(() => spell()), await next().then(() => spell())];
    await until(() => byLabel('Done') && !host.querySelector('.prize-wait'));
    expect(new Set(words).size).toBe(3);
    const rocks = words.join('').length;
    const stars = rocks + Math.floor(rocks / 3);
    expect(host.querySelector('.prize-stars')?.textContent).toBe(`+${stars} ⭐`);
    const p = lastSaved();
    expect(p.stars).toBe(20 + stars);
    expect(p.volcano).toEqual({ runs: 2, found: ['smiley volcano', 'fire gem'] });
    expect(p.tray).toEqual(['fire gem']);
    expect(p.sessions).toBe(9);
    expect(p.lastAccuracy).toBe(0.5);
    expect(p.battles).toEqual(speller().battles);
    for (const w of words) expect(p.cards[`spell:${w}`].seen).toBe(true);
  });

  it('saves the star of a super jump at once, so leaving in the middle of a river keeps it', async () => {
    await open();
    // The third rock is in the first river, or in the second after a word of two letters.
    if ((await spell()).length < 3) {
      await next();
      await on(0);
      await tap(word()[0]);
    }
    expect(lastSaved().stars).toBe(21);
    await act(async () => byLabel('Home')!.click());
    await until(() => byLabel('Play volcano run'));
    expect(host.querySelector('.stars')?.textContent).toBe('⭐ 21');
    expect(lastSaved().sessions).toBe(8);
    expect(lastSaved().volcano).toEqual({ runs: 1, found: TREASURES_FOUND });
  });

  it('a wrong rock takes a heart and Bip is back where he stood; the river goes on from there', async () => {
    await open();
    const w = word();
    await tap(w[0]);
    await on(1);
    await act(async () => ready().find((t) => t.textContent !== w[1])!.click());
    await step(200);
    await on(1);
    expect(host.querySelector('.lava-hud [role=img]')?.getAttribute('aria-label')).toBe('Bip has 2 of 3 hearts');
    await spell(1);
    await until(() => store.saved.length);
    // The one fall is reported with the word: it needed help.
    expect(lastSaved().cards[`spell:${w}`].helped).toBe(1);
  });
});
