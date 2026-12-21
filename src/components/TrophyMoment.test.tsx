// @vitest-environment happy-dom
// Source: the captain's choice on the reading road review ("Cup alone now; the new characters' part reveals them later"):
// the trophy moment reveals each road unlock with its portrait or postcard, earned ones included, and the
// trophies that bring only the cup show nothing more. No WebGL here, so characters show their flat drawing.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pendingTrophy } from '../engine/road';
import { ALL_SOUNDS, ALL_WORDS } from '../content';
import { newCard, type Card } from '../engine/scheduler';
import { L } from '../lines';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Each say() call, with the lines it carries in order: a second call stops the first mid-line. */
const said = vi.hoisted(() => [] as string[][]);
vi.mock('../audio', () => ({
  say: vi.fn((s: { text: string } | { text: string }[]) => {
    said.push((Array.isArray(s) ? s : [s]).map((l) => l.text));
    return Promise.resolve();
  }),
  stopSpeaking: vi.fn(),
}));

import { TrophyMoment } from './TrophyMoment';

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  said.length = 0;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** A child who has met this many items, sounds first. */
function cardsMet(n: number): Record<string, Card> {
  const cards: Record<string, Card> = {};
  const items = [...ALL_SOUNDS.map((s) => `sound:${s.letter}`), ...ALL_WORDS.map((w) => `read:${w}`)];
  for (const key of items.slice(0, n)) {
    const [kind, target] = key.split(':');
    cards[key] = { ...newCard(kind as 'sound' | 'read', target), seen: true, box: 1 };
  }
  return cards;
}
const shown = () => [...host.querySelectorAll('.trophy-unlocks li')].map((li) => li.textContent);
/** `revealed` defaults to `celebrated`: a save that has seen every unlock it celebrated. */
const render = async (met: number, celebrated: number, revealed = celebrated) => {
  const moment = pendingTrophy(cardsMet(met), celebrated, revealed)!;
  await act(async () => root.render(<TrophyMoment moment={moment} onDone={() => {}} onRoom={() => {}} />));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
};

describe('the trophy moment reveals what a trophy brings', () => {
  it('trophy 4 reveals Puff only, and Bip names him', async () => {
    await render(80, 3);
    expect(shown()).toEqual(['Puff']);
    // One call carrying both lines, so Bip finishes the trophy line before the reveal.
    expect(said).toEqual([[L.trophy(4).text, 'Someone new is coming to Dino Battle: Puff!']]);
  });

  it('a catch-up shows every earned unlock in trophy order, none for the cup-only trophies 1 and 2', async () => {
    await render(120, 0);
    expect(shown()).toEqual(['Sunny beach arena', 'Puff', 'Moonlit castle arena', 'Glimmer']);
    // The characters' drawings come once 3D has been tried and found missing.
    for (let i = 0; i < 100 && host.querySelectorAll('.trophy-unlocks svg').length < 4; i++)
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
    expect(host.querySelectorAll('.trophy-unlocks svg').length).toBe(4);
  });

  it('a save that celebrated 6 trophies with the cup alone still gets every unlock revealed at its next Done', async () => {
    await render(120, 6, 0);
    expect(shown()).toEqual(['Sunny beach arena', 'Puff', 'Moonlit castle arena', 'Glimmer']);
    expect(said).toEqual([[L.trophiesHave(6).text, 'Someone new is coming to Dino Battle: Glimmer!']]);
  });

  it('a trophy that brings the cup alone shows no unlocks', async () => {
    await render(40, 1);
    expect(host.querySelector('.trophy-unlocks')).toBeNull();
  });

  // Source: the approved "Trophy room plan", part 3: the moment's Trophy room button opens the room.
  it('has a Trophy room button that opens the room instead of going home', async () => {
    const moment = pendingTrophy(cardsMet(40), 1, 1)!;
    const calls: string[] = [];
    await act(async () => root.render(<TrophyMoment moment={moment} onDone={() => calls.push('done')} onRoom={() => calls.push('room')} />));
    const btn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Trophy room')!;
    act(() => btn.click());
    expect(calls).toEqual(['room']);
  });
});
