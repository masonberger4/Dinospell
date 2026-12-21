// @vitest-environment happy-dom
// Source: the approved "Trophy room plan", part 3: Home has a Trophy room button, My babies and Museum leave
// the home row and open from the room, a tap has Bip say the tile's line, and the trophy moment's Trophy room
// button opens the room. Bip's voice and the 3D Bip are stand-ins; the app and the room are real.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress, type Progress } from './engine/session';
import { newCard } from './engine/scheduler';
import { ALL_SOUNDS } from './content';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const store = vi.hoisted(() => ({ start: null as unknown, said: [] as string[] }));

vi.mock('./storage', () => ({
  loadProgress: vi.fn(() => Promise.resolve(store.start)),
  saveProgress: vi.fn(() => Promise.resolve()),
}));
vi.mock('./components/Bip', () => ({ Bip: () => null, load3d: () => Promise.reject(new Error('no 3D here')) }));
vi.mock('./fullscreen', () => ({
  enterFullscreen: vi.fn(),
  fullscreenSupported: () => false,
  isFullscreen: () => false,
  onFullscreenChange: () => () => {},
}));
vi.mock('./audio', () => {
  const silent = new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => {}) });
  return {
    say: vi.fn((s: { text: string } | { text: string }[]) => {
      for (const l of Array.isArray(s) ? s : [s]) store.said.push(l.text);
      return Promise.resolve();
    }),
    stopSpeaking: vi.fn(),
    beep: silent,
    sfx: silent,
  };
});

import App from './App';

let root: Root;
let host: HTMLDivElement;

/** 25 sounds met, 1 trophy earned but not celebrated yet; two Dino Battle wins against Rusty. */
function save(): Progress {
  const p = emptyProgress();
  p.sessions = 8;
  for (const s of ALL_SOUNDS.slice(0, 25)) p.cards[`sound:${s.letter}`] = { ...newCard('sound', s.letter), seen: true, box: 3, dueSession: 0 };
  p.battles = { wins: 2, beaten: { rusty: 2 }, bosses: [] };
  p.babies = { 'trex-teal': 3 };
  return p;
}

beforeEach(() => {
  store.said.length = 0;
  store.start = save();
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
const until = async (what: () => unknown) => {
  for (let i = 0; i < 200 && !what(); i++) await tick();
  if (!what()) throw new Error('timed out waiting');
};

describe('the trophy room', () => {
  it('opens from Home, replaces My babies and Museum in the small row, and opens both from the room', async () => {
    await act(async () => root.render(<App />));
    await until(() => byLabel('Trophy room'));
    expect(byLabel('My babies')).toBeNull();
    expect(byLabel('Museum')).toBeNull();
    act(() => byLabel('Trophy room')!.click());
    await until(() => host.querySelector('.trophy-room'));
    expect(host.querySelector('.room-bubble')?.textContent).toBe('Welcome to your trophy room! Tap one to hear about it.');
    expect(byLabel('My babies')!.textContent).toContain('1 of 24');
    act(() => byLabel('My babies')!.click());
    expect(host.querySelector('.nursery')).not.toBeNull();
  });

  it('has Bip say a beaten character’s line, and a locked one names what it needs', async () => {
    await act(async () => root.render(<App />));
    await until(() => byLabel('Trophy room'));
    act(() => byLabel('Trophy room')!.click());
    await until(() => host.querySelector('.trophy-room'));
    act(() => byLabel('Rusty, beaten 2')!.click());
    expect(host.querySelector('.room-bubble')?.textContent).toBe('Rusty! You beat Rusty!');
    // Clank needs 2 Dino Battle wins and the save has 2, so he is open; Sneaky Stego needs 2 ninja wins and the save has none.
    expect(byLabel('Clank, beaten 0')).not.toBeNull();
    expect(byLabel('Locked, 2 more wins')).not.toBeNull();
    const puff = byLabel('Locked, Trophy 4')!;
    expect(puff.textContent).toContain('?');
    act(() => puff.click());
    expect(store.said.at(-1)).toBe('A secret! Earn more reading trophies to find it!');
  });
});
